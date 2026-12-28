import * as THREE from './three.js';
import {rng,trees,land,floorAt} from './island.js';

const clockHeader='uniform float islandTime; varying vec2 coord; varying float opacity;\n';
function luminous(vertex,fragment,clock){
 return new THREE.ShaderMaterial({
   uniforms:{islandTime:clock},vertexShader:clockHeader+vertex,
   fragmentShader:clockHeader+fragment,transparent:true,depthWrite:false,
   depthTest:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true
 })
}
// One billboard batch follows the camera through a repeating, wind-driven
// volume. Fade at the boundaries to hide the wrap and keep sights readable.
function dust(clock){
 const count=288,rand=rng(927);
 const geo=new THREE.PlaneGeometry(1,1);
 const seeds=Float32Array.from({length:count*4},rand);
 geo.setAttribute('seed',new THREE.InstancedBufferAttribute(seeds,4));
 const material=luminous(`
 attribute vec4 seed;
 void main(){
   float t=islandTime,phase=seed.w*6.28318;
   vec3 p=seed.xyz*20.+vec3(.22*t+.21*sin(t+phase),.13*t+.23*cos(t*.64+phase),-.115*t);
   vec3 local=mod(p-cameraPosition+10.,20.)-10.;
   vec4 eye=viewMatrix*vec4(cameraPosition+local,1.);
   eye.xy+=position.xy*(.009+.024*seed.w);
   gl_Position=projectionMatrix*eye;
   float d=length(local);
   coord=uv;
   opacity=smoothstep(.7,2.,d)*(1.-smoothstep(5.,9.5,d))*(.3+.13*sin(phase+t*1.8));
 }`,`
 void main(){
   float a=1.-smoothstep(.03,.5,length(coord-.5));
   gl_FragColor=vec4(1.,.87,.59,a*a*opacity);
 }`,clock);
 const mesh=new THREE.InstancedMesh(geo,material,count);
 mesh.frustumCulled=false;mesh.name='Airborne pollen';mesh.renderOrder=4;
 return mesh
}
// Camera-facing, tapered shafts below openings in the palm canopy. Opaque
// scenery occludes the quads. No depth readback or full-screen pass.
function shafts(clock,sun){
 const sources=trees.filter(t=>t.palm&&t.h>5.4).filter((_,i)=>i%2===0);
 const geo=new THREE.PlaneGeometry(1,1);
 const material=luminous(`
 uniform vec3 sunAxis;
 void main(){
   vec3 start=instanceMatrix[3].xyz;
   vec3 ray=-sunAxis;
   vec3 eye=normalize(cameraPosition-start);
   vec3 right=normalize(cross(eye,ray)+vec3(.0001,0.,0.));
   vec3 p=start+ray*uv.y*instanceMatrix[0].x+right*position.x*(.57+2.7*uv.y);
   float d=distance(cameraPosition,start);
   opacity=(1.-smoothstep(20.,54.,d))*smoothstep(1.,4.,d)*(.035+.014*sin(start.x+islandTime*.58));
   opacity*=1.-smoothstep(.81,1.,abs(dot(eye,ray)));
   coord=uv;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,`
 void main(){
   float taper=smoothstep(0.,.17,coord.y)*(1.-smoothstep(.37,1.,coord.y));
   float f=1.-smoothstep(.02,.5,abs(coord.x-.5));
   gl_FragColor=vec4(1.,.835,.5,opacity*taper*f*f);
 }`,clock);
 material.uniforms.sunAxis={value:sun};
 const mesh=new THREE.InstancedMesh(geo,material,sources.length);
 const matrix=new THREE.Matrix4();
 sources.forEach(({x,y,z,h},i)=>mesh.setMatrixAt(i,matrix.makeScale(h/sun.y,1,1).setPosition(x+.64,y+h,-z)));
 mesh.frustumCulled=false;mesh.name='Canopy shafts';mesh.renderOrder=3;
 return mesh
}
function grounding(){
 const n=48,size=48,rgba=new Uint8Array(size*size*4);
 for(let i=0;i<size*size;i++){
   const x=((i%size)+.5)/size*2-1,y=(Math.floor(i/size)+.5)/size*2-1;
   const alpha=192*Math.max(0,1-x*x-y*y)**2;
   rgba.set([255,255,255,alpha],i*4)
 }
 const map=new THREE.DataTexture(rgba,size,size);
 map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const mat=new THREE.MeshBasicMaterial({color:0x100f18,map,transparent:true,opacity:.78,
   depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:THREE.DoubleSide,forceSinglePass:true});
 const geo=new THREE.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
 const mesh=new THREE.InstancedMesh(geo,mat,n);
 mesh.name='Ground contacts';mesh.frustumCulled=false;mesh.renderOrder=1;
 const matrix=new THREE.Matrix4(),normal=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),obj=new THREE.Object3D();
 function update(game){
   mesh.count=0;
   for(const p of game.pilots){
     if(!p.alive||p.stage!=='live')continue;
     const {x,y,z}=p;
     const floor=floorAt(x,z,y+.1,.27),height=Math.max(0,y-floor);
     if(height>2)continue;
     if(Math.abs(land(x,z)-floor)<.08){
       normal.set(land(x-.24,z)-land(x+.24,z),.48,land(x,z+.24)-land(x,z-.24)).normalize()
     }else normal.copy(up);
     obj.quaternion.setFromUnitVectors(up,normal);
     obj.position.set(x,floor+.035,-z);
     obj.scale.set(1.17+height*.2,1,.84+height*.22);
     obj.updateMatrix();mesh.setMatrixAt(mesh.count++,obj.matrix)
   }
   // Nearby objects that hover for pickup need a visible ground reference.
   const focus=game.subject();
   for(const item of game.loot){
     if(mesh.count>=n)break;
     if((item.x-focus.x)**2+(item.z-focus.z)**2>144)continue;
     matrix.makeScale(.69,1,.56).setPosition(item.x,item.y+.035,-item.z);
     mesh.setMatrixAt(mesh.count++,matrix)
   }
   mesh.instanceMatrix.needsUpdate=true
 }
 return {mesh,update}
}
export function atmosphere(scene,clock,sun){
 const motes=dust(clock),beams=shafts(clock,sun),contacts=grounding();
 scene.add(motes,beams,contacts.mesh);
 return (game,view)=>{
   contacts.update(game);
   motes.visible=!view.c.scope&&game.subject().stage==='live';
   motes.count=view.low?80:288;
   beams.visible=!view.low&&!view.c.scope&&view.c.y<24
 }
}
