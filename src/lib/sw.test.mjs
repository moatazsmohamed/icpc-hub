/**
 * اختبار سلوك الـ service worker الحقيقي (public/sw.js) من غير متصفح:
 * بنشغّل الملف في نطاق فيه `self` و`caches` و`fetch` مزيّفين، وبعدين بنبعتله
 * أحداث التثبيت والتفعيل والطلبات زي ما المتصفح بيعمل بالظبط.
 *
 * اللي بنتأكد منه: الهيكل بيتكاش، التنقّل أوفلاين بيرجع آخر HTML، مسائل
 * البنك بتتفتح أوفلاين، وبيانات المستخدم عمرها ما بتتكاش.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ORIGIN = 'https://icpc-hub.test';
const SOURCE = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

function absolute(url) {
  return new URL(url, ORIGIN).href;
}

function makeCaches() {
  const stores = new Map();

  function makeCache() {
    const entries = new Map();
    return {
      async match(request) {
        const key = absolute(typeof request === 'string' ? request : request.url);
        return entries.get(key) ?? undefined;
      },
      async put(request, response) {
        const key = absolute(typeof request === 'string' ? request : request.url);
        entries.set(key, response);
      },
      async add(request) {
        const url = absolute(typeof request === 'string' ? request : request.url);
        const response = await currentFetch(new Request(url));
        if (!response || !response.ok) throw new Error(`add failed: ${url}`);
        entries.set(url, response);
      },
      entries,
    };
  }

  return {
    async open(name) {
      if (!stores.has(name)) stores.set(name, makeCache());
      return stores.get(name);
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name) {
      return stores.delete(name);
    },
    stores,
  };
}

let currentFetch = () => Promise.reject(new Error('offline'));

function boot({ fetchImpl } = {}) {
  currentFetch = fetchImpl ?? (() => Promise.reject(new Error('offline')));
  const listeners = new Map();
  const claimed = [];
  const self = {
    location: { origin: ORIGIN },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    skipWaiting: async () => {},
    clients: { claim: async () => claimed.push(true) },
  };
  const caches = makeCaches();
  const run = new Function('self', 'caches', 'fetch', 'Response', 'Request', 'URL', SOURCE);
  run(self, caches, (...args) => currentFetch(...args), Response, Request, URL);

  const dispatch = async (type, event) => {
    const handlers = listeners.get(type) ?? [];
    await Promise.all(handlers.map((handler) => handler(event)));
  };

  const waitFor = async (type) => {
    const waits = [];
    await dispatch(type, { waitUntil: (promise) => waits.push(promise) });
    await Promise.all(waits);
  };

  const request = async (url, { mode = 'cors', method = 'GET' } = {}) => {
    const event = { request: { url: absolute(url), method, mode } };
    event.respondWith = (promise) => {
      event.response = promise;
    };
    await dispatch('fetch', event);
    if (!event.response) return { handled: false };
    return { handled: true, response: await event.response };
  };

  return { self, caches, waitFor, request, claimed, listeners };
}

const okHtml = (body) => () => Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }));

test('التثبيت بيكاش هيكل التطبيق، والتفعيل بيمسح الكاش القديم', async () => {
  const seen = [];
  const sw = boot({
    fetchImpl: (request) => {
      seen.push(request.url);
      return Promise.resolve(new Response('ok', { status: 200 }));
    },
  });

  await sw.waitFor('install');
  const shell = await sw.caches.open('icpc-hub-v1-shell');
  const keys = [...shell.entries.keys()];
  assert.ok(keys.includes(absolute('/index.html')), 'لازم /index.html يتكاش');
  assert.ok(keys.includes(absolute('/manifest.webmanifest')), 'لازم الـ manifest يتكاش');
  assert.ok(seen.length >= 8, 'كل ملفات الهيكل اتحمّلت');

  // كاش قديم من إصدار سابق لازم يتمسح
  await sw.caches.open('icpc-hub-v0-shell');
  await sw.waitFor('activate');
  assert.ok(!(await sw.caches.keys()).includes('icpc-hub-v0-shell'), 'الكاش القديم اتمسح');
  assert.equal(sw.claimed.length, 1, 'الـ service worker خد الصفحات المفتوحة');
});

test('لو ملف واحد في الهيكل فشل، التثبيت بيكمّل بالباقي', async () => {
  const sw = boot({
    fetchImpl: (request) =>
      request.url.endsWith('/favicon.ico')
        ? Promise.reject(new Error('missing'))
        : Promise.resolve(new Response('ok', { status: 200 })),
  });
  await sw.waitFor('install');
  const shell = await sw.caches.open('icpc-hub-v1-shell');
  const keys = [...shell.entries.keys()];
  assert.ok(!keys.includes(absolute('/favicon.ico')));
  assert.ok(keys.includes(absolute('/index.html')));
});

test('التنقّل أوفلاين بيرجع آخر HTML محفوظ بدل صفحة المتصفح', async () => {
  const sw = boot({ fetchImpl: okHtml('shell-html') });
  await sw.waitFor('install');

  const online = await sw.request('/problems', { mode: 'navigate' });
  assert.equal(online.handled, true);
  assert.equal(await online.response.text(), 'shell-html');

  currentFetch = () => Promise.reject(new Error('offline'));
  const offline = await sw.request('/review', { mode: 'navigate' });
  assert.equal(offline.handled, true);
  assert.equal(offline.response.status, 200);
  assert.equal(await offline.response.text(), 'shell-html', 'الصفحة المحفوظة هي اللي اترجعت');
});

test('من غير أي كاش، التنقّل أوفلاين بيرجع صفحة شرح أوفلاين مفهومة', async () => {
  const sw = boot();
  const offline = await sw.request('/review', { mode: 'navigate' });
  assert.equal(offline.handled, true);
  const html = await offline.response.text();
  assert.match(html, /مفيش اتصال/);
  assert.match(html, /dir="rtl"/);
});

test('مسألة اتفتحت قبل كده بتتفتح أوفلاين، والرد الجديد بيتكاش في الخلفية', async () => {
  let body = '{"slug":"sum","title":"Sum"}';
  const sw = boot({
    fetchImpl: () => Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })),
  });
  await sw.waitFor('install');

  const first = await sw.request('/api/problems/sum');
  assert.equal(first.handled, true);
  assert.equal(await first.response.text(), body);

  // تحديث في الخلفية: الرد القديم بيتخدم فورًا، والكاش بيتحدّث
  body = '{"slug":"sum","title":"Sum (updated)"}';
  const second = await sw.request('/api/problems/sum');
  assert.equal(await second.response.text(), '{"slug":"sum","title":"Sum"}');
  await new Promise((resolve) => setTimeout(resolve, 10));

  currentFetch = () => Promise.reject(new Error('offline'));
  const offline = await sw.request('/api/problems/sum');
  assert.equal(offline.response.status, 200);
  assert.equal(await offline.response.text(), '{"slug":"sum","title":"Sum (updated)"}', 'الكاش اتحدّث في الخلفية');
});

test('مسألة ما اتفتحتش قبل كده أوفلاين بترجع خطأ مفهوم للواجهة', async () => {
  const sw = boot();
  const offline = await sw.request('/api/problems/never-opened');
  assert.equal(offline.handled, true);
  assert.equal(offline.response.status, 503);
  const payload = await offline.response.json();
  assert.equal(payload.error.code, 'offline');
});

test('بيانات المستخدم مش بتتكاش ولا بتتعرض لأي رد محلي', async () => {
  const sw = boot({ fetchImpl: () => Promise.resolve(new Response('{"items":[]}', { status: 200 })) });
  await sw.waitFor('install');

  for (const path of [
    '/api/submissions/mine',
    '/api/auth/me',
    '/api/contests',
    '/api/teams/mine',
    '/api/leaderboard',
    '/api/reviews?submission_id=x',
  ]) {
    const result = await sw.request(path);
    assert.equal(result.handled, false, `${path} لازم يمشي على الشبكة بس`);
  }

  const data = await sw.caches.open('icpc-hub-v1-data');
  assert.equal(data.entries.size, 0, 'كاش البيانات فاضي');
});

test('ملفات البناء بتتخدم من الكاش الأول، والـ POST مابيتلمسش', async () => {
  let hits = 0;
  const sw = boot({
    fetchImpl: () => {
      hits += 1;
      return Promise.resolve(new Response('console.log(1)', { status: 200 }));
    },
  });

  const first = await sw.request('/assets/index-abc123.js');
  assert.equal(first.handled, true);
  await first.response.text();
  const second = await sw.request('/assets/index-abc123.js');
  assert.equal(second.handled, true);
  assert.equal(hits, 1, 'الملف اتجاب من الشبكة مرة واحدة بس');

  const post = await sw.request('/api/submissions', { method: 'POST' });
  assert.equal(post.handled, false, 'التسليم بيمشي على الشبكة دايمًا');
});

test('مسائل الـ API على دومين تاني بتتكاش (بيانات المسائل مش من نفس الدومين)', async () => {
  let body = '{"slug":"sum"}';
  const sw = boot({
    fetchImpl: () => Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })),
  });
  await sw.waitFor('install');

  const apiOrigin = 'https://icpc-hub-api.test';
  const first = await sw.request(`${apiOrigin}/api/problems/sum`);
  assert.equal(first.handled, true, 'طلب المسألة لازم يتكاش مهما كان الدومين');
  assert.equal(await first.response.text(), body);

  currentFetch = () => Promise.reject(new Error('offline'));
  const offline = await sw.request(`${apiOrigin}/api/problems/sum`);
  assert.equal(offline.response.status, 200);
  assert.equal(await offline.response.text(), body, 'المسألة المحفوظة اترجعت أوفلاين');

  // بيانات مستخدم على نفس دومين الـ API عمرها ما تتكاش
  const userData = await sw.request(`${apiOrigin}/api/submissions/mine`);
  assert.equal(userData.handled, false);
});

test('أي طلب تاني على دومين خارجي مش بتتدخل فيه', async () => {
  const sw = boot();
  for (const url of ['https://cdn.example.com/app.js', 'https://example.com/page', 'https://cdn.example.com/logo.png']) {
    const event = { request: { url, method: 'GET', mode: 'cors' } };
    event.respondWith = () => {
      event.handled = true;
    };
    await sw.listeners.get('fetch')[0](event);
    assert.equal(event.handled, undefined, `${url} مش من شغلنا`);
  }
});
