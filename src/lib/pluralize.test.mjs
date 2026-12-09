import test from 'node:test';
import assert from 'node:assert/strict';

import { translate, setLanguage } from '../i18n/index.js';

/**
 * المفرد الإنجليزي: «1 days» غلط. الإصلاح في translate() بعد التعويض
 * بيغطي القاموس (‏{n} يوم) والأنماط (منذ X يوم، streak) معًا.
 */
test('المفرد مع 1 في القاموس: يوم واحد', () => {
  setLanguage('en');
  assert.equal(translate('{n} يوم', { n: 1 }), '1 day');
  assert.equal(translate('{n} يوم', { n: 3 }), '3 days');
  assert.equal(translate('{n} مسألة', { n: 1 }), '1 problem');
  assert.equal(translate('{n} مسألة', { n: 5 }), '5 problems');
  assert.equal(translate('{n} محاولة', { n: 1 }), '1 attempt');
  assert.equal(translate('{n} فرق', { n: 1 }), '1 team');
  assert.equal(translate('{n} تسليم', { n: 1 }), '1 submission');
  assert.equal(translate('من {n} دقيقة', { n: 1 }), 'of 1 minute');
});

test('المفرد في الأنماط بدون متغيرات', () => {
  setLanguage('en');
  assert.equal(translate('منذ 1 يوم'), '1 day ago');
  assert.equal(translate('منذ 2 يوم'), '2 days ago');
  assert.equal(translate('streak 1 يوم'), 'streak 1 day');
  assert.equal(translate('منذ 1 ساعة'), '1 hour ago');
  assert.equal(translate('منذ 5 ساعات'), '5 hours ago');
});

test('العربي مش بيتأثر بالإصلاح', () => {
  setLanguage('ar');
  assert.equal(translate('{n} يوم', { n: 1 }), '1 يوم');
  assert.equal(translate('منذ 1 ساعة'), 'منذ 1 ساعة');
});
