import puppeteer from 'puppeteer-core';
const API='icpc-hub-api.vercel.app';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();
const log=[];
p.on('console',m=>log.push('console:'+m.text().slice(0,160)));
p.on('requestfailed',r=>log.push('failed:'+r.url().slice(0,80)+' '+r.failure()?.errorText));
await p.setRequestInterception(true);
p.on('request',async(req)=>{
  const u=req.url();
  if(u.includes(API)){
    try{
      const r=await fetch(u,{headers:{origin:'https://icpc-hub.vercel.app'}});
      const body=await r.text();
      log.push('proxied:'+u.slice(30,90)+' -> '+r.status+' '+body.length);
      await req.respond({status:r.status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});
    }catch(e){log.push('proxyerr:'+u.slice(30,90)+' '+e.message);await req.abort('failed');}
  } else await req.continue();
});
await p.goto('http://localhost:5199/problems',{waitUntil:'domcontentloaded',timeout:60000});
await new Promise(r=>setTimeout(r,9000));
const t=await p.evaluate(()=>document.body.innerText);
console.log(log.slice(0,25).join('\n'));
console.log('---TEXT---');
console.log(t.split('\n').filter(x=>x.trim()).slice(0,14).join(' | ').slice(0,600));
await b.close();
