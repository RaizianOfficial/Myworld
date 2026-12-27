import {clamp,hypot,max,min} from './island.js';

const STORE='lastdrop.controls.v2';
export const defaultSensitivity={look:100,aim:100,scope:100,vertical:100};
export function readSensitivity(){
 const result={...defaultSensitivity};
 try{
  const saved=JSON.parse(localStorage.getItem(STORE));
  for(const key in result)if(Number.isFinite(saved?.[key]))result[key]=clamp(saved[key],25,200)
 }catch{}
 return result
}
export function saveSensitivity(values){
 try{localStorage.setItem(STORE,JSON.stringify(values));return true}catch{return false}
}
export function rotate(p,dx,dy,touch,tuning,zoom){
 const key=p.ads?(p.slot===3?'scope':'aim'):'look';
 const gain=(touch?.00555:.00265)*(p.ads?zoom:1)*tuning[key]/100;
 p.yaw+=clamp(dx,-244,244)*gain;
 const limit=p.stage==='plane'?.06:p.stage==='glide'?.5:1.12;
 p.pitch=clamp(p.pitch-clamp(dy,-244,244)*gain*tuning.vertical/100,-1.225,limit)
}

// Each contact keeps its own role from press to release, even outside its button.
export class TouchControls{
 constructor({stick,world,active,stage,enable,act,look,width=()=>innerWidth,height=()=>innerHeight}){
   Object.assign(this,{stick,world,active,stage,enable,act,look,width,height});
   this.fingers=new Map();this.reset()
 }
 reset(){
   for(const id of [...this.fingers.keys()])this.end(id);
   this.moveId=this.lookId=null;this.f=this.s=0;this.fireCount=0;this.sprint=false
 }
 get firing(){return this.fireCount>0}
 down(id,x,y,target){
   this.enable();
   if(!this.active()||this.fingers.has(id))return false;
   const button=target.closest?.('[data-game]');
   const onWorld=target===this.world;
   let owner=button,role=button?.dataset.game;
   if(button?.disabled)return true;
   if(!role&&onWorld&&this.stage()!=='plane'&&this.moveId===null&&x<this.width()*.29&&y>this.height()*.5){
     role='move';owner=this.stick
   }
   if(!role&&onWorld&&this.lookId===null){owner=this.world;role='look'}
   if(!role)return false;
   if(role==='move'&&this.moveId!==null)return true;
   const contact={id,x,y,role,owner};
   this.fingers.set(id,contact);
   if(role==='move'){
     this.moveId=id;
     const r=this.stick.getBoundingClientRect(),size=r.width;
     let cx=r.left+size/2,cy=r.top+size/2;
     if(onWorld&&hypot(x-cx,y-cy)>size*.6){
       const px=clamp(x,size*.5+4,this.width()*.315),py=clamp(y,this.height()*.46,this.height()-size*.5-4);
       this.stick.style.transform='translate3d('+(px-cx)+'px,'+(py-cy)+'px,0)';
       cx=px;cy=py
     }
     Object.assign(contact,{cx,cy,size});
     this.pad(contact,x,y)
   }else if(role==='look')this.lookId=id;
   else{
     owner.classList.add('held');
     if(role==='fire'||role==='altFire')this.fireCount++;
     this.act(role)
   }
   return true
 }
 pad(c,x,y){
   const dx=x-c.cx,dy=y-c.cy,length=hypot(dx,dy),reach=max(1,c.size*.335);
   const extent=clamp(length/reach,0,1);
   const gain=max(0,(extent-.085)/.915)/max(1,length);
   this.s=dx*gain;this.f=-dy*gain;
   this.sprint=extent>(this.sprint?.77:.91);
   this.stick.classList.toggle('running',this.sprint);
   this.stick.firstElementChild.style.transform='translate3d('+this.s*reach+'px,'+-this.f*reach+'px,0)'
 }
 move(id,x,y){
   const c=this.fingers.get(id);if(!c)return false;
   if(c.role==='move')this.pad(c,x,y);
   if(c.role==='look'||(c.role==='fire'&&this.lookId===null))this.look(x-c.x,y-c.y);
   c.x=x;c.y=y;return true
 }
 end(id){
   const c=this.fingers.get(id);if(!c)return false;
   this.fingers.delete(id);
   if(c.role==='move'){
     this.s=this.f=0;this.moveId=null;this.sprint=false;
     this.stick.classList.remove('running');this.stick.style.transform='';this.stick.firstElementChild.style.transform=''
   }
   if(c.role==='look')this.lookId=null;
   if(c.role==='fire'||c.role==='altFire')this.fireCount--;
   if(![...this.fingers.values()].some(other=>other.owner===c.owner))c.owner.classList.remove('held');
   return true
 }
 bind(root){
   const intercept=e=>{if(e.cancelable)e.preventDefault()};
   const capture={capture:true,passive:false};
   if(window.PointerEvent){
     root.addEventListener('pointerdown',e=>{
       if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
       if(!this.down(e.pointerId,e.clientX,e.clientY,e.target))return;
       intercept(e);
       if(this.fingers.has(e.pointerId)){
         const el=this.fingers.get(e.pointerId).owner;
         try{el.setPointerCapture(e.pointerId)}catch{}
       }
     },capture);
     root.addEventListener('pointermove',e=>{
       if(this.move(e.pointerId,e.clientX,e.clientY))intercept(e)
     },capture);
     for(const name of ['pointerup','pointercancel','lostpointercapture']){
       root.addEventListener(name,e=>{
         if(name==='lostpointercapture'&&this.fingers.get(e.pointerId)?.owner!==e.target)return;
         if(this.end(e.pointerId))intercept(e)
       },capture)
     }
   }else{
     for(const name of ['touchstart','touchmove','touchend','touchcancel']){
       root.addEventListener(name,e=>{
         for(const t of e.changedTouches){
           const ok=name==='touchstart'?this.down(t.identifier,t.clientX,t.clientY,t.target):
             name==='touchmove'?this.move(t.identifier,t.clientX,t.clientY):this.end(t.identifier);
           if(ok)intercept(e)
         }
       },capture)
     }
   }
 }
}

