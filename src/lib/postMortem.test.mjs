import test from 'node:test';
import assert from 'node:assert/strict';

import { focusTopics, postMortem, sessionFromContest } from './postMortem.js';

const contest = {
  slug: 'judgecraft-2026',
  start_time: '2026-12-16T16:00:00Z',
  end_time: '2026-12-16T21:00:00Z',
  problems: [
    { code: 'A', id: 'p1', slug: 'p1', title: 'أ', difficulty: 'Easy', topic: 'Math' },
    { code: 'B', id: 'p2', slug: 'p2', title: 'ب', difficulty: 'Medium', topic: 'DP' },
    { code: 'C', id: 'p3', slug: 'p3', title: 'ج', difficulty: 'Hard', topic: 'Graphs' },
  ],
};

test('sessionFromContest بيحوّل المسابقة لجلسة بنفس شكل المحاكاة', () => {
  const session = sessionFromContest(contest);
  assert.equal(session.problems.length, 3);
  assert.equal(session.durationMinutes, 300);
  assert.equal(session.startedAt, Date.parse('2026-12-16T16:00:00Z'));
  assert.equal(session.problems[1].code, 'B');
  assert.equal(session.mode, 'contest');
});

test('sessionFromContest بيرجع null لمسابقة ناقصة أو بتوقيت بايظ', () => {
  assert.equal(sessionFromContest(null), null);
  assert.equal(sessionFromContest({ ...contest, problems: [] }), null);
  assert.equal(sessionFromContest({ ...contest, end_time: 'bad' }), null);
  assert.equal(sessionFromContest({ ...contest, end_time: contest.start_time }), null);
});

test('التحليل بيحسب الحل والعقوبة والمسائل اللي ماتلمستش', () => {
  const session = sessionFromContest(contest);
  const submissions = [
    { problem_id: 'p1', verdict: 'accepted', created_at: '2026-12-16T16:25:00Z' },
    { problem_id: 'p2', verdict: 'wrong_answer', created_at: '2026-12-16T17:10:00Z' },
  ];
  const result = postMortem({ session, submissions });
  assert.equal(result.score.solved, 1);
  assert.equal(result.score.total, 3);
  assert.equal(result.percent, 33);
  assert.equal(result.score.penalty, 25);
  assert.deepEqual(result.untriedRows.map((r) => r.code), ['C']);
  assert.deepEqual(result.attemptedRows.map((r) => r.code), ['B']);
  const keys = result.signals.map((s) => s.key);
  assert.ok(keys.includes('untried') && keys.includes('attempted'));
});

test('focusTopics بيرتّب المواضيع اللي فيها نقص من الأضعف', () => {
  const focus = focusTopics({
    byTopic: [
      { key: 'Math', total: 2, solved: 2 },
      { key: 'DP', total: 2, solved: 1 },
      { key: 'Graphs', total: 4, solved: 0 },
    ],
  });
  assert.deepEqual(focus.map((row) => row.key), ['Graphs', 'DP']);
  assert.equal(focus[0].ratio, 0);
});

test('postMortem بيستحمل جولة من غير تسليمات', () => {
  const result = postMortem({ session: sessionFromContest(contest), submissions: [] });
  assert.equal(result.score.solved, 0);
  assert.equal(result.percent, 0);
  assert.equal(result.untriedRows.length, 3);
  assert.ok(result.signals.some((s) => s.key === 'untried'));
});
