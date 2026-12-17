import test from 'node:test';
import assert from 'node:assert/strict';

import { pickRandomProblem } from './randomPick.js';

const pool = [
  { slug: 'a', solved: true },
  { slug: 'b', solved: false },
  { slug: 'c', solved: false },
];

test('بيختار من غير المحلول الأول', () => {
  assert.equal(pickRandomProblem(pool, { random: () => 0 }).slug, 'b');
  assert.equal(pickRandomProblem(pool, { random: () => 0.99 }).slug, 'c');
});

test('لو كله محلول بيرجع للكل بدل ما يفشل', () => {
  const allSolved = [{ slug: 'x', solved: true }, { slug: 'y', solved: true }];
  assert.equal(pickRandomProblem(allSolved, { random: () => 0 }).slug, 'x');
});

test('قايمة فاضية أو مدخلات بايظة', () => {
  assert.equal(pickRandomProblem([]), null);
  assert.equal(pickRandomProblem(undefined), null);
  assert.equal(pickRandomProblem([null, { slug: null }]), null);
});
