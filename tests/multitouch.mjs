import assert from 'node:assert/strict';
import {Match,guns} from '../client/sim.js';
import {TouchControls,rotate,readSensitivity,saveSensitivity,defaultSensitivity} from '../client/controls.js';
import {land} from '../client/island.js';
const dt=1/60;
const near=(j,k)=>assert(Math.abs(j-k)<1e-5,j+' != '+k);
function target(role){
 const pressed=new Set();
 return {dataset:{game:role},closest(){return role?this:null},setPointerCapture(id){this.capture=id},
   classList:{add(tag){pressed.add(tag)},remove(tag){pressed.delete(tag)},toggle(tag,v){if(v)pressed.add(tag);else pressed.delete(tag)}},
   getBoundingClientRect:()=>({left:40,top:200,width:100,height:100}),style:{},firstElementChild:{style:{}},pressed}
}
function run(legacy=false){
 const g=new Match(12),p=g.me;
 for(let q of g.pilots.slice(1))q.alive=false;
 g.loot=[];p.x=43;p.z=-45;g.landPerson(p);
 const world=target(null),stick=target('move'),fire=target('fire'),left=target('altFire'),jump=target('jump'),aim=target('aim'),crouch=target('crouch');
 let ads=false,queue={};
 const touch=new TouchControls({stick,world,enable:()=>{},active:()=>true,stage:()=>p.stage,width:()=>840,height:()=>390,
  look:(x,y)=>rotate(p,x,y,true,defaultSensitivity,guns[p.slot].zoom),act:r=>{
   if(r==='aim')ads=!ads;
   else queue[r==='altFire'?'fire':r]=true
  }});
 const root=globalThis.window=new EventTarget();
 if(!legacy)root.PointerEvent=Event;
 touch.bind(root);
 function send(type,id,el,x=100,y=160){
  const name=legacy?({pointerdown:'touchstart',pointerup:'touchend',pointermove:'touchmove',pointercancel:'touchcancel'})[type]:type;
  const e=new Event(name,{cancelable:true});
  const pt={identifier:id,clientX:x,clientY:y,target:el};
  Object.defineProperty(e,'target',{value:el});
  Object.assign(e,{pointerType:'touch',pointerId:id,clientX:x,clientY:y,changedTouches:[pt],isPrimary:id===8});
  root.dispatchEvent(e)
 }
 const down=(...args)=>send('pointerdown',...args),up=(...args)=>send('pointerup',...args);
 function frame(n=1){
   for(let i=0;i<n;i++){g.step(dt,{...queue,s:touch.s,f:touch.f,sprint:touch.sprint,fire:touch.firing||queue.fire,ads});queue={}}
 }
 down(8,stick,90,250);send('pointermove',8,stick,90,210);frame(20);assert(p.sprint&&p.vz>7);
 let z=p.z,mag=p.mag[0],y=p.y;
 down(19,fire);down(27,jump);up(27,jump);down(34,aim);up(34,aim);
 send('pointermove',19,fire,111,156);frame(7);
 assert(p.y>y+.4&&p.vy>0&&p.z>z&&p.mag[0]<mag&&p.yaw>0&&p.ads);
 assert(touch.firing&&touch.f>.9);
 // Another touch can rotate while holding both fire buttons. Releasing one must not cancel the other.
 down(41,world,420,180);down(50,left);const heading=p.yaw;
 send('pointermove',41,world,460,185);assert(p.yaw>heading);
 send('pointercancel',19,fire);assert(touch.firing);up(41,world);up(50,left);
 assert.equal(touch.firing,false);assert.equal(touch.moveId,8);
 const vy=p.vy;down(99,jump);up(99,jump);frame();assert(p.vy<vy);
 frame(40);assert(p.ground);assert(touch.f>.9);
 up(8,stick);frame(15);assert(p.speed<.05);
 down(2,crouch);up(2,crouch);frame();assert(p.crouch);
 down(3,jump);frame();up(3,jump);assert(!p.ground&&!p.crouch);
 frame(39);down(4,jump);up(4,jump);frame(8);assert(p.vy>4,'a jump pressed just before landing was dropped');
 frame(55);assert(p.ground);
 down(8,stick,90,250);send('pointermove',8,stick,91,252);near(touch.f,0);
 down(3,fire);down(5,world,80,210);assert.equal(touch.moveId,8);
 if(!legacy){send('lostpointercapture',8,stick);assert.equal(touch.moveId,null);assert(touch.firing)}
 touch.reset();assert(!touch.firing&&touch.fingers.size===0&&touch.f===0&&touch.s===0);
 console.log(legacy?'Touch fallback':'Pointer controls','passed movement, jump, ADS, aiming, firing, multi-contact release, buffering and cleanup')
}
run();run(true);
{
 const g=new Match(19),p=g.me;p.x=-2;p.z=-55;g.landPerson(p);
 for(let j=0;j<30;j++){g.move(p,dt,0,1,7.8);assert(p.ground);near(p.y,land(p.x,p.z))}
 p.ground=false;p.y+=.25;g.move(p,dt,0,1,7.8,true);assert(p.vy>5);
 console.log('Slope grounding and late jump passed')
}
{
 const vals={look:155,aim:65,scope:35,vertical:125};
 let mem;globalThis.localStorage={setItem(k,v){mem=v},getItem(){return mem}};
 assert(saveSensitivity(vals));assert.deepEqual(readSensitivity(),vals);
 for(const [slot,ads,k] of [[0,false,'look'],[2,true,'aim'],[3,true,'scope']]){
  const p={stage:'live',slot,ads,pitch:0,yaw:0};
  rotate(p,32,12,true,vals,guns[slot].zoom);
  const gain=.00555*(ads?guns[slot].zoom:1)*vals[k]/100;
  near(p.yaw,32*gain);near(p.pitch,-12*gain*1.25)
 }
 mem='bad';assert.deepEqual(readSensitivity(),defaultSensitivity);console.log('Separate sensitivity gains and persistence passed')
}
