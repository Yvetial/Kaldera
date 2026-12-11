import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,7000));
const boxes=await page.evaluate(()=>[...document.querySelectorAll('button[aria-label*="Level"]')].filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&r.x>236&&r.x<1200}).slice(0,4).map(b=>{const r=b.getBoundingClientRect();return {label:b.getAttribute('aria-label'),x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}}));
console.log(boxes);
if(boxes[0]){ await page.mouse.move(boxes[0].x,boxes[0].y); await new Promise(r=>setTimeout(r,900)); }
const card=await page.evaluate(()=>{const d=document.querySelector('[role=dialog][aria-label^="Ringkasan"]'); if(!d)return null; const r=d.getBoundingClientRect(); return {label:d.getAttribute('aria-label'),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),text:d.innerText.slice(0,160)}});
console.log('card', card);
await page.screenshot({path:'/tmp/hover.png'});
await browser.close();
