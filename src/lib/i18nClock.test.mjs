/**
 * الوقت داخل جملة مترجمة: القيمة اللي بتتحط في {placeholder} مش بتعدّي على
 * الترجمة تاني، فلازم تكون مترجمة قبل ما تتحط. صفحة المسابقة كانت بتحط
 * «10:59 م» جوه جملة إنجليزي فبتطلع «Freezes at 10:59 م».
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import PATTERNS from '../i18n/dict/patterns.js';
import { freezeClock } from './adapters.js';

const translateWithPatterns = (text) => {
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m, translateWithPatterns);
  }
  return text;
};

test('الوقت لوحده بيتحوّل للإنجليزي', () => {
  assert.equal(translateWithPatterns('10:59 م'), '10:59 PM');
  assert.equal(translateWithPatterns('6:00 ص'), '6:00 AM');
});

test('freezeClock: ساعة الحيط بتوقيت القاهرة مش مدة', () => {
  // مسابقة بتبدأ ٦:٠٠ م القاهرة وبتتجمّد بعد ٤٤ دقيقة → ٦:٤٤ م
  const out = freezeClock({ startAt: '2026-12-17T16:00:00.000Z', freezeAfterMinutes: 44 });
  assert.equal(out, '6:44 م');
  assert.equal(freezeClock({ startAt: '2026-12-17T16:00:00.000Z', freezeAfterMinutes: 0 }), null);
  assert.equal(freezeClock({ startAt: '', freezeAfterMinutes: 30 }), null);
});

test('صفحة المسابقة بتعرض ساعة التجميد مش المدة', () => {
  const src = readFileSync(new URL('../pages/LiveContest.jsx', import.meta.url), 'utf8');
  assert.match(src, /freezeClock\(\{ startAt: contest\.startAt/);
  assert.doesNotMatch(src, /time: minutesToClock\(contest\.freezeAfterMinutes\)/);
});
