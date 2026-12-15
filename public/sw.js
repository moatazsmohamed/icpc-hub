/* ============================================================
   ICPC Hub — service worker
   الهدف: المنصة تفضل مقروءة في القاعة لو النت قطع.

   الاستراتيجية:
     • هيكل التطبيق (HTML + أيقونات + manifest): بيتكاش وقت التثبيت.
     • التنقّل بين الصفحات: الشبكة الأول، ولو فشلت بنخدم آخر نسخة محفوظة
       من الـ HTML (التطبيق SPA، فكل المسارات بترجع نفس الملف).
     • ملفات البناء (/assets, /brand, /fonts): الكاش الأول — أسماؤها فيها
       بصمة الإصدار، فأي نشرة جديدة بتيجي بأسماء جديدة.
     • مسائل البنك (والمصادر والجراف): نخدم المحفوظ فورًا وبنحدّثه في الخلفية،
       فالمسألة اللي اتفتحت قبل كده بتتفتح أوفلاين.

   ملاحظة: بيانات المسائل بتيجي من دومين الـ API (api.icpc-hub…)، مش من نفس
   دومين الموقع — فكاش المسائل بيمشي بمسار الطلب مهما كان الدومين. المسارات
   دي عامة ومفيش فيها أي بيانات مستخدم.

   اللي عمدًا مش بيتكاش: أي بيانات مستخدم — التسليمات، الجلسة، الفرق،
   المسابقات، المراجعات، الترتيب. الصفحات دي محتاجة شبكة، وده مقصود.

   ملاحظة صيانة: لو قائمة SHELL_URLS اتغيّرت، غيّر VERSION عشان الكاش القديم
   يتمسح ويتحمّل الجديد.
   ============================================================ */

const VERSION = 'icpc-hub-v1';
const SHELL_CACHE = VERSION + '-shell';
const ASSET_CACHE = VERSION + '-assets';
const DATA_CACHE = VERSION + '-data';

const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/theme-init.js',
  '/favicon.ico',
  '/favicon-192.png',
  '/favicon-512.png',
  '/apple-touch-icon.png',
];

// مسارات عامة (مفيش فيها بيانات مستخدم) — دي اللي بنكاشها.
const CACHEABLE_API_PREFIXES = ['/api/problems', '/api/graph/', '/api/resources'];

const OFFLINE_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ICPC Hub — مفيش نت</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    background: #0b0f14; color: #f4f7fa;
    font-family: Cairo, 'Segoe UI', system-ui, sans-serif; line-height: 1.9; }
  main { max-width: 420px; text-align: center; }
  h1 { font-size: 20px; margin: 0 0 10px; }
  p { margin: 0 0 14px; color: #9aa7b2; font-size: 14px; }
  a { display: inline-block; padding: 10px 18px; border-radius: 999px;
    background: #22d3ae; color: #04231d; font-weight: 700; text-decoration: none; }
  code { font-family: ui-monospace, Menlo, monospace; }
</style>
</head>
<body>
<main>
  <h1>مفيش اتصال بالإنترنت</h1>
  <p>الصفحة دي مش محفوظة على الجهاز. أي صفحة أو مسألة فتحتها قبل كده بتتفتح أوفلاين،
     والتسليم محتاج نت.</p>
  <p>No connection. Pages and problems you opened before still work offline; submitting needs a network.</p>
  <a href="/">حاول تاني · Try again</a>
</main>
</body>
</html>`;

function sameOrigin(url) {
  const origin = (self.location && self.location.origin) || url.origin;
  return url.origin === origin;
}

function isCacheableApi(url) {
  return CACHEABLE_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

function isStaticAsset(url) {
  if (url.pathname.startsWith('/assets/')) return true;
  if (url.pathname.startsWith('/brand/') || url.pathname.startsWith('/fonts/')) return true;
  return /\.(?:js|css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf)$/i.test(url.pathname);
}

function offlineHtmlResponse() {
  return new Response(OFFLINE_HTML, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

function offlineJsonResponse() {
  return new Response(
    JSON.stringify({ error: { code: 'offline', message: 'مفيش اتصال بالإنترنت' } }),
    { status: 503, headers: { 'content-type': 'application/json; charset=utf-8' } },
  );
}

/* ============ استراتيجيات ============ */

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      // كل مسارات الـ SPA بترجع نفس الـ HTML: بنحفظه تحت /index.html.
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch (error) {
    const cached = (await cache.match('/index.html')) || (await cache.match('/'));
    if (cached) return cached;
    return offlineHtmlResponse();
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(DATA_CACHE);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  if (cached) return cached;

  const fresh = await network;
  if (fresh) return fresh;
  return offlineJsonResponse();
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    return offlineHtmlResponse();
  }
}

/* ============ دورة الحياة ============ */

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // ملف واحد فاشل مايوقفش تثبيت الـ service worker كله.
      await Promise.all(
        SHELL_URLS.map((url) => cache.add(url).catch(() => undefined)),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, ASSET_CACHE, DATA_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  // مسائل البنك والمصادر: بمسارها مهما كان الدومين (الـ API على دومين تاني).
  if (isCacheableApi(url)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // الباقي لازم يكون على نفس دومين الموقع.
  if (!sameOrigin(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
  // الباقي (بيانات المستخدم والـ POST) بيمشي على الشبكة زي ما هو.
});
