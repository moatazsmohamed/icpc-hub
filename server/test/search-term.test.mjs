/**
 * تنضيف نص البحث في بنك المسائل.
 *
 * المطلوب إثباته:
 *   • نص شكله حقن SQL مايوصلش لفلتر PostgREST زي ما هو (كان بيرجّع 503
 *     «خدمة البيانات مش متاحة» + حدث Sentry، لأن WAF اللي قدام قاعدة
 *     البيانات بيرد صفحة HTML على النص ده).
 *   • محارف الفلتر (% _ , ( ) \ *) بتتشال.
 *   • البحث العربي والإنجليزي والأرقام بيفضلوا زي ما هم.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { searchTerm } from '../src/lib/sanitize.js';

test('نص حقن SQL مايفضلش فيه أي محرف فلتر', () => {
  assert.equal(searchTerm("' OR 1=1 --"), 'OR 1 1');
  assert.equal(searchTerm('%_\\'), '');
  assert.equal(searchTerm('a,b(c)'), 'a b c');
});

test('الحروف العربية والإنجليزية والأرقام بتفضل', () => {
  assert.equal(searchTerm('أقل عدد قفزات'), 'أقل عدد قفزات');
  assert.equal(searchTerm('Minimum Jumps 2'), 'Minimum Jumps 2');
  assert.equal(searchTerm('C++'), 'C');
});

test('المسافات بتتطبع والطول بيتحدد', () => {
  assert.equal(searchTerm('  a    b  '), 'a b');
  assert.equal(searchTerm('x'.repeat(200)).length, 60);
  assert.equal(searchTerm(undefined), '');
  assert.equal(searchTerm(null), '');
});
