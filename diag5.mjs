import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:5199';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars'],headless:'new'});
const page = await browser.newPage();
await page.setViewport({width:360,height:800,deviceScaleFactor:1});
await page.goto(BASE+'/',{waitUntil:'domcontentloaded'});
await page.evaluate(()=>{localStorage.setItem('icpc.lang','ar');localStorage.setItem('icpc.theme','dark');});
for (const p of ['/login','/']) {
  await page.goto(BASE+p,{waitUntil:'domcontentloaded'});
  await new Promise(r=>setTimeout(r,1200));
  const out = await page.evaluate(()=>{
    const W=window.innerWidth; const res=[];
    for (const el of document.querySelectorAll('.auth, .auth__panel, .auth-card, .landing, .landing__nav, .landing__main, .card, form, .auth__brand')) {
      const r=el.getBoundingClientRect(); if(!r.width) continue;
      res.push({cls:(el.className||'').toString().slice(0,30), left:+r.left.toFixed(1), right:+(W-r.right).toFixed(1), w:+r.width.toFixed(1)});
    }
    return res;
  });
  console.log(p, JSON.stringify(out));
}
await browser.close();
