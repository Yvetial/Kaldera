import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,4000));
console.log(await page.evaluate(()=>{
 const p=document.querySelector('.maplibregl-control-container');
 const m=document.querySelector('.maplibregl-map');
 return {pOuter:p.outerHTML.slice(0,200), pcs:(({position,display,inset,top,bottom,height})=>({position,display,inset,top,bottom,height}))(getComputedStyle(p)), mcs:(({position,height})=>({position,height}))(getComputedStyle(m)), chain:[...document.querySelectorAll('.maplibregl-ctrl-bottom-left')].map(e=>e.parentElement.className)};
}));
await browser.close();
