import {vertex as vshader,fragment as fshader,roadMask,softwareLight} from './atmosphere.js';
import {min,max,sin,cos,floor,hypot,clamp} from './island.js';
export const tint=(c,k)=>(min(255,(c>>16)*k)<<16)|(min(255,((c>>8)&255)*k)<<8)|min(255,(c&255)*k);
export class Mesh{
 constructor(){this.a=[];this.sections=[]}
 surface(name){this.sections.push({start:this.a.length,name})}
 tri(a,b,c,color){
   let r=color>>16,g=color>>8&255,bl=color&255;
   this.a.push(a[0],a[1],a[2],r,g,bl,b[0],b[1],b[2],r,g,bl,c[0],c[1],c[2],r,g,bl)
 }
 face(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col)}
 // Group nearby static faces for frustum rejection without issuing per-object draw calls.
 bake(){
   const bins=new Map(),s=this.a;let section=-1;
   for(let i=0;i<s.length;i+=18){
     const tx=floor(s[i]/16),tz=floor(s[i+2]/16),ground=i<this.groundEnd;
     while(this.sections[section+1]?.start<=i)section++;
     const surface=this.sections[section]?.name;
     const key=tx+128*tz+(ground?65536:0)+({water:1,land:2,decal:3,foliage:4,structure:5}[surface]||0)*131072;
     if(!bins.has(key))bins.set(key,{tx,tz,ground,surface,indices:[],x0:Infinity,y0:Infinity,z0:Infinity,x1:-Infinity,y1:-Infinity,z1:-Infinity});
     const b=bins.get(key);
     for(let j=i;j<i+18;j+=6){
       b.x0=min(b.x0,s[j]);b.y0=min(b.y0,s[j+1]);b.z0=min(b.z0,s[j+2]);
       b.x1=max(b.x1,s[j]);b.y1=max(b.y1,s[j+1]);b.z1=max(b.z1,s[j+2])
     }
     b.indices.push(i)
   }
   this.a=new Float32Array(s.length);this.bins=[];let offset=0;
   for(const b of bins.values()){
    const x=(b.x0+b.x1)*.5,y=(b.y0+b.y1)*.5,z=(b.z0+b.z1)*.5;
    this.bins.push({x,y,z,surface:b.surface,ground:b.ground,centerX:b.tx*16+8,centerZ:b.tz*16+8,r:hypot(x-b.x0,y-b.y0,z-b.z0),start:offset,end:offset+18*b.indices.length});
    for(const i of b.indices)for(let j=i;j<i+18;j++)this.a[offset++]=s[j]
   }
   return this
 }
}
// Project the fixed island once onto a plane perpendicular to the daylight.
// Store the foremost height at each light-space texel. No per-frame shadow pass.
export function sunAtlas(scene,size=1536){
 const a=scene.a,out=new Uint8Array(size*size),factor=size/232;
 const coord=(i,k)=>size/2+(a[i+k]+a[i+1]*(k===0?.56:.36))*factor;
 for(let i=0;i<a.length;i+=18){
  const ya=a[i+1],yb=a[i+7],yc=a[i+13];
  if(max(ya,yb,yc)<.3||min(ya,yb,yc)>23)continue;
  const x=coord(i,0),z=coord(i,2),u=coord(i+6,0)-x,v=coord(i+6,2)-z,w=coord(i+12,0)-x,h=coord(i+12,2)-z;
  const area=u*h-w*v;if(Math.abs(area)<.002)continue;
  const x0=max(0,floor(x+min(0,u,w))),x1=min(size-1,floor(x+max(0,u,w)));
  const z0=max(0,floor(z+min(0,v,h))),z1=min(size-1,floor(z+max(0,v,h)));
  for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
    const dx=ix+.5-x,dz=iz+.5-z,b=(dx*h-w*dz)/area,c=(dz*u-dx*v)/area;
    if(b<0||c<0||b+c>1)continue;
    const k=iz*size+ix;
    out[k]=min(255,max(out[k],(ya+(yb-ya)*b+(yc-ya)*c)*10+.5))
  }
 }
 return out
}
function createGL(canvas){
 let gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false,powerPreference:'high-performance'});
 if(!gl)return null;
 const program=gl.createProgram();
 for(const [t,s] of [[gl.VERTEX_SHADER,vshader],[gl.FRAGMENT_SHADER,fshader]]){
   const shader=gl.createShader(t);gl.shaderSource(shader,s);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));gl.attachShader(program,shader)
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Shader unavailable');
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 let us={};for(let k of ['cam','right','up','forward','lens','alpha','tick','heights','grain','roads','texel','scenery'])us[k]=gl.getUniformLocation(program,k);
 let pos=gl.getAttribLocation(program,'pos'),rgb=gl.getAttribLocation(program,'rgb');
 gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(rgb);
 const dynamic=gl.createBuffer();
 const sky=new Mesh();
 for(const axis of [0,1,2])for(const side of [-1,1]){
   const pt=(a,b)=>{const v=[];v[axis]=side*200;v[(axis+1)%3]=a*200;v[(axis+2)%3]=b*200;return v};
   sky.face(pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),0)
 }
 sky.a=new Float32Array(sky.a);
 for(let i=3;i<sky.a.length;i+=6)sky.a[i]=768;
 let textured=false;
 function texture(unit,slot,size,data,repeat=false){
   const target=gl.TEXTURE_2D;gl.activeTexture(gl.TEXTURE0+unit);
   gl.bindTexture(target,gl.createTexture());
   gl.texImage2D(target,0,gl.LUMINANCE,size,size,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data);
   const mode=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
   gl.texParameteri(target,gl.TEXTURE_WRAP_S,mode);gl.texParameteri(target,gl.TEXTURE_WRAP_T,mode);
   gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,repeat?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
   if(repeat)gl.generateMipmap(target);
   gl.uniform1i(slot,unit)
 }
 return (m,scene,actors,storm,opacity,t)=>{
   if(!textured){
     const size=min(gl.getParameter(gl.MAX_TEXTURE_SIZE),1536);
     texture(0,us.heights,size,sunAtlas(scene,size));gl.uniform1f(us.texel,1/size);
     let seed=139,grain=new Uint8Array(256*256);
     for(let j=0;j<grain.length;j++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;grain[j]=seed>>>24}
     texture(1,us.grain,256,grain,true);
     texture(2,us.roads,1024,roadMask(1024));textured=true
   }
   gl.uniform1f(us.tick,t);
   const {w,h,c,rx,rz,ux,uy,uz,dx,dy,dz,f}=m;
   gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform3f(us.cam,c.x,c.y,c.z);gl.uniform3f(us.right,rx,0,rz);
   gl.uniform3f(us.up,ux,uy,uz);gl.uniform3f(us.forward,dx,dy,dz);gl.uniform2f(us.lens,f*2/w,f*2/h);
   function draw(model,alpha,stat=false){
    if(!model.a.length)return;
    if(stat&&!model.buf){model.buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,model.buf);let data=model.a;
      if(model===scene){
        data=data.slice();
        for(const b of model.bins)for(let i=b.start;i<b.end;i+=18){
          const plant=data[i+4]>data[i+3]*1.17&&data[i+4]>data[i+5]*1.42;
          const tag=b.ground?256:plant?512:0;
          for(const j of [3,9,15])data[i+j]+=tag
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)}
    gl.bindBuffer(gl.ARRAY_BUFFER,stat?model.buf:dynamic);
    if(!stat)gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(model.a),gl.STREAM_DRAW);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(rgb,3,gl.FLOAT,false,24,12);
    gl.uniform1f(us.alpha,alpha);gl.uniform1f(us.scenery,stat?1:0);gl.drawArrays(gl.TRIANGLES,0,model.a.length/6)
   }
   draw(scene,1,true);draw(actors,1);draw(sky,1,true);
   gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   draw(storm,opacity);gl.disable(gl.BLEND)
 }
}
export class View{
 constructor(canvas,scene,makeLighting){
   this.canvas=canvas;this.scene=scene;
   this.pbr=makeLighting?.(canvas,scene);
   this.gl=this.pbr||createGL(canvas);
   if(!this.gl){
     this.ctx=canvas.getContext('2d',{alpha:true});
     this.atlas=sunAtlas(scene,1024);this.mask=roadMask(1024)
   }
   this.scale=1;this.resize()
 }
 resize(){
   const limit=this.pbr?.compact&&this.quality!=='high'?1200:1800;
   let ratio=this.gl?min(devicePixelRatio,2,limit/max(innerWidth,innerHeight))*this.scale:min(1.35,Math.sqrt(425000/(innerWidth*innerHeight))*this.scale);
   const w=this.w=this.canvas.width=roundEven(innerWidth*ratio),h=this.h=this.canvas.height=roundEven(innerHeight*ratio);
   if(this.pbr)this.pbr.resize(w,h);
   if(!this.gl){
     this.saved=null;this.frozen=false;this.bgp=new Uint32Array(w*h);this.bgz=new Float32Array(w*h);this.img=this.ctx.createImageData(w,h);this.pixels=new Uint32Array(this.img.data.buffer);
     this.zbuf=new Float32Array(w*h)
   }
 }
 setup(c){
   this.c=c;this.rx=cos(c.yaw);this.rz=-sin(c.yaw);
   this.ux=this.rz*sin(c.pitch);this.uy=cos(c.pitch);this.uz=-this.rx*sin(c.pitch);
   this.dx=c.dir.x;this.dy=c.dir.y;this.dz=c.dir.z;
   this.f=this.h*.5/Math.tan(c.fov*.5)*min(1,Math.sqrt(this.w/this.h*1.18));
   this.halfX=this.w/(2*this.f);this.halfY=this.h/(2*this.f);
   this.edgeX=hypot(1,this.halfX);this.edgeY=hypot(1,this.halfY)
 }
 project(pt){
   const x=pt.x-this.c.x,y=pt.y-this.c.y,z=pt.z-this.c.z;
   const d=x*this.dx+y*this.dy+z*this.dz;if(d<.08)return null;
   return {x:innerWidth*(.5+(x*this.rx+z*this.rz)*this.f/(this.w*d)),y:innerHeight*(.5-(x*this.ux+y*this.uy+z*this.uz)*this.f/(this.h*d)),d}
 }
 visible(b){
   const x=b.x-this.c.x,y=b.y-this.c.y,z=b.z-this.c.z;
   const d=x*this.dx+y*this.dy+z*this.dz;
   return d+b.r>0&&Math.abs(x*this.rx+z*this.rz)<d*this.halfX+b.r*this.edgeX&&Math.abs(x*this.ux+y*this.uy+z*this.uz)<d*this.halfY+b.r*this.edgeY
 }
 render(actors,storm,t,game){
   const opacity=.234+.036*sin(t*2.5);
   if(this.pbr){
     try{this.pbr.render(this,game,t,opacity)}
     catch(error){
       console.warn('Resuming with compatibility graphics.',error);
       this.pbr.dispose();this.pbr=null;this.gl=createGL(this.canvas);
       if(!this.gl){
         this.ctx=this.canvas.getContext('2d',{alpha:true});
         this.atlas=sunAtlas(this.scene,1024);this.mask=roadMask(1024);
         this.low=false;this.lite=null;this.resize()
       }
     }
     return
   }
   if(this.gl){this.gl(this,this.scene,actors,storm,opacity,t);return}
   this.alpha=1;
   const c=this.c,s=this.saved;
   const still=s&&s.x===c.x&&s.y===c.y&&s.z===c.z&&s.yaw===c.yaw&&s.pitch===c.pitch&&s.fov===c.fov;
   if(still&&this.frozen){
     this.zbuf.set(this.bgz);this.pixels.set(this.bgp)
   }else{
     this.zbuf.fill(0);this.pixels.fill(0);
     if(this.low&&!c.scope){
       for(let b of this.lite.bins)if(this.visible(b)&&(b.ground||hypot(b.centerX-c.x,b.centerZ-c.z)>35))this.batch(this.lite.a,b.start,b.end,b.ground)
     }
     for(let b of this.scene.bins)if(this.visible(b)&&(!this.low||c.scope||!b.ground&&hypot(b.centerX-c.x,b.centerZ-c.z)<=35))this.batch(this.scene.a,b.start,b.end,b.ground);
     softwareLight(this,this.atlas,this.mask);
     if(still){this.bgz.set(this.zbuf);this.bgp.set(this.pixels)}
     this.frozen=!!still;this.saved=c
   }
   this.batch(actors.a,0,actors.a.length);
   this.alpha=opacity;this.batch(storm.a,0,storm.a.length);
   this.ctx.putImageData(this.img,0,0)
 }
 // Software path uses the same triangle list, clipping and perspective depth as WebGL.
 batch(a,begin,end,ground=false){
   const {rx,rz,ux,uy,uz,dx,dy,dz,c,f,halfX,halfY}=this,L=this.w/2,T=this.h/2;
   for(let i=begin;i<end;i+=18){
     let ax=a[i]-c.x,ay=a[i+1]-c.y,az=a[i+2]-c.z,bx=a[i+6]-c.x,by=a[i+7]-c.y,bz=a[i+8]-c.z,cx=a[i+12]-c.x,cy=a[i+13]-c.y,cz=a[i+14]-c.z;
     let A=ax*dx+ay*dy+az*dz,B=bx*dx+by*dy+bz*dz,C=cx*dx+cy*dy+cz*dz;
     if(A<.08&&B<.08&&C<.08)continue;
     let x=ax*rx+az*rz,u=bx*rx+bz*rz,m=cx*rx+cz*rz;
     if(x>A*halfX&&u>B*halfX&&m>C*halfX||x< -A*halfX&&u< -B*halfX&&m< -C*halfX)continue;
     let y=ax*ux+ay*uy+az*uz,v=bx*ux+by*uy+bz*uz,n=cx*ux+cy*uy+cz*uz;
     if(y>A*halfY&&v>B*halfY&&n>C*halfY||y< -A*halfY&&v< -B*halfY&&n< -C*halfY)continue;
     let t=max(0,min(1,((A+B+C)/3-21)/184));t=t*t*(3-2*t)*.88;
     let k=1-t;
     const col=(ground?0xfe000000:0xff000000)|((a[i+3]*k+187*t)|0)|((a[i+4]*k+230*t)<<8)|((a[i+5]*k+252*t)<<16);
     if(A<.08||B<.08||C<.08)this.clip([[x,y,A],[u,v,B],[m,n,C]],col);
     else this.raster(L+x*f/A,T-y*f/A,1/A,L+u*f/B,T-v*f/B,1/B,L+m*f/C,T-n*f/C,1/C,col)
   }
 }
 clip(points,col){
  const p=[];
  for(let i=0;i<3;i++){
   const a=points[i],b=points[(i+1)%3];
   if(a[2]>=.08)p.push(a);
   if((a[2]>=.08)!==(b[2]>=.08)){
     let t=(.08-a[2])/(b[2]-a[2]);p.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),.08])
   }
  }
  for(let a of p){a[0]=this.w*.5+a[0]*this.f/a[2];a[1]=this.h*.5-a[1]*this.f/a[2];a[2]=1/a[2]}
  for(let i=2;i<p.length;i++)this.raster(...p[0],...p[i-1],...p[i],col)
 }
 raster(x,y,z,u,v,q,m,n,r,col){
  let t;
  if(v<y){t=y;y=v;v=t;t=x;x=u;u=t;t=z;z=q;q=t}
  if(n<v){t=v;v=n;n=t;t=u;u=m;m=t;t=q;q=r;r=t}
  if(v<y){t=y;y=v;v=t;t=x;x=u;u=t;t=z;z=q;q=t}
  const w=this.w,h=this.h,lo=max(0,Math.ceil(y-.5)),hi=min(h,Math.ceil(n-.5));
  if(lo>=hi||n-y<.00001)return;
  const s=(m-x)/(n-y),s2=(u-x)/(v-y||1),s3=(m-u)/(n-v||1);
  const dz=(r-z)/(n-y),div=u-x-(v-y)*s;
  if(Math.abs(div)<.00001)return;
  const step=(q-z-dz*(v-y))/div,buf=this.zbuf,pix=this.pixels,alpha=this.alpha;
  for(let j=lo;j<hi;j++){
    let py=j+.5,left=x+s*(py-y),right=py<v?x+s2*(py-y):u+s3*(py-v);
    let a=max(0,Math.ceil(min(left,right)-.5)),b=min(w,Math.ceil(max(left,right)-.5));
    let d=z+dz*(py-y)+step*(a+.5-left);
    let i=j*w+a,k=j*w+b;
    if(alpha===1){
      for(;i<k;i++,d+=step)if(d>buf[i]){buf[i]=d;pix[i]=col}
    }else{
      for(;i<k;i++,d+=step)if(d>buf[i]){
        let old=pix[i]||0xfff6dc94;
        pix[i]=0xff000000|((old&255)*(1-alpha)+(col&255)*alpha)|(((old>>8&255)*(1-alpha)+(col>>8&255)*alpha)<<8)|(((old>>16&255)*(1-alpha)+(col>>16&255)*alpha)<<16);
        buf[i]=d
      }
    }
  }
 }
}
const roundEven=x=>Math.max(2,Math.round(x*.5)*2);

