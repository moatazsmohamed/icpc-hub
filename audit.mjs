import fs from 'node:fs';

const TOKEN = fs.readFileSync(process.env.HOME + '/.vault/browserless-api-token-mtzm2225-b284fc/password', 'utf8').trim();
const ENDPOINT = 'https://production-sfo.browserless.io/function?token=' + TOKEN;

const PAGES = ['/', '/start', '/problems', '/contest', '/practice', '/leaderboard', '/community', '/path', '/post-mortem', '/cf-postmortem', '/login', '/submissions'];

const code = `
export default async function ({ page, context }) {
  const { url, lang, width, height } = context;
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)));
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  if (lang === 'en') {
    await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('icpc.lang', 'en'); } catch (e) {} });
  }
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2500));
  const metrics = await page.evaluate(() => {
    const docW = document.documentElement.clientWidth;
    const scrollW = document.documentElement.scrollWidth;
    const offenders = [];
    const clipped = [];
    const smallTaps = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.visibility === 'hidden') continue;
      const scrollable = ['auto', 'scroll'].includes(style.overflowX);
      if (!scrollable && (r.right > docW + 2 || r.left < -2)) {
        offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 50), left: Math.round(r.left), right: Math.round(r.right), text: (el.innerText || '').trim().slice(0, 40) });
      }
      if (!scrollable && el.scrollWidth > el.clientWidth + 4 && style.textOverflow !== 'ellipsis' && el.children.length === 0 && (el.innerText || '').trim()) {
        clipped.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), sw: el.scrollWidth, cw: el.clientWidth, text: (el.innerText || '').trim().slice(0, 30) });
      }
      if (['BUTTON', 'A', 'INPUT', 'SELECT'].includes(el.tagName)) {
        if (r.height < 28 && r.width > 0) smallTaps.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), h: Math.round(r.height), text: (el.innerText || '').trim().slice(0, 24) });
      }
    }
    return { docW, scrollW, offenders: offenders.slice(0, 6), clipped: clipped.slice(0, 6), smallTaps: smallTaps.slice(0, 6), title: document.title, bodyLen: document.body.innerText.length };
  });
  const shot = await page.screenshot({ fullPage: false, encoding: 'base64' });
  return { errors, metrics, shot };
}
`;

async function audit(url, lang, width, height, name) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, context: { url, lang, width, height } }),
  });
  if (!res.ok) return { name, error: 'HTTP ' + res.status + ': ' + (await res.text()).slice(0, 160) };
  const data = await res.json();
  if (data.shot) fs.writeFileSync('/tmp/audit/' + name + '.png', Buffer.from(data.shot, 'base64'));
  return { name, errors: data.errors, metrics: data.metrics };
}

const mode = process.argv[2] || 'mobile';
const lang = process.argv[3] || 'ar';
const width = mode === 'mobile' ? 390 : 1280;
const height = mode === 'mobile' ? 844 : 900;
const results = [];
for (const p of PAGES) {
  const name = mode + '-' + lang + '-' + (p === '/' ? 'home' : p.replace(/^\//, '').replace(/\//g, '-'));
  const r = await audit('https://icpc-hub.vercel.app' + p, lang, width, height, name);
  results.push(r);
  const m = r.metrics || {};
  console.log(JSON.stringify({ page: p, err: (r.errors || []).length, first: (r.errors || [])[0] || null, overflow: m.scrollW ? m.scrollW - m.docW : null, off: (m.offenders || [])[0] || null, clip: (m.clipped || [])[0] || null, tap: (m.smallTaps || [])[0] || null, len: m.bodyLen || null, fail: r.error || null }));
}
fs.writeFileSync('/tmp/audit/results-' + mode + '-' + lang + '.json', JSON.stringify(results, null, 1));
