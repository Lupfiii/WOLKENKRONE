// Offline orthographic triangle renderer. Positive y is height, positive z faces the camera.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

export function random(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const tint = (color, factor) => color.map(c => Math.min(255, c * factor));
const dot = (a, b) => a.reduce((v, n, i) => v + n * b[i], 0);
const minus = (a, b) => a.map((n, i) => n - b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => a.map(v => v / Math.hypot(...a));

export function mesh() {
  const triangles = [];
  function face(points, color) {
    for (let i = 1; i < points.length - 1; i++) triangles.push({ p: [points[0], points[i], points[i+1]], color });
  }
  function ring(x,y,z,r,n=8,rz=r,angle=Math.PI/4) {
    return Array.from({length:n}, (_,i) => {
      const a = angle + Math.PI*2*i/n;
      return [x + r*Math.cos(a),y,z + rz*Math.sin(a)];
    });
  }
  function sides(top, bottom, color) {
    for (let i=0; i<top.length; i++) {
      const j=(i+1)%top.length;
      face([top[i],top[j],bottom[j],bottom[i]], color);
    }
  }
  function drum(x,y,z,r,height,color,n=8,topRadius=r,rz=r) {
    const lower=ring(x,y,z,r,n,rz), upper=ring(x,y+height,z,topRadius,n,rz*topRadius/r);
    sides(upper,lower,color);
    face(upper,color);
  }
  function box(x,y,z,w,h,d,color) {
    const base=[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
    const top=base.map(([a,b,c]) => [a,b+h,c]);
    sides(top,base,color);
    face(top,color);
  }
  return { triangles,face,ring,sides,drum,box };
}

function project(triangles, direction, focus, size, span, paint) {
  const right=unit(cross([0,1,0],direction)), up=cross(direction,right);
  const depth=new Float32Array(size*size).fill(-Infinity);
  const scale=size/span;
  function screen(p) {
    const v=minus(p,focus);
    return [size/2+dot(v,right)*scale,size/2-dot(v,up)*scale,dot(v,direction)];
  }
  for (const triangle of triangles) {
    const [a,b,c]=triangle.p.map(screen);
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if (Math.abs(area)<0.001) continue;
    let normal=unit(cross(minus(triangle.p[1],triangle.p[0]),minus(triangle.p[2],triangle.p[0])));
    if (dot(normal,direction)<0) normal=normal.map(v=>-v);
    const shade=paint?.(triangle,normal);
    const maxX=Math.min(size-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));
    const maxY=Math.min(size-1,Math.ceil(Math.max(a[1],b[1],c[1])));
    const minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));
    for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
      const u=((x+.5-a[0])*(c[1]-a[1])-(y+.5-a[1])*(c[0]-a[0]))/area;
      const v=((b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]))/area;
      if(u<0||v<0||u+v>1) continue;
      const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]);
      const index=y*size+x;
      if(z<=depth[index]) continue;
      depth[index]=z;
      shade?.(index,u,v);
    }
  }
  return { depth,screen };
}

export function render(model, file) {
  const size=1024, light=unit([-.55,1,.36]), focus=[0,8,0];
  const shadows=project(model.triangles,light,focus,size,145);
  const pixels=Buffer.alloc(size*size*4);
  project(model.triangles,unit([.43,.48,1]),focus,size,134,(triangle,normal) => {
    const [a,b,c]=triangle.p.map(shadows.screen);
    const diffuse=Math.max(0,dot(normal,light));
    return (i,u,v) => {
      const sx=Math.round(a[0]+u*(b[0]-a[0])+v*(c[0]-a[0]));
      const sy=Math.round(a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));
      const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]);
      const lit=shadows.depth[sy*size+sx]>z+.45 ? .18 : 1;
      const grain=((Math.imul(i,2654435761)>>>24)/255-.5)*.035;
      for (let k=0;k<3;k++) {
        const ambient=[.46,.51,.59][k]+Math.max(0,normal[1])*.16;
        pixels[i*4+k]=Math.min(255,triangle.color[k]*(ambient+lit*diffuse*[.69,.60,.49][k]+grain));
      }
      pixels[4*i+3]=255;
    };
  });
  png(file,size,size,pixels);
}

export function png(file,width,height,pixels) {
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height,4); header[8]=8; header[9]=6;
  function chunk(type,data) {
    const bytes=Buffer.concat([Buffer.from(type),data]);
    let crc=-1;
    for(const value of bytes) { crc^=value; for(let b=0;b<8;b++) crc=(crc>>>1)^((crc&1)*0xedb88320); }
    const buffer=Buffer.alloc(data.length+12);
    buffer.writeUInt32BE(data.length); bytes.copy(buffer,4); buffer.writeUInt32BE((~crc)>>>0,buffer.length-4);
    return buffer;
  }
  const scan=Buffer.alloc(height*(width*4+1));
  for(let y=0;y<height;y++) {
    const start=y*(width*4+1);
    scan[start]=1;
    for(let x=0;x<width*4;x++) scan[start+x+1]=pixels[y*width*4+x]-(x<4?0:pixels[y*width*4+x-4]);
  }
  writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]));
}
