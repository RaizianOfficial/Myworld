import {operator} from './operator.js';
import {Mesh,tint} from './renderer.js';
import {sin,cos,TAU,min,max,hypot,abs,rng,cell,land,shore,road,objects,details,towns,houses,trees,rocks,dist,floorAt,direction,offset} from './island.js';
import {color} from './sim.js';
const plus=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const norm=(a,l)=>{let d=l/(hypot(...a)||1);return a.map(x=>x*d)};
function prism(m,a,b,c,d,e,f,g,h,col){
 m.face(a,b,c,d,tint(col,.69));m.face(e,h,g,f,tint(col,1.11));
 m.face(a,e,f,b,tint(col,.92));m.face(b,f,g,c,tint(col,.78));
 m.face(c,g,h,d,tint(col,.87));m.face(d,h,e,a,col)
}
function box(m,x,y,z,w,h,d,col,ang=0){
 let u=cos(ang)*w/2,v=-sin(ang)*w/2,s=sin(ang)*d/2,t=cos(ang)*d/2;
 prism(m,[x-u-s,y,z-v-t],[x+u-s,y,z+v-t],[x+u+s,y,z+v+t],[x-u+s,y,z-v+t],
    [x-u-s,y+h,z-v-t],[x+u-s,y+h,z+v-t],[x+u+s,y+h,z+v+t],[x-u+s,y+h,z-v+t],col)
}
function beam(m,p,q,w,d,col){
 const [x,y,z]=plus(q,p,-1),a=abs(y)>.95*hypot(x,y,z)?[1,0,0]:norm([z,0,-x],1);
 let b=norm([a[1]*z-a[2]*y,a[2]*x-a[0]*z,a[0]*y-a[1]*x],d/2);
 let s=plus(b,a,-w/2),t=plus(b,a,w/2);
 prism(m,plus(p,s),plus(p,t),plus(q,t),plus(q,s),plus(p,t,-1),plus(p,s,-1),plus(q,s,-1),plus(q,t,-1),col)
}
function cone(m,x,y,z,w,r,h,col,n=8,d=1,angle=0){
 for(let j=0;j<n;j++){
   let a=angle+j*TAU/n,b=angle+(j+1)*TAU/n;
   let p=[x+sin(a)*r,y+h,z+d*cos(a)*r],q=[x+sin(b)*r,y+h,z+d*cos(b)*r];
   m.face([x+sin(a)*w,y,z+d*cos(a)*w],[x+sin(b)*w,y,z+d*cos(b)*w],q,p,tint(col,.86+.145*cos(a+1.7)));
   if(r)m.tri([x,y+h,z],q,p,tint(col,1.095))
 }
}
function disk(m,x,y,z,r,d,col,n=10){
 for(let j=0;j<n;j++){
   let a=j*TAU/n,b=(j+1)*TAU/n;m.tri([x,y,z],[x+sin(a)*r,y,z+cos(a)*d],[x+sin(b)*r,y,z+cos(b)*d],col)
 }
}
function shadow(m,x,z,r,d,shade=0x528046){
 let p=[x,land(x,z)+.032,z];
 for(let i=0;i<9;i++){
  let pt=j=>{let a=j*TAU/9,u=x+r*sin(a),v=z+d*cos(a);return [u,land(u,v)+.031,v]};
  m.tri(p,pt(i),pt(i+1),shade)
 }
}
function ground(m,lite){
 const rand=rng(661);
 m.surface('water');
 // Turquoise shallows and an open ocean
 for(let x=-360;x<360;x+=40)for(let z=-360;z<360;z+=40){
   m.face([x,0,z],[x+40,0,z],[x+40,0,z+40],[x,0,z+40],hypot(x+20,z+20)<153?0x319d9e:0x266891)
 }
 m.surface('decal');
 for(let i=0;i<(lite?75:820);i++){
  let a=rand()*TAU,r=99+rand()*97,x=sin(a)*r,z=cos(a)*r;
  m.tri([x,.025,z],[x+rand()*4,.025,z],[x+rand(),.025,z+.24],i%4?0x6ee4ea:0xe0ffff)
 }
 m.surface('land');
 const pt=(x,z)=>[x,land(x,z),z];
 function tile(a,b,c){
   let x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3,y=(a[1]+b[1]+c[1])/3;
   if(y<-.65)return;
   const uphill=(b[0]-a[0])*(b[1]-a[1])+(c[2]-a[2])*(c[1]-a[1]);
   let k=.985+rand()*.038+.031*uphill;
   let col=y<.34?0xffedc0:y<1.84?0xeed298:road(x,z)?0xe1ad74:y>6.7?0x95a558:0x85934e;
   if(y>=1.8&&!road(x,z))k+=.049*sin(x*.14+sin(z*.3))+.03*cos(z*.25);
   m.tri(a,b,c,tint(col,k))
 }
 function patch(x,z,d){
   const A=pt(x,z),B=pt(x+d,z),C=pt(x,z+d),D=pt(x+d,z+d);
   if(d>cell){
     const a=A[1],r=road(x,z);
     if(a!==B[1]||a!==C[1]||a!==D[1]||a!==land(x+d*.5,z+d*.5)||[B,C,D,pt(x+d*.5,z+d*.5)].some(b=>road(b[0],b[2])!==r)){
       let half=d*.5;
       patch(x,z,half);patch(x+half,z,half);patch(x,z+half,half);patch(x+half,z+half,half);return
     }
   }
   tile(A,B,C);tile(D,C,B)
 }
 const stride=lite?cell*4:cell;
 for(let x=-105;x<105;x+=stride)for(let z=-105;z<105;z+=stride)patch(x,z,stride);
 m.groundEnd=m.a.length;
 m.surface('foliage');
 for(let i=0;i<(lite?45:5450);i++){
  let x=rand()*188-94,z=rand()*188-94,y=land(x,z);
  if(y<.42)continue;
  if(houses.some(h=>abs(h.x-x)<h.w/2+1&&abs(h.z-z)<h.d/2+1))continue;
  if(road(x,z)||y<1.95){
   m.tri([x,y+.021,z],[x+.43,y+.02,z+.24],[x+.56,y+.021,z],0xc79e68);continue
  }
  const size=.1+rand()*.32;
  for(let j=-1;j<2;j++)m.tri([x+j*.085-.063,y-.06,z],[x+j*size*.64,y+size*(1-abs(j)*.28),z+.09],[x+j*.085+.077,y-.035,z],j===0?0x97aa49:0x537234)
 }
 m.surface('decal');
 // Faceted surf along the shoreline and sparse bright shallows.
 for(let n=0;n<(lite?96:320);n++){
   const a=n*TAU/(lite?96:320);
   const r=shore(108*sin(a),108*cos(a))+1.3+rand()*1.3;
   const x=r*sin(a),z=r*cos(a),u=cos(a)*(rand()*1.7+.54),v=-sin(a)*(rand()*1.7+.54);
   m.tri([x-u,.052,z-v],[x+u,.047,z+v],[x+sin(a)*.66,.04,z+cos(a)*.66],n%3?0x83f5ee:0xe9fffe)
 }
 m.surface('structure');
 hills(m,rand,lite)
}
function hills(m,rand,lite){
 // Overlapping, irregular volcanic ridgelines outside the playable shore.
 for(let j=0;j<14;j++){
  const a=j*TAU/14,r=164+rand()*56;
  const x=r*sin(a),z=r*cos(a),height=14+rand()*36;
  const n=lite?8:22,radius=24+rand()*37;
  let prev;
  for(let k=0;k<=5;k++){
   const ring=[];
   for(let i=0;i<n;i++){
    const u=i*TAU/n,w=radius*(1-k/5)*(.79+.27*rand());
    ring.push([x+w*sin(u)+k*1.74,-2+height*k/5*(k===5?1:.79+.28*rand()),z+w*cos(u)])
   }
   if(prev)for(let i=0;i<n;i++){
     const f=(i+1)%n;
     m.face(prev[i],prev[f],ring[f],ring[i],tint(k>=4?0x5d6960:0x284c3e,.76+.32*rand()+.22*cos(i*TAU/n)))
   }
   prev=ring
  }
 }
}
function lighthouse(m,b){
 const {x,y,z}=b;
 for(let i=0;i<5;i++)cone(m,x,y+i*2.45,z,2.32-i*.178,2.15-i*.178,2.46,i%2?0xb9412b:0xefe5ce,16);
 cone(m,x,y+12.2,z,1.5,2.04,.44,0x36444a,16);
 cone(m,x,y+12.64,z,1.26,1.26,1.97,0xffcd68,14);
 for(let k=0;k<12;k++){
  const a=k*TAU/12;
  box(m,x+1.24*sin(a),y+12.6,z+1.24*cos(a),.096,2.1,.096,0x253840);
  box(m,x+1.91*sin(a),y+12.6,z+1.91*cos(a),.059,.86,.059,0x253840);
  beam(m,[x+1.91*sin(a),y+13.45,z+1.91*cos(a)],[x+1.91*sin(a+TAU/12),y+13.45,z+1.91*cos(a+TAU/12)],.07,.07,0x29393e)
 }
 cone(m,x,y+14.58,z,1.74,.23,1.36,0x88372a,16);
 box(m,x,y+15.93,z,.146,1.55,.146,0x313c43);
 for(let i=0;i<3;i++)box(m,x,y+2.87+i*3.39,z+2.1-i*.245,.48,1.14,.19,0x233136)
}
function fittings(m,h){
 const {x,y,z,w,d}=h;
 const u=x-w/2+.65,v=z-d/2+.75;
 for(const s of [-1,1]){
  box(m,u+.46,y+.086,v+s*.251,.02,1.793,.459,0x5a6964);
  box(m,u+.476,y+.861,v+s*.101,.042,.148,.044,0x232a2e);
  for(let i=0;i<4;i++)box(m,u+.478,y+1.52+i*.056,v+s*.251,.016,.029,.319,0x2c393b)
 }
 const X=x+w/2-.67,Z=z+d/2-1.27;
 box(m,X,y+.817,Z,.928,.087,2,0xb4986f);
 box(m,X+.046,y+.904,Z,.38,.012,.47,0xe0dbbd);
 box(m,X+.155,y+.906,Z+.54,.211,.245,.162,0x283436);
 for(const side of [-1,1]){
   const face=z+side*(d*.5+.19);
   for(const k of [-1,1]){
    const center=x+k*(w*.5+1.05)*.5;
    const extent=w*.25-1.29;
    box(m,center,y+2.48,face,extent*2+.27,.094,.32,0x51483e);
    for(const sign of [-1,1]){
     const sx=center+sign*(extent+.28);
     box(m,sx,y+1.067,face,.53,1.373,.074,0x334b49);
     for(let j=0;j<7;j++)box(m,sx,y+1.16+.16*j,face+side*.041,.416,.091,.044,0x486360);
    }
   }
 }
 // Drainpipe and wall ties.
 box(m,x-w/2-.23,y+.07,z+d*.35,.12,3.45,.12,0x677471);
 for(let j=0;j<3;j++)box(m,x-w/2-.21,y+.44+j*1.29,z+d*.35,.198,.062,.158,0x3b4547)
}
function flock(m,t){
 for(let i=0;i<12;i++){
   const a=t*.109+i*.08+(i%3)*2,r=55+sin(i)*11;
   const x=r*cos(a),z=r*sin(a),y=16+cos(a*3+i)*2.5+i*.21;
   const wing=sin(t*5.2+i)*.23;
   for(const s of [-1,1]){
    const p=[x,y,z],b=[x+s*.32*cos(a),y+.127+wing*.54,z+s*.32*sin(a)];
    const q=[x+.17*sin(a),y-.045,z-.17*cos(a)];
    m.tri(p,b,q,0x394048);
    m.tri(q,b,[x+s*.67*cos(a)+.22*sin(a),y+.077+wing,z+s*.67*sin(a)-.22*cos(a)],0x202d34)
   }
 }
}
function tree(m,t,rnd){
 const {x,y,z,h,palm}=t,u=y+h;
 m.surface('decal');
 const floorPigment=y<1.95?0xc5a875:0x495d32;
 shadow(m,x+.2,z+.15,.93,.76,floorPigment);
 if(palm){
   const u=x+.48*h,v=z+.3*h,spot=(a,b)=>[a,land(a,b)+.036,b];
   m.face(spot(x-.14,z+.15),spot(x+.14,z-.15),spot(u+.11,v-.12),spot(u-.11,v+.12),floorPigment);
   for(let j=0;j<8;j++){
     const a=j*TAU/8,s=sin(a),c=cos(a);
     m.tri(spot(u,v),spot(u+s*2.19,v+c*2.19),spot(u+s*.67+c*.54,v+c*.67-s*.54),floorPigment)
   }
 }else shadow(m,x+h*.29,z+h*.18,h*.4,h*.28,floorPigment);
 m.surface('foliage');
 cone(m,x,y-.36,z,.4,.215,h+.36,0x996134,6);
 if(!palm){
  for(let k=0;k<11;k++){
    const a=k*2.4,r=h*(.145+rnd()*.094),d=k===10?0:h*(.12+.21*rnd());
    const X=x+d*cos(a),Z=z+d*sin(a),Y=u-h*.46+k*h*.044;
    const col=[0x3b612e,0x334f29,0x547233,0x496732][k%4];
    beam(m,[x,Y-r*.58,z],[X,Y+r*.32,Z],.11,.12,0x60503b);
    cone(m,X,Y-r*.24,Z,r*.41,r,r*.61,col,7,.91,a);
    cone(m,X,Y+r*.37,Z,r,r*.28,r*.66,tint(col,1.24),7,.91,a)
  }
  return
 }
 cone(m,x,u-.54,z,.26,.48,.7,0x655537,7);
 for(let j=1;j<6;j++){
  const r=.4-j*.026;
  cone(m,x,y+h*j/6,z,r+.024,r,.088,0x755138,6)
 }
 const a0=rnd()*TAU;
 for(let j=0;j<9;j++){
   let a=a0+j*TAU/9,w=(2.5+rnd()*1.45)*(h/7)**.45,s=sin(a)*w,t=cos(a)*w;
   let k=j%3===0?.6:0;
   let end=[x+s,u-.69-rnd()*.94+k,z+t];

   let col=[0x457535,0x264e30,0x7e9b3e,0x3e6733][j%4];
      // Bent palm fronds split into narrow, drooping leaflets.
   for(const sign of [-1,1]){
    const frond=(q,k)=>{
     const width=.125*sin(q*3.14)*sign*k;
     return [x+s*q+t*width,u-.18+(end[1]-u+.18)*q+1.18*sin(q*3.14)-.24*k,z+t*q-s*width]
    };
    for(let i=0;i<6;i++){
     const v=i/6;
     m.tri(frond(v,0),frond(v+.17,0),frond(v+.27,1),tint(col,.84+rnd()*.32));
     m.tri(frond(v,0),frond(v+.27,1),frond(v+.146,.9),tint(col,.78+rnd()*.22))
    }
   }
 }
}
function crate(m,b){
 const {x,y,z,w,h,d,col}=b;
 m.surface('decal');shadow(m,x+.36,z+.29,w*.87,d*.8);m.surface('structure');
 box(m,x,y,z,w,h,d,0x8c5430);
 const n=h>2?2:1;
 for(let j=0;j<n;j++){
   const Y=y+h*j/n,H=h/n;
   box(m,x,Y+.092,z,w+.026,H-.184,d+.026,col);
   for(let s of [-1,1]){
    let X=x+s*(w*.5+.02),Z=z+s*(d*.5+.02);
    beam(m,[x-w*.46,Y+.075,Z],[x+w*.46,Y+H-.075,Z],.094,.092,0xf0b664);
    beam(m,[X,Y+.075,z+d*.46],[X,Y+H-.075,z-d*.46],.094,.092,0xe2a659);
    for(let t of [-1,1])box(m,x+s*(w*.5-.046),Y,z+t*(d*.5-.046),.13,H,.13,0x73452b)
   }
 }
}
function tower(m,b){
 let {x,y,z}=b,i=towns.findIndex(t=>abs(x-t.x+11)<.1&&abs(z-t.z+11)<.1);
 box(m,x,y,z,1.12,10,1.12,0x667588);
 if(i===0){
  for(let j=0;j<6;j++)box(m,x,y+2.4*j,z,1.14,1.21,1.14,0xe34028);
  for(let j=-1;j<=1;j+=2){
   beam(m,[x+j*2.3,y,z],[x+j*.49,y+11,z],.19,.19,0xede6d3);
   box(m,x+j*.86,y+10.65,z,.31,2,.37,0xfff4ee)
  }
  box(m,x,y+10,z,3,.25,3,0x942623);box(m,x,y+13,z,.19,4,.19,0xd43422)
 }else if(i===1){
  box(m,x+2.76,y+10,z,13,.78,.8,0xffb326);
  box(m,x-2.8,y+8.9,z,1.64,1.19,1.62,0x315565);
  beam(m,[x,y+13,z],[x+8.86,y+10.46,z],.13,.13,0x26404b);
  box(m,x,y+10,z,.36,3.32,.36,0xffb326);box(m,x+7.4,y+6,z,.09,4,.09,0x274149);
  box(m,x+7.4,y+5.9,z,.46,.54,.46,0xf2971a)
 }else if(i===2){
  cone(m,x,y+8,z,1.12,2.3,1.36,0xb36a27);
  cone(m,x,y+9.3,z,2.4,2.4,3.34,0xf8aa30);cone(m,x,y+12.64,z,2.69,.2,1.5,0x64494b)
 }else{
  box(m,x,y+8.44,z,3.85,.48,3.85,0x945735);
  for(let a of [-1,1])for(let b of [-1,1])box(m,x+a*1.47,y+8.91,z+b*1.47,.2,2.34,.2,0x753c28);
  cone(m,x,y+11.23,z,3.06,.12,2.53,0x19ad91,4,1,Math.PI/4);
  box(m,x,y+12.35,z,.092,3.3,.092,0x222e3b);box(m,x+.91,y+14.4,z,1.8,1,.085,0xffcb29)
 }
}
export function makeIsland(lite=false){
 let m=new Mesh(),rnd=rng(184);
 ground(m,lite);
 for(let t of trees){
  if(!lite)tree(m,t,rnd);
  else{
   const {x,y,z,h,palm}=t;
   cone(m,x,y-.28,z,.41,.17,h,0x926031,4);
   const u=y+h;
   if(palm)for(let j=0;j<6;j++){
     const a=j*TAU/6+z;
     m.tri([x,u+.3,z],[x+sin(a)*3.32,u-1,z+cos(a)*3.32],[x+sin(a+.65)*1.71,u+.26,z+cos(a+.65)*1.71],j%2?0x2b893c:0x4daa34)
   }else cone(m,x,u-h*.45,z,h*.42,.35,h*.61,0x348c41,5)
  }
 }
 for(let {x,y,z,r,h} of rocks){
   m.surface('decal');if(!lite)shadow(m,x+.32,z+.21,r*1.3,r);m.surface('structure');
   cone(m,x,y-.36,z,r,.66*r,h+.34,0x788788,6,.9);
   cone(m,x,y+h-.022,z,r*.668,.17*r,.12*h,0x9ca5a1,6,.9)
 }
 for(let h of houses){
   const {x,y,z,w,d,col}=h;
   if(!lite)fittings(m,h);
   m.surface('decal');
   box(m,x+.68,y-.132,z+.48,w+2.5,.144,d+1.96,0x58684c);
   m.surface('structure');
   box(m,x,y-.08,z,w,.12,d,0x978e80);
   if(!lite){
     const a=w/2,b=d/2;
     for(const j of [-1,1]){
       const front=z+j*(b+.149);
       for(const k of [-1,1]){
         box(m,x+k*(a+1.05)*.5,y+.34,front,a-1.04,.075,.032,col);
         box(m,x+k*(a+1.05)*.5,y+.44,front,a-1.04,.025,.032,0x464241);
         box(m,x+k*1.18,y+.08,front,.085,2.41,.091,0x546271);
         box(m,x+k*(a+.148),y+2.69,z,.03,.044,d,0xfdf7dd)
       }
       box(m,x,y+3.24,front,w,.072,.11,0xffedcb);
       box(m,x,y+2.61,z+j*(b+.22),.89,.125,.14,0x252f37);
       box(m,x,y+2.63,z+j*(b+.29),.71,.07,.02,0xffdf84)
     }
     for(let n=0;n<12;n++)box(m,x+a+1.17,y+(n+1)*3.65/12-.076,z-b+.044+n*.535,1.95,.063,.043,n%3?0x5b7379:0xffbb32);
     for(let n=0;n<4;n++)box(m,x+.35,y+.042,z+(n-1.5)*1.42,w-.87,.006,.027,0x80796d);
   }
   for(let j of [-1,1]){
    box(m,x,y+2.46,z+j*(d/2+.19),2.81,.132,.76,0x51525a);
    for(let s of [-1,1])box(m,x+1.06*s,y,z+j*(d/2+.08),.133,2.5,.27,col)
   }
 }
 for(let b of objects){
   if(b.kind==='tree'||b.kind==='rock')continue;
   if(b.kind==='truck')truck(m,b);else if(b.kind==='pole')power(m,b);else if(b.kind==='beacon')lighthouse(m,b);else if(b.kind==='crate'&&!lite)crate(m,b);else if(b.kind==='tower')tower(m,b);
   else{
     const base=b.kind==='wall'&&b.h>1.4&&b.d+b.w>3&&hypot(b.x,b.z)<12?1.7:0;
     box(m,b.x,b.y-base,b.z,b.w,b.h+base,b.d,b.col);
     if(b.h===1.58||b.h===1.76)box(m,b.x,b.y1,b.z,b.w+.12,.075,b.d+.12,0x757777)
   }
 }
 if(!lite)for(let b of details)box(m,b.x,b.y,b.z,b.w,b.h,b.d,b.col);
 return m.bake()
}

function soldier(m,p,near,t,lite){
 if(!near||lite){
  // Keep a moving silhouette without rebuilding close-up gear at long range.
  const {x,y,z,yaw:a}=p,s=sin(a),c=cos(a),h=p.crouch?.44:.92;
  const pos=(u,k,v)=>[x+c*u+s*v,y+k,z-s*u+c*v];
  const coat=p.human?0x726b4c:0x694d3e;
  cone(m,x,y+h-.12,z,.201,.255,.57,coat,6,.76,a);
  cone(m,x,y+h+.45,z,.229,.087,.12,coat,6,.71,a);
  cone(m,x,y+h+.54,z,.154,.144,.24,0x3c4137,6);
  cone(m,x,y+h+.78,z,.146,.05,.093,0x575c49,6);
  for(const side of [-1,1]){
    const bend=sin(p.cycle)*side*min(1,p.speed/4);
    const knee=pos(side*.12,h*.52,.14+bend*.17);
    beam(m,pos(side*.11,h,0),knee,.181,.19,0x4b5249);
    beam(m,knee,pos(side*.14,.05,.32*bend),.135,.147,0x353732);
    beam(m,pos(side*.22,h+.424,0),pos(side*.14,h+.267,.363),.134,.15,coat)
  }
  if(p.stage!=='glide')beam(m,pos(.181,h+.404,0),pos(.181,h+.41+.63*sin(p.pitch),.906),.086,.093,0x1d2627)
 }else operator(m,p,t,true,{box,beam,disk});
 if(p.stage==='glide'){
  const a=p.yaw,S=sin(a),C=cos(a),hip=.92,paint=p.human?(p.id?0x15baae:0xffb928):0xad5340;
  const pt=(u,h,v)=>[p.x+u*C+v*S,p.y+h,p.z-u*S+v*C];
  const canopy=(u,h,d)=>pt(u,4.7+h,d);
  for(let i of [-1,1])for(let j of [-1,1])beam(m,pt(i*.51,hip+.98,.04),canopy(i*2.86,-.66,j*1.11),.024,.024,0xd5d9c6);
  for(let i=-5;i<5;i++){
   let arc=(i,k)=>canopy(i*.574,.72-i*i*.055-(k?0:.12),k*1.21);
   const col=abs(i+.5)>3||i===0||i===-1?0x1d2b3e:paint;
   for(let k of [-1,1]){
    m.face(arc(i,0),arc(i+1,0),arc(i+1,k),arc(i,k),tint(col,k===1?.9:1));
    m.face(arc(i,k),arc(i+1,k),plus(arc(i+1,k),[0,-.29,0]),plus(arc(i,k),[0,-.29,0]),tint(col,.72))
   }
  }
 }
}
function aircraft(m,p,t){
 const {x,y,z}=p,body=0x647583,dark=0x2f414e,accent=0xffa912;
 const b=(u,v,w,a,h,d,c)=>box(m,x+u,y+v,z+w,a,h,d,c);
 if(m.pbr){
  // Elliptical fuselage stations and tapered airfoils share the actor batch.
  const loft=(offset,base,stations,col)=>{
    let prev;
    for(const [depth,width,height,rise] of stations){
      const ring=Array.from({length:13},(_,i)=>[x+offset+width*sin(i*TAU/12),y+base+rise+height*cos(i*TAU/12),z+depth]);
      if(prev)for(let i=0;i<12;i++)m.face(prev[i],prev[i+1],ring[i+1],ring[i],tint(col,.9+.13*cos((i+.5)*TAU/12)));
      prev=ring
    }
  };
  loft(0,0,[[-7.6,0,0,.92],[-6.1,.51,.47,.72],[-3.6,1.18,.99,.3],[-2.1,1.38,1.25,.16],[4.7,1.38,1.25,.16],[6.1,1.08,1.04,.04],[7.23,.65,.61,-.18],[7.64,0,0,-.2]],0x657583);
  b(0,.46,5.9,2.15,.43,1.05,0x192c36);
  b(0,.61,-6.75,.18,2.99,1.03,dark);
  b(0,3.39,-6.76,.2,.23,1.11,accent);
  beam(m,[x,y+1.1,z-4.06],[x,y+3.36,z-6.6],.19,1.06,dark);
  for(const side of [-1,1]){
   const section=(u,v,w,l,h)=>[[u,v+h,w+l],[u,v+h,w-l],[u,v-h,w-l],[u,v-h,w+l]].map(([a,b,c])=>[x+side*a,y+b,z+c]);
   function wing(a,b,col){prism(m,...a,...b,col)}
   wing(section(.36,.89,.81,1.97,.27),section(9.42,.96,-1.13,1.04,.105),body);
   wing(section(9.42,.96,-1.13,1.04,.105),section(10.45,1.11,-1.31,.87,.065),accent);
   wing(section(.12,1.13,-5.18,1.13,.16),section(4.48,1.41,-6.51,.54,.058),body);
   wing(section(4.48,1.41,-6.51,.54,.058),section(4.86,1.48,-6.63,.46,.043),accent);
   for(let i=-2;i<5;i++)b(side*1.346,.32,i,.085,.34,.4,0x142839);
   b(side*1.38,.04,1,.024,.096,6.22,accent);
   for(let k=0;k<2;k++){
    const u=side*(3.5+3.44*k),w=2.94-.78*k;
    loft(u,.37,[[w-4,0,0,.12],[w-3.35,.38,.39,.07],[w-.54,.66,.66,0],[w-.22,.62,.62,0],[w-.12,0,0,0]],dark);
    loft(u,.37,[[w-.14,.24,.24,0],[w+.14,.21,.21,0],[w+.38,0,0,0]],accent);
    for(let j=0;j<2;j++){
     const a=t*37+j*TAU/4;
     beam(m,[x+u+sin(a)*1.47,y+.37+cos(a)*1.47,z+w],[x+u-sin(a)*1.47,y+.37-cos(a)*1.47,z+w],.145,.09,0x1a2430)
    }
   }
  }
  return
 }
 b(0,-.96,0,2.67,2.29,12.49,body);b(0,-.62,6.04,2.42,1.44,2.77,body);
 b(0,.65,5.81,2.43,.56,1.94,0x152b3b);b(0,1.33,0,1.56,.19,10.74,0x81909a);
 b(0,-.019,-6.55,.46,3.7,2.3,dark);b(0,3.27,-6.55,.5,.49,2.35,accent);
 b(0,1.21,-5.64,8.74,.27,1.85,body);b(0,-.4,-6.29,1.91,1.42,.68,dark);
 for(let s of [-1,1]){
  beam(m,[x+s,y+.56,z+1],[x+s*10.38,y+.57,z-1.18],2.97,.48,body);
  b(s*10.13,.36,-1.18,.91,.46,2.64,accent);
  b(s*1.34,.08,0,.065,.252,11.1,accent);
  for(let k=0;k<2;k++){
    const u=s*(3.5+k*3.44),w=2.44-k*.65;
    b(u,-.75,w-1.59,1.04,1.25,3.22,dark);
    let a=t*40;
    beam(m,[u+sin(a)*1.5,y+cos(a)*1.5,z+w],[u-sin(a)*1.5,y-cos(a)*1.5,z+w],.155,.164,0x27313d)
  }
 }
}
function item(m,it,t){
 let {x,y,z,type:k}=it,col=parseInt(color[k].slice(1),16),a=t*1.35+it.id;
 let Y=y+.28+.061*sin(a*2);
 for(let i=0;i<12;i++){
  let u=i*TAU/12,v=u+TAU/12;
  const pt=(a,r)=>[x+r*sin(a),y+.079,z+r*cos(a)];
  m.face(pt(u,.409),pt(v,.409),pt(v,.473),pt(u,.473),col)
 }
 if(k===9){
  box(m,x,y+.023,z,.86,.482,.627,0x714d30);box(m,x,y+.447,z,.9,.095,.66,0xefad24);
  for(let i of [-1,1])box(m,x+i*.26,y+.023,z,.12,.549,.69,0x233241);
  return
 }
 const b=(u,h,v,w,d,l,c)=>box(m,x+u*cos(a)+v*sin(a),Y+h,z-u*sin(a)+v*cos(a),w,d,l,c,a);
 if(k<4){
  b(0,.045,0,.47,.132,.106,0x212936);b(-.266,0,0,.212,.139,.102,col);b(.31,.112,0,k===3?.56:.32,.055,.062,0x333842);
  b(.047,-.058,0,.089,.153,.096,col);if(k===3)b(.06,.214,0,.24,.06,.079,0x182430)
 }else if(k===5){
  b(0,0,0,.46,.32,.254,0xf1fffb);b(0,.123,0,.241,.069,.27,0xe8363c);b(0,.048,0,.074,.219,.28,0xe8363c)
 }else if(k===7)cone(m,x,Y,z,.248,.127,.273,0x6383b4,7);
 else if(k===8)cone(m,x,Y,z,.115,.114,.4,0x00cffa,6);
 else{b(0,0,0,.393,.26,.233,0x303c46);b(0,.083,0,.424,.095,.25,col)}
}
export function actors(game,view,fx){
 const pbr=view.pbr;
 let m=pbr?pbr.moving.reset():new Mesh(),storm=pbr?pbr.zone.reset():new Mesh(),t=game.time,cam=view.c;
 if(!view.low)flock(m,t);
 if(game.plane.z<217)aircraft(m,game.plane,t);
 for(let p of game.pilots){
  if(!p.alive||p.stage==='plane'||p===game.subject()&&cam.hidden)continue;
  if(!view.visible({...p,r:6}))continue;
  soldier(m,p,p===game.subject()||dist(p,cam)<24||cam.scope&&dist(p,cam)<80,t,view.low&&!p.human&&!cam.scope&&dist(p,cam)>17)
 }
 for(let l of game.loot)if(dist(l,cam)<(view.gl||cam.scope?36:22)&&cam.y-l.y<22&&view.visible({...l,r:1}))item(m,l,t);
 for(let b of game.walls){
  let c=b.shield.hp>120?0x1377c4:0x3167ae;
  box(m,b.x,b.y,b.z,.85,b.h,.85,c);
  box(m,b.x,b.y1-.075,b.z,.886,.101,.886,0x83faff);
  for(let h of [.35,1.21,2.13])box(m,b.x,b.y+h,b.z,.86,.046,.86,0x44e4fc);
  for(const i of [-1,1]){
    box(m,b.x+i*.39,b.y,b.z,.024,b.h,.861,0x43c5fa);
    box(m,b.x,b.y,b.z+i*.39,.861,b.h,.024,0x43c5fa)
  }
 }
 for(const f of fx)if(f.kind==='tracer'){
   let u=max(0,1-f.life/.092);
   const p=[f.a.x,f.a.y,f.a.z],q=[f.b.x,f.b.y,f.b.z];
   const d=plus(q,p,-1);
   beam(m,plus(p,d,u*.76),plus(p,d,min(1,u+.43)),.023,.023,0xffec84);
 }
 const {x,z,r}=game.zone;
 if(!game.roam&&r>.02)for(let j=0,N=view.low?36:96;j<N;j++){
   let p=a=>[x+r*sin(a),-.36,z+r*cos(a)],a=p(j*TAU/N),b=p((j+1)*TAU/N);
   let point=(p,h)=>[p[0],h,p[2]];
   storm.face(a,b,point(b,58),point(a,58),j%4?0x0889ff:0x39dafa);
   if(j%2===0){
    let q=plus(a,plus(b,a,-1),.059);
    storm.face(a,q,point(q,39),point(a,39),0xa1faff)
   }
   for(let h of (view.low?[4.23,8.55]:[1.75,4.23,8.55,14.1])){
    m.face(point(a,h),point(b,h),point(b,h+.09),point(a,h+.09),0x62f6ff)
   }
 }
 view.render(m,storm,t,game)
}


// Parked utility vehicles act as cover. They share the same bounds as the simulation.
function truck(m,{x,y,z}){
 const steel=0x373d3e,paint=x>0?0x6b7763:0x93523a;
 const panel=(u,h,v,w,k,d,col)=>box(m,x+u,y+h,z+v,w,k,d,col);
 panel(0,.33,0,1.72,.42,4.06,steel);
 panel(0,.59,0,1.92,.43,4.11,paint);
 panel(0,.96,-.48,1.8,.86,1.83,0x283d44);
 panel(0,1.8,-.48,1.92,.132,2,paint);
 panel(0,1.01,-1.69,1.87,.19,.79,paint);
 panel(0,.87,-2.07,.93,.27,.05,steel);
 for(let i=0;i<4;i++)panel(0,.917+i*.052,-2.103,.84,.018,.033,0xb3afa4);
 panel(0,.995,1.95,1.85,.38,.169,paint);
 for(const s of [-1,1]){
   panel(.901*s,1,1.17,.102,.375,1.69,paint);
   panel(s*.692,.86,-2.08,.367,.225,.045,0xffe8ab);
   panel(s*.756,.81,2.053,.191,.196,.04,0xb42a1f);
   panel(s*.925,.76,-.48,.05,.52,1.83,paint);
   panel(s*.97,1.12,-.16,.052,.053,.204,steel);
   for(let v of [-1.36,.37,-.3])panel(.9*s,1.24,v,.075,.607,.089,paint);
   for(let v of [-1.32,1.36]){
    for(let j=0;j<12;j++){
      const rim=(k,u,r)=>[x+u*s,y+.431+r*sin(k*TAU/12),z+v+r*cos(k*TAU/12)];
      m.face(rim(j,.713,.426),rim(j+1,.713,.426),rim(j+1,1.038,.426),rim(j,1.038,.426),0x242426);
      m.face(rim(j,1.038,.426),rim(j+1,1.038,.426),rim(j+1,1.041,.235),rim(j,1.041,.235),0x1e2226);
      m.tri(rim(j,1.041,.235),rim(j+1,1.041,.235),rim(0,1.049,0),j%2?0x6a7270:0x565f5d)
    }
   }
 }
}
function power(m,b){
 const {x,y,z}=b;
 box(m,x,y,z,.22,6.8,.22,0x68503c);
 box(m,x,y+6.32,z,2.14,.143,.13,0x514336);
 for(const s of [-1,1]){
   const X=x+s*.86;
   box(m,X,y+6.46,z,.128,.24,.128,0xafb2aa);
   if(towns.some(l=>l.z===z+12&&l.x===x+3.8)){
     const cable=k=>[X,y+6.7-.85*sin(k*Math.PI/10),z+k*2.4];
     for(let k=0;k<10;k++)beam(m,cable(k),cable(k+1),.032,.032,0x33393e)
   }
 }
}
