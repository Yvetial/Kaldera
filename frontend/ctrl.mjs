import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,5000));
const info=await page.evaluate(()=>{
 const el=document.querySelector('.maplibregl-ctrl-bottom-left');
 const scale=document.querySelector('.maplibregl-ctrl-scale');
 const cs=getComputedStyle(el), ss=getComputedStyle(scale);
 const parent=el.parentElement;
 return {ctrl:{pos:cs.position,bottom:cs.bottom,top:cs.top,height:cs.height,rect:el.getBoundingClientRect().toJSON(),parent:parent.className,parentRect:parent.getBoundingClientRect().toJSON()}, scale:{pos:ss.position,rect:scale.getBoundingClientRect().toJSON()}, canvas:document.querySelector('.maplibregl-canvas').getBoundingClientRect().toJSON()};
});
console.log(JSON.stringify(info,null,1));
await browser.close();
