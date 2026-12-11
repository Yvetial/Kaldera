import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,6000));
const z=()=>page.evaluate(()=>{const m=window.__kalderaMap; return m?{zoom:+m.getZoom().toFixed(2),center:m.getCenter().toArray().map(v=>+v.toFixed(2))}:null});
console.log('init', await z());
await page.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Jawa')?.click()});
await new Promise(r=>setTimeout(r,2000)); console.log('jawa', await z());
await page.screenshot({path:'/tmp/jawa3.png'});
await page.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Semua')?.click()});
await new Promise(r=>setTimeout(r,2000)); console.log('semua', await z());
// hover marker with trails, wait for card risk
const marker=await page.$('button[aria-label*="Anak Krakatau"]');
if(marker){const b=await marker.boundingBox(); await page.mouse.move(b.x+b.width/2,b.y+b.height/2); await new Promise(r=>setTimeout(r,6500));}
const card=await page.evaluate(()=>{const d=document.querySelector('[role=dialog][aria-label^="Ringkasan"]'); if(!d)return null; const r=d.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),text:d.innerText}});
console.log(JSON.stringify(card,null,1));
await page.screenshot({path:'/tmp/hover3.png'});
await browser.close();
