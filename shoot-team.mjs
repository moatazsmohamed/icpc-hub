import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 150)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
await page.setViewport({ width: 1280, height: 1000 });
await page.goto('http://localhost:5199/team', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1200));
const inputs = await page.$$('.tt-member input');
// 3 members: two real handles that took part in contest 1900
const names = ['Himeno', 'Vflower', ''];
const handles = ['HimenoTowa', 'vflower', ''];
for (let i = 0; i < 2; i += 1) {
  await inputs[i * 2].type(names[i]);
  await inputs[i * 2 + 1].type(handles[i]);
}
const contest = await page.$('.tt-form input[inputmode="numeric"]');
await contest.type('1900');
await page.click('.tt-form button[type="submit"]');
await new Promise((r) => setTimeout(r, 22000));
await page.screenshot({ path: '/tmp/shot/team.png', fullPage: true });
console.log('errors', errors.slice(0, 3));
console.log((await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(200, 1100));
await browser.close();
