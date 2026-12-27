import {Match,eye,headY,guns} from '../client/sim.js'
import {abs,hypot,PI,dist,land,houses,cast,direction,offset,unit,obstructed,floorAt,intersect} from '../client/island.js'
import assert from 'node:assert/strict'
const dt=1/60
function init(){
 let g=new Match(67456),[p,q]=g.pilots;
 for(let t of g.pilots.slice(2))t.alive=false;
 g.alive=2;g.loot=[];p.x=q.x=43;p.z=-45;q.z=-37;
 for(let t of [p,q]){g.landPerson(t);t.fire=0;t.pitch=t.yaw=0}
 q.yaw=PI;return [g,p,q]
}
function aim(p,q,head,scope=false){
 const d=dist(p,q),u=scope?0:.51,h=scope?0:.12;
 p.ads=true;p.kick=0;
 p.yaw=Math.atan2(q.x-p.x,q.z-p.z)-Math.asin(u/d)
 let f=Math.sqrt(d*d-u*u),dy=headY(q)-(head?0:.63)-headY(p)
 p.pitch=Math.atan2(dy,f)-Math.asin(h/hypot(f,dy))
}
for(let s=0;s<4;s++){
 for(const head of [true,false]){
  const [g,p,q]=init()
  p.slot=s;p.mag[s]=guns[s].mag;p.reserve[s]=guns[s].mag;
  aim(p,q,head,s===3)
  const cam=g.camera();assert.equal(cam.scope,s===3);
  let test=g.ray(p,cam,cam.dir,40);
  assert.equal(test.victim?.id,q.id);assert.equal(test.head,head);
  g.shoot(p);assert.equal(p.mag[s],guns[s].mag-1)
  assert.equal(g.events.filter(e=>e.type==='shot').length,guns[s].pellets)
  assert(q.hp<100,'gun did no damage')
  let hit=g.events.find(e=>e.type==='hit')
  if(s!==2)assert.equal(hit.head,head)
  g.shoot(p);assert.equal(p.mag[s],guns[s].mag-1)
  g.reload(p);assert.equal(p.action.type,'reload');g.finishAction(p);
  assert.equal(p.mag[s],guns[s].mag)
  console.log(guns[s].code,head?'head':'body',hit.n,'hp')
 }
}
{
 let [g,p,q]=init()
 assert(g.wall(p));assert.equal(g.walls.length,7);assert(!g.see(q,p));assert.equal(p.charges,0)
 for(let i=0;i<80;i++)g.move(p,dt,0,1,7)
 assert(p.z<-42.6)
 for(let i=0;i<12;i++){q.fire=0;g.shoot(q,p)}
 assert.equal(p.hp,100);assert(!g.walls.length);assert(g.see(q,p));
 console.log('Barrier collision, bullet interception and destruction OK')
}
{
 let [g,p,q]=init()
 p.reserve[0]=0;
 for(let t of [4,5])g.dropItem(t,p);g.gather(p)
 assert.equal(p.med,2);assert.equal(p.reserve[0],30);
 for(let t of [1,2,3,6,7,8]){g.dropItem(t,p);g.gather(p,true)}
 assert.equal(p.slot,3);assert.equal(p.charges,2);assert.equal(p.helm,40);assert.equal(p.vest,75);assert(p.mag.every(x=>x>0));
 g.equip(p,0);g.damage(p,50,q,true);assert(p.helm<40&&p.hp>50)
 g.damage(p,12,q);assert(p.vest<75);g.heal(p)
 q.scan=100;q.action=null;q.reroute=100;q.goal={x:q.x,z:q.z}
 for(let i=0;i<160;i++)g.step(dt)
 assert(p.hp<100);assert.equal(p.med,2)
 for(let i=0;i<20;i++)g.step(dt)
 assert.equal(p.hp,100);assert.equal(p.med,1);
 g.damage(q,101,p);assert(g.end.placement===1&&g.end.damage===100)
 let box=g.loot.find(x=>x.type===9);assert(box);let N=p.reserve[0]
 p.x=q.x;p.z=q.z;g.gather(p,true);assert(!g.loot.length);assert(p.reserve[0]>N)
 console.log('Loot, timed heal, mitigation, victory stats and death box OK')
}
{
 let [g,p,q]=init()
 for(let h of houses){
  p.x=h.x+h.w/2+1.17;p.z=h.z-h.d/2-1;g.landPerson(p)
  for(let i=0;i<95;i++)g.move(p,dt,0,1,5);
  for(let i=0;i<29;i++)g.move(p,dt,-1,0,5)
  assert(abs(p.y-h.roof)<.01)
  p.x=h.x;p.z=h.z-h.d/2-2;p.y=land(p.x,p.z);p.ground=true;
  for(let i=0;i<195;i++)g.move(p,dt,0,1,5)
  assert(p.z>h.z+h.d/2)
  p.yaw=0;p.z=h.z+h.d/2+1;p.x=h.x+1.35;p.y=h.y;p.pitch=0;
  assert(g.camera().z>h.z+h.d/2);
 }
 console.log('All eight interiors, stairs, roof access and camera collision OK')
}
{
 let [g,p,q]=init();
 assert.equal(g.phase,0);let times=[],old=-1
 for(let j=0;j<60*195;j++){
  g.storm(dt)
  if(g.phase!==old){assert(g.dps>(times.at(-1)||0));times.push(g.dps);old=g.phase}
  assert(dist(g.next,g.zone)+g.next.r<g.zone.r+.001)
 }
 assert.equal(g.zone.r,0);assert.equal(g.phase,5);assert(g.outside);
 console.log('Safe zone damage per phase',times)
}
const tally={wins:0,losses:0,bots:0,walls:0,uses:0,headshots:0,stages:new Set()}
for(let j=0;j<14;j++){
 let g=new Match(914132+j*91283),p=g.me,k=0;
 assert.equal(g.pilots.length,20)
 while(!g.end&&k<60*216){
  k++;let input={jump:k===184}
  if(p.stage==='live'&&j%4!==0){
    let visible=g.pilots.filter(q=>q.id&&q.alive&&q.stage==='live'&&g.see(p,q)).sort((a,b)=>dist(a,p)-dist(b,p))
    if(visible.length&&dist(p,visible[0])<80){
      aim(p,visible[0],true);input.fire=true;input.ads=true
    }else{
      let spot=g.next;
      p.yaw=Math.atan2(spot.x-p.x,spot.z-p.z);input.sprint=true;input.f=dist(p,spot)>2?1:0;input.s=p.speed<1?.5:0
      if(p.hp<69&&!p.action)input.med=true
    }
  }
  g.step(dt,input)
  for(let e of g.events){
    if(e.type==='wall')tally.walls++;
    if(e.type==='kill'&&e.killer!=='Storm'&&!e.mine)tally.bots++;
    if(e.type==='kill'&&e.head)tally.headshots++;
    if(e.type==='shot')tally.uses++;
  }g.events.length=0;tally.stages.add(g.phase)
 }
 assert(g.end);assert.equal(g.alive,g.pilots.filter(p=>p.alive).length)
 if(g.end.placement===1)tally.wins++;else tally.losses++;
 console.log('match',j,'rank',g.end.placement,'kills',p.kills,'time',g.end.time,'dmg',g.end.damage)
}
console.log(tally);assert(tally.wins&&tally.losses&&tally.bots>50)

