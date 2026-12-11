import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.goto('http://127.0.0.1:5173/', {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,8000));
await page.screenshot({path:'/tmp/home2.png'});
const img=sharp('/tmp/home2.png');
for (const [name,region] of Object.entries({mapCenter:{left:600,top:400,width:120,height:120}, header:{left:300,top:60,width:120,height:30}, sidebar:{left:0,top:300,width:100,height:100}, overlay:{left:250,top:95,width:200,height:30}})) {
  const {data,info}=await img.clone().extract(region).raw().toBuffer({resolveWithObject:true});
  let r=0,g=0,b=0,n=0; for(let i=0;i<data.length;i+=info.channels){r+=data[i];g+=data[i+1];b+=data[i+2];n++;}
  console.log(name, {r:Math.round(r/n),g:Math.round(g/n),b:Math.round(b/n)});
}
const boxes=await page.evaluate(()=>{
 const q=(s)=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
 return {search: q('header input'), overlayBar: q('.pointer-events-auto.rounded-lg'), listAside: [...document.querySelectorAll('aside')].map(e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}}), legend: q('.absolute.inset-x-0.bottom-0')};
});
console.log(JSON.stringify(boxes,null,1));
await browser.close();
