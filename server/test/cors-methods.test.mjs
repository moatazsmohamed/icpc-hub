/**
 * CORS: الميثودز اللي العميل بيستخدمها لازم تكون مسموحة، وإلا المتصفح بيمنع
 * الـ preflight وبيبان للمستخدم كأن الـ API مش موجود خالص.
 *
 * اللي حصل فعلاً: PUT كان ناقص من Access-Control-Allow-Methods، و«تعديل»
 * مسابقة في لوحة الإدارة (PUT /api/admin/contests/:id/problems) كان بيرجع
 * «مش قادر أوصل للـ API» مع إن السيرفر شغال.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_ANON_KEY = 'a'.repeat(40);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'b'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { createApp, CORS_METHODS } = await import('../src/app.js');

const ORIGIN = 'http://localhost:5199';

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

const preflight = (base, method, path) =>
  fetch(`${base}${path}`, {
    method: 'OPTIONS',
    headers: {
      Origin: ORIGIN,
      'Access-Control-Request-Method': method,
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });

test('PUT مسموح في CORS — تعديل مسابقة من لوحة الإدارة', async () => {
  await withServer(async (base) => {
    const res = await preflight(base, 'PUT', '/api/admin/contests/123/problems');
    assert.equal(res.status, 204);
    const methods = (res.headers.get('access-control-allow-methods') ?? '').toUpperCase();
    assert.match(methods, /\bPUT\b/);
    assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  });
});

test('كل الميثودز اللي العميل بيستخدمها موجودة في القائمة', () => {
  for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS']) {
    assert.ok(CORS_METHODS.includes(method), `${method} لازم يكون مسموح`);
  }
});

test('PATCH و POST لسه شغالين زي ما كانوا', async () => {
  await withServer(async (base) => {
    for (const [method, path] of [
      ['PATCH', '/api/admin/contests/123'],
      ['POST', '/api/admin/contests'],
    ]) {
      const res = await preflight(base, method, path);
      assert.equal(res.status, 204);
      const methods = (res.headers.get('access-control-allow-methods') ?? '').toUpperCase();
      assert.match(methods, new RegExp(`\\b${method}\\b`));
    }
  });
});

test('أصل مش في القائمة مابياخدش CORS headers', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/admin/contests/123/problems`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'PUT' },
    });
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });
});
