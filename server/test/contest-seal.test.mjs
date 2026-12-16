/**
 * اختبارات قفل مسائل المسابقة قبل البداية.
 *
 * المطلوب إثباته:
 *   • مسابقة لسه مابدأتش = مسائلها مقفولة لأي حد غير الأدمن.
 *   • بعد start_time بتفتح، وبعد end_time بتفضل مفتوحة.
 *   • الأدمن بيشوف كل حاجة في أي وقت.
 *   • المسألة اللي مش في مسابقة مقفولة بتفضل مفتوحة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SEALED_MESSAGE, isContestSealed, problemSealDecision, sealedFilterValue, sealedProblemIds, sealedForViewer, dropSealedNodes, runningContestProblemIds } from '../src/lib/contestSeal.js';

const now = Date.parse('2026-12-10T12:00:00.000Z');
const futureContest = { id: 'c-future', start_time: '2026-12-10T18:00:00.000Z' };
const runningContest = { id: 'c-running', start_time: '2026-12-10T10:00:00.000Z' };
const finishedContest = { id: 'c-done', start_time: '2026-12-09T10:00:00.000Z' };

test('مسابقة في المستقبل = مقفولة', () => {
  assert.equal(isContestSealed(futureContest, now), true);
});

test('مسابقة شغالة أو خلصت = مفتوحة', () => {
  assert.equal(isContestSealed(runningContest, now), false);
  assert.equal(isContestSealed(finishedContest, now), false);
});

test('مسابقة من غير start_time مش بتتقفل', () => {
  assert.equal(isContestSealed({ id: 'x' }, now), false);
  assert.equal(isContestSealed(null, now), false);
});

test('المسائل المربوطة بمسابقة لسه مابدأتش بس هي اللي بتتقفل', () => {
  const ids = sealedProblemIds({
    contests: [futureContest, runningContest],
    contestProblems: [
      { contest_id: 'c-future', problem_id: 'p-sealed' },
      { contest_id: 'c-running', problem_id: 'p-open' },
      { contest_id: 'c-future', problem_id: 'p-sealed-2' },
    ],
    now,
  });
  assert.deepEqual([...ids].sort(), ['p-sealed', 'p-sealed-2']);
});

test('الأدمن بيشوف المسألة المقفولة، الطالب لأ', () => {
  const sealedIds = new Set(['p-sealed']);
  assert.equal(problemSealDecision({ problemId: 'p-sealed', sealedIds, isAdminUser: true }).sealed, false);
  assert.equal(problemSealDecision({ problemId: 'p-sealed', sealedIds }).sealed, true);
  assert.equal(problemSealDecision({ problemId: 'p-open', sealedIds }).sealed, false);
});

test('رسالة الرفض عربية وواضحة ومش 404', () => {
  assert.match(SEALED_MESSAGE, /مقفولة/);
  assert.match(SEALED_MESSAGE, /المسابقة/);
});

test('فلتر الاستثناء: مفيش مسائل مقفولة = مفيش فلتر', () => {
  assert.equal(sealedFilterValue(new Set()), null);
  assert.equal(sealedFilterValue(null), null);
});

test('فلتر الاستثناء: بيطلع صيغة PostgREST بصيغة (id1,id2)', () => {
  assert.equal(sealedFilterValue(new Set(['a', 'b'])), '(a,b)');
  assert.equal(sealedFilterValue(['a']), '(a)');
});

test('sealedForViewer: قايمة مسائل الجولة مقفولة قبل البداية إلا للأدمن وصاحب المسابقة', () => {
  const contest = { id: 'c1', start_time: '2026-12-10T18:00:00.000Z', created_by: 'coach-1' };
  const student = { id: 's1' };
  const coach = { id: 'coach-1' };
  // قاعد دلوقتي: مقفولة للطالب
  assert.equal(sealedForViewer({ contest, user: student, now }), true);
  // صاحب المسابقة (المدرب اللي بيبني الجولة) بيشوفها
  assert.equal(sealedForViewer({ contest, user: coach, now }), false);
  // الأدمن بيشوف كل حاجة
  assert.equal(sealedForViewer({ contest, user: student, isAdminUser: true, now }), false);
  // بعد البداية مفتوحة للكل
  assert.equal(sealedForViewer({ contest, user: student, now: Date.parse('2026-12-10T19:00:00.000Z') }), false);
  // زائر من غير user
  assert.equal(sealedForViewer({ contest, user: null, now }), true);
});

test('dropSealedNodes: بتشيل عُقد المسائل المقفولة من نتايج الجراف/خطة التعلّم', () => {
  const nodes = [
    { id: 'p1', slug: 'open-problem' },
    { id: 'p2', slug: 'primes-in-range' },
  ];
  const sealed = new Set(['p2']);
  assert.deepEqual(dropSealedNodes(nodes, sealed).map((n) => n.id), ['p1']);
  // من غير قفل: القايمة زي ما هي
  assert.equal(dropSealedNodes(nodes, new Set()).length, 2);
  // مدخلات غريبة ما تكسرش
  assert.deepEqual(dropSealedNodes(null, sealed), []);
  assert.deepEqual(dropSealedNodes([{ slug: 'x' }], sealed), [{ slug: 'x' }]);
});

test('runningContestProblemIds: مسائل المسابقة الشغالة بس، لا اللي خلصت ولا اللي لسه', () => {
  const t = Date.parse('2026-12-16T18:00:00.000Z');
  const contests = [
    { id: 'c-future', start_time: '2026-12-16T20:00:00.000Z', end_time: '2026-12-16T23:00:00.000Z' },
    { id: 'c-running', start_time: '2026-12-16T16:00:00.000Z', end_time: '2026-12-20T22:00:00.000Z' },
    { id: 'c-done', start_time: '2026-12-15T10:00:00.000Z', end_time: '2026-12-15T13:00:00.000Z' },
  ];
  const links = [
    { contest_id: 'c-future', problem_id: 'p-future' },
    { contest_id: 'c-running', problem_id: 'p-running' },
    { contest_id: 'c-done', problem_id: 'p-done' },
  ];
  assert.deepEqual([...runningContestProblemIds({ contests, contestProblems: links, now: t })], ['p-running']);
  assert.equal(runningContestProblemIds({ contests, contestProblems: links, now: Date.parse('2026-12-21T00:00:00.000Z') }).size, 0);
});
