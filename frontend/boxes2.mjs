import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,6000));
const out=await page.evaluate(()=>{
 const r=(s)=>{const e=document.querySelector(s); if(!e)return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}};
 return {main:r('main'), home:r('main > div'), mapWrap:r('.relative.min-h-0.flex-1'), mapCanvas:r('.maplibregl-canvas'), mapDiv:r('.maplibregl-map'), legend:(()=>{const e=[...document.querySelectorAll('p')].find(e=>e.textContent==='PETA CUACA & MEDAN'); return e?r('.pointer-events-none.absolute.bottom-10.left-3'):null})(), scale:r('.maplibregl-ctrl-scale'), ctrlBottom:r('.maplibregl-ctrl-bottom-left'), bodyH:document.body.scrollHeight, innerH:innerHeight};
});
console.log(JSON.stringify(out,null,1));
await browser.close();
