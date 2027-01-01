/**
 * كاش الاستعلامات وتقليل رحلات الشبكة.
 *
 * كل تحسين هنا بيقلل شغل بيتكرر مع كل طلب، والاختبار بيثبّت الحد اللي مينفعش
 * يتعداه: التحقق من التوكن مايتكاشش، والعلامة البصرية للقفل بس هي اللي
 * بتتأخر — نص المسألة المقفولة بيتفحص في مسارها من غير كاش.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('بنك المسائل بيكاش مجموعة المسائل المقفولة ٢٠ ثانية', () => {
  const src = read('routes/problems.js');
  assert.match(src, /`sealed:\$\{isAdmin\(req\.user\) \? 'admin' : \(req\.user\?\.id \?\? 'anon'\)\}`/);
  assert.match(src, /ttlMs: 20_000/);
  // القفل الحقيقي (نص المسألة) لازم يفضل من غير كاش في مسار المسألة.
  assert.match(src, /problemSealDecision\(\{ problemId: problem\.id, sealedIds \}\)/);
});

test('الترتيب العام بيكاش الحساب ٣٠ ثانية', () => {
  const src = read('routes/leaderboard.js');
  assert.match(src, /`public-board:\$\{period\}`/);
  assert.match(src, /ttlMs: 30_000/);
  // الخطأ مايتخزنش: لازم يترمي جوه الدالة المتكاشة.
  assert.match(src, /if \(failed\) throw failed\.error;/);
});

test('فحص الصحة من غير COUNT على جدول المسائل', () => {
  const src = read('routes/health.js');
  assert.doesNotMatch(src, /count: 'exact'/);
  assert.match(src, /select\('id', \{ head: true \}\)/);
});

test('الحد العام بيسيب الداتابيز في القراءة العامة بس', () => {
  const src = read('lib/rateLimit.js');
  assert.match(src, /export function globalLimiter/);
  assert.match(src, /req\.method === 'GET' && !req\.headers\.authorization/);
  assert.match(src, /globalMemory/);
  assert.match(src, /globalDb/);
});

test('قراءة البروفايل متكاشة ٣٠ ثانية والتحقق من التوكن لأ', () => {
  const src = read('lib/auth.js');
  assert.match(src, /`profile:\$\{data\.user\.id\}`/);
  assert.match(src, /ttlMs: 30_000/);
  assert.match(src, /supabaseAuth\.auth\.getUser\(token\)/);
});
