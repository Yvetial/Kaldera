import sharp from 'sharp';
const {data,info}=await sharp('/tmp/home2.png').raw().toBuffer({resolveWithObject:true});
const {width,channels}=info;
const px=(x,y)=>{const i=(y*width+x)*channels;return [data[i],data[i+1],data[i+2]]};
const rows=[];
for(let y=200;y<800;y+=100){const row=[];for(let x=250;x<1420;x+=140){const [r,g,b]=px(x,y);row.push(`${r},${g},${b}`);}rows.push(y+': '+row.join(' | '));}
console.log(rows.join('\n'));
