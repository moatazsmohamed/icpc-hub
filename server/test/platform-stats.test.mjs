/**
 * أرقام المنصة: المتوسطات بتتحسب من صفوف حقيقية، والصفر مش بيتحوّل لرقم مزيّف.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { judgeLatency, runtimeAverage, summarizeNumbers } from '../src/lib/platformStats.js';

const at = (seconds) => new Date(Date.UTC(2026, 11, 15, 18, 0, seconds)).toISOString();

test('زمن التصحيح: متوسط ووسيط بالثواني من created_at لـ judged_at', () => {
  const rows = [
    { created_at: at(0), judged_at: at(2) },
    { created_at: at(0), judged_at: at(4) },
    { created_at: at(0), judged_at: at(9) },
  ];
  const latency = judgeLatency(rows);
  assert.equal(latency.samples, 3);
  assert.equal(latency.average_seconds, 5);
  assert.equal(latency.median_seconds, 4);
});

test('صفوف ناقصة أو مقلوبة (judged قبل created) بتتجاهل', () => {
  const latency = judgeLatency([
    { created_at: at(0), judged_at: null },
    { created_at: null, judged_at: at(1) },
    { created_at: at(10), judged_at: at(5) },
    { created_at: at(0), judged_at: at(3) },
  ]);
  assert.equal(latency.samples, 1);
  assert.equal(latency.average_seconds, 3);
});

test('من غير عينات، الزمن null مش صفر', () => {
  assert.deepEqual(judgeLatency([]), { samples: 0, average_seconds: null, median_seconds: null });
  assert.equal(runtimeAverage([]), null);
});

test('متوسط زمن التشغيل بيتجاهل القيم الغلط', () => {
  assert.equal(runtimeAverage([{ runtime_ms: 10 }, { runtime_ms: 30 }, { runtime_ms: null }, { runtime_ms: -5 }]), 20);
});

test('نسبة القبول وعدد المتسابقين', () => {
  const numbers = summarizeNumbers({
    problems: 1000,
    tests: 3343,
    contests: 12,
    users: 140,
    submissions: 2000,
    accepted: 500,
    solvers: 63,
    judgeRows: [{ created_at: at(0), judged_at: at(2), runtime_ms: 40 }],
    acceptedRows: [{ user_id: 'u1', runtime_ms: 40, verdict: 'accepted' }],
    now: Date.UTC(2026, 11, 15, 12, 0, 0),
  });
  assert.equal(numbers.acceptance_rate, 25);
  assert.equal(numbers.solvers, 63);
  assert.equal(numbers.avg_judge_seconds, 2);
  assert.equal(numbers.avg_runtime_ms, 40);
  assert.equal(numbers.updated_at, '2026-12-15T12:00:00.000Z');
});

test('من غير تسليمات، نسبة القبول null مش 0%', () => {
  const numbers = summarizeNumbers({ problems: 0, submissions: 0, accepted: 0 });
  assert.equal(numbers.acceptance_rate, null);
  assert.equal(numbers.avg_judge_seconds, null);
});
