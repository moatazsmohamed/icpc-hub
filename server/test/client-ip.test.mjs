/**
 * اختبارات الهوية الشبكية وحدود الدخول.
 *
 * الثغرة الأصلية: clientIp() كانت بتاخد أول قيمة في x-forwarded-for، فأي
 * عميل بيغيّر الـ IP بتاعه في كل محاولة → كل حدود المعدل وقفل الدخول
 * وسجل التحقيق (submissions.client_ip) بيتلغوا.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { clientIp } from '../src/lib/sanitize.js';
import { EmailThrottle } from '../src/lib/rateLimit.js';

/** req مصغّر بنفس الشكل اللي Express بيوفره. */
function fakeReq({ ip = '203.0.113.9', headers = {} } = {}) {
  return {
    ip,
    socket: { remoteAddress: ip },
    get(name) {
      return headers[String(name).toLowerCase()];
    },
  };
}

test('x-forwarded-for مش بيغيّر هوية العميل', () => {
  const req = fakeReq({ headers: { 'x-forwarded-for': '10.0.0.1' } });
  assert.equal(clientIp(req), '203.0.113.9');
});

test('حتى لو الهيدر فيه سلسلة كاملة، req.ip هو المرجع', () => {
  const req = fakeReq({ headers: { 'x-forwarded-for': '10.0.0.1, 10.0.0.2, 10.0.0.3' } });
  assert.equal(clientIp(req), '203.0.113.9');
});

test('عنوان IPv6 اللي جاي من socket بيتطبع عادي', () => {
  const req = fakeReq({ ip: '::ffff:198.51.100.7' });
  assert.equal(clientIp(req), '198.51.100.7');
});

test('req ناقص مايكسرش اللوج', () => {
  assert.equal(clientIp({}), '');
});

// ---------------------------------------------------------------------------
// عدّاد الإيميل — بيمسك المحاولات الموزّعة على IPs مختلفة
// ---------------------------------------------------------------------------
test('تأخير تدريجي بعد الحد الناعم', () => {
  let now = 1_000_000;
  const throttle = new EmailThrottle({ softLimit: 5, hardLimit: 100, maxDelayMs: 5000, now: () => now });

  for (let i = 0; i < 5; i += 1) throttle.fail('victim@icpc.test');
  const first = throttle.check('victim@icpc.test');
  assert.equal(first.blocked, false);
  assert.equal(first.delayMs, 250);

  throttle.fail('victim@icpc.test');
  assert.equal(throttle.check('victim@icpc.test').delayMs, 500);

  throttle.fail('victim@icpc.test');
  assert.equal(throttle.check('victim@icpc.test').delayMs, 1000);

  now += 1;
  for (let i = 0; i < 40; i += 1) throttle.fail('victim@icpc.test');
  const capped = throttle.check('victim@icpc.test');
  assert.ok(capped.delayMs <= 5000, `التأخير تعدى السقف: ${capped.delayMs}`);
});

test('قفل بعد الحد القاسي، وبيتصفّى مع الوقت', () => {
  let now = 1_000_000;
  const throttle = new EmailThrottle({ softLimit: 5, hardLimit: 10, lockoutMs: 60_000, now: () => now });
  for (let i = 0; i < 10; i += 1) throttle.fail('victim@icpc.test');

  const locked = throttle.check('victim@icpc.test');
  assert.equal(locked.blocked, true);
  assert.ok(locked.retryAfterMs > 0);

  now += 61_000;
  assert.equal(throttle.check('victim@icpc.test').blocked, false);
});

test('كل إيميل ليه عدّاده — مهاجم على إيميل مش بيقفل إيميل تاني', () => {
  const throttle = new EmailThrottle({ softLimit: 2, hardLimit: 4, now: () => 1_000_000 });
  for (let i = 0; i < 4; i += 1) throttle.fail('victim@icpc.test');
  assert.equal(throttle.check('victim@icpc.test').blocked, true);
  assert.equal(throttle.check('someone-else@icpc.test').blocked, false);
});

test('الدخول الناجح بيصفّر عدّاد الإيميل', () => {
  const throttle = new EmailThrottle({ softLimit: 2, hardLimit: 100, now: () => 1_000_000 });
  throttle.fail('victim@icpc.test');
  throttle.fail('victim@icpc.test');
  assert.ok(throttle.check('victim@icpc.test').delayMs > 0);
  throttle.reset('victim@icpc.test');
  assert.equal(throttle.check('victim@icpc.test').delayMs, 0);
});

test('الإيميل بيتقارن بحالة الأحرف', () => {
  const throttle = new EmailThrottle({ softLimit: 1, hardLimit: 100, now: () => 1_000_000 });
  throttle.fail('Victim@ICPC.test');
  assert.ok(throttle.check('victim@icpc.test').delayMs > 0);
});
