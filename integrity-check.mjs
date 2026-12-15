import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const DIST = '/tmp/icpc-hub/dist';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  let file = path.join(DIST, url);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  const ext = path.extname(file);
  res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(5288, r));

const REPORT = {
  version: 'integrity-v1', contest_id: 'c1', generated_at: new Date().toISOString(),
  scanned: { submissions: 42, accepted: 31 },
  counts: { high: 2, medium: 1, low: 1 },
  summary_ar: '٢ حالة عالية الخطورة، ١ متوسطة، ١ منخفضة.',
  pairs: [
    { kind: 'code_similarity', severity: 'high', problem_id: 'p1', language: 'cpp', user_ids: ['u1','u2'], submission_ids: ['a1b2c3d4-1111-2222-3333-444455556666','b1b2c3d4-1111-2222-3333-444455556666'], text_score: 98.4, structure_score: 99.1, combined_score: 98.7, corroborated: true, detail_ar: 'نسخ حرفي: نفس الأسماء والترتيب.' },
    { kind: 'code_similarity', severity: 'medium', problem_id: 'p2', language: 'cpp', user_ids: ['u3','u4'], submission_ids: ['c1b2c3d4-1111-2222-3333-444455556666','d1b2c3d4-1111-2222-3333-444455556666'], text_score: 61.2, structure_score: 97.8, combined_score: 79.5, corroborated: false, detail_ar: 'نفس البنية بعد تغيير الأسماء/التنسيق — يحتاج مراجعة بشرية.' }
  ],
  findings: [
    { kind: 'identical_solution', severity: 'high', user_ids: ['u1','u2','u5'], submission_ids: ['a1b2c3d4-1111-2222-3333-444455556666'], detail_ar: 'نفس الحل بالحرف عند ٣ حسابات.' },
    { kind: 'shared_ip', severity: 'medium', ip: '41.32.1.9', user_ids: ['u3','u4'], detail_ar: 'نفس الـIP (41.32.1.9) استُخدم من 2 حسابات في نفس المسابقة.' },
    { kind: 'fast_solve', severity: 'low', user_ids: ['u5'], seconds: 41, detail_ar: 'أول حل مقبول بعد 41 ثانية من بداية المسابقة.' }
  ]
};

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function shot(width, height, lang, name) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((l) => {
    try {
      localStorage.setItem('icpc.session', JSON.stringify({ access_token: 't', refresh_token: 'r', user: { id: 'u0', role: 'admin', email: 'admin@icpc.hub', name: 'Admin' } }));
      sessionStorage.setItem('icpc.lang', l);
    } catch {}
  }, lang);
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', name, m.text().slice(0, 120)); });
  page.on('pageerror', (e) => console.log('PAGEERR', name, String(e).slice(0, 120)));
  page.on('request', (r) => { if (r.url().includes('/api/')) console.log('REQ', name, r.url().slice(0, 90)); });
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (!u.includes('/api/')) return req.continue();
    const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS });
    if (u.includes('/api/admin/integrity/contests/')) return req.respond({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(REPORT) });
    if (u.includes('/api/admin/contests')) return req.respond({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify([{ id: 'c1', name: 'جولة تدريب ١٦ ديسمبر', slug: 'r1' }, { id: 'c2', name: 'محاكاة نهائية', slug: 'r2' }]) });
    return req.respond({ status: 200, headers: CORS, contentType: 'application/json', body: '{}' });
  });
  await page.goto('http://127.0.0.1:5288/admin/integrity?contest=c1', { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  const info = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.innerText ?? '',
    cases: document.querySelectorAll('.ai-case').length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 140),
  }));
  await page.screenshot({ path: '/tmp/audit/' + name + '.png' });
  console.log(name, JSON.stringify(info));
  await page.close();
}
await shot(1280, 900, 'ar', 'integrity-ar-desktop');
await shot(390, 844, 'ar', 'integrity-ar-mobile');
await shot(1280, 900, 'en', 'integrity-en-desktop');
await browser.close();
server.close();
