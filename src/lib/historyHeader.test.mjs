import test from 'node:test';
import assert from 'node:assert/strict';

import { historyHeader } from './historyHeader.js';

test('سجل أقل من الصفحة: العدد والنسبة على كل السجل', () => {
  const h = historyHeader({ shown: 14, accepted: 3, total: 14 });
  assert.equal(h.total, 14);
  assert.equal(h.truncated, false);
  assert.equal(h.acceptance, 21);
});

test('سجل أطول من الصفحة: العدد الحقيقي + إن اللي معروض جزء', () => {
  const h = historyHeader({ shown: 100, accepted: 40, total: 234 });
  assert.equal(h.total, 234, 'مش ١٠٠');
  assert.equal(h.shown, 100);
  assert.equal(h.truncated, true);
  assert.equal(h.acceptance, 40, 'النسبة على اللي محمّل بس');
});

test('من غير إجمالي من السيرفر: بنقول اللي عندنا من غير ما نكدب', () => {
  const h = historyHeader({ shown: 7, accepted: 0, total: null });
  assert.equal(h.total, 7);
  assert.equal(h.truncated, false);
  assert.equal(h.acceptance, 0);
  // إجمالي أصغر من المعروض = رقم بايظ، بنتجاهله.
  assert.equal(historyHeader({ shown: 7, accepted: 1, total: 3 }).total, 7);
});
