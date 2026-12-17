/**
 * مفاتيح التنقّل بتترجم وقت العرض (`t(link.label)`)، فاختبار تغطية الترجمة
 * اللي بيدوّر على `t('...')` الحرفية مش شايفها. النتيجة كانت «فريقي» بتظهر
 * عربي في واجهة إنجليزي للطالب. الاختبار ده بيغطي المفاتيح الديناميكية دي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { EN_DICT } from '../i18n/dict/index.js';
import { navLinksFor } from './nav.js';

const ROLES = [null, 'student', 'coach', 'admin'];

test('كل ليبل وبادج في التنقّل له ترجمة إنجليزي', () => {
  const missing = new Set();
  for (const role of ROLES) {
    for (const link of navLinksFor(role, { coachPending: true })) {
      if (link.label && EN_DICT[link.label] === undefined) missing.add(link.label);
      if (link.badge && EN_DICT[link.badge] === undefined) missing.add(link.badge);
    }
  }
  assert.deepEqual([...missing], [], `نصوص تنقّل من غير ترجمة: ${[...missing].join(' · ')}`);
});

test('«فريقي» عند الطالب بتبقى إنجليزي', () => {
  assert.equal(EN_DICT['فريقي'], 'My team');
});
