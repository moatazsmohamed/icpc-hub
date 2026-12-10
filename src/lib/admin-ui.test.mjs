import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ADMIN_NAV_LINKS, NAV_LINKS, navLinksFor } from './nav.js';
import { landingPathFor, isAdmin, roleLabel } from './roles.js';
import { problemCode } from './problemCode.js';
import {
  contestFormBody,
  contestFormError,
  contestRowsFromApi,
  contestSavePlan,
  contestSelectionPreview,
  fromDateTimeLocal,
  linkedProblemIds,
  problemPatchBody,
  problemRowsFromApi,
  sortProblemsForAdmin,
  toDateTimeLocal,
  toggleSelection,
} from './adminAdapters.js';

/**
 * اختبارات لوحة الإدارة في الواجهة — الجزء اللي مايتشافش بالعين:
 * مين بيشوف رابط اللوحة، والمسار بعد الدخول، وتحويلات الفورم للـ API.
 */
const appSource = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const routePaths = [...appSource.matchAll(/path="([^"]+)"/g)].map((m) => m[1]);

test('رابط لوحة الإدارة مسار حقيقي في الراوتر', () => {
  assert.ok(routePaths.includes('/admin'), 'الراوتر مفيهوش /admin');
  for (const { to } of ADMIN_NAV_LINKS) assert.ok(routePaths.includes(to), `${to} مش في الراوتر`);
});

test('روابط الأدمن بتظهر للأدمن بس', () => {
  const adminLinks = navLinksFor('admin').map((l) => l.to);
  assert.ok(adminLinks.includes('/admin'));
  assert.equal(adminLinks.length, NAV_LINKS.length + ADMIN_NAV_LINKS.length);
  for (const role of ['student', 'coach', undefined, null]) {
    assert.ok(!navLinksFor(role).some((l) => l.to === '/admin'), `الدور ${role} مالوش يشوف /admin`);
  }
});

test('تسمية الدور والمسار بعد الدخول', () => {
  assert.equal(roleLabel('admin'), 'أدمن');
  assert.equal(roleLabel('coach'), 'مدرب');
  assert.equal(roleLabel('student'), 'طالب');
  assert.equal(roleLabel('حاجة-تانية'), 'طالب', 'أي دور غير معروف يتعامل كطالب');
  assert.equal(isAdmin('admin'), true);
  assert.equal(isAdmin('coach'), false);
  assert.equal(landingPathFor('admin'), '/admin');
  assert.equal(landingPathFor('coach'), '/coach');
  assert.equal(landingPathFor('student'), '/profile');
});

test('حروف المسائل في المعاينة زي السيرفر', () => {
  assert.deepEqual(
    contestSelectionPreview(['p1', 'p2', 'p3']).map((p) => p.code),
    ['A', 'B', 'C'],
  );
  assert.equal(problemCode(26), 'AA');
  assert.deepEqual(contestSelectionPreview([]), []);
});

test('toggleSelection بيضيف ويشيل مع الحفاظ على الترتيب', () => {
  assert.deepEqual(toggleSelection([], 'a'), ['a']);
  assert.deepEqual(toggleSelection(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggleSelection(['a', 'b'], 'a'), ['b']);
});

test('problemPatchBody: حقول معروفة بس وأرقام مضبوطة', () => {
  const body = problemPatchBody({
    title: 'عنوان',
    topic: 'رياضيات',
    difficulty: 'Hard',
    points: '250',
    time_limit_ms: '1500',
    memory_limit_mb: '256',
    statement_ar: 'نص المسألة',
    is_published: true,
    slug: 'hack',
    created_by: 'x',
  });
  assert.deepEqual(body, {
    title: 'عنوان',
    topic: 'رياضيات',
    statement_ar: 'نص المسألة',
    difficulty: 'Hard',
    points: 250,
    time_limit_ms: 1500,
    memory_limit_mb: 256,
    is_published: true,
  });

  // قيم برّه الحدود أو مش أرقام بتتشال بدل ما تتبعت غلط
  const safe = problemPatchBody({ points: '999999', time_limit_ms: 'abc', memory_limit_mb: '4' });
  assert.deepEqual(safe, {});
});

test('problemPatchBody مابيبعتش is_published لو مش boolean', () => {
  assert.deepEqual(problemPatchBody({ is_published: 'true' }), {});
  assert.deepEqual(problemPatchBody({ is_published: false }), { is_published: false });
});

test('صفوف المسائل: مسودات الأول + العدّادات', () => {
  const parsed = problemRowsFromApi({
    items: [
      { id: '1', slug: 'a', title: 'ب', topic: 't', difficulty: 'Easy', points: 100, is_published: true, tests_total: 5, hints_total: 1 },
      { id: '2', slug: 'b', title: 'أ', topic: 't', difficulty: 'Hard', points: 200, is_published: false, tests_total: 7, hints_total: 2 },
    ],
    totals: { problems: 2, published: 1, drafts: 1, tests: 12 },
  });
  assert.equal(parsed.items[1].published, false);
  assert.equal(parsed.items[1].tests, 7);
  assert.deepEqual(sortProblemsForAdmin(parsed.items).map((p) => p.id), ['2', '1']);
  assert.equal(parsed.totals.drafts, 1);
});

test('تحويل التاريخ للفورم وبرجوع', () => {
  const iso = '2026-12-16T07:00:00.000Z';
  const local = toDateTimeLocal(iso);
  assert.match(local, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  assert.equal(fromDateTimeLocal(local), iso);
  assert.equal(toDateTimeLocal('مش تاريخ'), '');
  assert.equal(fromDateTimeLocal(''), null);
});

test('contestFormBody: الإنشاء بيبعت slug والتعديل لأ', () => {
  const form = {
    slug: 'judgecraft-2026',
    name: 'JudgeCraft 2026',
    start_time: '2026-12-16T10:00',
    end_time: '2026-12-16T13:00',
    freeze_minutes: '45',
    is_public: true,
  };
  const created = contestFormBody(form, { mode: 'create' });
  assert.equal(created.slug, 'judgecraft-2026');
  assert.equal(created.freeze_minutes, 45);
  assert.equal(created.is_public, true);
  assert.equal(created.start_time, fromDateTimeLocal('2026-12-16T10:00'));

  const patched = contestFormBody(form, { mode: 'edit' });
  assert.equal('slug' in patched, false, 'الـ slug مش بيتغير في التعديل');
});

test('contestFormError بيمسك الفورم الناقص قبل أي نداء', () => {
  assert.equal(contestFormError({ name: '', start_time: '2026-12-16T10:00', end_time: '2026-12-16T13:00' }), 'اكتب اسم المسابقة');
  assert.equal(contestFormError({ name: 'x', start_time: '', end_time: '' }), 'حدد وقت البداية والنهاية');
  assert.equal(
    contestFormError({ name: 'x', start_time: '2026-12-16T13:00', end_time: '2026-12-16T10:00' }),
    'وقت النهاية لازم يكون بعد البداية',
  );
  assert.equal(contestFormError({ name: 'x', start_time: '2026-12-16T10:00', end_time: '2026-12-16T13:00' }), null);
});

test('صفوف المسابقات: المسائل مرتبة بالـ ordinal', () => {
  const [contest] = contestRowsFromApi({
    items: [
      {
        id: 'c1',
        slug: 'demo',
        name: 'ديمو',
        start_time: '2026-12-16T10:00:00Z',
        end_time: '2026-12-16T13:00:00Z',
        freeze_minutes: 60,
        is_public: false,
        problems: [
          { problem_id: 'p2', code: 'B', ordinal: 2, title: 'تانية' },
          { problem_id: 'p1', code: 'A', ordinal: 1, title: 'أولى' },
        ],
      },
    ],
  });
  assert.deepEqual(contest.problems.map((p) => p.code), ['A', 'B']);
  assert.equal(contest.isPublic, false);
  assert.equal(contestRowsFromApi({}).length, 0);
});

test('linkedProblemIds بتحمع ids المسائل المربوطة بأي مسابقة', () => {
  const contests = [
    { id: 'c1', problems: [{ problem_id: 'p1' }, { problem_id: 'p2' }] },
    { id: 'c2', problems: [{ problem_id: 'p2' }, { problem_id: 'p3' }] },
  ];
  const ids = linkedProblemIds(contests);
  assert.equal(ids.size, 3);
  assert.ok(ids.has('p1') && ids.has('p2') && ids.has('p3'));
  assert.equal(ids.has('p4'), false);
});

test('linkedProblemIds بتتعامل مع قايمة فاضية أو مسابقة من غير مسائل', () => {
  assert.equal(linkedProblemIds([]).size, 0);
  assert.equal(linkedProblemIds(null).size, 0);
  assert.equal(linkedProblemIds([{ id: 'c1' }, { id: 'c2', problems: [{}] }]).size, 0);
});

test('حفظ مسابقة جديدة بيربط المسائل المختارة كمان', () => {
  const plan = contestSavePlan({
    mode: 'create',
    form: {
      slug: 'round-1',
      name: 'الجولة الأولى',
      start_time: '2026-12-16T10:00',
      end_time: '2026-12-16T13:00',
      freeze_minutes: 30,
      is_public: true,
    },
    selected: ['p1', 'p2'],
  });
  assert.equal(plan.mode, 'create');
  assert.equal(plan.payload.slug, 'round-1');
  // أهم حاجة: المسائل المختارة مابتضيعش عند الإنشاء
  assert.deepEqual(plan.problemIds, ['p1', 'p2']);
});

test('حفظ تعديل مسابقة بيبعت المسائل من غير الـ slug', () => {
  const plan = contestSavePlan({
    mode: 'edit',
    id: 'c1',
    form: {
      slug: 'round-1',
      name: 'الجولة الأولى',
      start_time: '2026-12-16T10:00',
      end_time: '2026-12-16T13:00',
      freeze_minutes: 30,
      is_public: false,
    },
    selected: ['p3'],
  });
  assert.equal(plan.mode, 'edit');
  assert.equal(plan.id, 'c1');
  assert.equal('slug' in plan.patch, false);
  assert.deepEqual(plan.problemIds, ['p3']);
});

test('مسابقة من غير اختيار مسائل بتتبعت بقائمة فاضية (مش undefined)', () => {
  const plan = contestSavePlan({ mode: 'create', form: { name: 'x' } });
  assert.deepEqual(plan.problemIds, []);
});
