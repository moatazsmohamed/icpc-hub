import test from 'node:test';
import assert from 'node:assert/strict';
import { applyHintPenalty, clampHintLevel } from '../src/lib/scoring.js';

const hints = [
  { level: 1, penalty_pct: 0 },
  { level: 2, penalty_pct: 10 },
  { level: 3, penalty_pct: 20 },
];

test('من غير تلميحات: النقاط كاملة', () => {
  assert.deepEqual(applyHintPenalty(300, hints, 0), { points: 300, penaltyPct: 0 });
});

test('التلميح الأول بدون خصم', () => {
  assert.deepEqual(applyHintPenalty(300, hints, 1), { points: 300, penaltyPct: 0 });
});

test('الخصم بيتجمع بالتلميح اللي وصله', () => {
  assert.deepEqual(applyHintPenalty(300, hints, 2), { points: 270, penaltyPct: 10 });
  assert.deepEqual(applyHintPenalty(300, hints, 3), { points: 210, penaltyPct: 30 });
});

test('الخصم بيتقص عند 100% والنقاط ما بتبقاش سالبة', () => {
  const heavy = [
    { level: 1, penalty_pct: 80 },
    { level: 2, penalty_pct: 80 },
  ];
  assert.deepEqual(applyHintPenalty(500, heavy, 2), { points: 0, penaltyPct: 100 });
});

test('مستوى تلميح أكبر من الموجود بيخصم الموجود كله', () => {
  assert.equal(applyHintPenalty(100, hints, 5).penaltyPct, 30);
});

test('قيم غريبة ما بتكسرش الحساب', () => {
  assert.deepEqual(applyHintPenalty(100, [], 3), { points: 100, penaltyPct: 0 });
  assert.deepEqual(applyHintPenalty(100, hints, -2), { points: 100, penaltyPct: 0 });
  assert.equal(clampHintLevel(9), 5);
  assert.equal(clampHintLevel(-1), 0);
  assert.equal(clampHintLevel('2'), 2);
  assert.equal(clampHintLevel(undefined), 0);
});
