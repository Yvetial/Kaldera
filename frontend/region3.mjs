import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,6000));
const st=()=>page.evaluate(()=>({badge:[...document.querySelectorAll('span')].find(s=>/^\d+$/.test(s.textContent||''))?.textContent, markers:document.querySelectorAll('button[aria-label*="Level"]').length}));
console.log('init',await st());
await page.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Jawa')?.click()});
await new Promise(r=>setTimeout(r,3000)); console.log('jawa',await st());
await page.evaluate(()=>{[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Semua')?.click()});
for (let i=0;i<5;i++){await new Promise(r=>setTimeout(r,1000)); console.log('wait',i,await st())}
await browser.close();
