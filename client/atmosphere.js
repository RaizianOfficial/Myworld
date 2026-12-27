// Material tags travel in the spare high bits of the red vertex channel.
// Keeping the software buffer untouched lets older browsers use the same map.
import {routes,min} from './island.js';
export function roadMask(size){
 const data=new Uint8Array(size*size);
 const scale=size/224;
 for(const [a,b,c,d] of routes){
   const dx=c-a,dz=d-b,len=Math.hypot(dx,dz);
   const u=dx/len,v=dz/len;
   for(let i=-4*scale;i<=(len+4)*scale;i+=.5){
     for(let j=-4*scale;j<=4*scale;j+=.5){
       const x=Math.floor((112+a)*scale+u*i-v*j),z=Math.floor((112+b)*scale+v*i+u*j);
       const dist=Math.hypot(j,Math.max(0,-i,i-len*scale))/scale;
       const k=x+z*size;
       data[k]=Math.max(data[k],Math.round(255*Math.max(0,1-dist/4)))
     }
   }
 }
 return data
}
export const vertex=`
attribute vec3 pos, rgb;
uniform vec3 cam, right, up, forward;
uniform vec2 lens;
uniform float tick;
varying vec3 paint;
varying vec3 world;
varying float kind;
varying float depth;
void main(){
  kind=floor(rgb.r/256.);
  paint=vec3(rgb.r-256.*kind,rgb.gb)/255.;
  world=pos;
  if(kind>2.5){
    world+=cam;
  }else if(kind>1.5){
    float breeze=sin(tick*2.4+pos.x*.7+pos.z*.46)+.42*sin(tick*4.8+pos.z*1.81);
    world.xz+=vec2(.048,.022)*breeze;
  }
  vec3 p=world-cam;
  depth=dot(p,forward);
  gl_Position=vec4(dot(p,right)*lens.x,dot(p,up)*lens.y,depth*1.0003-.16,depth);
  if(kind>2.5)gl_Position.z=depth*.999999;
}`;
export const fragment=`
precision highp float;
varying vec3 paint;
varying vec3 world;
varying float kind;
varying float depth;
uniform vec3 cam;
uniform sampler2D heights,grain,roads;
uniform float alpha,tick,texel,scenery;
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
float cloud(vec2 q){
 return .48*noiseAt(q)+.28*noiseAt(q*2.1)+.16*noiseAt(q*4.6)+.08*noiseAt(q*9.);
}
float shaded(vec3 sun,vec2 d){
 float h=texture2D(heights,sun.xy+d*texel).r;
 return smoothstep(.006,.017,h-sun.z);
}
vec3 ocean(vec2 q,vec3 eye,vec3 light){
 float a=noiseAt(q*vec2(.8,3.4)+tick*vec2(.24,.83));
 float b=noiseAt(q*vec2(1.7,7.)-tick*.65);
 float wave=sin(q.y*2.3+tick*1.65+a*3.+q.x*.51);
 vec3 n=normalize(vec3((a-.5)*.33,1.,(b-.5)*.36+.072*wave));
 float glint=pow(max(0.,dot(reflect(eye,n),light)),95.);
 float shallow=1.-smoothstep(99.,140.,length(q)+noiseAt(q*.094)*11.);
 vec3 c=mix(vec3(.052,.243,.34),vec3(.074,.62,.59),shallow);
 c=mix(c,vec3(.64,.83,.89),.55*pow(1.-abs(eye.y),3.));
 return c+vec3(.91,.79,.55)*glint+.046*wave+.17*(a+b-1.)+smoothstep(.8,1.,a*b)*.52;
}
void main(){
 vec3 eye=normalize(world-cam);
 vec3 light=normalize(vec3(-.56,1.,-.36));
 float sunDot=max(0.,dot(eye,light));
 float dusk=.5-.5*cos(tick*.037);
 vec3 horizon=mix(vec3(.865,.898,.875),vec3(1.,.777,.564),dusk*.8);
 if(kind>2.5){
   vec2 plane=eye.xz/(max(.01,eye.y)+.135);
   float n=cloud(plane*2.35+tick*vec2(.022,.003));
   vec3 high=mix(vec3(.152,.434,.674),vec3(.257,.361,.538),dusk*.74);
   vec3 sky=mix(horizon,high,smoothstep(-.06,.76,eye.y));
   vec3 vapour=mix(vec3(.656,.723,.781),vec3(1.,.98,.923),smoothstep(.42,.76,n));
   sky=mix(sky,vapour,smoothstep(.44,.64,n)*smoothstep(.005,.2,eye.y)*.92);
   sky+=vec3(1.,.875,.64)*(.225*pow(sunDot,8.)+.35*pow(sunDot,94.)+.86*smoothstep(.99936,.99965,sunDot));
   gl_FragColor=vec4(sky,1.);return;
 }
 vec3 col=paint;
 float coverage=alpha;
 vec2 q=world.xz;
 float fog=1.-exp(-.000033*depth*depth);
 if(alpha<.99){
   coverage*=1.-smoothstep(8.,46.,world.y);
   col+=vec3(.08,.28,.36)*pow(max(0.,cos(world.y*1.2-tick*2.)),14.);
   fog*=.35;
 }else if(kind>.5&&kind<1.5&&abs(world.y)<.001){
   col=ocean(q,eye,light);
   fog=mix(.6*fog,1.,smoothstep(155.,302.,length(q)));
 }else{
   vec3 sun=vec3(.5+(q+vec2(.56,.36)*world.y)/232.,world.y/25.5);
   float shadow=.25*(shaded(sun,vec2(-.49,-.49))+shaded(sun,vec2(-.49,.49))+shaded(sun,vec2(.49,-.49))+shaded(sun,vec2(.49,.49)));
   shadow*=1.-smoothstep(103.,114.,max(abs(q.x),abs(q.y)));
   float fade=1.-smoothstep(25.,90.,depth);
   vec2 uv=q+vec2(.43,.87)*world.y;
   float fine=noiseAt(uv*65.)-.5;
   float mid=noiseAt(uv*7.)-.5;
   float patches=noiseAt(uv*.57)-.5;
   if(kind>.5&&kind<1.5){
     float dirt=texture2D(roads,q/224.+.5).r;
     float moisture=patches+.55*(noiseAt(q*.17)-.5)+.25*mid;
     vec3 field=mix(vec3(.283,.374,.178),vec3(.694,.678,.345),smoothstep(-.56,.58,moisture));
     float paved=smoothstep(.19,.33,dirt+mid*.11+patches*.13);
     vec3 sand=mix(vec3(.62,.498,.341),vec3(.913,.813,.597),smoothstep(-.25,.78,world.y));
     vec3 path=mix(vec3(.56,.45,.332),vec3(.776,.678,.531),.5+patches*.49+mid*.32);
     path*=1.-.21*(1.-smoothstep(.02,.105,abs(dirt-.68)));
     col=mix(sand,mix(field,path,paved),smoothstep(1.36,2.09,world.y+patches*.53));
     col*=.75+.39*paint.g+(.37*fine+.32*mid)*fade;
     if(world.y<.15)col=mix(col,vec3(.94,1.,.96),.76*(1.-smoothstep(.0,.051,abs(world.y-.064-.032*sin(tick*2.+q.x*.81+patches)))));
   }else if(scenery>.5){
     col=mix(col,vec3(dot(col,vec3(.28,.6,.12))),.2);
     col*=1.+(.24*fine+.135*mid+.174*patches)*fade;
     col*=.87+.13*smoothstep(2.4,2.92,world.y);
   }else{
     col*=1.04+fine*.17;
   }
   float cover=cloud(q*.026+vec2(tick*.019,.0));
   vec3 direct=mix(vec3(1.12,1.064,.97),vec3(1.22,.96,.72),dusk);
   col*=mix(direct,vec3(.525,.638,.766),max(shadow,smoothstep(.42,.74,cover)*.36));
 }
 vec3 haze=mix(vec3(.582,.735,.79),horizon,smoothstep(72.,244.,depth));
 if(abs(world.y)>.001&&length(q)>117.)fog=min(fog,.84);
 gl_FragColor=vec4(mix(col,haze,fog),coverage);
}`;

// The CPU path shades the visible static pixels once, after depth testing.
// Reconstruct world coordinates from reciprocal depth. Alpha 254 tags terrain.
export function softwareLight(view,atlas,mask){
 const {w,h,c,pixels,zbuf,f,rx,rz,ux,uy,uz,dx,dy,dz}=view;
 const inv=1/f,half=w*.5;
 for(let j=0,k=0;j<h;j++){
   const v=(h*.5-j)*inv,vy=dy+uy*v;
   const vx=dx+ux*v,vz=dz+uz*v;
   for(let i=0;i<w;i++,k++){
     const depth=zbuf[k];
     if(!depth)continue;
     const d=1/depth;
     if(d>104)continue;
     const value=pixels[k],u=(i-half)*inv;
     const x=c.x+d*(vx+u*rx),y=c.y+d*vy,z=c.z+d*(vz+u*rz);
     const ix=(512+(x+y*.56)*4.4138)|0,iz=(512+(z+y*.36)*4.4138)|0;
     const shade=atlas[iz*1024+ix]>y*10+3;
     const sample=Math.imul(((x+y*.41)*64)|0,73856093)^Math.imul(((z+y*.83)*64)|0,19349663);
     const texture=Math.imul(sample^(sample>>>16),0x45d9f3b);
     let variation=1+((texture>>>24)-128)*.00091*(1-d/104);
     let r=value&255,g=value>>8&255,b=value>>16&255;
     if((value>>>24)===254&&y>1.9){
       const k=mask[((512+z*4.5714)|0)*1024+((512+x*4.5714)|0)];
       const n=(Math.imul(x*4|0,1767337433)^Math.imul(z*4|0,947225213))>>>24;
       if(k>66+(n-128)*.14){
         r=184;g=151;b=109;
         if(k>149&&k<195)variation*=.84
       }else{
         r=124;g=141;b=69;
         variation+=.001*(n-128)
       }
     }
     if(shade){r*=.56;g*=.655;b*=.75}
     pixels[k]=0xff000000|min(255,r*variation)|min(255,g*variation)<<8|min(255,b*variation)<<16
   }
 }
}
