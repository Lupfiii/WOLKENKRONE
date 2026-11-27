// Original models for the seven kingdoms. Regenerate offline from the repository root.
import { mesh, random, render, rgb, tint } from './raster.mjs';

const palettes = {
  forest: ['#4e8059','#a9ad99','#427b7a','#365e45'],
  desert: ['#b59257','#d6b273','#d6a849','#687752'],
  sakura: ['#879a74','#995451','#354559','#e9acbe'],
  asgard: ['#c5d5d5','#82959b','#496b80','#365968'],
  xibalba: ['#557d4b','#99a284','#5b7f62','#367257'],
  olympus: ['#8eada5','#e7e1c9','#668ea4','#568069'],
  citadel: ['#9a9563','#d7b97a','#e5b85e','#657747'],
};
for (const [index,[realm,palette]] of Object.entries(palettes).entries()) {
  const [grass,stone,roof,leaf]=palette.map(rgb);
  const rand=random(433+index*17), between=(a,b)=>a+(b-a)*rand();
  const model=mesh(), {face,ring,drum,box}=model;
  const count=54, base=ring(0,0,0,51,count,38).map(([x,y,z])=>{
    const r=between(.86,1.1);
    return [x*r,y+between(-1,1),z*r];
  });
  let top=base.map(([x,y,z])=>[x, y+2, z]);
  const lip=top;
  for(const [radius,level] of [[.99,-2],[.84,-9],[.73,-18],[.53,-26],[.31,-36],[.03,-42]]) {
    const lower=base.map(([x,,z])=>[x*radius+between(-2,2),level+between(-4,4),z*radius+between(-2,2)]);
    for(let i=0;i<count;i++) {
      const j=(i+1)%count;
      const rock=rgb(level>-4?'#737965':level>-12?'#7d796b':'#5a6063');
      face([top[i],top[j],lower[j]],tint(rock,between(.74,1.25)));
      face([top[i],lower[j],lower[i]],tint(rock,between(.7,1.23)));
    }
    top=lower;
  }
  let outer=lip;
  for(const radius of [.75,.5,.23,.001]) {
    const inner=base.map(([x,,z])=>[x*radius,3+between(-.6,.6),z*radius]);
    for(let i=0;i<count;i++) {
      const j=(i+1)%count;
      face([outer[i],outer[j],inner[j],inner[i]],tint(grass,between(.93,1.07)));
    }
    outer=inner;
  }
  function tree(x,z,h) {
    drum(x,3,z,.48,h*.63,rgb('#69584a'),5);
    for(let i=0;i<3;i++) {
      const y=4+h*(.21+i*.19);
      if(realm==='sakura'||realm==='xibalba') {
        const rad=h*(.4-i*.065);
        const dx=x+between(-1,1), dz=z+between(-1,1);
        drum(dx,y,dz,rad*.6,rad*.63,tint(leaf,between(.8,1.12)),7,rad);
        drum(dx,y+rad*.63,dz,rad,rad*.65,tint(leaf,between(.95,1.2)),7,.4);
      } else drum(x,y,z,h*(.31-i*.063),h*.45,tint(leaf,between(.75,1.15)),7,.02);
    }
  }
  for(let i=0;i<(realm==='desert'?16:110);i++){
    const a=rand()*Math.PI*2,r=Math.sqrt(between(.34,.89));
    tree(Math.cos(a)*46*r,Math.sin(a)*33*r,between(3,9));
  }
  function tower(x,z,r,h,peak=true) {
    drum(x,3,z,r*1.13,2.2,stone,10);
    drum(x,4,z,r,h,stone,10,r*.92);
    for(const level of [.32,.76,1]) drum(x,3+h*level,z,r,1.15,tint(stone,1.16),10,r*1.06);
    for(let i=0;i<9;i++) {
      const a=i*Math.PI*2/9;
      drum(x+Math.cos(a)*r*.93,h-2,z+Math.sin(a)*r*.93,.48,2.6,rgb('#403e39'),6);
    }
    if(peak) {
      drum(x,h+4,z,r*1.24,r*2.5,roof,10,.16);
      for(const level of [.23,.48,.71]) {
        const rr=r*1.24*(1-level)+.16*level;
        drum(x,h+4+r*2.5*level,z,rr*1.055,.4,tint(roof,1.16),10,rr*.98);
      }
      drum(x,h+4+r*2.5,z,.24,2.5,rgb('#daaf69'),5,.05);
    } else for(let i=0;i<10;i++) {
      const a=i*Math.PI/5;
      box(x+r*.9*Math.cos(a),h+4,z+r*.9*Math.sin(a),1.3,1.3,1.3,stone);
    }
  }
  function temple(x,z,w,levels) {
    for(let i=0;i<levels;i++) {
      const width=w*(1-i/(levels+1));
      box(x,3+i*2.5,z,width,2.5,width*.84,tint(stone,1-i*.015));
      box(x,5+i*2.5,z,width+1,.7,width*.84+1,tint(stone,1.13));
    }
    box(x,3+levels*2.5,z,w*.34,5,w*.25,stone);
    box(x,3+levels*2.5,z+w*.13,w*.12,3,.5,rgb('#3f5346'));
    for(let i=0;i<levels*2;i++) box(x,3+i*1.15,z+w*.5-i*.95,w*.18,1.3,3,stone);
  }
  function hall(x,z,w,h,d) {
    box(x,3,z,w,h,d,stone);
    // Recessed pointed windows and projecting buttresses give the hall a readable facade.
    if(w>8) for(let bay=-2;bay<=2;bay++) {
      const cx=x+bay*w*.17, front=z+d/2+.07, wy=3+h*.38, wh=h*.43, ww=w*.037;
      box(cx-ww*1.7,3,front,ww*.75,h*.87,.85,tint(stone,1.12));
      face([[cx-ww,wy,front],[cx+ww,wy,front],[cx+ww,wy+wh*.72,front],
        [cx,wy+wh,front],[cx-ww,wy+wh*.72,front]],rgb('#3e4948'));
      box(cx,wy,front+.09,.13,wh*.8,.1,tint(stone,1.2));
    }
    const points=[[x-w*.6,3+h,z-d*.58],[x+w*.6,3+h,z-d*.58],[x+w*.6,3+h,z+d*.58],[x-w*.6,3+h,z+d*.58]];
    const l=[x-w*.47,3+h+w*.32,z],r=[x+w*.47,3+h+w*.32,z];
    face([points[0],points[1],r,l],roof);face([points[2],points[3],l,r],roof);
    face([points[1],points[2],r],roof);face([points[3],points[0],l],roof);
  }
  if(realm==='forest'||realm==='citadel') {
    const gold=realm==='citadel';
    box(0,3,0,35,3,23,stone);
    hall(0,-1,19,gold?18:11,11);
    for(const x of [-16,16]) {
      box(x,5,0,2,6,20,stone);
      for(const z of [-10,10]) tower(x,z,3.1,gold?18:12,gold||z<0);
    }
    for(const x of [-8,8]) tower(x,-6,3.4,gold?26:18);
    tower(0,-7,gold?5.3:4.3,gold?40:28);
    box(0,5,10,31,5,2,stone);
    for(let x=-14;x<=14;x+=2.8) box(x,10,10,1.6,1.4,2,stone);
    for(const x of [-4,4]) tower(x,11,2.7,10,false);
    box(0,4,11.2,4,5,1,rgb('#493f35'));
    for(let i=0;i<8;i++) hall(-23+i%3*5,5+Math.floor(i/3)*4,3.7,2.7,3);
  } else if(realm==='desert') {
    for(const [x,z,r] of [[-7,-3,21],[15,8,12],[-22,10,8]]) {
      const steps=Math.floor(r*1.4);
      for(let i=0;i<steps;i++){
        const w=r*1.5*(1-i/steps);
        box(x,3+i*.95,z,w,1,w,tint(stone,between(.92,1.04)));
      }
    }
    for(const x of [-5,5]) drum(x,3,20,1.5,9,stone,4,.72);
  } else if(realm==='sakura') {
    for(const [x,z,w,tiers] of [[0,-3,20,5],[-17,9,12,3],[16,5,11,3]]) {
      for(let i=0;i<tiers;i++) {
        const s=w*(1-i*.125), y=3+i*5.6;
        box(x,y,z,s*.68,4.3,s*.68,stone);
        box(x,y+2,z,s*.74,.5,s*.74,rgb('#e8c99d'));
        drum(x,y+4,z,s*.84,1.6,roof,4,s*.56);
        drum(x,y+5.6,z,s*.56,1.9,roof,4,s*.32);
        for(const dx of [-1,1]) for(const dz of [-1,1]) box(x+dx*s*.57,y+4.1,z+dz*s*.57,.6,1.2,.6,roof);
      }
      drum(x,3+tiers*5.6,z,.6,5,rgb('#e4bc76'),6,.1);
    }
  } else if(realm==='asgard') {
    for(const [x,z,r,h] of [[-14,-11,13,25],[1,-16,10,32],[17,-14,9,21]]) {
      drum(x,2,z,r,h,stone,6,.2);
      drum(x,2+h*.55,z,r*.46,h*.46,rgb('#e5f2f0'),6,.1);
    }
    hall(0,6,23,11,12);
    for(const x of [-16,16]) tower(x,9,3.5,14);
    for(let x=-13;x<=13;x+=1.6) drum(x,3,17,.9,4.6,stone,5,.45);
  } else if(realm==='xibalba') {
    temple(-2,-4,27,7);temple(17,7,14,4);temple(-19,9,11,3);
  } else {
    for(const [x,z,w] of [[0,-4,24],[-17,10,11],[17,9,10]]) {
      for(let i=0;i<3;i++) box(x,3+i*.75,z,w+4-i,.8,w*.66+4-i,stone);
      for(const dz of [-1,1]) for(let i=0;i<7;i++) {
        const px=x+w*(i/6-.5), pz=z+dz*w*.31;
        drum(px,5,pz,w*.034,w*.42,stone,10,w*.03);
        box(px,5+w*.42,pz,w*.093,.7,w*.093,stone);
      }
      box(x,5.6+w*.42,z,w+2,1.4,w*.68+2,stone);
      const a=5.6+w*.42+1.4;
      for(const dz of [-1,1]) face([[x-w*.55,a,z+dz*w*.39],[x+w*.55,a,z+dz*w*.39],[x,a+w*.19,z+dz*w*.39]],stone);
      for(const dx of [-1,1]) face([[x+dx*w*.55,a,z-w*.39],[x,a+w*.19,z-w*.39],[x,a+w*.19,z+w*.39],[x+dx*w*.55,a,z+w*.39]],roof);
    }
  }
  if(['forest','sakura','citadel','xibalba'].includes(realm)) {
    const lipIndex=6;
    const edge=lip[lipIndex];
    const water=rgb('#87bfc0');
    const x=edge[0], z=edge[2];
    const path=[[x-11,3.6,z-7],[x-8,3.7,z-3],[x-3,3.5,z-4],[x,edge[1]+.5,z]];
    for(let i=1;i<path.length;i++) {
      const [a,b,c]=path[i-1], [d,e,f]=path[i];
      face([[a-1,b,c],[a+1,b,c],[d+1,e,f],[d-1,e,f]],water);
    }
    for(let i=0;i<9;i++) {
      const sx=x+(i-4)*.29;
      const drop=17+8*Math.sin(i/8*Math.PI)+rand()*5;
      face([[sx,edge[1]+.5,z],[sx+.27,edge[1]+.5,z],[sx+.15,-drop,z+1],[sx,-drop+2,z+1]],
        tint(water,between(.78,1.26)));
    }
  }
  // Outlying fragments give scale and break the main cliff silhouette.
  for(let i=0;i<8;i++) {
    const a=between(0,6.28),r=between(1.2,3.3);
    const x=Math.cos(a)*between(45,54), z=Math.sin(a)*between(33,41), y=between(-17,-7);
    drum(x,y-r*2,z,.1,r*2,tint(stone,.64),5,r);
    drum(x,y,z,r,r*.3,grass,5,r*.7);
  }
  render(model,'packages/graphics/art/'+realm+'.png');
}
