import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:5199';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars'],headless:'new'});
const page = await browser.newPage();
const res = {};
await page.setViewport({width:1440,height:900,deviceScaleFactor:1});
await page.goto(BASE+'/problems',{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,1500));
res.desktop = await page.evaluate(()=>{
  const t=document.querySelector('.topbar__home'), s=document.querySelector('.sidebar__home');
  return {topbarLink: t?{href:t.getAttribute('href'),label:t.getAttribute('aria-label'),tag:t.tagName}:null,
          sidebarLink: s?{href:s.getAttribute('href'),label:s.getAttribute('aria-label'),tag:s.tagName}:null,
          crumbsText: document.querySelector('.topbar__crumbs')?.innerText.trim()};
});
await page.screenshot({path:'/home/sandbox/shots/logo-1440.png', clip:{x:0,y:0,width:1440,height:90}});
const before = await page.evaluate(()=>performance.timeOrigin);
await page.click('.topbar__home');
await new Promise(r=>setTimeout(r,600));
res.clickDesktop = await page.evaluate((b)=>({path:location.pathname, sameDocument: performance.timeOrigin===b}), before);
await page.setViewport({width:390,height:844,deviceScaleFactor:2});
await page.goto(BASE+'/coach',{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,1400));
res.mobile = await page.evaluate(()=>{
  const t=document.querySelector('.topbar__home');
  const r=t?.getBoundingClientRect();
  return {link: t?{href:t.getAttribute('href'),label:t.getAttribute('aria-label')}:null,
          rect: r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null,
          crumbs: document.querySelector('.topbar__crumbs')?.innerText.trim(),
          overflow: document.documentElement.scrollWidth-window.innerWidth};
});
await page.screenshot({path:'/home/sandbox/shots/logo-390.png', clip:{x:0,y:0,width:390,height:70}});
const before2 = await page.evaluate(()=>performance.timeOrigin);
await page.click('.topbar__home');
await new Promise(r=>setTimeout(r,600));
res.clickMobile = await page.evaluate((b)=>({path:location.pathname, sameDocument: performance.timeOrigin===b}), before2);
console.log(JSON.stringify(res,null,1));
await browser.close();
