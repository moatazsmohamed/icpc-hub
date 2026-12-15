import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const DIST = '/tmp/icpc-hub/dist';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  let file = path.join(DIST, url);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(5299, r));
const CONTESTS = { items: [{ id: 'c1', name: 'محاكاة JudgeCraft 2026', slug: 'r1' }] };
const BALLOONS = { pending: [
  { key: 't1|p1', team_id: 'aaaabbbb-1111', problem_id: 'p1p1p1p1', submission_id: 's1', accepted_at: '2026-12-16T16:14:00.000Z', color: '#e5484d', status: 'pending' },
  { key: 't2|p2', team_id: 'ccccdddd-2222', problem_id: 'p2p2p2p2', submission_id: 's2', accepted_at: '2026-12-16T16:22:00.000Z', color: '#3ddc97', status: 'pending' }
], delivered: [], total: 2 };
const TEAM = { team: { id: 't1', name: 'runtime error' } };
const LIVE = { contest_id: 'c1', members: [
  { member_id: 'u1', name: 'أحمد', on: 'p1', last_at: '2026-12-16T16:20:00.000Z', attempts: 4, accepted: 1, active: true, idle_minutes: 3 },
  { member_id: 'u2', name: 'منى', on: 'p1', last_at: '2026-12-16T16:10:00.000Z', attempts: 3, accepted: 0, active: true, idle_minutes: 13 },
  { member_id: 'u3', name: 'كريم', on: null, last_at: null, attempts: 0, accepted: 0, active: false, idle_minutes: null }
], trap: { problem_id: 'p9', attempts: 11, accepted: 1, solved_teams: 1, solve_rate: 0.09 },
  coverage: [{ problem_id: 'p1', count: 2 }],
  advice: ['2 أعضاء على نفس المسألة (p1) — واحد يكفي، والباقي يروح لمسألة تانية.', 'المسألة المصيدة عندها 11 محاولة ونسبة حل 9% — سيبوا حد عليها بس.'] };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function shot(pathname, width, height, name, lang = 'ar') {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.evaluateOnNewDocument((l) => {
    localStorage.setItem('icpc.session', JSON.stringify({ access_token: 't', refresh_token: 'r', user: { id: 'u0', role: 'admin', email: 'a@b.co', name: 'Admin' } }));
    sessionStorage.setItem('icpc.lang', l);
  }, lang);
  await page.setRequestInterception(true);
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
  page.on('request', (req) => {
    const u = req.url();
    if (!u.includes('/api/')) return req.continue();
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: CORS });
    const body = u.includes('/balloons') ? BALLOONS
      : u.includes('/api/admin/contests') ? CONTESTS
      : u.includes('/api/teams/mine') ? TEAM
      : u.includes('/live') ? LIVE : {};
    return req.respond({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto('http://127.0.0.1:5299' + pathname, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  const info = await page.evaluate(() => ({ h1: document.querySelector('h1')?.innerText ?? '', cases: document.querySelectorAll('.ai-case').length, balloons: document.querySelectorAll('.ai-balloon').length, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  await page.screenshot({ path: `/tmp/audit/${name}.png` });
  console.log(name, JSON.stringify(info));
  await page.close();
}
await shot('/admin/balloons?contest=c1', 1280, 900, 'balloons-ar-desktop');
await shot('/admin/balloons?contest=c1', 390, 844, 'balloons-ar-mobile');
await shot('/team/live?contest=c1', 390, 844, 'captain-ar-mobile');
await browser.close(); server.close();
