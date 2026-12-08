import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRecheck, staleClaimIso, CLAIM_STALE_MS, RECHECK_MIN_AGE_MS } from '../src/lib/recheck.js';

const NOW = Date.parse('2026-12-08T00:00:00.000Z');
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();

test('تسليم لسه جديد مابنطلبش إعادة تصحيح', () => {
  assert.equal(shouldRecheck({ verdict: 'pending', created_at: iso(1000), judged_at: null }, NOW), false);
});

test('تسليم معلّق عدّى الحد بيطلب إعادة تصحيح', () => {
  assert.equal(shouldRecheck({ verdict: 'pending', created_at: iso(RECHECK_MIN_AGE_MS + 5000), judged_at: null }, NOW), true);
});

test('تسليم خلص مابنلمسوش', () => {
  assert.equal(shouldRecheck({ verdict: 'accepted', created_at: iso(60000), judged_at: null }, NOW), false);
  assert.equal(shouldRecheck({ verdict: 'wrong_answer', created_at: iso(60000), judged_at: null }, NOW), false);
});

test('حجز جديد بيمنع تصحيح مزدوج', () => {
  assert.equal(
    shouldRecheck({ verdict: 'pending', created_at: iso(60000), judged_at: iso(5000) }, NOW),
    false,
  );
});

test('حجز قديم (العملية ماتت) بيتاخد تاني', () => {
  assert.equal(
    shouldRecheck({ verdict: 'pending', created_at: iso(600000), judged_at: iso(CLAIM_STALE_MS + 1000) }, NOW),
    true,
  );
});

test('صف ناقص أو تاريخ غلط مابنطلبش', () => {
  assert.equal(shouldRecheck(null, NOW), false);
  assert.equal(shouldRecheck({ verdict: 'pending', created_at: 'مش تاريخ' }, NOW), false);
});

test('staleClaimIso بيرجّع وقت الحجز القديم', () => {
  assert.equal(staleClaimIso(NOW), new Date(NOW - CLAIM_STALE_MS).toISOString());
});
