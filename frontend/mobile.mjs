import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,120))});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,7000));
const info=await page.evaluate(()=>{
  const q=s=>{const e=document.querySelector(s); if(!e)return null; const r=e.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
  const nav=[...document.querySelectorAll('nav a')].map(e=>({t:e.innerText.trim().slice(0,20), r:Math.round(e.getBoundingClientRect().height)}));
  return {overflow:document.documentElement.scrollWidth>window.innerWidth, sw:document.documentElement.scrollWidth, overlay:q('.absolute.inset-x-3.top-3'), input:q('input'), nav, map:q('.maplibregl-canvas'), bottom:q('nav')};
});
console.log(JSON.stringify(info,null,2));
await page.screenshot({path:'/tmp/kaldera-mobile.png'});
console.log('errors', errors.slice(0,5));
await browser.close();
