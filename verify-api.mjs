import fs from 'node:fs';
const TOKEN = fs.readFileSync(process.env.HOME + '/.vault/browserless-api-token-mtzm2225-b284fc/password', 'utf8').trim();
const ENDPOINT = 'https://production-sfo.browserless.io/function?token=' + TOKEN;
const code = `
export default async function ({ page, context }) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto('https://icpc-hub.vercel.app/problems', { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2500));
  const api = await page.evaluate(async () => {
    const t0 = performance.now();
    const r = await fetch('https://icpc-hub-api.vercel.app/api/problems?limit=2');
    const j = await r.json().catch(() => null);
    return { status: r.status, ms: Math.round(performance.now() - t0), items: j && j.items ? j.items.length : null };
  });
  const cards = await page.evaluate(() => document.querySelectorAll('a[href*="/problem"]').length);
  return { errors: errors.slice(0, 3), api, cards };
}
`;
const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, context: {} }) });
console.log(res.ok ? JSON.stringify(await res.json()) : 'FAIL ' + (await res.text()).slice(0, 120));
