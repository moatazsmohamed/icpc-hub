import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });

async function visit(url, { wait = 9000, shot, hover } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 160)); });
  await page.setViewport({ width: 1280, height: 1000 });
  await page.goto(url, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, wait));
  if (hover) {
    const dot = await page.$('.cf-dot--wrong, .cf-dot--accepted');
    if (dot) { await dot.hover(); await new Promise((r) => setTimeout(r, 600)); }
  }
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  const text = await page.evaluate(() => document.body.innerText);
  console.log('==', url.split('5199')[1], '| errors:', errors.length ? errors.slice(0, 2) : 'none');
  console.log('   ', text.replace(/\s+/g, ' ').slice(300, 900));
  await page.close();
}

const base = 'http://localhost:5199/cf-postmortem';
await visit(`${base}?handles=HimenoTowa&contest=1900&members=Himeno`, { shot: '/tmp/shot/cf-report.png', hover: true, wait: 12000 });
await visit(`${base}?handles=zzz_not_a_real_handle_9911&contest=1900`, { shot: '/tmp/shot/cf-badhandle.png', wait: 9000 });
await visit(`${base}?handles=HimenoTowa&contest=99999999`, { shot: '/tmp/shot/cf-badcontest.png', wait: 9000 });
await visit(`${base}?handles=tourist&contest=1900`, { shot: '/tmp/shot/cf-empty.png', wait: 12000 });
await browser.close();
