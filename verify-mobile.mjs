import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const lang of ['en', 'ar']) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  if (lang === 'en') await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('icpc.lang', 'en'); } catch (e) {} });
  await page.goto('http://localhost:5199/team', { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1500));
  const m = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, docW: document.documentElement.clientWidth, inputs: [...document.querySelectorAll('.tt-member input')].map((i) => Math.round(i.getBoundingClientRect().width)) }));
  console.log(lang, 'overflow:', m.scrollW - m.docW, 'input widths:', m.inputs.join(','));
  await page.screenshot({ path: '/tmp/audit/team-mobile-fixed-' + lang + '.png' });
  await page.close();
}
await browser.close();
