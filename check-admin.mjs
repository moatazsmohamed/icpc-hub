import fs from 'node:fs';
const TOKEN = fs.readFileSync(process.env.HOME + '/.vault/browserless-api-token-mtzm2225-b284fc/password', 'utf8').trim();
const ENDPOINT = 'https://production-sfo.browserless.io/function?token=' + TOKEN;
const code = `
export default async function ({ page, context }) {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 100)); });
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto('https://icpc-hub.vercel.app/admin/integrity', { waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2500));
  const info = await page.evaluate(() => ({
    url: location.pathname,
    h1: document.querySelector('h1')?.innerText ?? '',
    text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 120),
  }));
  const shot = await page.screenshot({ encoding: 'base64' });
  return { errors: errors.slice(0, 3), info, shot };
}
`;
const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, context: {} }) });
const d = await res.json();
if (d.shot) fs.writeFileSync('/tmp/audit/live-admin-visitor.png', Buffer.from(d.shot, 'base64'));
console.log(JSON.stringify({ errors: d.errors, info: d.info }));
