import {sin,cos,hypot,atan2,min,max,abs,PI,clamp,mix,round,floor,rng,TAU,dist,diff,towns,near,overlap,land,shore,bounds,floorAt,obstructed,intersect,direction,offset,cast,unit,pickups,landmarks,surface} from './island.js';
export const guns=[
 {name:'Assault rifle',code:'AR',dmg:24,gap:.137,mag:30,reload:1.85,range:106,fall:48,spread:.009,kick:.013,pellets:1,zoom:.65,tint:'#ffcd43'},
 {name:'SMG',code:'SMG',dmg:16,gap:.076,mag:36,reload:1.52,range:66,fall:22,spread:.015,kick:.009,pellets:1,zoom:.74,tint:'#58f9e8'},
 {name:'Shotgun',code:'SG',dmg:17,gap:.83,mag:6,reload:2.12,range:31,fall:10,spread:.069,kick:.066,pellets:9,zoom:.8,tint:'#ff884a'},
 {name:'Sniper rifle',code:'SR',dmg:79,gap:1.36,mag:5,reload:2.36,range:190,fall:124,spread:.027,kick:.059,pellets:1,zoom:.185,tint:'#e7a2ff'}
];
export const label=['Assault rifle','SMG','Shotgun','Sniper rifle','Ammo','Medkit','Vest','Helmet','Gloo wall','Loot box'];
export const color=[...guns.map(g=>g.tint),'#ffe599','#70ff9c','#55ddff','#c5d2ff','#5af4ff','#ffbd45'];
const names=['You','Zeno','Uma','Blitz','Vega','Cypher','Dune','Lux','Mako','Tempo','Asha','Drift','Tango','Koba','Arjun','Zero','Nova','Jinx','Ace','Rook'];
const phases=[[70,23,19,1.6],[45,14,18,3.2],[26,11,16,5],[14,9,14,8],[6,7,11,12],[0,6,12,20]];
const newPerson=(id)=>({
 id,name:names[id],x:0,y:53,z:-78,yaw:0,pitch:0,stage:'plane',alive:true,
 hp:100,vest:0,helm:0,med:1,charges:1,slot:0,mag:[30,-1,-1,-1],reserve:[60,0,0,0],kills:0,damage:0,
 vx:0,vz:0,vy:0,cycle:0,speed:0,crouch:false,sprint:false,ads:false,ground:false,kick:0,heat:0,
 fire:0,action:null,scan:0,plan:0,aim:0,strafe:1,turn:0,danger:-10,roam:0,path:[],reroute:0,step:0,
 burst:0,target:null,goal:null,loot:null
});
export const headY=p=>p.y+(p.crouch?1.112:1.664);
export const eye=p=>({x:p.x,y:headY(p),z:p.z});
export const radiusAt=(p,g)=>hypot(p.x-g.x,p.z-g.z);
function inside(b,p,r=.32){return overlap(b,p.x,p.z,r)&&p.y<b.y1&&p.y+1.88>b.y0}
function valid(x,z){
 const y=land(x,z);
 return y>.22&&!obstructed(x,y,z,1.86,.41)
}
const W=209,idx=(x,z)=>(round(z)+104)*W+round(x)+104,gx=k=>k%W-104,gz=k=>floor(k/W)-104;
let nav=null;
const prev=new Int32Array(W*W),cost=new Float32Array(W*W),seen=new Uint32Array(W*W);
let iteration=0;
function build(){
 nav=new Uint8Array(W*W);
 for(let i=0;i<nav.length;i++)nav[i]=valid(gx(i),gz(i))?1:0
}
// Local A* across the island. A blocked destination returns the nearest reachable approach.
function pathTo(p,g,walls){
 const s=idx(p.x,p.z),goal=idx(g.x,g.z),q=[],it=++iteration;
 const open=(k,d,from,h)=>{
  seen[k]=it;prev[k]=from;cost[k]=d;
  let j=q.length,item={k,f:d+h*1.1};
  while(j&&q[(j-1)>>1].f>item.f){q[j]=q[(j-1)>>1];j=(j-1)>>1}q[j]=item
 };
 let best=s,rem=Infinity;
 open(s,0,-1,0);
 for(let count=0;q.length&&count<1150;count++){
  let k=q[0].k,last=q.pop(),j=0;
  if(q.length){
   while(j*2+1<q.length){
    let b=j*2+1;if(b+1<q.length&&q[b+1].f<q[b].f)b++;if(q[b].f>=last.f)break;q[j]=q[b];j=b
   }q[j]=last
  }
  let h=hypot(gx(k)-g.x,gz(k)-g.z);
  if(h<rem){best=k;rem=h}if(k===goal||h<.83)break;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   if(!a&&!b)continue;
   const n=k+a+b*W,d=cost[k]+(a&&b?1.415:1);
   if(!nav[n]||seen[n]===it&&cost[n]<=d||a&&b&&(!nav[k+a]||!nav[k+b*W]))continue;
   let x=gx(n),z=gz(n);if(walls.some(w=>overlap(w,x,z,.4)))continue;
   open(n,d,k,hypot(x-g.x,z-g.z))
  }
 }
 const result=[];for(let k=best;k!==s&&k>=0;k=prev[k])result.push({x:gx(k),z:gz(k)});
 return result
}
export class Match{
 constructor(seed=Date.now(),teamNames=[],localId=0){
  this.rand=rng(seed);if(!nav)build();
  this.time=0;this.end=null;this.alive=20;this.events=[];this.loot=[];this.walls=[];this.nextId=0;
  this.pilots=names.map((_,id)=>newPerson(id));this.team=this.pilots.slice(0,max(1,teamNames.length));this.squad=this.team.length>1;
  this.me=this.team[localId];
  for(const p of this.team){
   p.human=true;p.pitch=-.58;p.name=teamNames[p.id]||p.name;p.revives=0;p.down=0;p.shieldUntil=0
  }
  this.plane={x:0,y:53,z:-78};this.zone={x:0,z:0,r:108};this.setPhase(0);this.wait+=10;
  this.nearest=null;this.blockHint=0;this.pulse=0;
  const rand=this.rand;
  for(const p of this.pilots){
    if(p.human)continue;
    let t=towns[(p.id-1)%4],a=rand()*TAU,r=5+rand()*19;
    p.drop=p.id>16?this.randomSpot({x:0,z:0},33):this.randomSpot({x:t.x+sin(a)*r,z:t.z+cos(a)*r},6);
    p.exit=clamp((p.drop.z+78)/21+(rand()-.5)*2.4,.42,6.5);p.aimSkill=.65+rand()*.6
  }
  let bag=[1,5,3,2,4,6,7,8,0,4,1,6,5,3,2,8,7,4];
  for(let i=0;i<pickups.length;i++){
    const [x,z,y]=pickups[i],h=y??land(x,z);
    if(obstructed(x,h,z,1.1,.2))continue;
    this.dropItem(i<72?bag[i%18]:bag[floor(rand()*bag.length)],{x,z,y:h})
  }
 }
 // A separate, untimed exploration session. No changes to the network roster.
 explore(){
   if(this.squad)throw Error('Exploration is local only');
   this.roam=true;this.pilots=[this.me];this.alive=1;this.loot=[];
   this.plane.z=300;this.visits=new Set();
   Object.assign(this.me,{x:0,z:5,yaw:3.11,facing:3.11,explorer:true});
   this.landPerson(this.me);this.me.pitch=-.198;
   this.discover();
   return this
 }
 discover(){
   for(const l of landmarks){
     if(this.visits.has(l.name)||dist(this.me,l)>8)continue;
     this.visits.add(l.name);
     this.say(this.visits.size===landmarks.length?'Island explored · All locations found':l.name+' discovered');
     this.emit('pickup');
   }
 }
 randomSpot(t,r){
  for(let i=0;i<28;i++){
   const a=this.rand()*TAU,d=this.rand()*r,x=t.x+sin(a)*d,z=t.z+cos(a)*d;
   if(valid(x,z))return {x,z}
  }
  return {x:0,z:0}
 }
 dropItem(type,p,bag){this.loot.push({x:p.x,y:p.y,z:p.z,id:++this.nextId,type,bag})}
 emit(type,info={}){this.events.push({type,...info})}
 personal(p,type,extra={}){if(p.human)this.emit(type,{recipient:p.id,...extra})}
 say(msg,p=this.me){this.personal(p,'say',{msg})}
 subject(){return this.me.alive?this.me:this.team.find(p=>p.alive&&!p.down)||this.team.find(p=>p.alive)||this.me}
 setPhase(i){
   this.phase=i;const [r,wait,duration,dps]=phases[i];
   this.wait=wait;this.duration=duration;this.dps=dps;
   this.from={...this.zone};
   const a=this.rand()*TAU,d=(this.zone.r-r)*(.35+this.rand()*.53);
   let x=this.zone.x+sin(a)*d,z=this.zone.z+cos(a)*d;
   for(let count=0;count<20&&(land(x,z)<1||r<15&&!valid(x,z));count++){x=mix(x,this.zone.x,.19);z=mix(z,this.zone.z,.19)}
   this.next={x,z,r}
 }
 storm(dt){
   this.wait-=dt;
   if(this.wait<0){
     let u=min(1,-this.wait/this.duration);
     for(let k of ['x','z','r'])this.zone[k]=mix(this.from[k],this.next[k],u);
     if(u===1&&this.phase<phases.length-1)this.setPhase(this.phase+1)
   }
   const p=this.me;
   this.outside=dist(p,this.zone)>this.zone.r||!this.zone.r;
   if(this.outside&&p.stage==='live'&&this.time>=this.pulse){this.emit('warning');this.pulse=this.time+1}
 }
 get countdown(){return Math.ceil(this.wait>=0?this.wait:max(0,this.duration+this.wait))}
 jumpOut(p){
  p.stage='glide';p.x=this.plane.x;p.z=this.plane.z;p.y=48.25;p.vy=-5.85;
  if(!p.human)p.yaw=atan2(p.drop.x-p.x,p.drop.z-p.z);
  else{p.pitch=-.53;p.x=(p.id-(this.team.length-1)*.5)*1.4;this.personal(p,'deploy')}
 }
 fly(p,dt,input){
  if(p.stage==='plane'){
   p.z=this.plane.z;
   if(!p.human?this.time>=p.exit:(input.jump||input.use||this.time>=6.55))this.jumpOut(p);
   return
  }
  let vx=0,vz=0;
  if(!p.human){
    const d=dist(p,p.drop),speed=min(12,d*1.75);vx=sin(p.yaw)*speed;vz=cos(p.yaw)*speed;
    if(d>.25)p.yaw=atan2(p.drop.x-p.x,p.drop.z-p.z)
  }else{
    let f=input.f||0,s=input.s||0,m=max(1,hypot(f,s));
    if(!f&&!s)f=.34;
    vx=(sin(p.yaw)*f+cos(p.yaw)*s)*12/m;vz=(cos(p.yaw)*f-sin(p.yaw)*s)*12/m
  }
  let k=1-Math.exp(-dt*5);
  p.vx=mix(p.vx,vx,k);p.vz=mix(p.vz,vz,k);
  let x=p.x+p.vx*dt,z=p.z+p.vz*dt;
  if(hypot(x,z)>shore(x,z)-2){let a=(shore(x,z)-2)/hypot(x,z);x*=a;z*=a}
  const h=floorAt(x,z,100,.32);
  if(h<=p.y+.05){p.x=x;p.z=z}
  p.y+=p.vy*dt;
  if(p.y<=floorAt(p.x,p.z,99,.32)+.02){
    this.landPerson(p)
  }
 }
 landPerson(p){
   let y=floorAt(p.x,p.z,99,.32);
   const bad=(x,z)=>near(x,z).some(b=>(b.kind==='tree'||b.kind==='pole')&&overlap(b,x,z,.38))||this.walls.some(w=>overlap(w,x,z,.36));
   if(bad(p.x,p.z)){
     const spot=this.randomSpot(p,4);p.x=spot.x;p.z=spot.z;y=floorAt(p.x,p.z,99,.32)
   }
   p.y=y;p.vy=p.vx=p.vz=0;p.stage='live';p.ground=true;p.pitch=-.065;p.fire=.12;p.arrived=this.time;p.scan=this.rand()*.3;
   this.personal(p,'land')
 }
 collides(p,x,z,h){
   const y=p.y+(p.ground?.353:.035);
   for(const b of near(x,z))if(b.y0<p.y+h&&b.y1>y&&overlap(b,x,z,.314))return true;
   for(const b of this.walls)if(b.y0<p.y+h&&b.y1>y&&overlap(b,x,z,.314))return true;
   return hypot(x,z)>shore(x,z)+.5
 }
 move(p,dt,mx,mz,speed,jump=false){
   const wasGrounded=p.ground;
   p.grace=wasGrounded?.098:max(0,(p.grace||0)-dt);
   p.jumpBuffer=jump?.155:max(0,(p.jumpBuffer||0)-dt);
   const launch=p.jumpBuffer>0&&p.grace>0;
   if(launch){
    p.grace=p.jumpBuffer=0;p.crouch=false;
    p.ground=false;p.vy=6.55;this.personal(p,'step')
   }
   const h=p.crouch?1.345:1.867;
   let k=1-Math.exp(-dt*(p.ground?24:launch?18:5.7));
   p.vx=mix(p.vx,mx*speed,k);p.vz=mix(p.vz,mz*speed,k);
   let x=p.x+p.vx*dt,z=p.z+p.vz*dt;
   if(!this.collides(p,x,p.z,h))p.x=x;else p.vx=0;
   if(!this.collides(p,p.x,z,h))p.z=z;else p.vz=0;
   let floor=floorAt(p.x,p.z,p.y+(p.ground?.36:.025),.313);
   p.vy-=17.8*dt;let y=p.y+p.vy*dt;
   if(p.vy>0)for(const b of near(p.x,p.z)){
     if(b.y0>=p.y+h-.001&&b.y0<y+h&&overlap(b,p.x,p.z,.314)){y=b.y0-h;p.vy=0}
   }
   // Stay attached to descending steps and slopes, but fall freely from ledges.
   const snap=wasGrounded&&!launch&&p.vy<0&&p.y-floor<=.36;
   if(!wasGrounded&&y<=floor&&p.vy< -3){
     p.landed=this.time;
     if(p.human)this.personal(p,'land')
   }
   if(y<=floor||snap){p.y=floor;p.vy=0;p.ground=true}else{p.y=y;p.ground=false}
   p.speed=hypot(p.vx,p.vz);
   if(p.ground&&p.speed>.4){
    p.cycle+=p.speed*dt*2.32;p.step-=dt*p.speed;
    if(p.step<=0){p.step=1.82;if(p.human||this.team.some(q=>dist(p,q)<10))this.emit('step',{p,surface:surface(p)})}
   }
 }
 camera(p=this.subject()){
   let yaw=p.yaw,pitch=p.pitch+p.kick;
   let v=direction(yaw,pitch),center=eye(p),len=p.ads?1.78:3.32,side=p.ads?.51:.72,up=p.ads?.12:.29;
   if(p.stage==='live'&&!p.ads){
     const weight=p.ground?min(1,p.speed/6):0;
     up+=.025*weight*sin(p.cycle*2)-.082*Math.exp(-13*(this.time-(p.landed??-2)));
     side+=.026*weight*sin(p.cycle);
     len=p.explorer?2.98:3.05
   }
   if(p.stage==='plane'){
     center={...this.plane};len=20.1;side=0;up=3.45
   }else if(p.stage==='glide'){
     center.y+=1.4;len=7.4;side=.28;up=1.45
   }
   const scope=p.ads&&p.slot===3;if(scope){len=.055;side=0;up=0}
   const dest=offset(center,v,-len);dest.x+=cos(yaw)*side;dest.z-=sin(yaw)*side;dest.y+=up;
   const r=unit(center,dest);
   const l=p.stage==='plane'?r.l:max(.01,cast(center,r,r.l,this.walls,.18).t-.02);
   const pos=offset(center,r,l);
   return {...pos,yaw,pitch,dir:v,fov:(p.stage==='live'?1.09:1.21)*(p.ads?guns[p.slot].zoom:1),hidden:l<.84||scope,scope}
 }
 ray(owner,o,v,length){
   let res=cast(o,v,length,this.walls);
   for(const p of this.pilots){
    if(!p.alive||p.down||p===owner||owner.human&&p.human||p.stage==='plane'||dist(p,o)>res.t+1)continue;
    let top=headY(p)-.18;
    const body=intersect(o,v,bounds(p.x,p.y,p.z,.65,top-p.y,.56));
    const head=intersect(o,v,bounds(p.x,top,p.z,.419,.415,.419));
    let d=min(body,head);
    if(d<res.t)res={t:d,victim:p,head:head<=body}
   }
   return res
 }
 spread(p){
   const g=guns[p.slot];
   return (g.spread*(p.ads?(p.slot===3?.032:p.slot===2?.82:.37):1)+min(.032,p.heat*.0027)+(p.speed>1.2?.008:0)+(p.ground?0:.025))*(p.crouch?.76:1)
 }
 reload(p){
   const s=p.slot,g=guns[s];
   if(p.action||p.mag[s]===g.mag)return;
   if(!p.reserve[s]){if(p.human&&this.time>(p.blockHint||0)){this.say('No reserve ammo',p);p.blockHint=this.time+1.8}return}
   p.action={type:'reload',left:g.reload,total:g.reload};p.ads=false;
   this.personal(p,'reload')
 }
 equip(p,s){
   if(s===p.slot)return;
   if(p.mag[s]<0){this.say('Loot required · '+guns[s].name,p);return}
   p.action=null;p.ads=false;p.slot=s;p.heat=0;p.fire=max(p.fire,.19);
   this.personal(p,'switch')
 }
 heal(p){
   if(p.med<=0||p.hp>=100){this.say(p.hp>=100?'Health full':'Find a medkit',p);return}
   if(p.action?.type==='heal')return;
   p.action={type:'heal',left:2.85,total:2.85};p.ads=false;
   this.personal(p,'heal')
 }
 finishAction(p){
   const t=p.action.type,s=p.slot;
   if(t==='revive'){
    const q=this.team[p.action.target];p.action=null;
    if(this.canRevive(p,q)){
     q.down=0;q.hp=45;q.shieldUntil=this.time+1.5;q.knockedBy=null;p.revives++;
     this.emit('say',{msg:p.name+' revived '+q.name});this.personal(p,'healed');this.personal(q,'healed')
    }
    return
   }
   if(t==='reload'){
    const n=min(guns[s].mag-p.mag[s],p.reserve[s]);p.mag[s]+=n;p.reserve[s]-=n;
   }else{p.hp=min(100,p.hp+65);p.med--}
   p.action=null;
   this.personal(p,t==='heal'?'healed':'switch')
 }

 shoot(p,target=null){
   let s=p.slot,g=guns[s];if(p.fire>0||p.action?.type==='reload')return;
   if(p.mag[s]<=0){this.reload(p);return}
   p.action=null;p.mag[s]--;p.fire=g.gap;
   const from=eye(p),bot=!p.human;let dir,spread=this.spread(p);
   if(!bot){
     const c=this.camera(p),aim=this.ray(p,c,c.dir,g.range+5);
     const pos=offset(c,c.dir,aim.t);
     dir=unit(from,pos);
   }else{
     const d=dist(p,target);
     dir=unit(from,{x:target.x,y:headY(target)-.51+this.rand()*.22,z:target.z});
     spread=(.042+.35/max(5,d))*(target.human?1.48:1)*p.aimSkill+(s===2?.045:s===3?-.013:0);
   }
   const right=direction(p.yaw+PI/2),muzzle=offset(offset(from,dir,.76),right,.235);muzzle.y-=.21;
   let hits=new Map();
   for(let j=0;j<g.pellets;j++){
     const a=this.rand()*TAU,r=Math.sqrt(this.rand())*spread,dx=r*cos(a),dy=r*sin(a);
     const v=unit({x:0,y:0,z:0},{x:dir.x+right.x*dx,y:dir.y+dy,z:dir.z+right.z*dx});
     const result=this.ray(p,from,v,g.range),to=offset(from,v,result.t);
     if(!bot||this.team.some(q=>dist(p,q)<85||result.victim===q))this.emit('shot',{p,from:muzzle,to,s,first:j===0,impact:result.t<g.range});
     let amount=g.dmg*clamp(1-.55*(result.t-g.fall)/(g.range-g.fall),.45,1);
     if(result.victim){
       let h=hits.get(result.victim)||{d:0,head:false};
       h.head||=result.head;h.d+=amount*(result.head?2.08:1);hits.set(result.victim,h)
     }else if(result.hit?.shield){
       let wall=result.hit.shield;wall.hp-=g.dmg;
       if(wall.hp<=0){
         this.walls=this.walls.filter(w=>w.shield!==wall);this.emit('break',{at:to})
       }
     }
   }
   for(const [q,h] of hits)this.damage(q,h.d,p,h.head);
   p.heat=min(13,p.heat+1.33);p.kick=min(.18,p.kick+g.kick*(p.ads?.53:1)*(p.crouch?.8:1));
   if(p.human)p.yaw+=(this.rand()-.5)*g.kick*.48;
 }
 damage(p,n,source=null,head=false){
   if(!p.alive||p.down||this.end||source&&(p.human&&source.human||this.time<p.shieldUntil))return;
   let raw=n;
   if(source){
    let key=head?'helm':'vest',absorb=min(p[key],n*(head?.52:.42));p[key]-=absorb;n-=absorb;
    if(p.action?.type==='heal'||p.action?.type==='revive')p.action=null;
    let out=min(n,p.hp);source.damage+=out;
    this.personal(source,'hit',{at:eye(p),n:max(1,round(out)),head});
    this.personal(p,'hurt',{dir:atan2(source.x-p.x,source.z-p.z),strength:min(1,raw/34)});
    p.danger=this.time;p.threat=source;p.scan=0;
   }
   p.hp=max(0,p.hp-n);
   if(p.hp>0)return;
   if(p.human&&this.team.some(q=>q!==p&&q.alive&&!q.down)){
    p.down=30;p.knockedBy=source;p.action=null;p.ads=false;p.crouch=true;p.sprint=false;p.jumpBuffer=0;
    this.emit('say',{msg:p.name+' is down · Revive nearby'});
    for(const q of this.pilots)if(q.target===p){q.target=null;q.scan=0}
    return
   }
   this.eliminate(p,source,head)
 }
 eliminate(p,source=null,head=false,reason='Storm'){
   if(!p.alive||this.end)return;
   p.hp=0;p.down=0;p.alive=false;p.diedAt=this.time;this.alive--;p.action=null;p.ads=false;
   if(source)source.kills++;
   this.emit('kill',{killer:source?.name||reason,byId:source?.id,weapon:source?guns[source.slot].code:'',name:p.name,head,mine:source===this.me,at:eye(p)});
   const y=floorAt(p.x,p.z,p.y+.15);
   this.dropItem(9,{x:p.x,y,z:p.z},{med:p.med,charges:p.charges,helm:p.helm,vest:p.vest,mag:p.mag.slice(),reserve:p.reserve.slice()});
   for(const q of this.pilots)if(q.target===p){q.target=null;q.scan=0}
   const standing=this.team.some(q=>q.alive&&!q.down);
   const enemies=this.pilots.filter(q=>q.alive&&!q.human).length;
   if(!standing||enemies===0){
    if(!standing)for(const q of this.team)if(q.alive){q.alive=false;q.hp=0;q.down=0;q.diedAt=this.time;this.alive--}
    this.end=this.stats(standing?1:enemies+1,source?.name||reason);
    this.emit('end',{win:standing})
   }
 }
 stats(placement,by){
   const p=this.me;
   return {placement,kills:p.kills,damage:round(p.damage),time:floor(p.diedAt??this.time),by,revives:p.revives}
 }
 canRevive(p,q){
   return !!(p.alive&&!p.down&&p.stage==='live'&&q&&q!==p&&q.alive&&q.down>0&&dist(p,q)<=3.2&&abs(p.y-q.y)<1.8&&this.see(p,q))
 }
 rescueTarget(p){
   return this.team.filter(q=>this.canRevive(p,q)).sort((a,b)=>dist(p,a)-dist(p,b))[0]
 }
 crawl(p,dt,i){
   const f=i.f||0,s=i.s||0,k=max(1,hypot(f,s));
   this.move(p,dt,(sin(p.yaw)*f+cos(p.yaw)*s)/k,(cos(p.yaw)*f-sin(p.yaw)*s)/k,1.18)
 }
 disconnect(id){
   const p=this.team[id];if(p?.alive)this.eliminate(p,null,false,'Disconnected')
 }
 wall(p){
   if(p.charges<1){this.say('No wall charges',p);return false}
   const forward=direction(p.yaw),right=direction(p.yaw+PI/2);
   let segments=[],group={hp:270};
   for(let i=-3;i<=3;i++){
    let c=offset(offset(p,forward,2.76-i*i*.079),right,i*.65),y=floorAt(c.x,c.z,p.y+.78);
    const b=bounds(c.x,y-.18,c.z,.84,2.86-abs(i)*.095,.84);
    if(abs(y-p.y)>1.45||near(c.x,c.z).some(o=>overlap(o,c.x,c.z,.39)&&o.y1>y+.16&&o.y0<b.y1)||
        this.walls.some(o=>overlap(o,c.x,c.z,.48))||this.pilots.some(q=>q.alive&&inside(b,q))){
     this.say('Need more open space',p);return false
    }
    b.shield=group;segments.push(b)
   }
   this.walls.push(...segments);p.charges--;this.emit('wall',{at:segments[3]});return true
 }
 worth(p,it){
   const t=it.type;
   return t<4?p.mag[t]<0||p.reserve[t]<guns[t].mag*2:t===4?p.reserve.some((n,i)=>p.mag[i]>=0&&n<guns[i].mag*4):t===5?p.med<5:t===6?p.vest<75:t===7?p.helm<40:t===8?p.charges<5:true
 }
 take(p,it){
   if(!it||!this.worth(p,it))return;
   const i=this.loot.indexOf(it);if(i<0)return;
   this.loot.splice(i,1);
   const t=it.type;
   if(t<4){
    const fresh=p.mag[t]<0;
    if(fresh)p.mag[t]=guns[t].mag;
    p.reserve[t]+=guns[t].mag*(fresh?2:1);
    if(fresh&&p.human)this.equip(p,t)
   }else if(t===4){
    for(let j=0;j<4;j++)if(p.mag[j]>=0)p.reserve[j]+=guns[j].mag
   }else if(t===5)p.med++;
   else if(t===6)p.vest=75;
   else if(t===7)p.helm=40;
   else if(t===8)p.charges++;
   else{
    const b=it.bag;
    for(let j=0;j<4;j++)if(b.mag[j]>=0){
      if(p.mag[j]<0){p.mag[j]=b.mag[j];p.reserve[j]+=b.reserve[j]}else p.reserve[j]+=b.reserve[j]+b.mag[j]
    }
    p.helm=max(p.helm,b.helm);p.vest=max(p.vest,b.vest);p.med=min(5,p.med+b.med);p.charges=min(5,p.charges+b.charges)
   }
   if(p.human){this.say(t===9?'Gear collected':'+ '+label[t],p);this.personal(p,'pickup')}
 }
 gather(p,interact=false,preview=false){
   let best=null,reach=2.35;
   for(let i=this.loot.length-1;i>=0;i--){
    const l=this.loot[i];
    if(abs(l.x-p.x)>2.35||abs(l.z-p.z)>2.35||abs(l.y-p.y)>1.34)continue;
    const d=dist(l,p);if(d>2.35||!this.worth(p,l))continue;
    const from=eye(p),v=unit(from,{...l,y:l.y+.38});
    if(cast(from,v,v.l,this.walls).t<v.l-.02)continue;
    if(!p.human||(l.type===4||l.type===5)&&d<=1.72){if(!preview)this.take(p,l);continue}
    if(d<reach){reach=d;best=l}
   }
   p.nearestId=best?.id??null;if(p===this.me)this.nearest=best;
   if(p.human&&interact&&best){this.take(p,best);if(p===this.me)this.nearest=null}
 }
 player(p,dt,i){
   if(i.use&&this.squad){
    const q=this.rescueTarget(p);
    if(q){
     if(p.action?.type!=='revive')p.action={type:'revive',target:q.id,left:3,total:3};
     i={...i,use:false}
    }
   }
   if(p.action?.type==='revive'&&(i.jump||i.fire||i.wall||i.med))p.action=null;
   if(i.crouch)p.crouch=!p.crouch;
   if(i.jump)p.crouch=false;
   if(p.explorer){
     p.sprint=!!i.sprint&&!p.crouch;
     const f=i.f||0,s=i.s||0,k=max(1,hypot(f,s));
     if(hypot(f,s)>.02)p.facing+=diff(p.yaw+atan2(s,f),p.facing)*(1-Math.exp(-dt*13));
     this.move(p,dt,(sin(p.yaw)*f+cos(p.yaw)*s)/k,(cos(p.yaw)*f-sin(p.yaw)*s)/k,p.crouch?1.7:p.sprint?7.4:3.9,i.jump);
     this.discover();return
   }
   if(i.slot!=null)this.equip(p,i.slot);
   if(i.wheel)for(let n=1;n<5;n++){
     let s=(p.slot+i.wheel*n+8)%4;if(p.mag[s]>=0){this.equip(p,s);break}
   }
   if(i.med)this.heal(p);if(i.reload)this.reload(p);if(i.wall)this.wall(p);
   p.ads=!!i.ads&&!p.action;
   p.sprint=!!i.sprint&&!p.crouch&&!p.ads&&!i.fire&&!p.action;
   const f=i.f||0,s=i.s||0,m=max(1,hypot(f,s));
   const x=(sin(p.yaw)*f+cos(p.yaw)*s)/m,z=(cos(p.yaw)*f-sin(p.yaw)*s)/m;
   const pace=p.action?.type==='revive'?1.1:p.action?.type==='heal'?1.7:p.crouch?2.28:p.ads?3.2:p.sprint?8.4:5.35;
   this.move(p,dt,x,z,pace,i.jump);
   this.gather(p,i.use);
   if(i.fire)this.shoot(p);
   if(!p.mag[p.slot]&&!p.action&&p.fire<.1&&p.reserve[p.slot])this.reload(p)
 }
 see(p,q){
   const a=eye(p),b=eye(q);b.y-=.16;let v=unit(a,b);
   return cast(a,v,v.l,this.walls).t>=v.l-.035
 }
 scan(p){
   const rnd=this.rand;
   p.scan=.21+rnd()*.16;
   let val=Infinity,target=null;
   for(const q of this.pilots){
    if(p===q||!q.alive||q.down||q.stage!=='live'||(this.time-q.arrived<(q.human?3.1:1.55)&&q.damage===0))continue;
    const d=dist(p,q),prev=q===p.target,threat=q===p.threat&&this.time-p.danger<4;
    if(d>(threat?83:prev?65:51))continue;
    const score=d*(prev?.67:1)*(threat?.63:1);
    if(score>=val||(!prev&&!threat&&d>18&&abs(diff(atan2(q.x-p.x,q.z-p.z),p.yaw))>1.78))continue;
    if(this.see(p,q)){target=q;val=score}
   }
   if(target!==p.target&&target){p.aim=.47+rnd()*.48+(target.human?.24:0);p.burst=2+floor(rnd()*5)}
   p.target=target;
   if(!p.target||dist(p,p.target)>8)this.gather(p);
   if(!p.target&&p.hp<=57&&p.med&&this.time-p.danger>1)this.heal(p);
   let d=target?dist(p,target):25;
   const order=d<10?[2,1,0,3]:d<23?[1,0,2,3]:d<34?[0,3,1,2]:[3,0,1,2];
   if(!p.action)for(let s of order){
     if(p.mag[s]>=0&&(p.mag[s]+p.reserve[s]>0)){
      this.equip(p,s);if(!p.mag[s]||!target&&p.mag[s]<guns[s].mag*.36)this.reload(p);
      break
     }
   }
   if(p.hp<43&&target&&p.charges&&this.time-p.danger<.9&&rnd()<.34&&d>7){
     p.yaw=atan2(target.x-p.x,target.z-p.z);
     if(this.wall(p)){p.target=null;if(p.med)this.heal(p)}
   }
 }
 goal(p,force){
   const r=this.rand,zone=this.next,need=force||this.wait<6&&dist(p,zone)>zone.r*.72;
   if(need){
    if(!p.goal||!p.goal.safe||dist(p.goal,zone)>zone.r*.75+1||dist(p,p.goal)<1)p.goal={...this.randomSpot(zone,max(.7,zone.r*.58)),safe:true};
   }else{
    let pick=null,score=23;
    for(const l of this.loot){
      if(abs(l.x-p.x)>23||abs(l.z-p.z)>23||abs(l.y-land(l.x,l.z))>1.6||!this.worth(p,l))continue;
      let d=dist(l,p);if(d<score){score=d;pick=l}
    }
    if(pick)p.goal=pick;
    else if(!p.goal||p.goal.type!=null||dist(p,p.goal)<1.5||p.roam<=0){
      p.goal=this.randomSpot(r()<.5?this.zone:p, min(33,this.zone.r*.85));p.roam=5+r()*4
    }
   }
   p.path=pathTo(p,p.goal,this.walls);p.reroute=.99+r()*.62
 }
 bot(p,dt){
   const r=this.rand;
   p.scan-=dt;p.turn-=dt;p.aim-=dt;p.roam-=dt;p.reroute-=dt;
   if(p.scan<=0)this.scan(p);
   const force=dist(p,this.zone)>this.zone.r-3.5||this.wait<3&&dist(p,this.next)>this.next.r-2;
   let q=p.target,mx=0,mz=0,speed=force?6.3:4.27;
   if(q){
     let d=dist(p,q),ang=atan2(q.x-p.x,q.z-p.z);
     p.yaw+=clamp(diff(ang,p.yaw),-6*dt,6*dt);p.pitch=atan2(headY(q)-.43-headY(p),max(.01,d));
     if(p.turn<=0){p.turn=.45+r()*1.2;p.strafe=(r()<.5?-1:1)*(.54+r()*.46)}
     const push=d>guns[p.slot].fall*.7?.63:d<5?-.53:0;
     mx=sin(ang)*push+cos(ang)*p.strafe;mz=cos(ang)*push-sin(ang)*p.strafe;speed=3.22;
     if(p.aim<=0&&p.fire<=0&&!p.action&&abs(diff(ang,p.yaw))<.18&&this.see(p,q)){
        this.shoot(p,q);
        if(--p.burst<=0){p.aim=.44+r()*.62+(q.human?.21:0);p.burst=2+floor(r()*5)}
     }
   }else p.pitch=0;
   if(!q||force){
     if(p.reroute<=0||!p.goal||force&&!p.goal.safe)this.goal(p,force);
     while(p.path.length&&dist(p,p.path.at(-1))<.33)p.path.pop();
     let g=p.path.at(-1)||p.goal;
     const d=max(.03,dist(g,p));mx=(g.x-p.x)/d;mz=(g.z-p.z)/d;
     if(!q)p.yaw+=clamp(diff(atan2(mx,mz),p.yaw),-dt*4.9,dt*4.9);
     speed=force?6.25:4.35;
     if(p.speed<.25&&p.ground&&!p.action)p.reroute=min(.25,p.reroute)
   }
   const l=max(1,hypot(mx,mz));p.sprint=speed>5;
   this.move(p,dt,mx/l,mz/l,p.action?.type==='heal'?1.15:speed)
 }
 step(dt,input={},peers={}){
   if(this.end)return;
   this.time+=dt;
   if(this.roam){this.player(this.me,dt,input);return}
   this.plane.z=-78+21*this.time;this.storm(dt);
   for(const p of this.pilots){
    if(!p.alive||this.end)continue;
    const cmd=p===this.me?input:peers[p.id]||{};
    if(p.human&&p!==this.me&&Number.isFinite(cmd.yaw)){
      p.yaw=cmd.yaw;if(cmd.stage===p.stage)p.pitch=clamp(cmd.pitch,-1.33,1.3)
    }
    if(p.stage!=='live'){this.fly(p,dt,cmd);continue}
    if(p.down){
     p.down-=dt*(1+(dist(p,this.zone)>this.zone.r||!this.zone.r?this.dps*.5:0));
     if(p.down<=0)this.eliminate(p,p.knockedBy);else this.crawl(p,dt,cmd);
     continue
    }
    if(dist(p,this.zone)>this.zone.r||!this.zone.r)this.damage(p,this.dps*dt);
    if(!p.alive||p.down||this.end)continue;
    if(p.action?.type==='revive'&&!this.canRevive(p,this.team[p.action.target])){
     p.action=null;this.say('Revive interrupted',p)
    }
    p.fire-=dt;p.heat=max(0,p.heat-dt*5.8);p.kick*=Math.exp(-dt*7.7);
    if(p.action&&(p.action.left-=dt)<=0)this.finishAction(p);
    if(!p.human)this.bot(p,dt);else this.player(p,dt,cmd)
   }
 }
}

