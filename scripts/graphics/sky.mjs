// Bake a reproducible late-afternoon island sky in linear radiance, with a
// warm solar disc, high clouds, haze and darker irradiance below the horizon.
import {writeFileSync} from 'node:fs';
const width=512,height=256;
const {sin,cos,exp,PI,floor,max,min}=Math;
const lerp=(a,b,x)=>a+(b-a)*x, sat=x=>min(1,max(0,x));
function noise(x,y){
  const i=floor(x),j=floor(y);
  const at=(a,b)=>{
    let h=Math.imul(a,1767337433)^Math.imul(b,947225213);
    return (Math.imul(h^h>>>16,0x45d9f3b)>>>0)/4294967296;
  };
  x-=i;y-=j;x=x*x*(3-2*x);y=y*y*(3-2*y);
  return lerp(lerp(at(i,j),at(i+1,j),x),lerp(at(i,j+1),at(i+1,j+1),x),y);
}
const sun=[-0.72,0.58,0.38],norm=Math.hypot(...sun);
function sky(x,y,z){
  if(y<0){
    const horizon=exp(y*12);
    return [.14+horizon*1.02,.17+horizon*.98,.18+horizon*.91];
  }
  const facing=(x*sun[0]+y*sun[1]+z*sun[2])/norm;
  const haze=exp(-y*5.6);
  const light=exp(9*(facing-1))*.78+exp(220*(facing-1))*2.9+exp(12000*(facing-1))*65;
  let u=x*2.45/(y+.075),v=z*2.45/(y+.075),f=0;
  for(let k=0,w=.54;k<7;k++,w*=.49){
    f+=noise(u,v)*w;[u,v]=[1.66*u-1.24*v,1.24*u+1.66*v];
  }
  const cloud=sat((f-.52)*6.7)*sat(y*10)*.88;
  return [.07,.32,.74].map((a,j)=>{
    const blue=lerp(a,[1.16,1.15,1.09][j],haze);
    const vapour=(.71+f*1.12)*[1,.975,.95][j];
    return lerp(blue,vapour,cloud)+light*[1,.72,.405][j]*(1-.38*cloud)
  })
}
// Encode the source RGBE radiance values, then compress each channel.
const pixels=Buffer.alloc(width*height*4);
for(let j=0;j<height;j++)for(let i=0;i<width;i++){
 const u=((i+.5)/width-.5)*2*PI,v=(.5-(j+.5)/height)*PI;
 const c=sky(cos(u)*cos(v),sin(v),sin(u)*cos(v));
 const e=floor(Math.log2(max(...c)))+1,k=(j*width+i)*4;
 for(let n=0;n<3;n++)pixels[k+n]=floor(c[n]*2**(8-e));
 pixels[k+3]=128+e
}
const header=Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y '+height+' +X '+width+'\n');
const out=[];
for(let y=0;y<height;y++){
 out.push(2,2,width>>8,width&255);
 for(let c=0;c<4;c++){
  const v=x=>pixels[4*(y*width+x)+c];
  const run=x=>{let r=1;while(r<127&&x+r<width&&v(x+r)===v(x))r++;return r};
  for(let i=0;i<width;){
   const r=run(i);
   if(r>=4){out.push(128+r,v(i));i+=r;continue}
   const start=i++;
   while(i<width&&i-start<128&&run(i)<4)i++;
   out.push(i-start);
   for(let j=start;j<i;j++)out.push(v(j))
  }
 }
}
writeFileSync(new URL('../../client/kora.hdr',import.meta.url),Buffer.concat([header,Buffer.from(out)]));
