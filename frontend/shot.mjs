import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:960});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error') errs.push(m.text().slice(0,160))});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded', timeout:40000});
await new Promise(r=>setTimeout(r,8000));
const info=await page.evaluate(()=>{
  const q=s=>{const e=document.querySelector(s); if(!e)return null; const r=e.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
  return {header:q('header'), aside:q('aside'), map:q('.maplibregl-canvas'), inputs:[...document.querySelectorAll('input')].map(i=>{const r=i.getBoundingClientRect();return {ph:i.placeholder,w:Math.round(r.width),h:Math.round(r.height)}}), overflow:document.documentElement.scrollWidth>innerWidth, text:document.body.innerText.slice(0,300)};
});
console.log(JSON.stringify(info,null,1));
await page.screenshot({path:'/tmp/new-home.png'});
console.log('errs', errs.slice(0,6));
await browser.close();
