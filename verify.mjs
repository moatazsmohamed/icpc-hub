import puppeteer from 'puppeteer-core';

const URL = 'http://localhost:5199/problems';
const API = 'icpc-hub-api.vercel.app';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar','--disable-web-security','--user-data-dir=/tmp/chrome-prof'],
});

// 1) real API, proxied through node so the local preview is not blocked by CORS
const ok = await browser.newPage();
await ok.setViewport({ width: 1280, height: 900 });
await ok.setRequestInterception(true);
ok.on('request', async (req) => {
  const u = req.url();
  if (u.includes(API)) {
    try {
      const r = await fetch(u, { headers: { origin: 'https://icpc-hub.vercel.app' } });
      const body = await r.text();
      await req.respond({
        status: r.status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
        body,
      });
    } catch {
      await req.abort('failed');
    }
  } else {
    await req.continue();
  }
});
await ok.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise((r) => setTimeout(r, 9000));
const okText = await ok.evaluate(() => document.body.innerText);
const headerCount = (okText.match(/(\d+)\s*مسألة مصنّفة/) || [])[1];
const cards = await ok.evaluate(() => document.querySelectorAll('.problem-grid > *').length);
const pager = (okText.match(/بتشوف[\s\S]{0,40}/) || [''])[0].replace(/\s+/g, ' ');
await ok.screenshot({ path: '/tmp/preview-ok.png' });
console.log(JSON.stringify({ state: 'ok', headerCount, cards, pager }));

// 2) API blocked: visible error + retry, never zeros with an endless spinner
const bad = await browser.newPage();
await bad.setViewport({ width: 1280, height: 900 });
await bad.setRequestInterception(true);
bad.on('request', (req) => {
  if (req.url().includes(API)) req.abort('failed');
  else req.continue();
});
await bad.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise((r) => setTimeout(r, 9000));
const badText = await bad.evaluate(() => document.body.innerText);
const retry = await bad.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.innerText.trim() === 'حاول تاني'));
await bad.screenshot({ path: '/tmp/preview-error.png' });
console.log(JSON.stringify({ state: 'api-blocked', retryButton: retry, stillLoading: badText.includes('جاري تحميل المسائل') }));

await browser.close();
