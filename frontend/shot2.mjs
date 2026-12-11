import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,9000));
await page.screenshot({path:'/tmp/home2.png'});
const stats=await sharp('/tmp/home2.png').stats();
console.log('channels', stats.channels.map(c=>({mean:Math.round(c.mean),min:c.min,max:c.max,stdev:Math.round(c.stdev)})));
console.log('text', (await page.evaluate(()=>document.body.innerText.slice(0,300))));
// click a marker
const labels=await page.$$eval('button[aria-label*="Level"]', els=>els.slice(0,3).map(e=>e.getAttribute('aria-label')));
console.log('markers', labels);
const marker=await page.$('button[aria-label*="Level"]');
if(marker){ await marker.click(); await new Promise(r=>setTimeout(r,700)); await page.screenshot({path:'/tmp/home3.png'}); console.log('after click dialogs', await page.$$eval('[role=dialog]', els=>els.map(e=>e.getAttribute('aria-label')))); }
await browser.close();
