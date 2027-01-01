import test from 'node:test';
import assert from 'node:assert/strict';

import { pollAllowed } from './visibility.js';

/**
 * النداء الدوري في تاب مخفي = نداءات على الـ API محدش شايف نتيجتها.
 * الاختبار بيثبّت القاعدة: 'hidden' بس هي اللي بتوقف النداء.
 */
test('pollAllowed بتوقف النداء في التاب المخفي بس', () => {
  assert.equal(pollAllowed('hidden'), false);
  assert.equal(pollAllowed('visible'), true);
  assert.equal(pollAllowed('prerender'), true);
  // بيئة من غير متصفح (اختبارات، SSR): منمنعش حاجة.
  assert.equal(pollAllowed(undefined), true);
});
