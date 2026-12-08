/**
 * اختبارات HTTP حقيقية على الـ app نفسه (مش على الدالة لوحدها).
 *
 * الهدف: الأخطاء اللي بتحصل قبل أي route — جسم JSON مكسور، جسم أكبر من
 * الحد، مسار مش موجود — ترد 4xx مفهومة برسالة عربية وrequest_id، مش 500
 * برسالة المكتبة الداخلية.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

// إعدادات وهمية قبل استيراد الـ app (config.js بيقرأ البيئة وقت الاستيراد)
process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_ANON_KEY = 'a'.repeat(40);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'b'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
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

const postJson = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

test('JSON مكسور بيرد 400 invalid_json مع request_id وهيدر x-request-id', async () => {
  await withServer(async (base) => {
    const res = await postJson(`${base}/api/auth/login`, '{');
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'invalid_json');
    assert.match(body.error.request_id, /^[0-9a-f-]{36}$/);
    assert.equal(res.headers.get('x-request-id'), body.error.request_id);
    assert.doesNotMatch(JSON.stringify(body), /Expected property name|SyntaxError/);
  });
});

test('جسم أكبر من الحد بيرد 413 payload_too_large', async () => {
  await withServer(async (base) => {
    const big = JSON.stringify({ email: 'a@b.c', password: 'x'.repeat(200000) });
    const res = await postJson(`${base}/api/auth/login`, big);
    const body = await res.json();

    assert.equal(res.status, 413);
    assert.equal(body.error.code, 'payload_too_large');
    assert.doesNotMatch(JSON.stringify(body), /entity too large/i);
  });
});

test('مسار مش موجود = 404 من غير أي تفاصيل داخلية', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/nope`);
    const body = await res.json();
    assert.equal(res.status, 404);
    assert.equal(body.error.code, 'not_found');
  });
});

test('content-type غير JSON = 415 قبل أي route', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'hello',
    });
    assert.equal(res.status, 415);
    const body = await res.json();
    assert.equal(body.error.code, 'unsupported_media_type');
  });
});
