import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = process.env.OUT || '/downloads';

const shots = [
  { name: 'duel-hub', path: '/duel', width: 1440, height: 900 },
  { name: 'duel-hub-mobile', path: '/duel', width: 390, height: 844 },
  { name: 'duel-active', path: '/duel/d-active', width: 1440, height: 900 },
  { name: 'duel-active-mobile', path: '/duel/d-active', width: 390, height: 844 },
  { name: 'duel-waiting', path: '/duel/d-wait', width: 1440, height: 900 },
  { name: 'duel-done', path: '/duel/d-done', width: 1440, height: 900 },
];

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
});

const page = await browser.newPage();
const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));

await page.evaluateOnNewDocument(() => {
  try {
    localStorage.setItem(
      'icpc.session',
      JSON.stringify({
        access_token: 'test-token',
        refresh_token: 'test-refresh',
        expires_at: Date.now() + 86400000,
        user: { id: 'h', handle: 'moataz', name: 'معتز محمد', role: 'student' },
      }),
    );
  } catch {
    /* ignore */
  }
});

for (const shot of shots) {
  await page.setViewport({ width: shot.width, height: shot.height, deviceScaleFactor: 2 });
  await page.goto(BASE + shot.path, { waitUntil: 'networkidle0', timeout: 45000 });
  await new Promise((r) => setTimeout(r, 1200));

  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  await page.setViewport({ width: shot.width, height: Math.min(height, 4000), deviceScaleFactor: 2 });
  await new Promise((r) => setTimeout(r, 400));

  const file = `${OUT}/icpc-${shot.name}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log(`${shot.name}: ${width}x${height} -> ${file}`);
}

await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'no console errors');
