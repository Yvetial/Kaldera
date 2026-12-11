import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,150))});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,6000));
// hover first marker via mouse
const box = await page.evaluate(()=>{const b=document.querySelector('button[aria-label*="Anak Krakatau"]'); if(!b) return null; const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}});
if (box) { await page.mouse.move(box.x, box.y); await new Promise(r=>setTimeout(r,700)); }
const card = await page.evaluate(()=>{const d=document.querySelector('[role=tooltip], [data-hover-card]'); if(!d) return null; const r=d.getBoundingClientRect(); return {text:d.innerText.slice(0,200), x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}});
console.log('hover card', card);
await page.screenshot({path:'/tmp/hover.png'});
// navigate detail
await page.goto('http://127.0.0.1:5173/gunung/KRA', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,5000));
const before=await page.evaluate(()=>document.body.innerText.length);
const btn=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>/3D/.test(e.innerText)); if(!b) return null; b.click(); return true});
await new Promise(r=>setTimeout(r,7000));
const after=await page.evaluate(()=>({text:document.body.innerText.slice(0,120), labels:[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).filter(l=>/medan|3D|terrain/i.test(l)), canvas:document.querySelectorAll('.maplibregl-canvas').length}));
console.log('3d clicked', btn, 'before', before, 'after', after);
await page.screenshot({path:'/tmp/detail3d.png'});
console.log('errors', errors.slice(0,8));
await browser.close();
