import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:5199';
const [lang,theme,w,path] = process.argv.slice(2);
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage'],headless:'new'});
const page = await browser.newPage();
await page.setViewport({width:Number(w),height:844,deviceScaleFactor:2});
await page.goto(BASE+'/',{waitUntil:'domcontentloaded'});
await page.evaluate(([l,t])=>{localStorage.setItem('icpc.lang',l);localStorage.setItem('icpc.theme',t);},[lang,theme]);
await page.goto(BASE+path,{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,1500));
const out = await page.evaluate(()=>{
  const W=window.innerWidth; const off=[];
  for (const el of document.querySelectorAll('*')) {
    const r=el.getBoundingClientRect();
    if (r.width===0) continue;
    if (r.right>W+1||r.left<-1) off.push({tag:el.tagName.toLowerCase(),cls:(el.className||'').toString().slice(0,50),l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),parent:(el.parentElement?.className||'').toString().slice(0,40)});
  }
  return {doc:document.documentElement.scrollWidth,W,off:off.slice(0,8),total:off.length};
});
console.log(JSON.stringify(out));
await page.screenshot({path:`/home/sandbox/shots/topbar-${lang}-${w}.png`, clip:{x:0,y:0,width:Number(w),height:120}});
await browser.close();
