// Coordinates are metres, with Y up and +Z north.
export const {abs,min,max,round,floor,sqrt,sin,cos,atan2,hypot,PI,random}=Math;
export const TAU=PI*2,clamp=(x,a,b)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
export const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
export const diff=(a,b)=>atan2(sin(a-b),cos(a-b));
export const rng=s=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
export const shore=(x,z)=>{const a=atan2(z,x);return 98+sin(a*5)*3.2+sin(a*9)*2.15+cos(a*13)*1.9};
export const towns=[
 {name:'RELAY RIDGE',x:-42,z:40,col:0xe17842},
 {name:'PALM PORT',x:44,z:38,col:0x168aaa},
 {name:'SUN QUARRY',x:43,z:-41,col:0xeaad36},
 {name:'LAGUNA',x:-42,z:-42,col:0x27a386}
];
export const routes=[[-42,-42,-42,40],[-42,40,44,38],[44,38,43,-41],[43,-41,-42,-42],[-42,-42,0,0],[0,0,44,38],[43,-41,0,0],[-42,40,0,0],[0,0,1,-84]];
export function road(x,z){
 for(const [a,b,c,d] of routes){
  const u=c-a,v=d-b,f=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v),0,1);
  if((x-a-u*f)**2+(z-b-v*f)**2<9.3)return true
 }
 return false
}
const hills=[[-3,58,20,29,7.8],[-57,0,25,15,7.2],[60,0,27,15,6],[4,-55,18,20,5.6],[2,5,16,16,4.6],[-15,-11,10,8,2.4],[20,9,9,12,2.8]];
function height(x,z){
 const margin=shore(x,z)-hypot(x,z);
 let h=2.4;
 for(let [a,b,w,d,y] of hills){
  const f=clamp((1-hypot((x-a)/w,(z-b)/d))*1.42,0,1);h+=y*f*f*(3-2*f)
 }
 if(margin<12)h=mix(-2.2,h,clamp((margin+11)/23,0,1));
 return h
}
export const cell=2.5,N=100;
const terrain=new Float32Array((N+1)**2);
for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)terrain[i+j*(N+1)]=height(i*cell-125,j*cell-125);
export function land(x,z){
 const i=(x+125)/cell,j=(z+125)/cell,u=floor(i),v=floor(j);
 if(u<0||v<0||u>=N||v>=N)return -2.2;
 const n=u+v*(N+1),dx=i-u,dz=j-v;
 const a=terrain[n],b=terrain[n+1],c=terrain[n+N+1],d=terrain[n+N+2];
 return dx+dz<=1?a+(b-a)*dx+(c-a)*dz:d+(c-d)*(1-dx)+(b-d)*(1-dz)
}
export const objects=[],houses=[],trees=[],rocks=[],pickups=[],details=[];
let index=new Map();
const key=(i,j)=>i+j*128;
export function near(x,z){return index.get(key(floor(x/5),floor(z/5)))||EMPTY}
const EMPTY=[];
function indexBox(b){
 for(let i=floor((b.x0-1)/5);i<=floor((b.x1+1)/5);i++)for(let j=floor((b.z0-1)/5);j<=floor((b.z1+1)/5);j++){
  let k=key(i,j);if(!index.has(k))index.set(k,[]);index.get(k).push(b)
 }
}
export function bounds(x,y,z,w,h,d){return {x,y,z,w,h,d,x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0:y,y1:y+h}}
function add(x,y,z,w,h,d,col,kind='wall'){
 let b=Object.assign(bounds(x,y,z,w,h,d),{kind,col});
 objects.push(b);indexBox(b);return b
}
function deco(x,y,z,w,h,d,col){details.push({x,y,z,w,h,d,col})}
function home(x,z,col,wide){
 const y=land(x,z),w=wide?12:9,d=wide?9:7,a=w/2,b=d/2,roof=y+3.65;
 houses.push({x,y,z,w,d,col,roof});
 let wall=(u,v,t,l,h,s,c=0xffedce)=>add(x+u,y+v,z+t,l,h,s,c);
 // Walk-through entrances and pairs of open windows
 for(const i of [-1,1]){
  wall(0,2.55,i*b,w,.9,.26,col);
  for(const sign of [-1,1]){
    const m=(a-1.05)/2;
    wall(sign*(m+1.05),0,i*b,2*m,.97,.26);
    for(const f of [1,-1])wall(sign*(1.05+m+f*(m-.765/2)),.97,i*b,.765,1.58,.26);
    deco(x+sign*(1.05+m),y+.92,z+i*b,2*m-.91,.1,.45,0x60493f);
  }
  wall(i*a,0,0,.26,1,d);wall(i*a,2.5,0,.26,.95,d,col);
  for(const j of [-1,1])wall(i*a,1,j*(b+1.15)*.5,.26,1.5,b-1.15);
  deco(x+i*a,y+.95,z,.43,.1,2.55,0x715047);
  for(let j of [-1,1])deco(x+j*(a+1.05)*.5,y+.08,z+i*(b+.15),a-1.05,.24,.075,0x9b8471);
  for(let j of [-1,1])deco(x+i*a,y,z+b*j,.37,3.6,.37,col)
 }
 wall(0,3.4,0,w+.48,.25,d+.48,0x576672);
 deco(x,roof-.065,z,w+.57,.08,d+.57,0xe8ece6);
 wall(-a,3.65,0,.24,.64,d,0x8f9b9b);
 for(const sign of [1,-1])wall(-.82,3.65,sign*b,w-1.6,.57,.24,0x9ba9aa);
 // Exterior stairs along the east face. Leave a gap in the parapet at the landing.
 for(let j=0;j<12;j++){
   const top=(j+1)*3.65/12;
   wall(a+1.17,0,-b+.32+j*.535,1.95,top,.54,0xb7c3bd)
 }
 wall(a+1.17,0,2.89,1.95,3.65,1.3,0xa6b7b7);
 pickups.push([x-1.65,z+.12,y],[x+1.78,z-1.3,y],[x-.2,z+1.25,roof]);
}
const rnd=rng(33561);
for(const [n,t] of towns.entries()){
 const {x,z,col}=t;
 home(x-11,z+9,col,true);home(x+10,z-10,col,false);
 for(let f of [-1,1]){
   add(x+9*f,2.4,z+14*f,11,1.58,.44,0xc4b9a2);
   add(x+15*f,2.4,z+9*f,.44,1.58,10,0xc4b9a2);
 }
 for(const [a,b] of [[3,6],[6,6],[-6,-6],[-11,-7],[9,8],[7,-3],[-9,2]]){
  const X=x+a,Z=z+b,h=rnd()>.7?2.45:1.24;
  add(X,land(X,Z),Z,1.4,h,1.4,0xc48a4a,'crate');
  pickups.push([X+1.62,Z])
 }
 pickups.push([x,z],[x+1,z+7],[x-1,z-8],[x-5,z+1],[x+8,z+1])
}
// A broken redoubt at the high point
for(let i of [-1,1]){
 const x=i*5,z=5;
 add(x,land(x,z)-.25,z,.62,1.76,6,0xaab5b7);
 add(i*3.6,land(i*3.6,5+i*4),5+i*4,3.45,1.45,.42,0xa8a294);
}
for(let i=0;i<5;i++)pickups.push([i*1.35-2.7,5+sin(i)*2]);
for(let j=0;j<450;j++){
 const x=rnd()*186-93,z=rnd()*186-93;
 if(hypot(x,z)>90||road(x,z)||towns.some(t=>abs(t.x-x)<20&&abs(t.z-z)<19)||near(x,z).some(b=>abs(b.x-x)<b.w/2+2.8&&abs(b.z-z)<b.d/2+2.8))continue;
 const y=land(x,z);
 if(j%4===1){
   const r=.84+rnd()*1.5,h=r*.97;
   rocks.push({x,y,z,r,h});add(x,y-.25,z,r*1.56,h+.22,r*1.33,0,'rock');
 }else if(j%9===0){
   add(x,y,z,1.45,1.3,1.45,0xc78742,'crate');pickups.push([x+1.58,z])
 }else{
   const h=4+rnd()*5.3;
   trees.push({x,y,z,h,palm:rnd()<.77});add(x,y-.25,z,.55,h+.13,.55,0,'tree');
 }
}
for(let i=0;i<90;i++){
 let a=rnd()*TAU,d=10+sqrt(rnd())*81,x=sin(a)*d,z=cos(a)*d;
 if(!near(x,z).some(b=>overlap(b,x,z,.65)))pickups.push([x,z]);
}
export function overlap(b,x,z,r){return x>b.x0-r&&x<b.x1+r&&z>b.z0-r&&z<b.z1+r}
export function floorAt(x,z,y=99,r=.21){
 let h=land(x,z);
 for(const b of near(x,z))if(b.y1<=y&&b.y1>h&&overlap(b,x,z,r))h=b.y1;
 return h
}
export function obstructed(x,y,z,h=1.86,r=.34){
 for(const b of near(x,z))if(b.y0<y+h&&b.y1>y+.345&&overlap(b,x,z,r))return true;return false
}
// Uniform slab intersection for shots, visibility and swept camera checks.
export function intersect(o,v,b,pad=0){
 let t=0,end=1e6;
 const ix=1/(v.x||1e-10),iy=1/(v.y||1e-10),iz=1/(v.z||1e-10);
 let a=(b.x0-pad-o.x)*ix,d=(b.x1+pad-o.x)*ix;
 t=max(t,min(a,d));end=min(end,max(a,d));if(t>end)return Infinity;
 a=(b.z0-pad-o.z)*iz;d=(b.z1+pad-o.z)*iz;
 t=max(t,min(a,d));end=min(end,max(a,d));if(t>end)return Infinity;
 a=(b.y0-pad-o.y)*iy;d=(b.y1+pad-o.y)*iy;
 return max(t,min(a,d))<=min(end,max(a,d))?max(t,min(a,d)):Infinity
}
export function direction(yaw,pitch=0){return {x:sin(yaw)*cos(pitch),y:sin(pitch),z:cos(yaw)*cos(pitch)}}
export function offset(o,v,t){return {x:o.x+v.x*t,y:o.y+v.y*t,z:o.z+v.z*t}}
export function unit(from,to){const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z,l=hypot(x,y,z)||.0001;return {x:x/l,y:y/l,z:z/l,l}}
let rayId=0;
export function cast(o,v,length,walls,pad=0){
 let t=length,hit=null;
 for(const b of walls){let d=intersect(o,v,b,pad);if(d<t){hit=b;t=d}}
 const id=++rayId,step=pad?.24:1.24;
 for(let d=0;d<=t+step;d+=step){
   const f=min(t,d),x=o.x+v.x*f,z=o.z+v.z*f;
   for(const b of near(x,z)){
     if(b.trace===id)continue;
     b.trace=id;let l=intersect(o,v,b,pad);if(l<t){t=l;hit=b}
   }
   if(f>=t)break;
   if(o.y+v.y*f<land(x,z)+pad){
     let lo=max(0,f-step),hi=f;
     for(let j=0;j<5;j++){let m=(lo+hi)*.5;if(o.y+v.y*m<land(o.x+v.x*m,o.z+v.z*m)+pad)hi=m;else lo=m}
     t=lo;hit=null;break
   }
 }
 return {t,hit}
}

for(const t of towns){
 const x=t.x-11,z=t.z-11;
 add(x,land(x,z),z,1.12,10,1.12,0x536475,'tower')
}

// Shared by collision, navigation, the map and the scene builder.
export const beacon={x:1,z:-84,name:'SOUTH LIGHT'};
export const landmarks=[...towns,beacon,{x:0,z:5,name:'HILL FORT'}];
add(beacon.x,land(beacon.x,beacon.z),beacon.z,3.35,15.9,3.35,0xa44331,'beacon');
for(const h of houses){
 const {x,y,z,w,d}=h;
 // Furniture stays in the perimeter corners, clear of the through route.
 add(x-w/2+.65,y,z-d/2+.75,.9,1.93,1.08,0x415152,'locker');
 add(x+w/2-.67,y,z+d/2-1.27,.86,.84,1.94,0x86563c,'desk');
}
export function surface(p){
 if(p.y-land(p.x,p.z)>.32)return 'stone';
 if(p.y<.35)return 'surf';
 if(p.y<1.88)return 'sand';
 if(houses.some(h=>Math.abs(p.x-h.x)<h.w/2&&Math.abs(p.z-h.z)<h.d/2))return 'wood';
 return road(p.x,p.z)?'gravel':'grass'
}

for(const {x,z} of towns){
 const tx=x+8,tz=z+4.3;
 add(tx,land(tx,tz),tz,2.03,1.96,4.18,0x546354,'truck');
 for(const k of [-1,1]){
   const px=x-3.8,pz=z+k*12;
   add(px,land(px,pz),pz,.22,6.8,.22,0x6f5339,'pole')
 }
}
