import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {database} from '../scripts/local-db.mjs';
import {Room,frameCodec} from '../client/network.js';
import {Match,eye} from '../client/sim.js';
import {Leader,Follower} from '../client/frames.js';
import {bounds,unit} from '../client/island.js';
import {setTimeout as sleep} from 'node:timers/promises';

const env={DB:database()},dt=1/60;
const fetchLocal=(url,init)=>worker.fetch(new Request(new URL(url,'https://local.site'),init),env);
globalThis.fetch=fetchLocal;
const send=async(op,data={},status=200)=>{
 const res=await fetchLocal('/api/squad',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op,...data})});
 const body=await res.json();assert.equal(res.status,status,JSON.stringify(body).slice(0,70));return body
};
const host=await send('create',{name:'Alpha'}),code=host.code,token=host.token;
assert.equal(code.length,7);assert(!('token' in host.players[0]));
await send('start',{code,token},409);
await send('join',{code,name:'Alpha'},409);
await send('join',{code,name:'<img src>'},400);
const [b,c,d]=await Promise.all(['Bravo','Cy','Delhi'].map(name=>send('join',{name,code})));
assert.equal(new Set([b.seat,c.seat,d.seat]).size,3);
await send('join',{code,name:'Excess'},409);
await send('start',{code,token:b.token},403);
await send('pulse',{code,token:'wrong'},403);
await send('leave',{code,token:b.token});
const live=await send('start',{code,token});
assert.equal(live.players.length,3);
await send('join',{code,name:'Post'},409);
const guest=await send('pulse',{code,token:d.token});
assert.equal(guest.game,live.game);assert.equal(guest.players[guest.seat].name,'Delhi');
const codec=await frameCodec(guest.key,guest.game);
const test=await codec.pack({data:7},0);
assert.deepEqual(await codec.unpack(test,0),{data:7});
await assert.rejects(codec.unpack(test,1));
await send('pulse',{code,token,game:live.game,frame:test});
assert.equal((await send('pulse',{code,token:d.token})).frames[0],test);
const pulse0={code,token,seat:0,game:live.game};
await send('pulse',{...pulse0,seq:302,frame:'newer'});
await send('pulse',{...pulse0,seq:301,frame:'delayed'});
const afterLag=await send('pulse',{code,seat:guest.seat,token:d.token,game:live.game});
assert.equal(afterLag.frames[0],'newer');
await send('pulse',{...pulse0,seq:303,frame:'wrong',token:'invalid'},403);
await send('reset',{code,token,game:live.game});
const next=await send('start',{code,token});
assert.notEqual(next.game,live.game);
await send('pulse',{code,token,game:live.game,frame:test});
assert.equal((await send('pulse',{code,token:d.token})).frames[0],null);
await send('leave',{code,token});await send('pulse',{code,token:d.token},410);
console.log('Room permissions, concurrent joins, capacity, slot compaction, private frames, rematch and close passed');

function ground(g){
 for(const p of g.team){p.x=43;p.z=-45+p.id;g.landPerson(p);p.fire=0;p.pitch=p.yaw=0}
 g.loot=[];g.time=11;g.events.length=0
}
function step(g,n,cmd={},peers={}){
 for(let j=0;j<n;j++){g.step(dt,cmd,peers);g.events=[]}
}
const g=new Match(242,['A','B','C','D']),[p,q,u,v,e]=g.pilots;
ground(g);
assert.equal(g.pilots.filter(p=>!p.human).length,16);
g.damage(q,500,p);assert.equal(q.hp,100);
const ray=g.ray(p,eye(p),unit(eye(p),eye(q)),2);assert.equal(ray.victim,undefined);
g.damage(q,500,e);assert.equal(q.down,30);assert.equal(g.alive,20);
assert(g.canRevive(p,q));
const wall=bounds(43,q.y,-44.5,3,3,.2);wall.shield={hp:270};g.walls=[wall];
assert(!g.canRevive(p,q));g.walls=[];
g.step(dt,{use:true});assert.equal(p.action.type,'revive');
g.damage(p,1,e);assert(!p.action);
g.step(dt,{use:true});p.x+=5;g.step(dt,{});assert(!p.action);p.x-=5;
g.step(dt,{}, {2:{use:true}});
assert.equal(u.action.type,'revive');
step(g,185);assert.equal(q.hp,45);assert.equal(q.down,0);assert.equal(u.revives,1);
g.damage(q,500,e);assert.equal(q.hp,45);
g.time+=3;g.damage(q,500,e);assert(q.down);
q.down=.01;g.step(dt);assert.equal(q.alive,false);assert.equal(g.alive,19);
g.damage(p,500,e);p.down=.01;g.step(dt);assert.equal(g.subject(),u);assert(!g.end);
g.damage(v,500,e);g.damage(u,500,e);assert(g.end);assert.equal(g.end.placement,17);
console.log('Team protection, blocking wall, revive interruption, revive success, bleed out, spectating and squad wipe passed');

const leader=new Match(797,['A','B']),guestG=new Match(797,['A','B'],1);
const tx=new Leader(leader),rx=new Follower(guestG);
ground(leader);rx.receive(tx.snapshot());
rx.record({s:1,fire:true},{jump:true,fire:true});const input=rx.input();assert(tx.accept(1,input));assert(!tx.accept(1,input));
leader.step(dt,{},tx.inputs());tx.collect();
assert(leader.team[1].vy>0);assert.equal(leader.team[1].mag[0],29);
assert(tx.accept(1,rx.input()));assert(!tx.inputs()[1].jump);
rx.receive(JSON.parse(JSON.stringify(tx.snapshot())));assert(!rx.pending.length);
assert.equal(guestG.me.mag[0],29);
for(const enemy of leader.pilots.slice(2))leader.damage(enemy,999,leader.team[1]);
assert.equal(leader.end.placement,1);
rx.receive(JSON.parse(JSON.stringify(tx.snapshot())));assert.equal(guestG.end.placement,1);assert.equal(guestG.end.kills,18);assert.equal(leader.end.kills,0);
console.log('Duplicate input filtering, fire + jump, per-player stats and shared win passed');

async function waitFor(test,label,limit=6000){
 const t=Date.now();while(!test()){if(Date.now()-t>limit)throw Error(label);await sleep(25)}
}
async function sessions(fast){
 const pipes=new Map();
 function connect(channel,id,count,receive,fail){
  if(!fast)throw Error('Firebase inaccessible');
  pipes.set(id,receive);
  return {send:value=>{for(const [k,fn] of pipes)if(id!==k)setTimeout(()=>fn(id,value),4)},close:()=>pipes.delete(id)}
 }
 const events=[];
 const local=name=>new Room({connect,lobby:r=>events.push(r),playing:()=>{},status:()=>{},closed:()=>{}});
 const h=local('host'),f=local('friend');
 try{
  await h.enter('Host');await f.enter('Friend',h.credentials.code);
  await h.change('start');await waitFor(()=>h.started&&f.started,'start');
  if(fast)await waitFor(()=>h.realtime&&f.realtime,'firebase');
  else assert(!f.realtime);
  const rotate=async(ticks,cmd={},observe=()=>{})=>{
   for(let i=0;i<ticks;i++){
    const key=i===0?cmd:{};
    f.step(dt,key,key);h.step(dt,{},{});observe(h.g);h.collect();h.g.events.length=f.g.events.length=0;await sleep(10)
   }
  };
  await rotate(60,{jump:true});
  assert.equal(h.g.team[1].stage,'glide');
  // The host must accept the tap within the 60 simulated ticks above. The
  // guest then needs a return packet, which can arrive after the last tick.
  await waitFor(()=>f.g.me.stage==='glide','guest received the drop before automatic ejection',1000);
  assert.equal(f.g.me.stage,'glide');assert(h.g.time<6.55);
  ground(h.g);h.g.damage(h.g.me,500,h.g.pilots[2]);
  await rotate(50);assert(f.g.team[0].down>0);
  await rotate(245,{use:true});
  assert.equal(h.g.team[1].revives,1);
  // As with the drop, the host must finish the revive within the tick budget.
  // Let its final snapshot travel back through the delayed relay.
  await waitFor(()=>f.g.me.revives===1,'guest received the revive',1000);
  assert.equal(f.g.me.revives,1);assert.equal(f.g.team[0].hp,45);
  if(fast){
   pipes.clear();await rotate(152);assert(!h.realtime&&!f.realtime);
   let launched=false;
   await rotate(65,{jump:true},m=>{if(!m.team[1].ground&&m.team[1].vy>0)launched=true});
   assert(launched,'Host did not receive the jump after failover')
  }
  for(const bot of h.g.pilots.slice(2))h.g.damage(bot,500,h.g.me);
  await waitFor(()=>f.g.end,'result');assert.equal(f.g.end.placement,1);
  await h.change('reset');await waitFor(()=>!f.game,'guest room return');
  assert.equal(events.at(-1).players.length,2);
  console.log(fast?'Simulated fast link with mid-match fallback':'Native room relay','two live client sessions, drop, revive, victory and return to lobby passed')
 }finally{h.close();f.close()}
}
await Promise.all([sessions(false),sessions(true)]);
// Hold the first HTTP response while its successors arrive, as on a variable mobile link.
let overlap=0,active=0;
globalThis.fetch=async(url,init)=>{
 const b=JSON.parse(init.body);
 if(b.op!=='pulse'||!b.game)return fetchLocal(url,init);
 active++;overlap=Math.max(active,overlap);
 try{await sleep(b.seq%3===0?265:125);return await fetchLocal(url,init)}finally{active--}
};
await sessions(false);assert(overlap>=3&&overlap<=6);
console.log('Variable delay, out-of-order frames and bounded concurrent requests passed');
