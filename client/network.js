import {Match} from './sim.js';
import {Leader,Follower} from './frames.js';
const now=()=>performance.now();
const utf=new TextEncoder(),decode=new TextDecoder();
const options=(op,data)=>({method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({op,...data})});
async function call(op,data){
 const stopper=new AbortController(),timer=setTimeout(()=>stopper.abort(),6500);
 try{
  const res=await fetch('/api/squad',{...options(op,data),signal:stopper.signal});
  const body=await res.json();
  if(!res.ok)throw Object.assign(new Error(body.error||'Room unavailable.'),{status:res.status});
  return body
 }catch(e){if(e.status)throw e;throw new Error('Connection interrupted. Check your network.')}
 finally{clearTimeout(timer)}
}
// Only opaque, short-lived match frames go to the project-specific realtime channel.
// Room membership and per-seat credentials always stay with the same-origin service.
export async function frameCodec(key,game){
 const secret=await crypto.subtle.importKey('raw',Uint8Array.from(key.match(/../g),h=>parseInt(h,16)),'AES-GCM',false,['encrypt','decrypt']);
 const params=(iv,id)=>({name:'AES-GCM',iv,additionalData:utf.encode(game+'-'+id)});
 return {
  async pack(packet,id){
   const nonce=crypto.getRandomValues(new Uint8Array(12));
   const bytes=new Uint8Array(await crypto.subtle.encrypt(params(nonce,id),secret,utf.encode(JSON.stringify(packet))));
   let out=String.fromCharCode(...nonce);
   for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return btoa(out)
  },
  async unpack(text,id){
   const data=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
   const bytes=await crypto.subtle.decrypt(params(data.slice(0,12),id),secret,data.slice(12));
   return JSON.parse(decode.decode(bytes))
  }
 }
}
export class Room{
 constructor({lobby,playing,closed,status,connect}){
  Object.assign(this,{lobby,playing,closed,status,connect});
  this.alive=true;this.lastSuccess=now();this.rev=0;this.game=null;this.inflight=0;this.pulseId=0;this.applied=0;this.lastStatus='';
 }
 async enter(name,code){
  const r=await call(code?'join':'create',{name,code});
  this.credentials={token:r.token,code:r.code};
  if(!this.alive){this.drop();return}
  this.update(r);this.schedule(350)
 }
 async change(op){
  if(this.changing||!this.alive)return;
  this.changing=true;
  try{this.update(await call(op,{...this.credentials,game:this.game}))}
  finally{this.changing=false}
 }
 drop(){
  if(this.credentials)fetch('/api/squad',{...options('leave',this.credentials),keepalive:true}).catch(()=>{})
 }
 close(reason=''){
  if(!this.alive)return;
  this.alive=false;clearTimeout(this.timer);this.stopStream();this.drop();this.closed(reason)
 }
 stopStream(){
  clearInterval(this.interval);clearTimeout(this.begin);this.wire?.close();this.wire=null;
  this.game=null;this.finalAt=0;this.g=this.sync=null;this.realtime=false;this.latest=null;this.started=false;
  this.setStatus('')
 }
 setStatus(s){if(this.lastStatus!==s){this.lastStatus=s;this.status(s)}}
 update(r){
  if(!this.alive||this.rev>r.rev)return;
  this.rev=r.rev;this.lastSuccess=now();this.id=r.seat;this.players=r.players;
  if(!r.game){
   if(this.game)this.stopStream();
   this.setStatus('');this.lobby(r);return
  }
  if(r.game!==this.game){
   this.stopStream();this.game=r.game;
   this.open(r).catch(()=>{if(this.game===r.game)this.close('Could not open a secure match. Reload the game.')});
   return
  }
  if(!this.sync)return;
  if(!this.id)for(let i=1;i<this.g.team.length;i++)if(!r.players[i])this.g.disconnect(i);
  if(r.frames)r.frames.forEach((frame,i)=>{if(frame)this.receive(i,frame,false)})
 }
 async open(r){
  const codec=await frameCodec(r.key,r.game);if(!this.alive||r.game!==this.game)return;
  this.codec=codec;this.latest=null;this.fastAt=[0,0,0,0];this.peerFast=[false,false,false,false];
  this.realtime=false;this.lastState=now();this.lastHostTime=-1;this.lastAdvance=now();
  const names=r.players.map((p,i)=>p?.name||'Player '+(i+1));
  const g=this.g=new Match(r.seed,names,r.seat);
  this.sync=this.id?new Follower(g):new Leader(g);
  this.startAt=now()+r.delay;this.sentAt=0;this.sending=false;this.finalAt=0;this.lastEdge=0;this.stageRevision=this.sentStageRevision=0;
  this.begin=setTimeout(()=>{
   if(this.game!==r.game)return;
   this.started=true;this.playing(g,this)
  },r.delay);
  this.setStatus('Squad deploying');
  this.interval=setInterval(()=>this.stream(),25);this.stream();this.schedule(0);
  try{
   const open=this.connect||(await import('./firebase.js')).openRealtime;
   if(this.game!==r.game)return;
   this.wire=open(r.channel,this.id,names.length,(id,text)=>{if(this.game===r.game)this.receive(id,text,true)},()=>{
     if(this.game===r.game){this.realtime=false;this.wire=null;this.schedule(0)}
   })
  }catch{this.realtime=false}
 }
 async receive(id,text,fast){
  const match=this.game,sync=this.sync;
  if(!sync||!(this.id?id===0:id>0&&id<this.players.length)||!this.players[id])return;
  try{
   const packet=await this.codec.unpack(text,id);
   if(match!==this.game||sync!==this.sync)return;
   if(fast)this.fastAt[id]=now();
   if(!(this.id?sync.receive(packet):sync.accept(id,packet)))return;
   this.peerFast[id]=!!packet.fast?.[this.id];
   this.lastState=now();
   if(this.id&&packet.t!==this.lastHostTime){this.lastAdvance=now();this.lastHostTime=packet.t}
  }catch{/* Ignore incomplete, foreign or expired frames. */}
 }
 async stream(){
  const sync=this.sync,t=now(),match=this.game;
  if(!sync||this.sending)return;
  if(this.g.end&&!this.finalAt)this.finalAt=t;
  // Publish a new stage as soon as the host simulates it. Keep the revision
  // pending if an earlier packet is still being encoded.
  const urgent=this.id?sync.edge!==this.lastEdge:this.stageRevision!==this.sentStageRevision;
  if(!urgent&&t-this.sentAt<(this.finalAt&&t-this.finalAt>900?680:this.id?49:78))return;
  const fast=this.fastAt.map(v=>v>0&&t-v<1150);
  const previous=this.realtime;
  this.realtime=!!this.wire&&this.players.every((p,i)=>!p||i===this.id||this.id&&i!==0||fast[i]&&this.peerFast[i]);
  if(previous&&!this.realtime)this.schedule(0);
  const delay=this.startAt-t;
  if(delay>0)this.setStatus('Dropping in '+Math.ceil(delay/1000));
  else if(this.id&&t-this.lastAdvance>2600&&!this.g.end)this.setStatus('Waiting for host');
  else if(t-this.lastSuccess>5000)this.setStatus('Reconnecting');
  else this.setStatus('');
  if(this.id&&t-this.lastAdvance>32000&&!this.g.end){this.close('Host connection lost.');return}
  this.sending=true;this.sentAt=t;this.lastEdge=sync.edge;this.sentStageRevision=this.stageRevision;
  try{
   const packet=this.id?sync.input():sync.snapshot();packet.fast=fast;
   const message=await this.codec.pack(packet,this.id);
   if(match!==this.game)return;
   this.latest=message;this.seq=packet.seq;this.wire?.send(message);
   if(urgent&&!this.realtime)this.schedule(0)
  }finally{if(match===this.game)this.sending=false}
 }
 schedule(ms){
  clearTimeout(this.timer);
  if(this.alive)this.timer=setTimeout(()=>this.pulse(),ms)
 }
 async pulse(){
  if(!this.alive)return;
  const active=this.game&&!this.realtime&&!this.g?.end;
  if(this.inflight>=(active?3:1)){this.schedule(32);return}
  const id=++this.pulseId;
  this.inflight++;
  // Slow round trips must not hold a newer movement or revive input behind them.
  this.schedule(active?100:this.game&&this.realtime?1500:800);
  try{
    const relay=!this.realtime||!!this.g?.end;
    const data={...this.credentials,game:this.game,seat:this.id,seq:this.seq,relay,frame:relay?this.latest:undefined};
    const r=await call('pulse',data);
    if(id>this.applied){this.applied=id;this.update(r)}
  }catch(e){
    if(!this.alive||id<this.applied)return;
    if([403,410].includes(e.status)||now()-this.lastSuccess>32000){this.close(e.status?e.message:'Connection lost.');return}
    this.schedule(650);this.setStatus('Reconnecting')
  }finally{this.inflight--}
 }
 step(dt,i,press){
  if(!this.started)return;
  const g=this.g;
  if(!this.id){
   const stages=g.team.map(p=>p.stage);
   g.step(dt,i,this.sync.inputs());
   if(g.team.some((p,j)=>p.stage!==stages[j])){
     this.stageRevision++;
     this.stream()
   }
   return
  }
  this.sync.record(i,press);this.sync.predict(dt,i);
  if(this.sync.edge!==this.lastEdge)this.stream()
 }
 collect(){if(!this.id&&this.sync)this.sync.collect()}
}
