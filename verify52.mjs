import fs from 'node:fs';
const TOKEN = fs.readFileSync(process.env.HOME + '/.vault/browserless-api-token-mtzm2225-b284fc/password', 'utf8').trim();
const ENDPOINT = 'https://production-sfo.browserless.io/function?token=' + TOKEN;
const code = `
export default async function ({ page, context }) {
  const { url, lang, width, height, q } = context;
  const errors = []; const bad = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 140)));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(0, 90)); });
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  if (lang === 'en') await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('icpc.lang', 'en'); } catch (e) {} });
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2500));
  const before = await page.evaluate(() => ({
    h1: (document.querySelector('h1') || {}).innerText || '',
    cards: document.querySelectorAll('a[href*="/problem"], .pb-card, .problem-card').length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    inputs: [...document.querySelectorAll('input')].map((i) => i.type + ':' + (i.placeholder || '').slice(0, 24)),
  }));
  const typed = await page.evaluate((q) => {
    const el = document.querySelector("input");
    if (!el) return 'no-input';
    el.focus(); el.value = q; el.dispatchEvent(new Event('input', { bubbles: true }));
    return 'ok';
  }, q);
  await new Promise((r) => setTimeout(r, 3500));
  const after = await page.evaluate(() => ({
    cards: document.querySelectorAll('a[href*="/problem"], .pb-card, .problem-card').length,
    text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 120),
  }));
  const shot = await page.screenshot({ fullPage: false, encoding: 'base64' });
  return { errors: errors.slice(0, 4), bad: bad.slice(0, 4), before, typed, after, shot };
}
`;
async function check(path, lang, w, h, name, q) {
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, context: { url: 'https://icpc-hub.vercel.app' + path, lang, width: w, height: h, q } }) });
  if (!res.ok) { console.log(name, 'FAIL', (await res.text()).slice(0, 140)); return; }
  const d = await res.json();
  if (d.shot) fs.writeFileSync('/tmp/audit/' + name + '.png', Buffer.from(d.shot, 'base64'));
  console.log(JSON.stringify({ name, errors: d.errors, bad: d.bad, before: d.before, typed: d.typed, after: d.after }));
}
await check('/problems', 'ar', 390, 844, 'v52-problems-ar-mobile', "' OR 1=1 --");
await check('/problems', 'en', 1280, 900, 'v52-problems-en-desktop', "' OR 1=1 --");
