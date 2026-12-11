import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
const responses=[]; const failures=[];
page.on('response', r=>{ if (/openfreemap|planet|fonts/.test(r.url())) responses.push([r.status(), r.url().slice(0,110)])});
page.on('requestfailed', r=>failures.push([r.url().slice(0,120), r.failure()?.errorText]));
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,9000));
const info = await page.evaluate(() => {
  const markers=[...document.querySelectorAll('button[aria-label*="Level"]')].slice(0,4).map(b=>({label:b.getAttribute('aria-label'), left:b.style.left, top:b.style.top}));
  const canvas=document.querySelector('.maplibregl-canvas');
  return {markers, canvas: canvas?{w:canvas.width,h:canvas.height, cls:canvas.className}:null, mapContainer: !!document.querySelector('.maplibregl-map')};
});
console.log(JSON.stringify(info,null,2));
console.log('responses', responses.slice(0,12));
console.log('failed', failures.slice(0,8));
await browser.close();
