/**
 * اختبارات وضع الـ serverless.
 *
 * اللي بيتأكد هنا هو القواعد اللي بتقرر إزاي التصحيح بيشتغل على Vercel:
 * مين بيتعامل كـ serverless، وإزاي الميزانية بتتحسب، ومين يقدر ينادي الكنس.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { isServerlessEnv, remainingBudget, sweepTokenOk } from '../src/lib/runtime.js';

test('كشف بيئة serverless', () => {
  assert.equal(isServerlessEnv({ VERCEL: '1' }), true);
  assert.equal(isServerlessEnv({ AWS_LAMBDA_FUNCTION_NAME: 'fn' }), true);
  assert.equal(isServerlessEnv({ LAMBDA_TASK_ROOT: '/var/task' }), true);
  assert.equal(isServerlessEnv({}), false);
  assert.equal(isServerlessEnv({ NODE_ENV: 'production' }), false);
});

test('ميزانية الوقت مابترجعش سالب', () => {
  assert.equal(remainingBudget(1000, 5000, 2000), 4000);
  assert.equal(remainingBudget(1000, 5000, 6000), 0);
  assert.equal(remainingBudget(1000, 5000, 50000), 0);
});

test('توكن الكنس: مطلوب وطويل ومطابق بالحرف', () => {
  const token = 'a'.repeat(32);
  assert.equal(sweepTokenOk(token, token), true);
  assert.equal(sweepTokenOk(token, `Bearer ${token}`), true);
  assert.equal(sweepTokenOk(token, 'b'.repeat(32)), false);
  assert.equal(sweepTokenOk(token, ''), false);
  assert.equal(sweepTokenOk('', ''), false, 'من غير توكن متظبط المسار مقفول');
  assert.equal(sweepTokenOk('short', 'short'), false, 'التوكن القصير مرفوض');
  assert.equal(sweepTokenOk(token, token.slice(0, 31)), false);
});
