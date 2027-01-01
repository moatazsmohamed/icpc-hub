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
const { markNoStore, noStoreForUsers, publicEdgeCache, edgeCacheRule, edgeCacheMiddleware } = await import(
  '../src/lib/cache.js',
);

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


/**
 * كاش حدود Vercel: الردود العامة بتتخدم من كاش الـCDN من غير ما تدخل الدالة،
 * وده اللي بيقلل زمن التنفيذ. أي طلب فيه هوية مايلمسش الهيدر ده.
 */
test('publicEdgeCache بيحط s-maxage للزائر ويسيب المسجّل', () => {
  const guest = fakeRes();
  assert.equal(publicEdgeCache({ headers: {} }, guest, { sMaxAge: 30, staleWhileRevalidate: 120 }), true);
  assert.match(guest.headers['cache-control'], /s-maxage=30/);
  assert.match(guest.headers['cache-control'], /stale-while-revalidate=120/);
  // المتصفح ما يخزّنش: البيانات ممكن تتغير، الكاش المشترك بس هو المقصود.
  assert.match(guest.headers['cache-control'], /max-age=0/);

  const signedIn = fakeRes();
  assert.equal(publicEdgeCache({ headers: {}, user: { id: 'u1' } }, signedIn), false);
  assert.equal(signedIn.headers['cache-control'], undefined);

  // توكن لسه مااتحلّش (مفيش req.user) لازم يمنع الكاش برضه.
  const withToken = fakeRes();
  assert.equal(publicEdgeCache({ headers: { authorization: 'Bearer x' } }, withToken), false);
  assert.equal(withToken.headers['cache-control'], undefined);
});

test('جدول الكاش فيه القراءة العامة بس', () => {
  assert.ok(edgeCacheRule('/api/features'));
  assert.ok(edgeCacheRule('/api/problems'));
  assert.ok(edgeCacheRule('/api/leaderboard/public'));
  // مسارات فيها بيانات مستخدم أو كتابة مايصحش تتكاش.
  assert.equal(edgeCacheRule('/api/leaderboard'), null);
  assert.equal(edgeCacheRule('/api/submissions'), null);
  assert.equal(edgeCacheRule('/api/duels/abc'), null);
  assert.equal(edgeCacheRule('/api/auth/login'), null);
});

test('الميدلوير بيحط الهيدر للزائر بس', () => {
  const guest = fakeRes();
  edgeCacheMiddleware({ method: 'GET', path: '/api/problems', headers: {} }, guest, () => {});
  assert.match(guest.headers['cache-control'], /s-maxage=30/);

  const post = fakeRes();
  edgeCacheMiddleware({ method: 'POST', path: '/api/problems', headers: {} }, post, () => {});
  assert.equal(post.headers['cache-control'], undefined);

  const token = fakeRes();
  edgeCacheMiddleware({ method: 'GET', path: '/api/problems', headers: { authorization: 'Bearer x' } }, token, () => {});
  assert.equal(token.headers['cache-control'], undefined);

  const other = fakeRes();
  edgeCacheMiddleware({ method: 'GET', path: '/api/submissions', headers: {} }, other, () => {});
  assert.equal(other.headers['cache-control'], undefined);
});

test('المسار العام بيرد بـ s-maxage على السيرفر', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/features`, { signal: AbortSignal.timeout(8000) });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') || '', /s-maxage=\d+/);

    const signed = await fetch(`${base}/api/features`, {
      headers: { authorization: 'Bearer not-a-real-token' },
      signal: AbortSignal.timeout(8000),
    });
    assert.doesNotMatch(signed.headers.get('cache-control') || '', /s-maxage/);
  });
});
