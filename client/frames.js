import {bounds,clamp,diff,dist,mix} from './island.js';
const n=v=>Math.round(v*100)/100;
const vec=v=>({x:n(v.x),y:n(v.y),z:n(v.z)});
const stages=['plane','glide','live'];
const actor=p=>[n(p.x),n(p.y),n(p.z),Math.round(p.yaw*10000)/10000,Math.round(p.pitch*10000)/10000,
 stages.indexOf(p.stage),+p.alive+2*p.crouch+4*p.sprint+8*p.ads+16*p.ground,p.slot,
 n(p.vx),n(p.vy),n(p.vz),n(p.cycle),n(p.kick),Math.ceil(p.hp),Math.ceil(p.vest),Math.ceil(p.helm),
 ...(p.human?[p.mag,p.reserve,p.med,p.charges,p.kills,Math.round(p.damage),n(p.down),p.revives,p.action,n(p.heat),p.diedAt??null,p.nearestId??null]:[])];
const wall=b=>[n(b.x),n(b.y),n(b.z),n(b.h),n(b.shield.hp)];
const scalar=v=>Number.isFinite(v)?clamp(v,-1,1):0;
const edges=['jump','crouch','reload','med','wall','use','slot','wheel','tap'];
const now=()=>performance.now();
export class Leader{
 constructor(game){
  this.g=game;this.frameNo=0;this.eventNo=0;this.events=[];
  this.players=game.team.map(()=>({seq:0,ack:0,seen:now(),command:{},pending:[]}))
 }
 accept(id,packet){
  const remote=this.players[id];
  if(!remote||!id||!Array.isArray(packet?.held)||!Number.isSafeInteger(packet.seq)||packet.seq<=remote.seq)return false;
  const [f,s,sprint,fire,ads,yaw,pitch,stage]=packet.held;
  if(![yaw,pitch].every(Number.isFinite))return false;
  remote.seq=packet.seq;remote.seen=now();
  remote.command={f:scalar(f),s:scalar(s),sprint:!!sprint,fire:!!fire,ads:!!ads,yaw:yaw%(Math.PI*2),pitch:clamp(pitch,-1.225,1.12),stage};
  if(Array.isArray(packet.taps))for(const t of packet.taps.slice(0,18)){
   if(!Array.isArray(t))continue;
   const [num,k,val]=t;
   if(!Number.isSafeInteger(num)||num<=remote.ack||!edges.includes(k)||remote.pending.some(a=>a[0]===num)||remote.pending.length>=22)continue;
   if(k==='slot'&&(!Number.isInteger(val)||val<0||val>3)||k==='wheel'&&Math.abs(val)!==1)continue;
   remote.pending.push([num,k,k==='wheel'?Number(val):k==='slot'?val:true])
  }
  return true
 }
 inputs(){
  const commands={},t=now();
  for(let i=1;i<this.players.length;i++){
   const r=this.players[i];
   if(t-r.seen>17000){this.g.disconnect(i);continue}
   if(t-r.seen>650)continue;
   const c={...r.command};commands[i]=c;
   const used=new Set();
   while(r.pending.length){
    const [num,k,v]=r.pending[0];if(used.has(k))break;
    r.pending.shift();used.add(k);r.ack=num;c[k==='tap'?'fire':k]=v
   }
  }
  return commands
 }
 collect(){
  const g=this.g;
  for(const e of g.events){
    if(e.type==='warning'||e.type==='step'&&e.p&&!e.p.human||e.recipient===0||e.type==='shot'&&!e.first&&e.p&&!e.p.human)continue;
    const a={...e,p:e.p?.id};
    for(const k of ['from','to','at'])if(e[k])a[k]=vec(e[k]);
    this.events.push([++this.eventNo,n(g.time),a])
  }
  this.events=this.events.filter(a=>g.time-a[1]<.54).slice(-50)
 }
 snapshot(){
  const g=this.g;
  return {seq:++this.frameNo,t:n(g.time),a:g.pilots.map(actor),z:[g.zone,g.next,g.phase,n(g.wait),g.duration,g.dps,g.alive],
   w:g.walls.map(wall),l:g.loot.map(it=>it.type===9?[it.id,...[it.x,it.y,it.z].map(n)]:it.id),
   e:this.events,ack:this.players.map(r=>r.ack),end:g.end}
 }
}
export class Follower{
 constructor(game){
  this.g=game;this.loot=new Map(game.loot.map(l=>[l.id,l]));this.pending=[];this.edge=0;this.sent=0;
  this.frameNo=this.lastEvent=0;this.held={};this.lastRecv=0;this.initialized=false;
  this.correction={x:0,y:0,z:0};this.targets=[];this.gap=.12;
 }
 record(i,press){
  this.held=i;
  for(const [k,v] of Object.entries(press)){
    const edge=k==='fire'?'tap':k;
    if(edges.includes(edge))this.pending.push([++this.edge,edge,v])
  }
  if(this.pending.length>18)this.pending.splice(0,this.pending.length-18)
 }
 input(){
  const p=this.g.me,i=this.held;
  return {seq:++this.sent,held:[i.f||0,i.s||0,!!i.sprint,!!i.fire,!!i.ads,p.yaw,p.pitch,p.stage],taps:this.pending}
 }
 receive(packet){
  if(!packet||!Number.isSafeInteger(packet.seq)||packet.seq<=this.frameNo||packet.a?.length!==20||!Array.isArray(packet.z)||!Number.isFinite(packet.t))return false;
  const g=this.g,p=g.me,t=now();
  if(this.lastRecv)this.gap=clamp(mix(this.gap,(t-this.lastRecv)/1000,.27),.055,.36);
  this.frameNo=packet.seq;this.lastRecv=t;
  this.pending=this.pending.filter(a=>a[0]>packet.ack[p.id]);
  g.time=packet.t;g.plane.z=-78+21*g.time;
  [g.zone,g.next,g.phase,g.wait,g.duration,g.dps,g.alive]=packet.z;
  g.walls=packet.w.map(([x,y,z,h,hp])=>Object.assign(bounds(x,y,z,.84,h,.84),{shield:{hp}}));
  g.loot=packet.l.map(it=>typeof it==='number'?this.loot.get(it):{id:it[0],x:it[1],y:it[2],z:it[3],type:9}).filter(Boolean);
  for(let j=0;j<g.pilots.length;j++){
   const q=g.pilots[j],a=packet.a[j];
   const [x,y,z,yaw,pitch,stage,flags,slot,vx,vy,vz,cycle,kick,hp,vest,helm]=a;
   const next=stages[stage],snap=!this.initialized||q.stage!==next||Math.hypot(q.x-x,q.y-y,q.z-z)>6||q.alive!==!!(flags&1);
   Object.assign(q,{stage:next,alive:!!(flags&1),crouch:!!(flags&2),sprint:!!(flags&4),ads:!!(flags&8),slot,cycle,kick,hp,vest,helm});
   if(q.human)[q.mag,q.reserve,q.med,q.charges,q.kills,q.damage,q.down,q.revives,q.action,q.heat,q.diedAt,q.nearestId]=a.slice(16);
   if(snap||q!==p){
    Object.assign(q,{vx,vy,vz,speed:Math.hypot(vx,vz),ground:!!(flags&16)});
    if(snap)Object.assign(q,{x,y,z,yaw,pitch})
   }
   if(q===p){
    const lead=clamp(this.gap*.87,.05,.18);
    this.correction={x:snap?0:x+vx*lead-q.x,y:snap?0:y-q.y,z:snap?0:z+vz*lead-q.z};
    if(!snap&&q.stage==='live'&&q.ground&&!(flags&16)&&vy>0&&q.y<y-.45){q.vy=vy;q.ground=false;q.y=y}
    if(q.stage==='plane')q.z=z;
    if(snap){q.grace=q.jumpBuffer=0}
   }else this.targets[j]={x,y,z,yaw,pitch}
  }
  this.initialized=true;
  g.nearest=g.loot.find(it=>it.id===p.nearestId);
  for(const [seq,ts,raw] of packet.e){
   if(seq<=this.lastEvent)continue;
   this.lastEvent=seq;
   if(raw.recipient!=null&&raw.recipient!==p.id||raw.type==='step'&&raw.p===p.id)continue;
   if(g.time-ts>.4&&['shot','step'].includes(raw.type))continue;
   const e={...raw,p:g.pilots[raw.p],mine:raw.byId===p.id};
   if(e.type==='shot'&&!e.p)continue;
   g.events.push(e)
  }
  if(packet.end)g.end=g.stats(packet.end.placement,packet.end.by);
  return true
 }
 predict(dt,i){
  const g=this.g,p=g.me;
  if(!this.initialized||g.end)return;
  const age=(now()-this.lastRecv)*.001;
  if(age>.65)return;
  g.time+=dt;g.wait-=dt;g.plane.z=-78+21*g.time;
  for(let j=0;j<this.targets.length;j++){
   const q=g.pilots[j],tar=this.targets[j];if(!tar)continue;
   const k=1-Math.exp(-dt*2.55/this.gap),lead=clamp(age,0,this.gap);
   q.x=mix(q.x,tar.x+q.vx*lead,k);q.z=mix(q.z,tar.z+q.vz*lead,k);
   q.y=mix(q.y,tar.y+q.vy*lead,k);
   q.pitch=mix(q.pitch,tar.pitch,k);q.yaw+=diff(tar.yaw,q.yaw)*k;
   q.cycle+=q.speed*dt*2.32
  }
  g.outside=dist(p,g.zone)>g.zone.r||!g.zone.r;
  if(g.outside&&p.stage==='live'&&g.time>=g.pulse){g.emit('warning');g.pulse=g.time+1}
  if(!p.alive)return;
  if(p.stage==='plane'){p.z=g.plane.z;return}
  if(p.stage==='glide'){
   const state={stage:p.stage,pitch:p.pitch};
   g.fly(p,dt,i);
   if(p.stage!==state.stage){Object.assign(p,state);p.ground=false;p.vy=-5.85;g.events=g.events.filter(e=>e.type!=='land')}
  }else if(p.down){g.crawl(p,dt,i)}
  else{
   p.ads=!!i.ads&&!p.action;p.sprint=!!i.sprint&&!p.ads&&!p.crouch&&!i.fire&&!p.action;
   const f=i.f||0,s=i.s||0,m=Math.max(1,Math.hypot(f,s)),S=Math.sin(p.yaw),C=Math.cos(p.yaw);
   const pace=p.action?.type==='revive'?1.1:p.action?.type==='heal'?1.7:p.crouch?2.28:p.ads?3.2:p.sprint?8.4:5.35;
   g.move(p,dt,(S*f+C*s)/m,(C*f-S*s)/m,pace,i.jump);
   p.kick*=Math.exp(-dt*7.7);p.heat=Math.max(0,p.heat-dt*5.8)
  }
  const k=1-Math.exp(-dt*10);
  for(const axis of ['x','y','z']){
    const shift=this.correction[axis]*k;
    if(axis!=='y'||p.stage==='glide'||Math.abs(this.correction.y)>1.75)p[axis]+=shift;
    this.correction[axis]-=shift
  }
 }
}
