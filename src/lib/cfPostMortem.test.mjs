import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PENALTY_PER_WRONG,
  analyseContest,
  nextContestPlan,
  normaliseSubmission,
  perMember,
  performanceTrend,
  verdictGroup,
} from './cfPostMortem.js';
import { bankLink, suggestedLevel, topicsForTags } from './cfTags.js';
import { parseHandles, validateContestId, validateHandle } from './codeforces.js';

const contest = {
  id: 1900,
  name: 'Codeforces Round 911 (Div. 2)',
  startTimeSeconds: 1701009300,
  durationSeconds: 7200,
  problems: [
    { index: 'A', name: 'Cover in Water', tags: ['implementation', 'strings'] },
    { index: 'B', name: 'Laura and Operations', tags: ['dp', 'math'] },
    { index: 'C', name: 'Anji and Tree', tags: ['graphs'] },
    { index: 'D', name: 'Three Activities', tags: ['brute force'] },
  ],
};

function sub({ id, handle = 'u1', index = 'A', verdict = 'OK', at = 600 }) {
  return {
    id,
    handle,
    creationTimeSeconds: contest.startTimeSeconds + at,
    relativeTimeSeconds: at,
    verdict,
    problem: { index, name: 'x' },
  };
}

test('verdictGroup بتحوّل نتائج Codeforces لمجموعات مفهومة', () => {
  assert.equal(verdictGroup('OK'), 'accepted');
  assert.equal(verdictGroup('WRONG_ANSWER'), 'wrong');
  assert.equal(verdictGroup('TIME_LIMIT_EXCEEDED'), 'tle');
  assert.equal(verdictGroup('MEMORY_LIMIT_EXCEEDED'), 'mle');
  assert.equal(verdictGroup('COMPILATION_ERROR'), 'compile');
  assert.equal(verdictGroup('RUNTIME_ERROR'), 'runtime');
  assert.equal(verdictGroup('TESTING'), 'pending');
  assert.equal(verdictGroup('SOMETHING_NEW'), 'other');
  assert.equal(verdictGroup(undefined), 'other');
});

test('normaliseSubmission بيحسب الوقت النسبي ويرمي الصفوف البايظة', () => {
  const row = normaliseSubmission(sub({ id: 1, at: 125 }), contest);
  assert.equal(row.atSec, 125);
  assert.equal(row.problemIndex, 'A');
  assert.equal(normaliseSubmission(null, contest), null);
  assert.equal(normaliseSubmission({ id: 2, problem: { index: 'A' } }, contest), null);
  // وقت أطول من الجولة بيتقصّر لآخرها
  const late = normaliseSubmission(sub({ id: 3, at: 99999 }), contest);
  assert.equal(late.atSec, contest.durationSeconds);
  // وقت نسبي سالب (مسابقة جماعية) بيرجع لوقت الإنشاء، ولو ده كمان سالب يبقى صفر
  const negative = normaliseSubmission({ ...sub({ id: 4 }), relativeTimeSeconds: -5 }, contest);
  assert.equal(negative.atSec, 600);
  const before = normaliseSubmission(
    { ...sub({ id: 5 }), creationTimeSeconds: contest.startTimeSeconds - 120, relativeTimeSeconds: -5 },
    contest,
  );
  assert.equal(before.atSec, 0);
});

test('الجزاء: دقايق الحل + ٢٠ لكل محاولة مرفوضة قبل الحل', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 1, index: 'A', verdict: 'WRONG_ANSWER', at: 300 }),
      sub({ id: 2, index: 'A', verdict: 'WRONG_ANSWER', at: 600 }),
      sub({ id: 3, index: 'A', verdict: 'OK', at: 1200 }),
      sub({ id: 4, index: 'B', verdict: 'OK', at: 600 }),
    ],
    handles: ['u1'],
  });
  const a = analysis.problems.find((p) => p.index === 'A');
  assert.equal(a.solved, true);
  assert.equal(a.wrongBeforeAc, 2);
  assert.equal(a.penaltyMin, 20 + PENALTY_PER_WRONG * 2);
  const b = analysis.problems.find((p) => p.index === 'B');
  assert.equal(b.penaltyMin, 10);
  assert.equal(analysis.penaltyTotal, 70);
  assert.equal(analysis.solvedCount, 2);
});

test('أخطاء الترجمة مش بتتحسب في الجزاء لكن بتظهر في الحساب البديل', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 1, index: 'A', verdict: 'COMPILATION_ERROR', at: 120 }),
      sub({ id: 2, index: 'A', verdict: 'OK', at: 600 }),
    ],
    handles: ['u1'],
  });
  const a = analysis.problems.find((p) => p.index === 'A');
  assert.equal(a.wrongBeforeAc, 0);
  assert.equal(a.ceBeforeAc, 1);
  assert.equal(a.penaltyMin, 10);
  assert.equal(analysis.penaltyWithCe, 10 + PENALTY_PER_WRONG);
  assert.equal(analysis.penaltyRule.compileErrorsExcluded, 1);
});

test('الخط الزمني مرتّب والمحاولات بعد الحل مش بتغيّر الجزاء', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 3, index: 'A', verdict: 'OK', at: 900 }),
      sub({ id: 1, index: 'A', verdict: 'WRONG_ANSWER', at: 300 }),
      sub({ id: 2, index: 'A', verdict: 'WRONG_ANSWER', at: 600 }),
      sub({ id: 4, index: 'A', verdict: 'WRONG_ANSWER', at: 1200 }),
    ],
    handles: ['u1'],
  });
  assert.deepEqual(analysis.timeline.map((row) => row.atSec), [300, 600, 900, 1200]);
  const a = analysis.problems.find((p) => p.index === 'A');
  assert.equal(a.penaltyMin, 15 + PENALTY_PER_WRONG * 2);
  assert.equal(a.attempts, 4);
});

test('فترات الخمول: البداية والنهاية وبين المحاولات', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 1, index: 'A', verdict: 'OK', at: 1800 }),
      sub({ id: 2, index: 'B', verdict: 'OK', at: 3600 }),
    ],
    handles: ['u1'],
  });
  const kinds = analysis.idle.map((gap) => gap.kind);
  assert.ok(kinds.includes('start'));
  assert.ok(kinds.includes('end'));
  assert.equal(analysis.idle[0].minutes, 60);
  assert.equal(analysis.idle[0].kind, 'end');
});

test('توزيع الوقت بيغطي الجولة كلها وبيسجل الحلول', () => {
  const analysis = analyseContest({
    contest,
    submissions: [sub({ id: 1, index: 'A', verdict: 'OK', at: 300 })],
    handles: ['u1'],
  });
  const total = analysis.distribution.reduce((sum, bucket) => sum + bucket.attempts, 0);
  assert.equal(total, 1);
  assert.equal(analysis.distribution.reduce((sum, bucket) => sum + bucket.solves, 0), 1);
});

test('مسألة مااتحلتش بوقت كبير بتطلع أول سبب لضياع الوقت', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 1, index: 'C', verdict: 'WRONG_ANSWER', at: 600 }),
      sub({ id: 2, index: 'C', verdict: 'TIME_LIMIT_EXCEEDED', at: 3600 }),
      sub({ id: 3, index: 'A', verdict: 'OK', at: 300 }),
    ],
    handles: ['u1'],
  });
  assert.ok(analysis.reasons.some((reason) => reason.key === 'stuck'));
  assert.equal(analysis.reasons.find((reason) => reason.key === 'stuck').index, 'C');
  assert.equal(analysis.unsolvedWithTime[0].investedMin, 50);
});

test('مفيش تسليمات: التحليل بيرجع empty من غير ما يقع', () => {
  const analysis = analyseContest({ contest, submissions: [], handles: ['u1'] });
  assert.equal(analysis.empty, true);
  assert.equal(analysis.solvedCount, 0);
  assert.equal(analysis.penaltyTotal, 0);
  assert.equal(analysis.reasons[0].key, 'untried');
  assert.equal(analysis.reasons[0].count, 4);
  assert.equal(analysis.distribution.every((bucket) => bucket.attempts === 0), true);
});

test('بيانات ناقصة: مسألة مش في المسابقة أو contest من غير مشاكل', () => {
  const analysis = analyseContest({
    contest: { id: 1, name: '', durationSeconds: 0, problems: [] },
    submissions: [sub({ id: 1, index: 'Z', verdict: 'OK', at: 60 })],
    handles: ['u1'],
  });
  assert.equal(analysis.problemsCount, 0);
  assert.equal(analysis.rows.length, 1);
  assert.equal(analyseContest({}).empty, true);
});

test('تفصيل كل عضو بيفصل المحلول والغلط والجزاء', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 1, handle: 'u1', index: 'A', verdict: 'WRONG_ANSWER', at: 300 }),
      sub({ id: 2, handle: 'u1', index: 'A', verdict: 'OK', at: 900 }),
      sub({ id: 3, handle: 'u2', index: 'B', verdict: 'OK', at: 600 }),
    ],
    handles: ['u1', 'u2'],
  });
  const members = perMember({ problems: analysis.problems, rows: analysis.rows, handles: ['u1', 'u2'] });
  const u1 = members.find((m) => m.handle === 'u1');
  const u2 = members.find((m) => m.handle === 'u2');
  assert.equal(u1.solved, 1);
  assert.equal(u1.wrong, 1);
  assert.equal(u1.penalty, 15 + PENALTY_PER_WRONG);
  assert.deepEqual(u2.solvedIndexes, ['B']);
  // الترتيب: الأكتر حلًا الأول، ولو اتساووا الأقل جزاء
  assert.equal(members[0].handle, 'u2');
  assert.equal(members[1].handle, 'u1');
});

test('اتجاه الأداء بيجمع المسابقات ويستثني الحالية', () => {
  const history = {
    u1: [
      { contestId: 1900, verdict: 'OK', problem: { index: 'A' } },
      { contestId: 1850, verdict: 'OK', problem: { index: 'A' } },
      { contestId: 1850, verdict: 'WRONG_ANSWER', problem: { index: 'B' } },
      { verdict: 'OK', problem: { index: 'C' } },
    ],
  };
  const trend = performanceTrend(history, { excludeContestId: 1900 });
  assert.equal(trend.length, 1);
  assert.equal(trend[0].contestId, 1850);
  assert.equal(trend[0].solved, 1);
  assert.equal(trend[0].attempts, 2);
  assert.equal(trend[0].wrong, 1);
});

test('خطة الكونتست الجاي مبنية على أرقام الجولة', () => {
  const analysis = analyseContest({
    contest,
    submissions: [
      sub({ id: 1, index: 'A', verdict: 'COMPILATION_ERROR', at: 120 }),
      sub({ id: 2, index: 'A', verdict: 'OK', at: 1200 }),
      sub({ id: 3, index: 'B', verdict: 'WRONG_ANSWER', at: 1800 }),
    ],
    handles: ['u1'],
  });
  const members = perMember({ problems: analysis.problems, rows: analysis.rows, handles: ['u1'] });
  const plan = nextContestPlan(analysis, members);
  assert.equal(plan.averageSolveMinutes, 20);
  assert.equal(plan.capMinutes, 35);
  assert.equal(plan.checkpoint, 'compile');
  assert.equal(plan.roles[0].role, 'solver');
});

test('التحقق من المدخلات: handle وcontest ID', () => {
  assert.equal(validateHandle('tourist'), null);
  assert.ok(validateHandle(''));
  assert.ok(validateHandle('a b'));
  assert.ok(validateHandle('x'.repeat(30)));
  assert.equal(validateContestId('1900'), null);
  assert.ok(validateContestId('19a0'));
  assert.ok(validateContestId(''));
  assert.deepEqual(parseHandles(' tourist, Benq،  tourist '), ['tourist', 'Benq']);
});

test('ربط الوسوم بمواضيع البنك', () => {
  assert.deepEqual(topicsForTags(['dp', 'math']), ['DP', 'Math']);
  assert.deepEqual(topicsForTags(['unknown-tag']), []);
  assert.deepEqual(topicsForTags(['bitmasks']), ['Bitmask']);
  assert.equal(suggestedLevel('A'), 'Easy');
  assert.equal(suggestedLevel('C'), 'Medium');
  assert.equal(suggestedLevel('F'), 'Hard');
  assert.equal(bankLink('DP', 'Medium'), '/problems?topic=DP&difficulty=Medium');
  assert.equal(bankLink(null, null), '/problems');
});
