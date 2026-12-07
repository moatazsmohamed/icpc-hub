import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = process.env.OUT || '/downloads';

const shots = [
  { name: '0-landing', path: '/' },
  { name: '1-login', path: '/login' },
  { name: '2-problems', path: '/problems' },
  { name: '3-solve', path: '/problem/electricity-bill' },
  { name: '3b-solve-hint', path: '/problem/electricity-bill', act: 'hint' },
  { name: '3c-solve-submit', path: '/problem/electricity-bill', act: 'submit' },
  { name: '4-coach', path: '/coach' },
  { name: '5-contest', path: '/contest' },
  { name: '6-profile', path: '/profile' },
];

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));

for (const shot of shots) {
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto(BASE + shot.path, { waitUntil: 'networkidle0', timeout: 45000 });
  await new Promise((r) => setTimeout(r, 900));

  if (shot.act === 'hint') {
    const buttons = await page.$$('button');
    for (const b of buttons) {
      const text = await page.evaluate((el) => el.textContent, b);
      if (text && text.includes('افتح')) {
        await b.click();
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 800));
  }

  if (shot.act === 'submit') {
    const buttons = await page.$$('button');
    for (const b of buttons) {
      const text = await page.evaluate((el) => el.textContent, b);
      if (text && text.includes('تسليم')) {
        await b.click();
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  await page.setViewport({ width: 1440, height: Math.min(height, 6000), deviceScaleFactor: 2 });
  await new Promise((r) => setTimeout(r, 500));

  const file = `${OUT}/icpc-${shot.name}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log(`${shot.name}: ${width}x${height} -> ${file}`);
}

await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'no console errors');
