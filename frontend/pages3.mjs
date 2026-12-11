import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1280,height:900});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error') errs.push(m.text().slice(0,120))});
for (const route of ['/gunung/KRA','/rencana','/peringatan','/paket-offline','/sumber?code=KRA','/pengelola/masuk']) {
  errs.length=0;
  await page.goto('http://127.0.0.1:5173'+route, {waitUntil:'domcontentloaded'});
  await new Promise(r=>setTimeout(r,3500));
  const info=await page.evaluate(()=>({h1:document.querySelector('h1')?.innerText, overflow:document.documentElement.scrollWidth>innerWidth, headerBg:getComputedStyle(document.querySelector('header')).backgroundColor, bodyBg:getComputedStyle(document.body).backgroundColor, text:document.body.innerText.slice(0,90)}));
  console.log(route, JSON.stringify(info), errs.slice(0,2));
  await page.screenshot({path:'/tmp/page'+route.replace(/[^a-z0-9]/gi,'_')+'.png'});
}
await browser.close();
