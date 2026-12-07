import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:5199';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars'],headless:'new'});
const page = await browser.newPage();
await page.setViewport({width:360,height:800,deviceScaleFactor:1});
await page.goto(BASE+'/',{waitUntil:'domcontentloaded'});
await page.evaluate(()=>{localStorage.setItem('icpc.lang','ar');localStorage.setItem('icpc.theme','dark');});
const pages=['/problems','/problem/p1','/coach','/contest','/profile','/login','/problem/nope'];
for (const p of pages) {
  await page.goto(BASE+p,{waitUntil:'domcontentloaded'});
  await new Promise(r=>setTimeout(r,1200));
  const out = await page.evaluate(()=>{
    const W=window.innerWidth;
    const pageEl=document.querySelector('.page');
    const cs=pageEl?getComputedStyle(pageEl):null;
    const tight=[];
    for (const el of document.querySelectorAll('.page > *, .page h1, .page h2, .card, .table-wrap, .page-head')) {
      const r=el.getBoundingClientRect();
      if (r.width===0) continue;
      const left=r.left, right=W-r.right;
      if (Math.min(left,right) < 14) tight.push({tag:el.tagName.toLowerCase(),cls:(el.className||'').toString().slice(0,40),left:+left.toFixed(1),right:+right.toFixed(1)});
    }
    return {W, pagePad: cs?`${cs.paddingLeft}/${cs.paddingRight}`:null, tight:tight.slice(0,6), n:tight.length};
  });
  console.log(p, JSON.stringify(out));
}
await browser.close();
