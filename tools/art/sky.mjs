// Painted cloud field and distant ridgelines sampled once, outside the show runtime.
import { random,png } from './raster.mjs';
const rand=random(2371), n=256, grid=Float32Array.from({length:n*n},rand);
const fade=v=>v*v*(3-2*v);
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=v=>Math.max(0,Math.min(1,v));
function noise(x,y) {
  const i=Math.floor(x),j=Math.floor(y),u=fade(x-i),v=fade(y-j);
  const at=(dx,dy)=>grid[((i+dx)&255)+256*((j+dy)&255)];
  return mix(mix(at(0,0),at(1,0),u),mix(at(0,1),at(1,1),u),v);
}
function field(x,y) {
  let value=0,weight=.53;
  for(let i=0;i<6;i++){
    value+=noise(x,y)*weight;
    x=x*2.07+18.3;y=y*2.01-7.7;weight*=.48;
  }
  return value;
}
const width=1600,height=900, pixels=Buffer.alloc(width*height*4);
for(let x=0;x<width;x++){
  const u=x/width, ridges=[0,1,2].map(i=>.68+i*.08-(.04+Math.abs(u-.61)*.29)*field(u*(5+i)+112*i,14+i));
  for(let y=0;y<height;y++){
    const v=y/height;
    const glow=Math.exp(-((u-.69)**2*13+(v-.43)**2*5));
    const sky=clamp(v*1.55);
    let r=8+sky*42+glow*106,g=22+sky*52+glow*79,b=32+sky*53+glow*39;
    const cirrus=clamp((field(u*4+v*7+37,v*17)-.46)*2.6);
    r+=cirrus*(10+29*glow);g+=cirrus*11;b+=cirrus*9;
    for(let i=0;i<3;i++) if(v>ridges[i]){
      const shade=1-(v-ridges[i])*2;
      r=(56-10*i+glow*49)*shade;g=(77-9*i+glow*32)*shade;b=(84-8*i+glow*18)*shade;
    }
    const f=field(u*6+field(u*3,v*5)*2,v*13+48);
    const cloud=clamp((v-.58)*3+(f-.5)*4);
    const edge=clamp((f-.35)*2.4);
    const illumination=glow*60+edge*34;
    r=mix(r,34+illumination,cloud);g=mix(g,57+illumination*.9,cloud);b=mix(b,69+illumination*.72,cloud);
    const grain=(rand()-.5)*2.1;
    const i=(y*width+x)*4;
    pixels[i]=r+grain;pixels[i+1]=g+grain;pixels[i+2]=b+grain;pixels[i+3]=255;
  }
}
png('packages/graphics/art/sky.png',width,height,pixels);
