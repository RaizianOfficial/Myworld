import * as THREE from './three.js';
import {rng,land,objects} from './island.js';
import {roadMask} from './atmosphere.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function texture(data,size,tile=true,format=THREE.RGBAFormat){
 const t=new THREE.DataTexture(data,size,size,format);
 if(tile)t.wrapS=t.wrapT=THREE.RepeatWrapping;
 t.generateMipmaps=true;t.magFilter=THREE.LinearFilter;
 t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true;
 return t
}
// Tileable multiscale heights. Differentiate once during loading instead of
// sampling multiple noise octaves per fragment on every frame.
function detail(water=false){
 const n=128,N=n*n,random=rng(water?501:331);
 const h=new Float32Array(N),orm=new Uint8Array(4*N),normal=new Uint8Array(4*N);
 for(let k=0;k<6;k++){
  const size=4<<k,values=Float32Array.from({length:size*size},random);
  const at=(x,y)=>values[(x%size)+(y%size)*size];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const a=size*x/n,b=size*y/n*(water?2:1),u=Math.floor(a),v=Math.floor(b);
   const s=smooth(a-u),t=smooth(b-v);
   h[y*n+x]+=((1-t)*((1-s)*at(u,v)+s*at(u+1,v))+t*((1-s)*at(u,v+1)+s*at(u+1,v+1))-.5)*(.75**k)
  }
 }
 for(let i=0;i<N;i++){
   const x=i%n,j=i-x;
   const dx=h[j+(x+n-1)%n]-h[j+(x+1)%n],dy=h[(i+N-n)%N]-h[(i+n)%N];
   const z=water?.58:.44,scale=127/Math.hypot(dx,dy,z);
   normal.set([128+dx*scale,128+dy*scale,128+z*scale,255],4*i);
   // Red stores micro-cavity occlusion, green stores roughness.
   orm.set([255*clamp(.97+.41*h[i]),255*clamp(.83-.23*h[i]),0,255],4*i)
 }
 return {normal:texture(normal,n),packed:texture(orm,n)}
}

// Bake road edges, coastal sand and a ground-space occlusion map. Only the
// colliders that touch the terrain darken it, so roofs don't black out rooms.
export function terrainMaps(n=768){
 const roads=roadMask(n),color=new Uint8Array(n*n*4),ao=new Uint8Array(n*n).fill(255);
 const scale=n/224,random=rng(516);
 for(const b of objects){
  if(b.y0>land(b.x,b.z)+.32||b.h<.35)continue;
  const r=b.kind==='tree'?.68:.94;
  const x0=Math.max(0,Math.floor((112+b.x0-r)*scale)),x1=Math.min(n,Math.ceil((112+b.x1+r)*scale));
  const y0=Math.max(0,Math.floor((112+b.z0-r)*scale)),y1=Math.min(n,Math.ceil((112+b.z1+r)*scale));
  for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
   const dx=Math.max(0,Math.abs((i+.5)/scale-112-b.x)-b.w/2);
   const dz=Math.max(0,Math.abs((j+.5)/scale-112-b.z)-b.d/2);
   const a=smooth(Math.hypot(dx,dz)/r);
   ao[i+j*n]=Math.min(ao[i+j*n],91+164*a)
  }
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const x=(i+.5)/scale-112,z=(j+.5)/scale-112,h=land(x,z),k=i+j*n;
   const scatter=random()-.5,patch=.5*Math.sin(x*.57+Math.sin(z*.62))+.5*Math.cos(.42*z+.28*x);
   const d=roads[k]/255+.041*scatter+.014*patch;
   const track=smooth((d-.17)*6),grass=smooth((h-1.26+patch*.12+scatter*.13)*1.38);
   const tyre=1-.16*smooth(1-Math.abs(d-.67)*10);
   const sand=1-.33*smooth(1-h*1.42),grain=1+.144*scatter+.045*patch;
   const rock=track*grass*tyre,field=(1-track)*grass,beach=sand*(1-grass);
   const i4=4*k;
   color[i4]=Math.min(255,grain*(field*(106+patch*17)+rock*182+beach*226));
   color[i4+1]=Math.min(255,grain*(field*(124+patch*10)+rock*154+beach*206));
   color[i4+2]=Math.min(255,grain*(field*62+rock*116+beach*165));
   color[i4+3]=255
 }
 const map=texture(color,n,false),aoMap=texture(ao,n,false,THREE.RedFormat);
 map.colorSpace=THREE.SRGBColorSpace;map.channel=aoMap.channel=1;
 return {map,aoMap}
}
function customize(mat,kind,clock){
 mat.customProgramCacheKey=()=> 'kora-'+kind;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.islandTime=clock;
  shader.vertexShader='uniform float islandTime;\n'+shader.vertexShader;
  if(kind==='foliage'){
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float wind=sin(position.x*.86+position.z*.37+islandTime*2.1);
     transformed.xz+=vec2(.036,.017)*wind*smoothstep(.22,.55,color.g-color.b+.19);
    `)
  }
  if(kind==='actor'||kind==='water'){
   const amount=kind==='actor'?'vec3(.105,.088,.057)':'vec3(.032,.082,.104)';
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float koraRim=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.5);
    outgoingLight+=${amount}*koraRim;
    #include <opaque_fragment>
   `)
  }
  if(kind==='water'){
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vNormalMapUv+=vec2(.018,.037)*islandTime;
      vNormalMapUv.x+=.026*sin(position.z*.57+islandTime*.93);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 ripples=texture2D(normalMap,vNormalMapUv.yx*2.34).xyz*2.-1.;
      normal=normalize(normal+tbn*vec3(ripples.xy*.19,0.));
    `)
  }
 }
 return mat
}
export function materials(clock){
 const grit=detail(),wave=detail(true);
 const base=(kind,scale,params={})=>customize(new THREE.MeshStandardMaterial({
   name:kind,side:THREE.DoubleSide,vertexColors:true,roughness:.94,metalness:0,
   normalMap:grit.normal,normalScale:new THREE.Vector2(scale,scale),
   aoMap:grit.packed,aoMapIntensity:.56,roughnessMap:grit.packed,...params
 }),kind,clock);
 return {
  land:base('land',.53,{...terrainMaps(),aoMapIntensity:.82}),
  structure:base('structure',.24),
  foliage:base('foliage',.12,{roughness:1}),
  actor:base('actor',.18,{metalness:.12,roughness:.84}),
  water:base('water',.46,{normalMap:wave.normal,roughnessMap:wave.packed,roughness:.26,aoMap:null,metalness:.14}),
  storm:new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,transparent:true,opacity:.21,depthWrite:false,forceSinglePass:true})
 }
}
