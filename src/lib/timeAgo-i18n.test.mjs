/**
 * الأوقات النسبية بتتولّد في lib/community.js بصيغة عربي («2 يوم»، «3 ساعة»،
 * «دلوقتي»، وتاريخ ar-EG). الصفحة بتترجمها بـ t(timeAgo(...))، فلازم كل صيغة
 * يكون لها قاعدة في patterns.js — وإلا بتظهر عربي وسط واجهة إنجليزي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import PATTERNS from '../i18n/dict/patterns.js';
import { timeAgo } from './community.js';

const translate = (text) => {
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m, translate);
  }
  return text;
};

test('أوقات community.js بتترجم للإنجليزي', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  assert.equal(translate(timeAgo('2026-12-08T11:59:30Z', now)), 'now');
  assert.equal(translate(timeAgo('2026-12-08T11:30:00Z', now)), '30 minutes ago');
  assert.equal(translate(timeAgo('2026-12-08T09:00:00Z', now)), '3 hours ago');
  assert.equal(translate(timeAgo('2026-12-06T12:00:00Z', now)), '2 days ago');
});

test('التاريخ القديم بيتحوّل لأرقام لاتينية', () => {
  assert.equal(translate('١٧‏/١٢‏/٢٠٢٦'), '17/12/2026');
});
