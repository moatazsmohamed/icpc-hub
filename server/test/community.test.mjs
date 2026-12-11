/**
 * اختبارات قواعد وحدة المجتمع.
 *
 * اللي بيتحرس عليه: مين يقدر يعلن، مين يقدر يعدّل ويحذف، إن المسألة المقفولة
 * بتقفل النقاش كمان (مش التسليم بس)، وإن المنشور المحذوف ما بيسرّبش نصه.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { canAnnounce, canManagePost, postKindFor, sealedForUser, publicPost, recentQuestions, threadFrom } from '../src/lib/community.js';
import { postSchema, announcementSchema, postPatchSchema } from '../src/lib/validate.js';

const PROB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARENT = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const student = { id: 'u1', role: 'student' };
const coach = { id: 'u2', role: 'coach' };
const admin = { id: 'u3', role: 'admin' };

test('canAnnounce: المدرب والأدمن بس', () => {
  assert.equal(canAnnounce(student), false);
  assert.equal(canAnnounce(coach), true);
  assert.equal(canAnnounce(admin), true);
  assert.equal(canAnnounce(null), false);
});

test('canManagePost: صاحب المنشور أو الأدمن', () => {
  const post = { id: 'p1', author_id: 'u1' };
  assert.equal(canManagePost({ user: student, post }), true);
  assert.equal(canManagePost({ user: { id: 'u9', role: 'student' }, post }), false);
  assert.equal(canManagePost({ user: admin, post }), true);
  assert.equal(canManagePost({ user: student, post: null }), false);
});

test('postKindFor: رد لو له أب، وإلا سؤال', () => {
  assert.equal(postKindFor({ parentId: 'p1' }), 'reply');
  assert.equal(postKindFor({}), 'question');
});

test('sealedForUser: المسألة المقفولة بتمنع الطالب وبتفتح للأدمن', () => {
  const sealedIds = new Set(['prob-1']);
  assert.equal(sealedForUser({ problemId: 'prob-1', sealedIds, user: student }), true);
  assert.equal(sealedForUser({ problemId: 'prob-1', sealedIds, user: admin }), false);
  assert.equal(sealedForUser({ problemId: 'prob-2', sealedIds, user: student }), false);
  assert.equal(sealedForUser({ problemId: null, sealedIds, user: student }), false);
});

test('publicPost: المنشور المحذوف ما بيسرّبش نصه ولا كاتبه', () => {
  const live = publicPost({
    id: 'p1',
    kind: 'question',
    problem_id: 'prob-1',
    body: 'إزاي أحل دي؟',
    created_at: '2026-12-08T00:00:00Z',
    author: { id: 'u1', name: 'مصطفى', handle: 'mostafa', role: 'student', email: 'x@y.z' },
  });
  assert.equal(live.body, 'إزاي أحل دي؟');
  assert.equal(live.author.email, undefined, 'الإيميل ما يتسرّبش للواجهة');

  const deleted = publicPost({
    id: 'p2',
    kind: 'question',
    problem_id: 'prob-1',
    body: 'نص اتشال',
    is_deleted: true,
    created_at: '2026-12-08T00:00:00Z',
    author: { id: 'u1', name: 'مستخدم' },
  });
  assert.equal(deleted.body, '');
  assert.equal(deleted.author, null);
  assert.equal(deleted.is_deleted, true);
});

test('threadFrom: الردود بتتجمع تحت أسئلتها', () => {
  const rows = [
    { id: 'q1', kind: 'question', problem_id: 'prob-1', body: 'س1', created_at: '2026-12-08T00:00:00Z' },
    { id: 'q2', kind: 'question', problem_id: 'prob-1', body: 'س2', created_at: '2026-12-08T00:01:00Z' },
    { id: 'r1', kind: 'reply', parent_id: 'q1', problem_id: 'prob-1', body: 'رد 1', created_at: '2026-12-08T00:02:00Z' },
    { id: 'r2', kind: 'reply', parent_id: 'q1', problem_id: 'prob-1', body: 'رد 2', created_at: '2026-12-08T00:03:00Z' },
  ];
  const threads = threadFrom(rows);
  assert.equal(threads.length, 2);
  assert.equal(threads[0].id, 'q1');
  assert.deepEqual(threads[0].replies.map((r) => r.id), ['r1', 'r2']);
  assert.deepEqual(threads[1].replies, []);
});

test('postSchema: سؤال لازم يكون له مسألة، والرد بياخد parent_id', () => {
  assert.equal(postSchema.safeParse({ problem_id: PROB, body: 'سؤال' }).success, true);
  assert.equal(postSchema.safeParse({ body: 'سؤال' }).success, false);
  assert.equal(postSchema.safeParse({ problem_id: PROB, body: '' }).success, false);
  assert.equal(
    postSchema.safeParse({ problem_id: PROB, parent_id: PARENT, body: 'رد' }).success,
    true,
  );
});

test('announcementSchema: العنوان مطلوب ومحدود', () => {
  assert.equal(announcementSchema.safeParse({ title: 'إعلان', body: 'نص الإعلان' }).success, true);
  assert.equal(announcementSchema.safeParse({ body: 'نص الإعلان' }).success, false);
  assert.equal(announcementSchema.safeParse({ title: 'ا', body: 'نص' }).success, false);
  assert.equal(announcementSchema.safeParse({ title: 'عنوان', body: 'x'.repeat(4001) }).success, false);
});

test('postPatchSchema: تعديل النص بس من غير حقول زيادة', () => {
  assert.equal(postPatchSchema.safeParse({ body: 'نص معدّل' }).success, true);
  assert.equal(postPatchSchema.safeParse({ body: 'نص', author_id: 'u2' }).success, false);
});

test('recentQuestions: بيرجّع الأسئلة الظاهرة بس ومعاها المسألة', () => {
  const rows = [
    { id: 'q1', kind: 'question', problem_id: 'p1', body: 'سؤال ١', created_at: '2026-12-11T10:00:00Z', author: { id: 'u1', name: 'سارة', handle: 'sara', role: 'student', email: 'x@y.z' } },
    { id: 'r1', kind: 'reply', parent_id: 'q1', problem_id: 'p1', body: 'رد', created_at: '2026-12-11T10:05:00Z' },
    { id: 'q2', kind: 'question', problem_id: 'p2', body: 'محذوف', is_deleted: true, created_at: '2026-12-11T09:00:00Z' },
    { id: 'q3', kind: 'question', problem_id: 'p3', body: 'في مسابقة مقفولة', created_at: '2026-12-11T08:00:00Z' },
    { id: 'q4', kind: 'announcement', body: 'إعلان', created_at: '2026-12-11T07:00:00Z' },
  ];
  const problems = [
    { id: 'p1', slug: 'electricity-bill', title: 'فاتورة الكهرباء' },
    { id: 'p3', slug: 'sealed-one', title: 'مسألة مقفولة' },
  ];

  const items = recentQuestions({ rows, problems, sealedIds: new Set(['p3']), user: student });
  assert.deepEqual(items.map((i) => i.id), ['q1']);
  assert.equal(items[0].problem.slug, 'electricity-bill');
  assert.equal(items[0].author.email, undefined, 'الإيميل ما يتسرّبش');
  assert.equal(items[0].body, 'سؤال ١');

  const forAdmin = recentQuestions({ rows, problems, sealedIds: new Set(['p3']), user: admin });
  assert.deepEqual(forAdmin.map((i) => i.id), ['q1', 'q3'], 'الأدمن بيشوف المقفول');
});

test('recentQuestions: مسألة اتشالت من البنك مابتوقعش الفيد', () => {
  const rows = [{ id: 'q9', kind: 'question', problem_id: 'gone', body: 'سؤال', created_at: '2026-12-11T10:00:00Z' }];
  const items = recentQuestions({ rows, problems: [], sealedIds: new Set(), user: student });
  assert.equal(items.length, 1);
  assert.equal(items[0].problem, null);
});
