import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1280,height:900});
const errors=[];
page.on('console', m => { if (m.type()==='error') errors.push(m.text().slice(0,180)); });
page.on('pageerror', e => errors.push('PAGEERROR '+e.message.slice(0,180)));
const routes=['/','/gunung/KRA','/jalur/1','/bandingkan?trails=1,2','/peringatan','/rencana?gunung=KRA&jalur=1','/paket-offline','/sumber?code=KRA','/bantuan','/pengelola/masuk','/pengelola','/rencana/tidak-ada'];
for (const route of routes) {
  errors.length=0;
  await page.goto('http://127.0.0.1:5173'+route, {waitUntil:'domcontentloaded', timeout:40000});
  await new Promise(r=>setTimeout(r,4500));
  const info=await page.evaluate(()=>({h1:[...document.querySelectorAll('h1')].map(e=>e.innerText.trim()).slice(0,3), h2:document.querySelectorAll('h2').length, textLen:document.body.innerText.length, overflow:document.documentElement.scrollWidth>window.innerWidth, buttons:document.querySelectorAll('button').length}));
  console.log(route, JSON.stringify(info), 'errors:', errors.slice(0,3));
  await page.screenshot({path:'/tmp/route'+route.replace(/[^a-z0-9]/gi,'_')+'.png', fullPage:false});
}
await browser.close();
