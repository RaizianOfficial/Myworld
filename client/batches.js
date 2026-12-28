import * as THREE from './three.js';
import {land} from './island.js';

const linear=Float32Array.from({length:256},(_,i)=>new THREE.Color(i*0x010101).r);
const abs=Math.abs;
// Stretch just the outside ring of the ocean beyond the aerial horizon.
const seaEdge=x=>abs(x)>=360?x*4:x;
function geometry(capacity,stream,terrain){
 const geo=new THREE.BufferGeometry();
 for(const name of ['position','normal','color','uv',...(terrain?['uv1']:[])]){
  const size=name.startsWith('uv')?2:3;
  const a=new THREE.BufferAttribute(new Float32Array(capacity*size),size);
  if(stream)a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute(name,a)
 }
 return geo
}
// A game-space metre is a rendering-space metre. Flip Z once when packing
// the vertices to match the camera's negative-Z viewing axis.
export class Batch{
 constructor(mat,capacity,stream=false){
  this.kind=mat.name;this.stream=stream;this.count=0;this.pbr=true;
  this.mesh=new THREE.Mesh(geometry(capacity,stream,this.kind==='land'),mat);
  this.mesh.frustumCulled=!stream;
  this.mesh.castShadow=!stream&&['structure','foliage'].includes(this.kind);
  this.mesh.receiveShadow=this.kind!=='water';
  this.mesh.name=this.kind;
  this.density=({land:.39,water:.083,actor:2.5,foliage:.6})[this.kind]||.68;
 }
 reset(){
   // Three r180 advances its frame counter between the camera and shadow
   // passes. Rotate the actor buffers so a cached shadow update cannot skip
   // the next frame's pose upload when the draw range changes.
   if(this.stream&&this.kind==='actor'){
     const prev=this.mesh.geometry;
     this.mesh.geometry=this.spare??geometry(prev.attributes.position.count,true,false);
     this.spare=prev
   }
   this.count=0;return this
 }
 grow(){
   const old=this.mesh.geometry,next=geometry(old.attributes.position.count*2,true,false);
   for(const key in old.attributes)next.attributes[key].array.set(old.attributes[key].array);
   old.dispose();this.mesh.geometry=next
 }
 tri(a,b,c,col){
   this.write(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],col>>16,col>>8&255,col&255)
 }
 face(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col)}
 write(x,y,z,u,v,w,p,q,r,red,green,blue){
   if(this.kind==='water'){
     x=seaEdge(x);u=seaEdge(u);p=seaEdge(p);
     z=seaEdge(z);w=seaEdge(w);r=seaEdge(r)
   }
   const n=this.count;
   if(n+3>this.mesh.geometry.attributes.position.count)this.grow();
   const attr=this.mesh.geometry.attributes,position=attr.position.array,normal=attr.normal.array,color=attr.color.array,uv=attr.uv.array;
   const ax=u-x,ay=v-y,az=z-w,bx=p-x,by=q-y,bz=z-r;
   let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
   const length=Math.sqrt(nx*nx+ny*ny+nz*nz);
   if(length<1e-9)return;
   nx/=length;ny/=length;nz/=length;
   const top=abs(ny)>=Math.max(abs(nx),abs(nz)),side=abs(nx)>abs(nz);
   const scale=this.density;
   let R=linear[red],G=linear[green],B=linear[blue];
   if(this.kind==='land'){R=G=B=1}
   if(this.kind==='actor'){R*=1.17;G*=1.17;B*=1.17}
   for(let k=0;k<3;k++){
     const X=k===0?x:k===1?u:p,Y=k===0?y:k===1?v:q,Z=k===0?z:k===1?w:r;
     const i=(n+k)*3,j=(n+k)*2;
     position[i]=X;position[i+1]=Y;position[i+2]=-Z;
     color[i]=R;color[i+1]=G;color[i+2]=B;
     if(this.kind==='land'){
       const map=attr.uv1.array;map[j]=.5+X/224;map[j+1]=.5+Z/224;
       const dx=land(X-.6,Z)-land(X+.6,Z),dz=land(X,Z+.6)-land(X,Z-.6);
       const s=1/Math.sqrt(dx*dx+dz*dz+1.44);
       normal[i]=dx*s;normal[i+1]=1.2*s;normal[i+2]=dz*s
     }else{
       normal[i]=nx;normal[i+1]=ny;normal[i+2]=nz
     }
     uv[j]=(top||!side?X:Z)*scale;
     uv[j+1]=(top?Z:Y)*scale
   }
   this.count+=3
 }
 finish(){
   const geo=this.mesh.geometry;
   geo.setDrawRange(0,this.count);this.mesh.visible=this.count>0;
   if(this.stream){
     for(const a of Object.values(geo.attributes)){
       a.clearUpdateRanges();
       if(this.count){a.addUpdateRange(0,this.count*a.itemSize);a.needsUpdate=true}
     }
   }else geo.computeBoundingSphere();
   return this.mesh
 }
}
// Reuse the collision-aligned scene, batching nearby static geometry. Chunks
// let both the camera and the light reject whole groups in one frustum test.
export function islandMeshes(source,mats){
 const groups=new Map(),data=source.a;
 for(const b of source.bins){
  if(b.surface==='decal')continue;
  const type=b.surface||'structure';
  const key=type==='water'?type:type+Math.floor(b.centerX/64)+','+Math.floor(b.centerZ/64);
  let group=groups.get(key);
  if(!group){group={type,bins:[],size:0};groups.set(key,group)}
  group.bins.push(b);group.size+=(b.end-b.start)/6
 }
 const out=[];
 for(const {bins,size,type} of groups.values()){
   const batch=new Batch(mats[type],size);
   for(const {start,end} of bins)for(let i=start;i<end;i+=18){
     batch.write(data[i],data[i+1],data[i+2],data[i+6],data[i+7],data[i+8],data[i+12],data[i+13],data[i+14],data[i+3],data[i+4],data[i+5])
   }
   const mesh=batch.finish();
   if(mesh.geometry.boundingSphere.center.length()>142)mesh.castShadow=false;
   out.push(mesh)
 }
 return out
}
