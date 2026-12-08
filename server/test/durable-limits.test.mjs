import test from 'node:test';
import assert from 'node:assert/strict';
import { durableLimitsEnabled, emailDelayFromHits, throttleKey } from '../src/lib/durableStore.js';
import { SupabaseStore } from '../src/lib/rateLimit.js';

/**
 * حدود الاستخدام الدائمة — المفتاح بيتوحّد (إيميل + IP)، التأخير التدريجي
 * بيتحسب صح، والمخزن بيحترم عقد express-rate-limit. مفيش لمس للداتابيز هنا.
 */

test('مفتاح القفل بيوحّد الإيميل ويضيف الـ IP', () => {
  assert.equal(throttleKey('  Mona@Example.COM ', '1.2.3.4'), 'mona@example.com|1.2.3.4');
  assert.equal(throttleKey('a@b.c', '::1'), 'a@b.c|::1');
  assert.equal(throttleKey(undefined, undefined), '|');
});

test('نفس الإيميل من IP مختلف = مفتاح مختلف', () => {
  assert.notEqual(throttleKey('a@b.c', '1.1.1.1'), throttleKey('a@b.c', '2.2.2.2'));
});

test('التأخير التدريجي بيبدأ بعد softLimit وبيتضاعف', () => {
  const settings = { softLimit: 3, baseDelayMs: 250, maxDelayMs: 5000 };
  assert.equal(emailDelayFromHits(0, settings), 0);
  assert.equal(emailDelayFromHits(2, settings), 0);
  assert.equal(emailDelayFromHits(3, settings), 250);
  assert.equal(emailDelayFromHits(4, settings), 500);
  assert.equal(emailDelayFromHits(5, settings), 1000);
});

test('التأخير بيقف عند الحد الأقصى', () => {
  const settings = { softLimit: 1, baseDelayMs: 250, maxDelayMs: 5000 };
  assert.equal(emailDelayFromHits(20, settings), 5000);
});

test('قيم فاضية متكسرش الحساب', () => {
  const settings = { softLimit: 2, baseDelayMs: 250, maxDelayMs: 5000 };
  assert.equal(emailDelayFromHits(null, settings), 0);
  assert.equal(emailDelayFromHits(undefined, settings), 0);
});

test('العدّادات الدائمة بتشتغل في الإنتاج بس', () => {
  assert.equal(durableLimitsEnabled({ RATE_LIMIT_STORE: 'db', NODE_ENV: 'production' }), true);
  assert.equal(durableLimitsEnabled({ RATE_LIMIT_STORE: 'db', NODE_ENV: 'test' }), false);
  assert.equal(durableLimitsEnabled({ RATE_LIMIT_STORE: 'memory', NODE_ENV: 'production' }), false);
});

test('مخزن express-rate-limit بيحترم العقد', async () => {
  const store = new SupabaseStore('test-bucket');
  assert.equal(typeof store.init, 'function');
  assert.equal(typeof store.increment, 'function');
  assert.equal(typeof store.resetKey, 'function');
  store.init({ windowMs: 60_000 });
  assert.equal(store.windowMs, 60_000);
  assert.equal(store.localKeys, false);
});
