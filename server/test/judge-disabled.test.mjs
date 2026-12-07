/**
 * وضع "التصحيح مقفول" (JUDGE_BACKEND=none).
 *
 * ده الوضع اللي بننشر بيه الـ API قبل ما الـ VPS بتاع الـ judge يوصل: الموقع
 * كله شغال (دخول، مسائل، فرق، أدمن) والتسليم بس بيرجع رسالة واضحة، مش
 * internal_error. الاختبارات هنا على الدوال النقية اللي القرار مبني عليها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { planBackends, judgingEnabled } from '../src/judge/policy.js';

test('JUDGE_BACKEND=none: مفيش أي محرك تصحيح، حتى لو Piston مفتوح', () => {
  assert.deepEqual(planBackends({ backend: 'none' }), []);
  assert.deepEqual(planBackends({ backend: 'none', fallbackEnabled: true }), []);
  assert.deepEqual(planBackends({ backend: 'none', fallbackEnabled: true, dockerHealthy: true }), []);
});

test('judgingEnabled: none بس هو المقفول', () => {
  assert.equal(judgingEnabled('none'), false);
  assert.equal(judgingEnabled('auto'), true);
  assert.equal(judgingEnabled('docker'), true);
  assert.equal(judgingEnabled('piston'), true);
  assert.equal(judgingEnabled(undefined), true, 'أي قيمة تانية = مفعّل زي الافتراضي');
});

test('الأوضاع التانية ما اتغيرتش', () => {
  assert.deepEqual(planBackends({ backend: 'docker' }), ['docker']);
  assert.deepEqual(planBackends({ backend: 'docker', fallbackEnabled: true }), ['docker', 'piston']);
  assert.deepEqual(planBackends({ backend: 'piston' }), ['piston']);
  assert.deepEqual(planBackends({ backend: 'auto', dockerHealthy: true }), ['docker']);
  assert.deepEqual(planBackends({ backend: 'auto', dockerHealthy: false }), ['docker']);
});
