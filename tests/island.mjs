import assert from 'node:assert/strict';
import {Match} from '../client/sim.js';
import {landmarks,objects,houses,land,surface,dist} from '../client/island.js';
import {makeIsland,actors} from '../client/scene.js';
import {View} from '../client/renderer.js';
import {roadMask} from '../client/atmosphere.js';
const g=new Match(101).explore(),p=g.me;
assert.equal(g.visits.size,1);
assert.equal(g.pilots.length,1);
assert.equal(g.loot.length,0);
assert.throws(()=>new Match(42,['A','B']).explore());
const start={...p};
p.yaw+=Math.PI;
g.step(1/60,{fire:true,wall:true});
assert.equal(p.facing,start.facing);
assert.equal(g.walls.length,0);
assert.equal(p.mag[0],30);
p.yaw=start.yaw;
for(let i=0;i<125;i++)g.step(1/60,{f:1,sprint:true,jump:i===11});
assert(dist(start,p)>9&&p.ground);
for(let i=0;i<60*240;i++)g.step(1/60);
assert.equal(p.hp,100);
assert.equal(g.end,null);
assert.equal(g.zone.r,108);
for(const l of landmarks){
 p.x=l.x+3;p.z=l.z;g.landPerson(p);g.step(1/60)
}
assert.equal(g.visits.size,6);
assert.equal(objects.filter(b=>b.kind==='truck').length,4);
assert.equal(objects.filter(b=>b.kind==='locker').length,houses.length);
assert.equal(surface(houses[0]),'wood');
assert.equal(surface({x:0,z:-32,y:land(0,-32)}),'gravel');
assert.equal(surface({x:0,z:-32,y:land(0,-32)+4}),'stone');
assert.equal(surface({x:0,z:96,y:.13}),'surf');
assert(roadMask(256)[128*256+128]>200);
const island=makeIsland();
assert(island.a.every(Number.isFinite));
Object.assign(globalThis,{innerWidth:480,innerHeight:270,devicePixelRatio:1});
const fake={getContext:t=>t==='2d'?{createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}:null};
const v=new View(fake,island);
for(const mode of ['roam','plane','glide','live']){
 const match=mode==='roam'?new Match(7).explore():new Match(7);
 if(mode==='glide')match.jumpOut(match.me);
 if(mode==='live')match.landPerson(match.me);
 v.setup(match.camera());actors(match,v,[]);
 assert(v.pixels.some(x=>x!==0));assert(v.zbuf.every(Number.isFinite));
 const inspector={low:false,gl:true,c:v.c,visible:()=>true,render(model,storm){
    assert(model.a.length>0&&model.a.every(Number.isFinite));
    assert.equal(storm.a.length===0,mode==='roam')
 }};
 actors(match,inspector,[])
}
console.log('Exploration, orbit, markers, terrain, mesh data and software rendering passed');
