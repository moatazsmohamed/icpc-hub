/**
 * صحة الخدمة: /healthz و /api/health لازم يردوا بنفس الشكل، ومن غير أي تفاصيل
 * حساسة للزائر. الداتابيز في الاختبارات عنوانها وهمي، فالحالة المتوقعة 503
 * مع {ok:false} — مش 500 ومش رد فيه أسماء جداول أو مفاتيح.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_ANON_KEY = 'a'.repeat(40);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'b'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.JUDGE_STATUS_TOKEN = 'd'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { createApp } = await import('../src/app.js');

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

for (const path of ['/healthz', '/api/health']) {
  test(`${path}: بيرد JSON بحالة واضحة من غير تفاصيل حساسة`, async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}${path}`);
      assert.ok([200, 503].includes(res.status), `${path} رد ${res.status}`);
      const body = await res.json();
      assert.equal(typeof body.ok, 'boolean');
      assert.deepEqual(Object.keys(body), ['ok']);
      // 503 معناها الداتابيز مش متاحة، و200 معناها متاحة — لازم يطابقوا بعض.
      assert.equal(res.status === 200, body.ok);
    });
  });
}

test('/api/health مع توكن الحالة بيرجّع تفاصيل التشغيل', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/health`, { headers: { 'x-judge-status-token': 'd'.repeat(32) } });
    const body = await res.json();
    assert.equal(typeof body.uptime_s, 'number');
    assert.equal(typeof body.latency_ms, 'number');
    assert.ok('judge' in body);
    assert.ok(!('SUPABASE_SERVICE_ROLE_KEY' in body));
  });
});

test('توكن حالة غلط بيرجّع الرد العام بس', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/health`, { headers: { 'x-judge-status-token': 'wrong-token-wrong-token-wrong-tok' } });
    const body = await res.json();
    assert.deepEqual(Object.keys(body), ['ok']);
  });
});
