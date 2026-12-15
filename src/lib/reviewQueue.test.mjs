import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAY_MS,
  REVIEW_INTERVALS_DAYS,
  REVIEW_KEY,
  buildReviewQueue,
  clearReviewSnooze,
  dueLabel,
  mergeAttempts,
  normalizeAttempt,
  pendingReview,
  readReviewStore,
  recordAttempt,
  relatedProblems,
  snoozeReview,
} from './reviewQueue.js';

const NOW = Date.parse('2026-12-15T12:00:00+02:00');
const DAY = DAY_MS;

const bank = [
  { id: 1, slug: 'sum', title: 'مجموع', topic: 'Math', difficulty: 'Easy' },
  { id: 2, slug: 'primes', title: 'أعداد أولية', topic: 'Math', difficulty: 'Medium' },
  { id: 3, slug: 'knap', title: 'حقيبة', topic: 'DP', difficulty: 'Hard' },
  { id: 4, slug: 'lis', title: 'أطول تتابع', topic: 'DP', difficulty: 'Medium' },
];

const sub = (id, problemId, verdict, daysAgo) => ({
  id,
  problem_id: problemId,
  verdict,
  created_at: new Date(NOW - daysAgo * DAY).toISOString(),
});

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map),
  };
}

test('غلطة واحدة بترجع المسألة بعد يوم، والمراجعة اللي بعدها بعد أسبوع وبعدها شهر', () => {
  const first = buildReviewQueue({
    submissions: [sub('s1', 1, 'wrong_answer', 0.5)],
    problems: bank,
    now: NOW,
  });
  assert.equal(first.items.length, 1);
  assert.equal(first.items[0].intervalDays, REVIEW_INTERVALS_DAYS[0]);
  assert.equal(first.items[0].status, 'upcoming');
  assert.equal(first.items[0].dueAt, NOW - 0.5 * DAY + DAY);

  const second = buildReviewQueue({
    submissions: [sub('s1', 1, 'wrong_answer', 3), sub('s2', 1, 'time_limit', 0.2)],
    problems: bank,
    now: NOW,
  });
  assert.equal(second.items[0].wrongAttempts, 2);
  assert.equal(second.items[0].intervalDays, REVIEW_INTERVALS_DAYS[1]);

  const third = buildReviewQueue({
    submissions: [
      sub('s1', 1, 'wrong_answer', 30),
      sub('s2', 1, 'runtime_error', 20),
      sub('s3', 1, 'memory_limit', 0.2),
    ],
    problems: bank,
    now: NOW,
  });
  assert.equal(third.items[0].intervalDays, REVIEW_INTERVALS_DAYS[2]);

  // أكتر من ثلاث غلطات بيفضل على آخر درجة (شهر)
  const fourth = buildReviewQueue({
    submissions: [
      sub('s1', 1, 'wrong_answer', 40),
      sub('s2', 1, 'wrong_answer', 30),
      sub('s3', 1, 'wrong_answer', 20),
      sub('s4', 1, 'wrong_answer', 0.2),
    ],
    problems: bank,
    now: NOW,
  });
  assert.equal(fourth.items[0].intervalDays, REVIEW_INTERVALS_DAYS[2]);
  assert.equal(fourth.items[0].stage, REVIEW_INTERVALS_DAYS.length - 1);
});

test('المسألة اللي اتحلت صح بتخرج من المراجعة', () => {
  const queue = buildReviewQueue({
    submissions: [sub('s1', 1, 'wrong_answer', 5), sub('s2', 1, 'accepted', 4)],
    problems: bank,
    now: NOW,
  });
  assert.deepEqual(queue.items, []);
  assert.equal(queue.counts.due, 0);
});

test('الغلطات اللي بعد الحل الصحيح بترجّع المسألة تاني', () => {
  const queue = buildReviewQueue({
    submissions: [
      sub('s1', 1, 'wrong_answer', 9),
      sub('s2', 1, 'accepted', 8),
      sub('s3', 1, 'wrong_answer', 0.1),
    ],
    problems: bank,
    now: NOW,
  });
  assert.equal(queue.items.length, 1);
  assert.equal(queue.items[0].wrongAttempts, 1);
  assert.equal(queue.items[0].status, 'upcoming');
});

test('خطأ الترجمة ومشاكل المنصة مش بتدخل المراجعة', () => {
  const queue = buildReviewQueue({
    submissions: [
      sub('s1', 1, 'compilation_error', 1),
      sub('s2', 2, 'internal_error', 1),
      sub('s3', 3, 'pending', 1),
    ],
    problems: bank,
    now: NOW,
  });
  assert.deepEqual(queue.items, []);
  assert.equal(normalizeAttempt(sub('x', 1, 'compilation_error', 1)), null);
  assert.equal(normalizeAttempt({ problem_id: 1, verdict: 'pending', created_at: NOW }), null);
});

test('المستحق النهارده والمتأخر واللي جاي بيتفرزوا صح', () => {
  const queue = buildReviewQueue({
    submissions: [
      sub('s1', 1, 'wrong_answer', 3), // مستحقة من يومين
      sub('s2', 2, 'wrong_answer', 0.1), // بكرة
      sub('s3', 3, 'wrong_answer', 1), // مستحقة النهارده
    ],
    problems: bank,
    now: NOW,
  });
  assert.deepEqual(
    queue.due.map((item) => item.problemId),
    [1, 3],
  );
  assert.deepEqual(
    queue.upcoming.map((item) => item.problemId),
    [2],
  );
  assert.deepEqual(dueLabel(queue.due[0], NOW), { kind: 'late', days: 2 });
  assert.deepEqual(dueLabel(queue.due[1], NOW), { kind: 'today', days: 0 });
  assert.deepEqual(dueLabel(queue.upcoming[0], NOW), { kind: 'upcoming', days: 1 });
});

test('المفاهيم بتتجمع: كل مفهوم ومسائله المستحقة', () => {
  const queue = buildReviewQueue({
    submissions: [
      sub('s1', 1, 'wrong_answer', 4),
      sub('s2', 2, 'wrong_answer', 4),
      sub('s3', 3, 'wrong_answer', 4),
    ],
    problems: bank,
    now: NOW,
  });
  assert.equal(queue.byConcept.length, 2);
  assert.deepEqual(
    queue.byConcept.map((bucket) => [bucket.concept, bucket.items.length]),
    [
      ['Math', 2],
      ['DP', 1],
    ],
  );
});

test('المحاولات المحلية بتندمج مع سجل السيرفر من غير تكرار', () => {
  const merged = mergeAttempts(
    [sub('s1', 1, 'wrong_answer', 2)],
    [
      { id: 's1', problem_id: 1, verdict: 'wrong_answer', created_at: NOW - 2 * DAY },
      { id: 'local-1', problem_id: 1, verdict: 'time_limit', created_at: NOW - DAY },
    ],
  );
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((attempt) => attempt.id),
    ['s1', 'local-1'],
  );
});

test('التخزين المحلي: تسجيل الغلطة، التأجيل، والحل الصحيح بيقفل المراجعة', () => {
  const storage = memoryStorage();
  const problem = bank[0];

  const first = recordAttempt(storage, {
    submissionId: 'sub-1',
    problem,
    verdict: 'wrong_answer',
    at: NOW,
  });
  assert.equal(first.kind, 'scheduled');
  assert.equal(pendingReview(storage, 1), true);
  assert.equal(readReviewStore(storage).attempts.length, 1);

  // نفس التسليم مرتين مايتسجلش مرتين
  recordAttempt(storage, { submissionId: 'sub-1', problem, verdict: 'wrong_answer', at: NOW });
  assert.equal(readReviewStore(storage).attempts.length, 1);

  snoozeReview(storage, 1, 1, NOW);
  const snoozed = buildReviewQueue({
    submissions: [],
    problems: bank,
    attempts: readReviewStore(storage).attempts,
    snoozes: readReviewStore(storage).snoozes,
    now: NOW + 2 * DAY,
  });
  assert.equal(snoozed.items[0].status, 'due');

  const withSnooze = buildReviewQueue({
    submissions: [],
    problems: bank,
    attempts: readReviewStore(storage).attempts,
    snoozes: readReviewStore(storage).snoozes,
    now: NOW + 60_000,
  });
  assert.equal(withSnooze.items[0].status, 'snoozed');
  assert.deepEqual(dueLabel(withSnooze.items[0], NOW + 60_000), { kind: 'snoozed', days: 1 });

  clearReviewSnooze(storage, 1);
  assert.deepEqual(readReviewStore(storage).snoozes, {});

  const solved = recordAttempt(storage, { submissionId: 'sub-2', problem, verdict: 'accepted', at: NOW + DAY });
  assert.equal(solved.kind, 'closed');
  assert.equal(pendingReview(storage, 1), false);
  assert.equal(readReviewStore(storage).attempts.length, 2);
});

test('الحل الصحيح على مسألة مالهاش مراجعة مابيدّعيش إنه قفل حاجة', () => {
  const storage = memoryStorage();
  const result = recordAttempt(storage, { submissionId: 'sub-9', problem: bank[2], verdict: 'accepted', at: NOW });
  assert.equal(result.kind, 'ignored');
});

test('المراجعة بتشتغل من غير البنك: بيانات المسألة بتيجي مع المحاولة', () => {
  const storage = memoryStorage();
  recordAttempt(storage, { submissionId: 'sub-1', problem: bank[1], verdict: 'wrong_answer', at: NOW - 2 * DAY });

  const queue = buildReviewQueue({
    submissions: [],
    problems: [],
    attempts: readReviewStore(storage).attempts,
    now: NOW,
  });
  assert.equal(queue.due.length, 1);
  assert.equal(queue.due[0].title, 'أعداد أولية');
  assert.equal(queue.due[0].topic, 'Math');
  assert.equal(queue.due[0].slug, 'primes');
});

test('تخزين مقفول أو محتوى بايظ مايكسرش الصفحة', () => {
  const broken = {
    getItem: () => 'مش JSON',
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.deepEqual(readReviewStore(broken), { attempts: [], snoozes: {} });
  assert.equal(recordAttempt(broken, { problem: bank[0], verdict: 'wrong_answer', at: NOW }).kind, 'scheduled');
  assert.deepEqual(readReviewStore(null), { attempts: [], snoozes: {} });

  const junk = memoryStorage({
    [REVIEW_KEY]: JSON.stringify({ attempts: [{ problem_id: null, verdict: 'x' }, { problem_id: 1, verdict: 'wrong_answer', created_at: NOW }], snoozes: { 1: 'بكرة', 2: NOW + DAY } }),
  });
  const store = readReviewStore(junk);
  assert.equal(store.attempts.length, 1);
  assert.deepEqual(Object.keys(store.snoozes), ['2']);
});

test('العنوان الإنجليزي بيتنقل مع المراجعة لو موجود', () => {
  const queue = buildReviewQueue({
    submissions: [sub('s1', 1, 'wrong_answer', 3)],
    problems: [{ id: 1, slug: 'sum', title: 'مجموع', title_en: 'Sum', topic: 'Math', difficulty: 'Easy' }],
    now: NOW,
  });
  assert.equal(queue.items[0].title, 'مجموع');
  assert.equal(queue.items[0].titleEn, 'Sum');
});

test('مسائل نفس المفهوم بتظهر كمراجعة إضافية', () => {
  const related = relatedProblems({ topic: 'DP', problemId: 4, problems: bank, limit: 2 });
  assert.deepEqual(
    related.map((problem) => problem.slug),
    ['knap'],
  );
  assert.deepEqual(relatedProblems({ topic: 'Math', problemId: 1, problems: bank, limit: 2 }).map((p) => p.slug), ['primes']);
  assert.deepEqual(relatedProblems({ topic: null, problemId: 1, problems: bank }), []);
});
