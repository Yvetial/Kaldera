import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,6000));
await page.evaluate(()=>{const b=document.querySelector('button[aria-label*="Anak Krakatau"]'); b?.click()});
await new Promise(r=>setTimeout(r,1500));
const out=await page.evaluate(()=>{
 const d=document.querySelector('[role=dialog][aria-label^="Ringkasan"]'); if(!d)return null; const r=d.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),text:d.innerText.slice(0,200),overflow:document.documentElement.scrollWidth>innerWidth};
});
console.log(out);
await page.screenshot({path:'/tmp/mobile-card.png'});
await browser.close();
