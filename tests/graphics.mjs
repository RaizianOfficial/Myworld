import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
import * as T from '../client/three.js';
import {Match} from '../client/sim.js';
import {makeIsland,actors} from '../client/scene.js';
import {View} from '../client/renderer.js';
import {buildWorld} from '../client/lighting.js';

const response=await worker.fetch(new Request('https://local.site/kora.hdr'),{});
assert.equal(response.headers.get('content-type'),'image/vnd.radiance');
const bytes=await response.arrayBuffer();
assert(Buffer.from(bytes).equals(readFileSync(new URL('../client/kora.hdr',import.meta.url))));
const hdr=new T.RGBELoader().parse(bytes);
assert.equal(hdr.width,512);assert.equal(hdr.height,256);
assert(hdr.data.some((v,i)=>i%4===0&&v>0x4800),'HDR sunlight above 8.0');
const pbr=buildWorld(makeIsland(),1024),{scene,camera,sun}=pbr;
assert(scene.fog.isFogExp2&&sun.castShadow&&sun.isDirectionalLight);
assert.equal(sun.shadow.mapSize.x,1024);
const find=name=>scene.getObjectByName(name);
for(const key of ['structure','land','foliage','actor','water']){
 const m=find(key).material;
 assert(m.isMeshStandardMaterial&&m.roughnessMap&&m.normalMap);
 if(key!=='water')assert(m.aoMap);
}
const ground=find('land');
assert(ground.geometry.attributes.uv1);
assert.equal(ground.material.aoMap.channel,1);
assert(ground.material.aoMap.image.data.some(x=>x<128));
assert(find('Canopy shafts').count>0);
let triangles=0;
for(const mesh of scene.children.filter(m=>m.isMesh&&m.frustumCulled)){
 const geo=mesh.geometry;
 triangles+=geo.drawRange.count/3;
 assert(Number.isFinite(geo.boundingSphere.radius));
 for(const a of Object.values(geo.attributes))assert(a.array.every(Number.isFinite));
}
assert(triangles>20000&&triangles<150000);
const view=Object.assign(Object.create(View.prototype),{
 gl:true,pbr,quality:'auto',
 render(a,s,t,g){pbr.update(this,g,t,.22);scene.updateMatrixWorld();camera.updateMatrixWorld()}
});
function draw(g){
 const previous=pbr.moving.mesh.geometry;
 view.setup(g.camera());actors(g,view,[]);
 assert.notEqual(pbr.moving.mesh.geometry,previous);
 assert.equal(pbr.moving.mesh.geometry.drawRange.count,pbr.moving.count);
 const c=view.c;
 const pt={x:c.x+c.dir.x*10+.3,y:c.y+c.dir.y*10-.6,z:c.z+c.dir.z*10-.23};
 const ndc=new T.Vector3(pt.x,pt.y,-pt.z).project(camera),hud=view.project(pt);
 assert(Math.abs((ndc.x+1)*view.w/2-hud.x)<.001);
 assert(Math.abs((1-ndc.y)*view.h/2-hud.y)<.001);
}
const roam=new Match(26).explore();
for(const [w,h] of [[1280,720],[412,915]]){
 globalThis.innerWidth=view.w=w;globalThis.innerHeight=view.h=h;
 for(const yaw of [0,1.4,-2.9]){
  roam.me.yaw=yaw;roam.me.pitch=yaw*.2;draw(roam);
  assert(pbr.moving.count>0);
  assert.equal(find('Ground contacts').count,1)
 }
}
assert.equal(pbr.zone.count,0);
const dust=find('Airborne pollen');
assert(dust.isInstancedMesh&&dust.count===288);
view.low=true;draw(roam);assert.equal(dust.count,80);
assert(!find('Canopy shafts').visible&&!pbr.moving.mesh.castShadow);
view.low=false;
for(const g of [new Match(15),new Match(15,['A','B'])]){
 draw(g);assert(!dust.visible&&pbr.zone.count>0);
 g.me.stage='live';g.me.ads=true;g.me.slot=3;draw(g);
 assert(view.c.scope&&!dust.visible&&!find('Canopy shafts').visible)
}
console.log('Graphics passed. HDR transport, island materials, contacts, shadow tiers, camera alignment and scope visibility.',triangles,'static triangles.');
