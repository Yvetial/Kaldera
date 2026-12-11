import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,7000));
const out=await page.evaluate(()=>{
 const r=(s)=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
 return {legend:r('.pointer-events-none.absolute.bottom-10.left-3'), scale:r('.maplibregl-ctrl-scale'), controls:[...document.querySelectorAll('button[aria-label*="peta"]')].map(e=>{const b=e.getBoundingClientRect();return {y:Math.round(b.y),h:Math.round(b.height)}}), attr:r('.absolute.bottom-1.right-2'), nav:r('nav[aria-label="Navigasi bawah"]'), inp:r('input')};
});
console.log(JSON.stringify(out,null,1));
await page.screenshot({path:'/tmp/new-mobile.png'});
await browser.close();
