import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:5199';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars'],headless:'new'});
const page = await browser.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:1});
await page.goto(BASE+'/',{waitUntil:'domcontentloaded'});
await page.evaluate(()=>{localStorage.setItem('icpc.lang','en');localStorage.setItem('icpc.theme','light');});
await page.goto(BASE+'/coach',{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,1600));
const out = await page.evaluate(()=>{
  const W=window.innerWidth;
  const scrollableAncestor = (el) => {
    let p = el.parentElement;
    while (p) {
      const cs = getComputedStyle(p);
      if (['auto','scroll','hidden'].includes(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) return p;
      p = p.parentElement;
    }
    return null;
  };
  const off = [];
  for (const el of document.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    if (r.right > W + 0.5 || r.left < -0.5) {
      if (scrollableAncestor(el)) continue;
      off.push({tag: el.tagName.toLowerCase(), cls: (el.className||'').toString().slice(0,60), l:+r.left.toFixed(1), r:+r.right.toFixed(1), w:+r.width.toFixed(1), parent:(el.parentElement?.className||'').toString().slice(0,40)});
    }
  }
  return {doc:document.documentElement.scrollWidth, body:document.body.scrollWidth, W, off: off.slice(0,12), total: off.length};
});
console.log(JSON.stringify(out,null,1));
await browser.close();
