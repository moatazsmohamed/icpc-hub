import fs from 'node:fs';
const TOKEN = fs.readFileSync(process.env.HOME + '/.vault/browserless-api-token-mtzm2225-b284fc/password', 'utf8').trim();
const ENDPOINT = 'https://production-sfo.browserless.io/function?token=' + TOKEN;
const code = `
export default async function ({ page, context }) {
  const { url, lang, width, height } = context;
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 160)));
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  if (lang === 'en') await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('icpc.lang', 'en'); } catch (e) {} });
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2500));
  const info = await page.evaluate(() => ({
    len: document.body.innerText.length,
    scrollW: document.documentElement.scrollWidth,
    docW: document.documentElement.clientWidth,
    red: document.querySelectorAll('.cf-error, .cm-note--error').length,
    h1: (document.querySelector('h1') || {}).innerText || '',
    text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 260),
  }));
  const shot = await page.screenshot({ fullPage: false, encoding: 'base64' });
  return { errors, info, shot };
}
`;
async function check(path, lang, w, h, name) {
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, context: { url: 'https://icpc-hub.vercel.app' + path, lang, width: w, height: h } }) });
  if (!res.ok) { console.log(name, 'FAIL', (await res.text()).slice(0, 120)); return; }
  const d = await res.json();
  if (d.shot) fs.writeFileSync('/tmp/audit/' + name + '.png', Buffer.from(d.shot, 'base64'));
  console.log(JSON.stringify({ name, errors: d.errors, len: d.info.len, overflow: d.info.scrollW - d.info.docW, red: d.info.red, h1: d.info.h1.slice(0, 40) }));
}
await check('/security', 'ar', 1280, 900, 'v5-security-ar');
await check('/security', 'en', 1280, 900, 'v5-security-en');
await check('/security', 'ar', 390, 844, 'v5-security-mobile');
await check('/community', 'ar', 390, 844, 'v5-community-mobile');
await check('/team', 'ar', 1280, 900, 'v5-team');
await check('/team', 'en', 390, 844, 'v5-team-en-mobile');
