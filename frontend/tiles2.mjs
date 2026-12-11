import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
const res=[]; page.on('response',r=>{if(/tiles\.openfreemap\.org\/planet\//.test(r.url())||/\.pbf/.test(r.url())) res.push([r.status(),r.url().slice(0,120)])});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,10000));
console.log(res.slice(0,10)); console.log('n',res.length);
await browser.close();
