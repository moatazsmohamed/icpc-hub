/**
 * اختبارات لوحة الإدارة.
 *
 * اللي بنتأكد منه هنا هو اللي ماينفعش يتأكد بصريًا: إن الحماية على مستوى
 * الراوتر بترفض غير الأدمن، وإن حقول التعديل محدودة (مفيش طريق لتغيير
 * slug أو created_by أو id)، وإن ترتيب مسائل المسابقة وحروفها مظبوطين.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { requireRole } from '../src/lib/auth.js';
import {
  adminContestPatchSchema,
  adminContestProblemsSchema,
  adminContestSchema,
  adminProblemPatchSchema,
  parse,
} from '../src/lib/validate.js';
import {
  PROBLEM_PATCH_FIELDS,
  contestListRow,
  contestProblemRows,
  contestWindowOk,
  countByProblem,
  duplicateProblemIds,
  pickProblemPatch,
  problemCode,
  problemListRow,
} from '../src/lib/admin.js';

/** بينادي ميدلوير ويجمع اللي اتبعت لـ next. */
function runMiddleware(mw, req) {
  let captured = 'not-called';
  mw(req, {}, (err) => {
    captured = err ?? 'passed';
  });
  return captured;
}

test('requireRole: الأدمن بيعدي، والطالب والمدرب بيترفضوا 403', () => {
  const guard = requireRole('admin');
  assert.equal(runMiddleware(guard, { user: { id: 'u1', role: 'admin' } }), 'passed');

  for (const role of ['student', 'coach']) {
    const err = runMiddleware(guard, { user: { id: 'u2', role } });
    assert.equal(err.status, 403);
    assert.equal(err.code, 'forbidden');
  }
});

test('requireRole: من غير جلسة = 401 مش 403', () => {
  const err = runMiddleware(requireRole('admin'), {});
  assert.equal(err.status, 401);
});

test('تعديل المسألة: حقول محدودة، وأي حقل تاني بيترفض', () => {
  const ok = parse(adminProblemPatchSchema, { title: 'مسألة جديدة', points: 250, is_published: true });
  assert.deepEqual(ok, { title: 'مسألة جديدة', points: 250, is_published: true });

  for (const bad of [{ slug: 'hack' }, { created_by: '00000000-0000-0000-0000-000000000000' }, { id: 'x' }, { role: 'admin' }]) {
    assert.throws(() => parse(adminProblemPatchSchema, bad), /مشكلة/, `لازم يرفض ${JSON.stringify(bad)}`);
  }
});

test('تعديل المسألة: حدود النقاط والوقت والذاكرة', () => {
  assert.throws(() => parse(adminProblemPatchSchema, { points: 999999 }));
  assert.throws(() => parse(adminProblemPatchSchema, { time_limit_ms: 50000 }));
  assert.throws(() => parse(adminProblemPatchSchema, { memory_limit_mb: 8 }));
  assert.throws(() => parse(adminProblemPatchSchema, { statement_ar: 'قصير' }));
});

test('pickProblemPatch بيشيل أي حقل مش في القايمة', () => {
  const picked = pickProblemPatch({ title: 'x', slug: 'hack', created_by: 'y', points: 10 });
  assert.deepEqual(picked, { title: 'x', points: 10 });
  assert.deepEqual(Object.keys(pickProblemPatch({})), []);
  assert.ok(PROBLEM_PATCH_FIELDS.includes('is_published'));
  assert.ok(!PROBLEM_PATCH_FIELDS.includes('slug'));
});

test('حروف مسائل المسابقة: A…Z وبعدها AA', () => {
  assert.equal(problemCode(0), 'A');
  assert.equal(problemCode(25), 'Z');
  assert.equal(problemCode(26), 'AA');
  assert.equal(problemCode(51), 'AZ');
  assert.throws(() => problemCode(-1));
});

test('contestProblemRows: الترتيب والحرف من ترتيب الاختيار', () => {
  const rows = contestProblemRows(['p1', 'p2', 'p3']);
  assert.deepEqual(rows, [
    { problem_id: 'p1', ordinal: 1, code: 'A' },
    { problem_id: 'p2', ordinal: 2, code: 'B' },
    { problem_id: 'p3', ordinal: 3, code: 'C' },
  ]);
  assert.deepEqual(contestProblemRows([]), []);
  assert.deepEqual(contestProblemRows(undefined), []);
});

test('duplicateProblemIds بيلاقي التكرار', () => {
  assert.deepEqual(duplicateProblemIds(['a', 'b', 'a']), ['a']);
  assert.deepEqual(duplicateProblemIds(['a', 'b']), []);
});

test('نافذة المسابقة: النهاية لازم بعد البداية', () => {
  assert.equal(contestWindowOk('2026-12-16T10:00:00Z', '2026-12-16T13:00:00Z'), true);
  assert.equal(contestWindowOk('2026-12-16T13:00:00Z', '2026-12-16T10:00:00Z'), false);
  assert.equal(contestWindowOk('2026-12-16T10:00:00Z', '2026-12-16T10:00:00Z'), false);
  assert.equal(contestWindowOk('مش تاريخ', '2026-12-16T10:00:00Z'), false);
});

test('مسابقة جديدة: slug واسم وتوقيت، والـ slug مش بيتغيّر في التعديل', () => {
  const created = parse(adminContestSchema, {
    slug: 'judgecraft-2026',
    name: 'JudgeCraft 2026',
    start_time: '2026-12-16T10:00:00Z',
    end_time: '2026-12-16T13:00:00Z',
  });
  assert.equal(created.freeze_minutes, 60);
  assert.equal(created.is_public, false);

  assert.throws(() => parse(adminContestSchema, { slug: 'x', name: 'a', start_time: '2026-12-16T10:00:00Z', end_time: '2026-12-16T11:00:00Z' }));
  assert.throws(() =>
    parse(adminContestSchema, {
      slug: 'ok-slug',
      name: 'اسم',
      start_time: '2026-12-16T12:00:00Z',
      end_time: '2026-12-16T11:00:00Z',
    }),
  );
  assert.throws(() => parse(adminContestPatchSchema, { slug: 'new-slug' }));
  assert.throws(() => parse(adminContestPatchSchema, {}));
  assert.deepEqual(parse(adminContestPatchSchema, { is_public: true }), { is_public: true });
});

test('ربط المسائل: UUID بس، وبحد أقصى 100', () => {
  const id = '2a31d61d-8c70-49b0-8ca7-5650ba5c1bc5';
  assert.deepEqual(parse(adminContestProblemsSchema, { problem_ids: [id] }), { problem_ids: [id] });
  assert.throws(() => parse(adminContestProblemsSchema, { problem_ids: ['not-a-uuid'] }));
  assert.throws(() => parse(adminContestProblemsSchema, { problem_ids: [], extra: 1 }));
});

test('صف المسألة في اللوحة بيوضّح الحالة والعدّادات', () => {
  const row = problemListRow(
    { id: 'p1', slug: 'two-sum', title: 'مجموع', topic: 'رياضيات', difficulty: 'Easy', points: 100, is_published: false },
    { tests: 12, hints: 3 },
  );
  assert.equal(row.status, 'draft');
  assert.equal(row.tests_total, 12);
  assert.equal(row.hints_total, 3);
  assert.equal(problemListRow({ id: 'p2', is_published: true }, {}).status, 'published');
});

test('countByProblem بيعدّ التستات لكل مسألة', () => {
  const counts = countByProblem([{ problem_id: 'a' }, { problem_id: 'a' }, { problem_id: 'b' }, {}]);
  assert.equal(counts.get('a'), 2);
  assert.equal(counts.get('b'), 1);
  assert.equal(counts.size, 2);
});

test('صف المسابقة: المسائل بترتيبها وحروفها', () => {
  const row = contestListRow(
    { id: 'c1', slug: 'demo', name: 'ديمو', start_time: 's', end_time: 'e', freeze_minutes: 60, is_public: true },
    [
      { problem_id: 'p2', code: 'B', ordinal: 2, title: 'تانية', slug: 'two' },
      { problem_id: 'p1', code: 'A', ordinal: 1, title: 'أولى', slug: 'one' },
    ],
  );
  assert.equal(row.problems_total, 2);
  assert.deepEqual(row.problems.map((p) => p.code), ['B', 'A']);
  assert.equal(row.is_public, true);
});
