import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,7000));
const boxes=await page.evaluate(()=>{
 const b=(s)=>{const e=document.querySelector(s); if(!e)return null; const r=e.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
 const byText=(t)=>{const e=[...document.querySelectorAll('div,p,span,button')].find(e=>e.children.length===0&&e.textContent?.trim()===t); if(!e)return null; const r=e.closest('div')?.getBoundingClientRect(); return r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null};
 return {legend:byText('PETA CUACA & MEDAN'), badges:[...document.querySelectorAll('.pointer-events-none.absolute.right-3.top-3 span')].map(e=>{const r=e.getBoundingClientRect();return {t:e.textContent.trim(),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width)}}), attr:byText('Peta: OpenFreeMap · © OpenStreetMap contributors · Cuaca: Open-Meteo CC-BY 4.0 · Data contoh'), controls:[...document.querySelectorAll('button[aria-label*="peta"], button[aria-label*="Indonesia"], button[aria-label*="lokasi"], button[aria-label*="label"]')].map(e=>{const r=e.getBoundingClientRect();return {a:e.getAttribute('aria-label'),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width)}}), scale:document.querySelector('.maplibregl-ctrl-scale')?.getBoundingClientRect().toJSON(), nav:document.querySelector('nav[aria-label="Navigasi bawah"]')?.getBoundingClientRect().toJSON()};
});
console.log(JSON.stringify(boxes,null,1));
// hover Merbabu/KRA marker
const marker = await page.evaluateHandle(()=>[...document.querySelectorAll('button[aria-label*="Anak Krakatau"]')][0]);
if(marker){ const b=await marker.asElement().boundingBox(); await page.mouse.move(b.x+b.width/2,b.y+b.height/2); await new Promise(r=>setTimeout(r,900)); }
await page.screenshot({path:'/tmp/hover-new.png'});
const card=await page.evaluate(()=>{const d=document.querySelector('[role=dialog][aria-label^="Ringkasan"]'); if(!d)return null; const r=d.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),text:d.innerText}});
console.log('card',JSON.stringify(card,null,1));
await browser.close();
