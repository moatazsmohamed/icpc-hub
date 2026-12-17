import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PRACTICE_KEY,
  PENALTY_MINUTES,
  clearPracticeSession,
  createPracticeSession,
  formatClock,
  isPracticeFinished,
  pickPracticeProblems,
  practiceScoreState,
  problemCode,
  readPracticeSession,
  remainingSeconds,
  savePracticeSession,
  scorePractice,
} from './practice.js';

const bank = [
  { id: 1, slug: 'a', title: 'أ', difficulty: 'Easy', topic: 'Math' },
  { id: 2, slug: 'b', title: 'ب', difficulty: 'Easy', topic: 'Greedy' },
  { id: 3, slug: 'c', title: 'ج', difficulty: 'Medium', topic: 'DP' },
  { id: 4, slug: 'd', title: 'د', difficulty: 'Medium', topic: 'Graphs' },
  { id: 5, slug: 'e', title: 'هـ', difficulty: 'Hard', topic: 'DP' },
];

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map),
  };
}

test('أكواد المسائل A/B/C', () => {
  assert.equal(problemCode(0), 'A');
  assert.equal(problemCode(4), 'E');
});

test('اختيار المسائل ثابت لنفس الـseed ومحترم للمستوى', () => {
  const first = pickPracticeProblems(bank, { difficulty: 'Easy', count: 2, seed: 7 });
  const again = pickPracticeProblems(bank, { difficulty: 'Easy', count: 2, seed: 7 });
  assert.deepEqual(
    first.map((p) => p.slug),
    again.map((p) => p.slug),
  );
  assert.equal(first.length, 2);
  assert.ok(first.every((p) => p.difficulty === 'Easy'));
  assert.deepEqual(
    first.map((p) => p.code),
    ['A', 'B'],
  );
});

test('لو مستوى معين مسائله أقل من العدد، بنكمّل من باقي البنك', () => {
  const picks = pickPracticeProblems(bank, { difficulty: 'Hard', count: 3, seed: 3 });
  assert.equal(picks.length, 3);
  assert.equal(picks[0].difficulty, 'Hard');
  assert.equal(new Set(picks.map((p) => p.id)).size, 3);
});

test('اختيار موضوع معين بيقصر الاختيار على مسائله', () => {
  const picks = pickPracticeProblems(bank, { topic: 'DP', count: 2, seed: 5 });
  assert.equal(picks.length, 2);
  assert.ok(picks.every((p) => p.topic === 'DP'));
});

test('«منوّع» بياخد من أي مستوى، والبنك الفاضي بيرجّع قايمة فاضية', () => {
  const picks = pickPracticeProblems(bank, { difficulty: 'mixed', count: 4, seed: 11 });
  assert.equal(picks.length, 4);
  assert.equal(pickPracticeProblems([], { count: 4 }).length, 0);
});

test('الجولة بتحفظ وقت البداية والنهاية من المدة', () => {
  const now = 1_700_000_000_000;
  const session = createPracticeSession({ problems: bank.slice(0, 2), durationMinutes: 60, now });
  assert.equal(session.startedAt, now);
  assert.equal(session.endsAt, now + 60 * 60 * 1000);
  assert.equal(session.finishedAt, null);
  assert.deepEqual(
    session.problems.map((p) => p.code),
    ['A', 'B'],
  );
});

test('التخزين بيرجع نفس الجولة، وبيمسحها، وبيرفض جولة قديمة', () => {
  const now = 1_700_000_000_000;
  const storage = memoryStorage();
  const session = createPracticeSession({ problems: bank, durationMinutes: 60, now });
  assert.equal(savePracticeSession(storage, session), true);
  assert.deepEqual(readPracticeSession(storage, now + 1000), session);

  assert.equal(clearPracticeSession(storage), true);
  assert.equal(readPracticeSession(storage, now + 1000), null);

  savePracticeSession(storage, session);
  assert.equal(readPracticeSession(storage, now + 48 * 60 * 60 * 1000), null);
});

test('تخزين مقفول مايكسرش الصفحة', () => {
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(readPracticeSession(blocked), null);
  assert.equal(savePracticeSession(blocked, createPracticeSession({ problems: bank })), false);
  assert.equal(clearPracticeSession(blocked), false);
  assert.equal(readPracticeSession(memoryStorage({ [PRACTICE_KEY]: 'not json' })), null);
  assert.equal(readPracticeSession(memoryStorage({ [PRACTICE_KEY]: '{"id":"x"}' })), null);
});

test('العداد بيتحسب صح وبيوقف عند صفر', () => {
  const now = 1_700_000_000_000;
  const session = createPracticeSession({ problems: bank, durationMinutes: 60, now });
  assert.equal(remainingSeconds(session, now), 3600);
  assert.equal(remainingSeconds(session, now + 3599 * 1000), 1);
  assert.equal(remainingSeconds(session, now + 3600 * 1000), 0);
  assert.equal(remainingSeconds(session, now + 9999 * 1000), 0);
  assert.equal(remainingSeconds(null), 0);
});

test('صيغة الوقت: دقايق:ثواني وساعات لو فيه ساعة', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(65), '01:05');
  assert.equal(formatClock(3600), '1:00:00');
  assert.equal(formatClock(3725), '1:02:05');
  assert.equal(formatClock(-5), '00:00');
});

test('النتيجة: +20 دقيقة لكل محاولة غلط قبل الحل', () => {
  const now = 1_700_000_000_000;
  const session = createPracticeSession({ problems: bank.slice(0, 3), durationMinutes: 60, now });
  const submissions = [
    { problem_id: 1, verdict: 'wrong_answer', created_at: new Date(now + 5 * 60000).toISOString() },
    { problem_id: 1, verdict: 'accepted', created_at: new Date(now + 15 * 60000).toISOString() },
    { problem_id: 2, verdict: 'accepted', created_at: new Date(now + 30 * 60000).toISOString() },
    { problem_id: 3, verdict: 'wrong_answer', created_at: new Date(now + 40 * 60000).toISOString() },
  ];

  const score = scorePractice({ session, submissions });
  assert.equal(score.solved, 2);
  assert.equal(score.attempted, 1);
  assert.equal(score.total, 3);
  // المسألة A: 15 دقيقة + 20 جزاء = 35، والمسألة B: 30 دقيقة.
  assert.equal(score.rows[0].solveMinutes, 15);
  assert.equal(score.rows[0].penalty, 15 + PENALTY_MINUTES);
  assert.equal(score.rows[1].penalty, 30);
  assert.equal(score.penalty, 15 + PENALTY_MINUTES + 30);
  assert.equal(score.rows[2].status, 'attempted');
  assert.equal(score.rows[2].lastVerdict, 'wrong_answer');
});

test('التسليمات برّه نافذة الجولة أو على مسألة تانية مش بتتحسب', () => {
  const now = 1_700_000_000_000;
  const session = createPracticeSession({ problems: bank.slice(0, 1), durationMinutes: 30, now });
  const submissions = [
    { problem_id: 1, verdict: 'accepted', created_at: new Date(now - 60000).toISOString() },
    { problem_id: 1, verdict: 'accepted', created_at: new Date(now + 31 * 60000).toISOString() },
    { problem_id: 3, verdict: 'accepted', created_at: new Date(now + 5 * 60000).toISOString() },
    { problem_id: 1, verdict: 'accepted', created_at: 'not a date' },
  ];
  const score = scorePractice({ session, submissions });
  assert.equal(score.solved, 0);
  assert.equal(score.rows[0].status, 'untried');
  assert.equal(score.penalty, 0);
});

test('أول Accepted هو اللي بيتحسب حتى لو فيه محاولات بعده', () => {
  const now = 1_700_000_000_000;
  const session = createPracticeSession({ problems: bank.slice(0, 1), durationMinutes: 60, now });
  const submissions = [
    { problem_id: 1, verdict: 'accepted', created_at: new Date(now + 10 * 60000).toISOString() },
    { problem_id: 1, verdict: 'accepted', created_at: new Date(now + 20 * 60000).toISOString() },
  ];
  const score = scorePractice({ session, submissions });
  assert.equal(score.rows[0].attempts, 1);
  assert.equal(score.rows[0].penalty, 10);
});

test('الجولة بتخلص بالوقت أو بإنهاء الطالب', () => {
  const now = 1_700_000_000_000;
  const session = createPracticeSession({ problems: bank, durationMinutes: 60, now });
  assert.equal(isPracticeFinished(session, now), false);
  assert.equal(isPracticeFinished(session, now + 3600 * 1000), true);
  assert.equal(isPracticeFinished({ ...session, finishedAt: now + 1000 }, now + 2000), true);
  assert.equal(isPracticeFinished(null), false);
});

test('نتيجة المحاكاة ما تقولش «حليت ٠» لما طلب التسليمات يفشل', () => {
  const session = { id: 'p1', problems: [], startedAt: 1, endsAt: 2 };

  assert.deepEqual(
    practiceScoreState({ signedIn: true, session, error: new Error('boom'), data: null }),
    { state: 'failed', warn: true, retry: true },
  );

  assert.deepEqual(
    practiceScoreState({ signedIn: true, session, error: new Error('boom'), data: { items: [1] } }),
    { state: 'stale', warn: true, retry: true },
  );

  assert.deepEqual(
    practiceScoreState({ signedIn: true, session, data: { items: [] } }),
    { state: 'ok', warn: false, retry: false },
  );

  assert.deepEqual(
    practiceScoreState({ signedIn: true, session, loading: true }),
    { state: 'loading', warn: false, retry: false },
  );

  assert.deepEqual(
    practiceScoreState({ signedIn: false }),
    { state: 'idle', warn: false, retry: false },
  );
});
