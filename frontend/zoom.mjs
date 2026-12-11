import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.goto('http://127.0.0.1:5173/gunung/KRA', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,4000));
await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>/3D/.test(e.innerText)); b?.click()});
await new Promise(r=>setTimeout(r,10000));
const rect=await page.evaluate(()=>{const c=document.querySelector('[aria-label*="Visualisasi medan"]'); if(!c)return null; const r=c.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}});
console.log('rect',rect);
await page.screenshot({path:'/tmp/d3.png'});
if(rect){const st=await sharp('/tmp/d3.png').extract({left:rect.x,top:rect.y,width:rect.w,height:rect.h}).stats(); console.log('map stats', st.channels.map(c=>({mean:Math.round(c.mean),stdev:Math.round(c.stdev)})));}
await browser.close();
