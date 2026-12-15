/**
 * خريطة المهارات وخطة التعلّم: خريطة لكل متسابق من تسليماته الحقيقية،
 * والخطة من بنك المسائل نفسه — مش نصايح عامة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildContestAnalysis,
  buildLearningPlan,
  buildSkillMap,
  difficultyRank,
  strongTopics,
  weakTopics,
} from '../src/lib/skillAnalysis.js';

const problems = [
  { id: 'p1', slug: 'sum-array', topic: 'Arrays', difficulty: 'Easy' },
  { id: 'p2', slug: 'max-sub', topic: 'Arrays', difficulty: 'Medium' },
  { id: 'p3', slug: 'gcd-pair', topic: 'Number Theory', difficulty: 'Medium' },
  { id: 'p4', slug: 'sieve-count', topic: 'Number Theory', difficulty: 'Hard' },
  { id: 'p5', slug: 'bfs-grid', topic: 'Graphs', difficulty: 'Medium' },
];

const sub = (user_id, problem_id, verdict, minutes) => ({
  user_id,
  problem_id,
  verdict,
  created_at: new Date(Date.UTC(2026, 11, 15, 18, minutes, 0)).toISOString(),
});

test('خريطة المهارات بتعدّ المسائل المختلفة مش التسليمات', () => {
  const map = buildSkillMap({
    problems,
    submissions: [sub('u1', 'p1', 'wrong_answer', 1), sub('u1', 'p1', 'accepted', 3), sub('u1', 'p2', 'wrong_answer', 9)],
  });
  const arrays = map.find((row) => row.topic === 'Arrays');
  assert.equal(arrays.attempted, 2, 'مسألتين مختلفتين');
  assert.equal(arrays.solved, 1);
  assert.equal(arrays.attempts, 3, 'التسليمات كلها بتتحسب في attempts');
  assert.equal(arrays.wrong, 2);
  assert.equal(arrays.mastery, 50, 'واحدة من اتنين = ٥٠٪');
});

test('المحاولات الغلط بعد القبول مش بتنقص الإتقان', () => {
  const map = buildSkillMap({
    problems,
    submissions: [sub('u1', 'p1', 'accepted', 1), sub('u1', 'p1', 'wrong_answer', 2)],
  });
  assert.equal(map[0].mastery, 100);
  assert.equal(map[0].wrong, 1, 'الغلط لسه بيتسجل، بس الإتقان مش بيتأثر');
});

test('المواضيع الضعيفة الأضعف الأول وبس اللي فيه شغل', () => {
  const map = buildSkillMap({
    problems,
    submissions: [
      sub('u1', 'p1', 'accepted', 1),
      sub('u1', 'p3', 'wrong_answer', 2),
      sub('u1', 'p3', 'wrong_answer', 3),
      sub('u1', 'p5', 'wrong_answer', 4),
    ],
  });
  const weak = weakTopics(map, 3);
  assert.deepEqual(
    weak.map((row) => row.topic),
    ['Number Theory', 'Graphs'],
    'Arrays اتحلت كلها فمش داخلة',
  );
  assert.equal(weak[0].wrong, 2, 'Number Theory فيها محاولتين غلط');
});

test('المواضيع القوية = كل اللي اتحاول اتحل', () => {
  const map = buildSkillMap({
    problems,
    submissions: [sub('u1', 'p1', 'accepted', 1), sub('u1', 'p3', 'wrong_answer', 2)],
  });
  assert.deepEqual(strongTopics(map).map((row) => row.topic), ['Arrays']);
});

test('خطة التعلّم بتختار من نفس الموضوع، الأسهل الأول، وبتستبعد مسائل المسابقة', () => {
  const bank = [
    ...problems,
    { id: 'p6', slug: 'array-hard', topic: 'Arrays', difficulty: 'Hard' },
    { id: 'p7', slug: 'array-easy-2', topic: 'Arrays', difficulty: 'Easy' },
  ];
  const plan = buildLearningPlan({
    weak: [{ topic: 'Arrays', mastery: 0, wrong: 2, attempted: 1 }],
    bank,
    excludeIds: ['p1', 'p2'],
    perTopic: 2,
  });
  assert.equal(plan.length, 1);
  assert.deepEqual(
    plan[0].problems.map((p) => p.slug),
    ['array-easy-2', 'array-hard'],
    'الأسهل الأول، والمسائل اللي في المسابقة مستبعدة',
  );
});

test('خطة التعلّم مش بتخترع مسائل لو الموضوع مش في البنك', () => {
  const plan = buildLearningPlan({ weak: [{ topic: 'Geometry', mastery: 0 }], bank: problems });
  assert.deepEqual(plan[0].problems, []);
});

test('difficultyRank بيرتّب Easy < Medium < Hard وغير المعروف آخر واحد', () => {
  assert.ok(difficultyRank('Easy') < difficultyRank('Medium'));
  assert.ok(difficultyRank('Medium') < difficultyRank('Hard'));
  assert.equal(difficultyRank(undefined), 3);
});

test('تحليل المسابقة: خريطة لكل متسابق، وكل واحد بيشوف تسليماته هو بس', () => {
  const analysis = buildContestAnalysis({
    contest: { id: 'c1', slug: 'round-1', name: 'جولة', start_time: '2026-12-15T18:00:00Z', end_time: '2026-12-15T20:00:00Z' },
    problems,
    submissions: [
      sub('u1', 'p1', 'accepted', 10),
      sub('u1', 'p2', 'wrong_answer', 20),
      sub('u2', 'p3', 'wrong_answer', 30),
      sub('u3', 'p1', 'accepted', 40),
    ],
    participants: [
      { user_id: 'u1', name: 'متسابق أول', handle: 'one' },
      { user_id: 'u2', name: 'متسابق تاني', handle: 'two' },
    ],
    bank: problems,
  });

  assert.equal(analysis.players.length, 2);
  const first = analysis.players[0];
  assert.equal(first.solved, 1);
  assert.equal(first.attempted, 2);
  assert.deepEqual(first.weak.map((row) => row.topic), ['Arrays']);
  assert.ok(first.plan[0].problems.every((p) => p.topic === 'Arrays'), 'الخطة من نفس الموضوع');
  assert.ok(
    first.plan[0].problems.every((p) => p.slug !== 'sum-array' && p.slug !== 'max-sub'),
    'مسائل المسابقة نفسها مش في الخطة',
  );

  const second = analysis.players[1];
  assert.equal(second.solved, 0, 'تسليمات u3 مش بتتسرّب لـ u2');
  assert.equal(second.attempted, 1);
});

test('تحليل مسابقة من غير متسابقين بيرجع قايمة فاضية مش بيرمي', () => {
  const analysis = buildContestAnalysis({ contest: null, problems: [], submissions: [], participants: [] });
  assert.deepEqual(analysis.players, []);
  assert.equal(analysis.contest, null);
});
