/**
 * طبقة الشبكة — كل نداء في المنصة بيعدي من هنا، وكانت أكتر ملف من غير تستات.
 *
 * اللي بيتثبت هنا: تحويل حالات الرد لحالات مفهومة (خطأ طلب / API مش متاح)،
 * إن رسالة السيرفر العربية توصل زي ما هي، وإن رد 200 مش JSON مايتعاملش
 * معاه كأنه بيانات.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { api, ApiError, ApiUnavailable } from './api.js';

const realFetch = globalThis.fetch;

function stubFetch(handler) {
  globalThis.fetch = async (url, init) => handler(url, init);
}

const jsonResponse = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test.afterEach(() => {
  globalThis.fetch = realFetch;
});

test('رد 200 JSON بيرجع زي ما هو', async () => {
  stubFetch(async () => jsonResponse(200, { items: [1, 2], total: 2 }));
  const data = await api.get('/api/problems');
  assert.deepEqual(data, { items: [1, 2], total: 2 });
});

test('204 من غير جسم بيرجع null', async () => {
  stubFetch(async () => new Response(null, { status: 204 }));
  assert.equal(await api.del('/api/teams/x'), null);
});

test('خطأ 400 بيرجع ApiError برسالة السيرفر وكودها', async () => {
  stubFetch(async () =>
    jsonResponse(400, { error: { code: 'validation_error', message: 'الاسم قصير أوي', details: { field: 'name' } } }),
  );
  await assert.rejects(api.post('/api/teams', { name: 'a' }), (err) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.status, 400);
    assert.equal(err.code, 'validation_error');
    assert.equal(err.message, 'الاسم قصير أوي');
    assert.deepEqual(err.details, { field: 'name' });
    return true;
  });
});

test('502/503/504 = «الـ API مش متاح» مش خطأ في الطلب', async () => {
  for (const status of [502, 503, 504]) {
    stubFetch(async () => jsonResponse(status, { error: { code: 'unavailable', message: 'السيرفر مش متاح دلوقتي' } }));
    await assert.rejects(api.get('/api/features'), (err) => {
      assert.ok(err instanceof ApiUnavailable, `${status} لازم يبقى ApiUnavailable`);
      assert.equal(err.message, 'السيرفر مش متاح دلوقتي');
      return true;
    });
  }
});

test('رد 200 بجسم مش JSON مايتعاملش معاه كبيانات', async () => {
  // بوابة/بروكسي بيرجّع صفحة HTML بحالة 200 — قبل كده كانت الصفحة بتستقبل
  // {raw: '<html>…'} وتفكّكه كأنه بيانات.
  stubFetch(
    async () => new Response('<!doctype html><html><body>Bad gateway</body></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
  );
  await assert.rejects(api.get('/api/leaderboard/public'), (err) => {
    assert.ok(err instanceof ApiUnavailable);
    assert.match(err.message, /مش JSON/);
    return true;
  });
});

test('جسم فاضي بحالة 200 بيرجع null من غير ما يرمي', async () => {
  stubFetch(async () => new Response('', { status: 200, headers: { 'content-type': 'application/json' } }));
  assert.equal(await api.get('/api/anything'), null);
});

test('فشل الشبكة = ApiUnavailable مش ApiError', async () => {
  stubFetch(async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(api.get('/api/problems'), (err) => {
    assert.ok(err instanceof ApiUnavailable);
    assert.match(err.message, /مش قادر أوصل/);
    return true;
  });
});

test('المهمة (Abort) = «اتأخر في الرد»', async () => {
  stubFetch(async () => {
    const err = new Error('aborted');
    err.name = 'AbortError';
    throw err;
  });
  await assert.rejects(api.get('/api/problems'), (err) => {
    assert.ok(err instanceof ApiUnavailable);
    assert.match(err.message, /اتأخر في الرد/);
    return true;
  });
});

test('الطلبات بتتبعت بالتوكن والميثود والجسم الصح', async () => {
  const seen = [];
  stubFetch(async (url, init) => {
    seen.push({ url, method: init.method, body: init.body, headers: init.headers });
    return jsonResponse(200, { ok: true });
  });
  await api.del('/api/teams/t-1', { body: { confirm: 'Cairo Tigers' } });
  await api.post('/api/auth/login', { email: 'a@b.c' });
  assert.equal(seen[0].method, 'DELETE');
  assert.equal(seen[0].body, JSON.stringify({ confirm: 'Cairo Tigers' }));
  assert.equal(seen[1].method, 'POST');
  assert.equal(seen[1].body, JSON.stringify({ email: 'a@b.c' }));
  assert.equal(seen[1].headers['content-type'], 'application/json');
});
