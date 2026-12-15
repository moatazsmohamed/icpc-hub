import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
async function visit(url, { wait = 8000, shot } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(url, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, wait));
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  const text = await page.evaluate(() => document.body.innerText);
  console.log('==', url.split('5199')[1], '|', text.slice(text.indexOf('اعمل التحليل') + 12).replace(/\s+/g, ' ').slice(0, 180));
  await page.close();
}
const base = 'http://localhost:5199/cf-postmortem';
await visit(`${base}?handles=zzznotrealhandle99&contest=1900`, { shot: '/tmp/shot/cf-badhandle.png' });
await visit(`${base}?handles=HimenoTowa&contest=9999999`, { shot: '/tmp/shot/cf-badcontest.png', wait: 9000 });
await browser.close();
