/**
 * حد الزمن في الداتابيز لازم يطابق اللي الطالب بيقراه في نص المسألة.
 * مسائل البنك بتتكتب من غير time_limit_ms، والاستيراد كان بيدّي الكل 2000ms
 * حتى لو النص بيقول ثانية أو 3 ثواني.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_TIME_LIMIT_MS, timeLimitMsFor } from '../../tools/bank/timelimit.mjs';

test('بيقرا الحد من نص القيود العربي', () => {
  assert.equal(timeLimitMsFor({ constraints: 'الزمن المتاح: 1 ثانية' }), 1000);
  assert.equal(timeLimitMsFor({ constraints: 'الزمن المتاح: 3 ثواني' }), 3000);
  assert.equal(timeLimitMsFor({ constraints: ['0 ≤ n ≤ 1e9', 'الزمن المتاح: 2 ثانية'] }), 2000);
});

test('بيقرا صيغة إنجليزي كمان', () => {
  assert.equal(timeLimitMsFor({ constraints: 'Time limit: 4 seconds' }), 4000);
});

test('الحد المكتوب صريح في المسألة بيكسب', () => {
  assert.equal(timeLimitMsFor({ constraints: 'الزمن المتاح: 3 ثواني', time_limit_ms: 1500 }), 1500);
});

test('من غير حد مكتوب بيرجع الافتراضي', () => {
  assert.equal(timeLimitMsFor({ constraints: '0 ≤ n ≤ 10' }), DEFAULT_TIME_LIMIT_MS);
  assert.equal(timeLimitMsFor({}), DEFAULT_TIME_LIMIT_MS);
});
