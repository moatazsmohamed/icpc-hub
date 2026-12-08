/**
 * سياسة الكاش: أي رد فيه توكن أو بيانات مستخدم مايتخزنش في كاش مشترك،
 * وأي مسار كتابة حسّاس (مراجعات/فرق) لازم يبقى عليه حد استخدام.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_ANON_KEY = 'a'.repeat(40);
process.env.SUPABASE_SERVICE_ROLE_KEY = 'b'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';

const { createApp } = await import('../src/app.js');
const { markNoStore, noStoreForUsers } = await import('../src/lib/cache.js');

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

function fakeRes() {
  const headers = {};
  return {
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
  };
}

test('ردود المصادقة no-store (فيها توكنات)', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-password' }),
    });
    const cc = res.headers.get('cache-control') || '';
    assert.match(cc, /no-store/, 'رد الدخول لازم يبقى no-store');
    assert.match(res.headers.get('vary') || '', /Authorization/i);
  });
});

test('بنك المسائل العام مش no-store (قابل للكاش)', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/problems?limit=1`);
    const cc = res.headers.get('cache-control') || '';
    assert.doesNotMatch(cc, /no-store/);
  });
});

test('noStoreForUsers بيحط الهيدرز للمستخدم المسجّل بس', () => {
  const res = fakeRes();
  noStoreForUsers({ user: { id: 'u1' } }, res, () => {});
  assert.match(res.headers['cache-control'], /no-store/);
  assert.match(res.headers.vary, /Authorization/);

  const guest = fakeRes();
  noStoreForUsers({}, guest, () => {});
  assert.equal(guest.headers['cache-control'], undefined);
});

test('markNoStore بتمنع التخزين حتى لو الرد 200', () => {
  const res = fakeRes();
  markNoStore(res);
  assert.match(res.headers['cache-control'], /no-store/);
  assert.equal(res.headers.pragma, 'no-cache');
});

test('مسارات الكتابة الحسّاسة عليها حد استخدام', () => {
  const reviews = readFileSync(new URL('../src/routes/reviews.js', import.meta.url), 'utf8');
  assert.match(reviews, /reviewsRouter\.post\('\/', requireAuth, reviewLimiter/, 'المراجعات لازم عليها حد');

  const teams = readFileSync(new URL('../src/routes/teams.js', import.meta.url), 'utf8');
  for (const path of ["'/'", "'/join'", "'/leave'"]) {
    const re = new RegExp(`teamsRouter\\.post\\(\\${path}, requireAuth[^\\n]*teamActionLimiter`);
    assert.match(teams, re, `teams POST ${path} لازم يبقى عليه حد`);
  }
});
