import * as THREE from './three.js';
import {Batch,islandMeshes} from './batches.js';
import {atmosphere} from './exposure.js';
import {materials} from './surfaces.js';

export function alignCamera(camera,v){
 const c=v.c;
 camera.position.set(c.x,c.y,-c.z);
 camera.rotation.set(c.pitch,-c.yaw,0,'YXZ');
 const fov=2*Math.atan(v.h/(2*v.f))*180/Math.PI;
 if(camera.fov!==fov||camera.aspect!==v.w/v.h){
   camera.aspect=v.w/v.h;camera.fov=fov;camera.updateProjectionMatrix()
 }
}
export function buildWorld(source,shadowSize){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(61,1,.08,2100);
 scene.background=new THREE.Color(0x9dc1d3);
 scene.fog=new THREE.FogExp2(0xd5dfdf,.0076);
 scene.environmentIntensity=.54;scene.backgroundIntensity=.81;
 const clock={value:0},mats=materials(clock);
 const axis=new THREE.Vector3(-.72,.58,.38).normalize();
 const skyFill=new THREE.HemisphereLight(0xddefff,0xb29d79,1.26);
 const sun=new THREE.DirectionalLight(0xffebc9,3.48);
 sun.castShadow=true;
 sun.shadow.mapSize.set(shadowSize,shadowSize);
 Object.assign(sun.shadow.camera,{left:-39,right:39,bottom:-39,top:39,near:1,far:205});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.bias=-.00023;sun.shadow.normalBias=.061;
 sun.shadow.autoUpdate=false;
 scene.add(sun,sun.target,skyFill);
 const moving=new Batch(mats.actor,32768,true),zone=new Batch(mats.storm,8192,true);
 zone.mesh.renderOrder=2;
 scene.add(...islandMeshes(source,mats),moving.mesh,zone.mesh);
 const updateAir=atmosphere(scene,clock,axis);
 let cell='',frame=0;
 function update(view,game,t,opacity){
   clock.value=t;alignCamera(camera,view);
   const eye=game.subject(),air=eye.stage!=='live';
   const height=Math.min(1,Math.max(0,(view.c.y-14)/42));
   scene.fog.density=.0076-.0026*height;
   const snap=air?32:8;
   const x=Math.round(eye.x/snap)*snap,z=-Math.round(eye.z/snap)*snap;
   const key=x+':'+z+':'+air+':'+view.low;
   // Cache the sun atlas on Smooth. Nearby moving actors have independent
   // contact shadows on every tier. Full lighting refreshes during movement.
   moving.mesh.castShadow=!view.low&&!air;
   const refresh=cell!==key||moving.mesh.castShadow&&(view.quality==='high'||frame%2===0);
   if(refresh){
     const extent=air?119:39;
     if(extent!==sun.shadow.camera.right){
       Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent});
       sun.shadow.camera.updateProjectionMatrix()
     }
     sun.target.position.set(x,4,z);sun.position.copy(sun.target.position).addScaledVector(axis,101);
     sun.shadow.needsUpdate=true;cell=key
   }
   frame++;moving.finish();zone.finish();mats.storm.opacity=opacity*(1-.65*height);
   updateAir(game,view)
 }
 return {scene,camera,moving,zone,sun,skyFill,update}
}
// The control canvas remains the pointer-lock and touch surface. A separate
// render target lets older devices recover if a context or shader fails.
export function createLighting(input,source){
 if(typeof WebGL2RenderingContext==='undefined')return null;
 const canvas=document.createElement('canvas');
 const compact=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<=4;
 const gl=canvas.getContext('webgl2',{antialias:!compact,alpha:false,powerPreference:'high-performance'});
 if(!gl||!gl.getExtension('EXT_color_buffer_float')){
   gl?.getExtension('WEBGL_lose_context')?.loseContext();return null
 }
 let renderer,world,environment,sky,disposed=false,failure=null;
 function dispose(){
   if(disposed)return;
   disposed=true;canvas.remove();
   const textures=new Set(),materials=new Set();
   world?.moving.spare?.dispose();
   world?.scene.traverse(o=>{
     o.geometry?.dispose();o.dispose?.();
     if(o.material)materials.add(o.material)
   });
   for(const mat of materials){
     for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
     mat.dispose()
   }
   for(const t of textures)t.dispose();
   sky?.dispose();environment?.dispose();renderer?.dispose()
 }
 try{
   renderer=new THREE.WebGLRenderer({canvas,context:gl,antialias:!compact,alpha:false,powerPreference:'high-performance'});
   renderer.outputColorSpace=THREE.SRGBColorSpace;
   renderer.toneMapping=THREE.ACESFilmicToneMapping;
   renderer.toneMappingExposure=1.04;
   renderer.shadowMap.enabled=true;
   renderer.shadowMap.type=THREE.PCFSoftShadowMap;
   renderer.debug.onShaderError=(gl,program,vs,fs)=>{
     failure=new Error([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs)].join(' '));
   };
   canvas.addEventListener('webglcontextlost',()=>{failure=new Error('WebGL2 context lost')});
   world=buildWorld(source,compact?1024:1536);
   canvas.className='lit-world';canvas.setAttribute('aria-hidden','true');
   input.after(canvas);
   const {scene,camera,skyFill}=world;
   const ready=new THREE.RGBELoader().loadAsync('./kora.hdr').then(texture=>{
     if(disposed){texture.dispose();return}
     sky=texture;sky.mapping=THREE.EquirectangularReflectionMapping;
     const generator=new THREE.PMREMGenerator(renderer);
     try{
       environment=generator.fromEquirectangular(sky);
       scene.environment=environment.texture;
       scene.background=sky;
       skyFill.intensity=.23
     }finally{generator.dispose()}
   }).catch(error=>console.warn('Using hemisphere fill while the sky is unavailable.',error));
   return {
     ...world,dispose,ready,compact,
     resize(w,h){renderer.setSize(w,h,false)},
     render(view,game,t,opacity){
       if(failure)throw failure;
       world.update(view,game,t,opacity);
       renderer.render(scene,camera);
       if(failure)throw failure
     }
   }
 }catch(e){dispose();console.warn('Enhanced lighting could not start.',e);return null}
}
