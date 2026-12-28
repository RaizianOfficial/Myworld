// Build a posed figure directly into the engine's shared dynamic mesh.
// Profiles use local metres along a bone. The cross section is elliptical.
import {sin,cos,hypot,abs,min,max,clamp,TAU,land,floorAt} from './island.js';
import {tint} from './renderer.js';

const shade=[0x706d54,0x775148,0x526273,0x754e48,0x535745,0x50645d,0x886648,0x5c6541];
export function operator(m,p,t,detail,{box,beam,disk}){
 const air=p.stage==='glide', jump=!air&&!p.ground, a=p.facing??p.yaw, S=sin(a),C=cos(a);
 const walk=min(1,p.speed/3),cycle=p.cycle,run=p.sprint?walk:0,down=p.down>0;
 const stride=air?.48:jump?.52:sin(cycle)*walk;
 const lateral=(p.vx*C-p.vz*S)/max(.5,p.speed),forward=(p.vx*S+p.vz*C)/max(.5,p.speed);
 const breath=sin(t*2.7+p.id)*.008, tilt=(down?.34:p.crouch?.12:.028)+.11*run;
 const hip=(down?.284:p.crouch?.425:.92)+(p.ground?.038*walk*abs(cos(cycle)):0);
 const sway=.032*stride-.042*lateral*walk;
 const pt=(u,h,v)=>[p.x+u*C+v*S,p.y+h,p.z-u*S+v*C];
 const block=(u,h,v,w,k,d,c)=>box(m,...pt(u,h,v),w,k,d,c,a);
 const bar=(o,q,w,d,c)=>beam(m,pt(...o),pt(...q),w,d,c);
 const ink=0x1b2224,web=0x353c36,edge=0x76755e,boot=0x35332e,metal=0x555e5d;
 const suit=shade[p.id%8],pack=p.vest?0x384950:0x4c523e,accent=p.human?(p.id?0x32dbc4:0xeeb640):0xb4492d;
 // Join successive contour rings, sharing vertices at seams.
 function profile(rows,col,n=detail?10:6){
   let last,lum;
   for(const [x,y,z,w,d,k=1] of rows){
     const ring=[],light=[];
     for(let j=0;j<n;j++){
       const b=TAU*j/n,u=sin(b),v=cos(b);
       ring.push(pt(x+w*u,y,z+d*v));
       light.push(k*(.85-.31*(u*C+v*S)-.18*(v*C-u*S)))
     }
     if(last)for(let j=0;j<n;j++){
       const f=(j+1)%n;
       m.face(last[j],last[f],ring[f],ring[j],tint(col,(lum[j]+lum[f]+light[j]+light[f])*.25))
     }
     last=ring;lum=light
   }
 }
 function limb(o,q,r,s,col){
   const dx=q[0]-o[0],dy=q[1]-o[1],dz=q[2]-o[2],len=hypot(dx,dy,dz)||1;
   const h=hypot(dy,dz)||1,ny=dz/h,nz=-dy/h,n=detail?8:5;
   const ring=(u,w)=>{
     const arr=[];
     for(let j=0;j<n;j++){
       const A=TAU*j/n,l=w*cos(A),b=w*sin(A);
       arr.push(pt(o[0]+u*dx+l*h/len,o[1]+u*dy+b*ny-l*dx*dy/(len*h),o[2]+u*dz+b*nz-l*dx*dz/(len*h)))
     }
     return arr
   };
   let prev=ring(-.09,r*.75);
   for(const [u,w,k] of (detail?[[.09,r,1.12],[.44,r*.98,1],[.71,s*1.1,.9],[.81,s,.79],[.88,s*1.1,1],[1.08,s*.82,.8]]:[[.18,r,1],[1.1,s,.84]])){
     const next=ring(u,w);
     for(let j=0;j<n;j++){
       const f=(j+1)%n;
       m.face(prev[j],prev[f],next[f],next[j],tint(col,k*(.89-.29*cos(TAU*(j+.5)/n+a))))
     }
     prev=next
   }
 }
 if(!air&&!m.pbr){
   const ground=floorAt(p.x,p.z,p.y+.1);
   if(p.y-ground<1.6){
    disk(m,p.x+.06,ground+.046,p.z+.04,.32,.21,0x403f30);
    if(abs(ground-land(p.x,p.z))<.1){
     const spot=(x,z)=>[p.x+x,land(p.x+x,p.z+z)+.028,p.z+z];
     const s=p.crouch?.62:1;
     const ink=0x434334;
     for(const i of [-1,1]){
       const u=.13*i*C+stride*i*S*.3,v=-.13*i*S+stride*i*C*.3;
       m.face(spot(u-.075,v+.044),spot(u+.075,v-.044),spot(.49*s+i*.1+.07,.33*s-.07),spot(.49*s+i*.1-.07,.33*s+.07),ink)
     }
     m.face(spot(.43*s-.16,.29*s+.163),spot(.43*s+.16,.29*s-.163),spot(.85*s+.16,.56*s-.15),spot(.85*s-.16,.56*s+.15),ink);
     disk(m,p.x+.94*s,land(p.x+.94*s,p.z+.6*s)+.03,p.z+.6*s,.162,.15,ink)
    }
   }
 }
 for(const i of [-1,1]){
   const b=stride*i,u=.112*i;
   const lift=jump||air?.19+.09*i:max(0,cos(cycle)*i)*walk*(.155+run*.085);
   const fx=u+.04*i+lateral*b*.26,fy=.105+lift,fz=air?-.39:jump?.28*i-.12:(p.crouch?.2:.38)*b*forward-(p.crouch?.12:0);
   const knee=[(fx+u)/2,(hip+fy)*.51+(p.crouch?.132:0)+lift*.38,fz*.5+.097+(p.crouch?.28:0)+lift*.55];
   limb([u,hip,0],knee,.123,.093,suit);
   limb(knee,[fx,fy,fz],.091,.078,tint(suit,.84));
   profile([[fx,fy-.1,fz+.05,.089,.161,.59],[fx,fy-.024,fz+.05,.091,.161,1],[fx,fy+.046,fz,.081,.096,1.17],[fx,fy+.112,fz,.075,.085,.82]],boot,8);
   if(detail){
    block(fx,fy-.103,fz+.047,.156,.032,.277,ink);
    block(knee[0],knee[1]-.08,knee[2]+.078,.137,.156,.055,web);
    block(i*.212,hip-.199,knee[2]*.33,.075,.145,.173,pack);
    block(i*.216,hip-.09,knee[2]*.33,.083,.041,.181,edge)
   }
 }
 const H=hip+breath, V=tilt, X=sway;
 const torso=(h,w,d,k)=>[X*h*2,H+h,V*h*2,w,d,k];
 profile([torso(-.119,.196,.122,.68),torso(.015,.214,.15,.86),torso(.09,.18,.135,.7),torso(.31,.221,.157,1),torso(.45,.249,.133,1.14),torso(.532,.12,.105,.95)],suit);
 profile([torso(.002,.225,.162,.74),torso(.078,.221,.159,1),torso(.106,.2,.145,1.4)],web);
 profile([torso(.125,.207,.163,.75),torso(.35,.246,.184,1),torso(.455,.217,.163,1.16),torso(.51,.136,.107,.9)],pack);
 const neck=H+.52;
 profile([[X,neck-.04,V,.108,.1,.65],[X,neck+.111,V+.04,.097,.102,1]],ink);
 // Balaclava, tinted eye shield, rolled helmet rim and segmented shell.
 const head=(h,w,d,k)=>[X,neck+h,V+.046,w,d,k];
 profile([head(.021,.072,.096,.7),head(.08,.106,.132,.82),head(.22,.129,.132,1),head(.29,.087,.103,1)],0x383a32);
 profile([head(.15,.136,.144,.8),head(.17,.143,.15,1.2),head(.217,.142,.154,1),head(.229,.138,.15,1.4)],0x282f32);
 block(X,neck+.157,V+.177,.221,.069,.031,0x935023);
 block(X,neck+.21,V+.195,.198,.009,.01,0xffda90);
 profile([head(.196,.154,.178,.65),head(.222,.164,.187,1),head(.276,.157,.179,1.07),head(.324,.128,.148,1.19),head(.353,.087,.106,1.32),head(.369,0,0,1.45)],p.helm?0x444d4c:0x67684f,detail?16:8);
 profile([head(.196,.159,.183,1),head(.22,.166,.189,.87)],ink);
 const packZ=V-.224-.018*walk*abs(cos(cycle));
 profile([[X,H+.066,packZ,.147,.069,.68],[X,H+.117,packZ,.205,.119,.91],[X,H+.367,packZ,.19,.123,1],[X,H+.448,packZ,.166,.087,1.3],[X,H+.47,packZ,0,0,1.4]],pack);
 if(detail){
   block(X,H+.139,packZ-.107,.306,.21,.068,0x424a3e);
   block(X,H+.297,packZ-.126,.315,.064,.061,edge);
   for(let j=0;j<4;j++)block(X,H+.136+j*.042,packZ-.148,.298,.017,.018,web);
   block(X,H+.338,packZ-.144,.134,.052,.019,ink);
   for(let j=-1;j<=1;j++)bar([X+j*.032-.01,H+.348,packZ-.158],[X+j*.032+.01,H+.381,packZ-.158],.013,.011,accent);
   block(X,neck+.223,V-.144,.143,.055,.044,web);
   block(X,neck+.232,V-.168,.077,.022,.007,accent);
   bar([X+.16,H+.414,packZ],[X+.19,H+.747,packZ-.045],.012,.012,ink)
 }
 const task=p.action?sin(Math.PI*clamp(p.action.left/p.action.total,0,1)):0;
 const angle=clamp(p.pitch+p.kick*1.8,-.86,.94)-run*.44-task*.59;
 const aim=(d,u=.196,h=0)=>[X+u,H+.47+sin(angle)*d+h,V+cos(angle)*d-p.kick*.48];
 for(const i of [-1,1]){
   if(detail){
    block(X+i*.149,neck+.112,V+.033,.052,.126,.094,ink);
    block(X+i*.174,neck+.138,V+.031,.019,.074,.068,edge);
    block(X+i*.145,neck+.229,V+.019,.034,.044,.153,web);
    block(X+i*.112,H+.092,packZ-.153,.032,.314,.027,ink);
    block(X+i*.112,H+.216,packZ-.172,.048,.053,.022,edge);
    block(X+i*.188,H+.139,packZ,.061,.161,.123,suit);
    bar([X+i*.148,H+.491,V-.16],[X+i*.166,H+.456,V+.127],.061,.041,web);
    block(i*.2,H-.016,-.104,.088,.116,.106,ink)
   }
   const swing=-stride*i,free=p.explorer&&!air;
   const shoulder=[X+i*.235,H+.426,V];
   const elbow=air?[i*.44,H+.668,.01]:free?[X+i*.295,H+.13+run*.07,V+swing*.19-.084]:
     [X+i*.337,H+.212+sin(angle)*.18,V+(i>0?.03:.199)];
   const hand=air?[i*.51,H+.98,.04]:free?[X+i*.255,H-.105+run*.32+abs(swing)*.075,V+swing*.34+.093]:
     aim(i>0?.214:.51-task*.23,i>0?.198:.131,-.054-task*.073);
   limb(shoulder,elbow,.099,.081,suit);
   limb(elbow,hand,.083,.055,web);
   const [u,h,v]=hand;
   profile([[u,h-.069,v,.045,.044,.7],[u,h,v,.059,.071,1],[u,h+.066,v,.045,.054,.98],[u,h+.083,v,0,0,1]],ink);
   if(detail){
     block(shoulder[0]+i*.081,shoulder[1]-.123,V+(elbow[2]-V)*.32,.034,.086,.105,web);
     block(shoulder[0]+i*.099,shoulder[1]-.085,V+(elbow[2]-V)*.32,.009,.023,.098,accent)
   }
 }
 if(air||p.explorer)return;
 const len=[.926,.734,.98,1.175][p.slot];
 bar(aim(-.041),aim(.61),.069,.094,ink);
 bar(aim(.55),aim(len),.034,.033,metal);
 if(detail){
   bar(aim(.331),aim(.317,.196,-.18),.056,.084,web);
   bar(aim(.392),aim(.61),.083,.097,p.slot===2?0x996141:metal);
   bar(aim(.144,.196,.077),aim(p.slot===3?.49:.288,.196,.077),.059,.065,ink);
   bar(aim(len-.093),aim(len),.054,.052,ink)
 }
 if(p.fire>0&&p.heat>1.08)bar(aim(len),aim(len+.138),.079,.066,0xffda82)
}
