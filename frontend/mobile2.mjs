import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120))});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,7000));
const info=await page.evaluate(()=>{
 const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
 return {overflow:document.documentElement.scrollWidth>innerWidth, header:q('header'), map:q('.maplibregl-canvas'), inp:q('input'), nav:q('nav[aria-label="Navigasi bawah"]'), cta:[...document.querySelectorAll('a')].find(a=>a.textContent.includes('Buat rencana'))?.getBoundingClientRect().toJSON()};
});
console.log(JSON.stringify(info,null,1));
await page.screenshot({path:'/tmp/new-mobile.png'});
console.log('errors', errs.slice(0,5));
await browser.close();
