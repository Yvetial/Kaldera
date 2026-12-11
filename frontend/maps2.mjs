import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,4000));
console.log(await page.evaluate(()=>[...document.querySelectorAll('.maplibregl-map')].map(e=>({cls:e.className,rect:e.getBoundingClientRect().toJSON(),cs:{pos:getComputedStyle(e).position,h:getComputedStyle(e).height,inset:getComputedStyle(e).inset}}))));
await browser.close();
