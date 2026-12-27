import {landmarks,towns,land,road,houses,sin,cos,PI,TAU,min,max,round,floor,clamp,hypot,abs,atan2,dist,unit,cast} from './island.js';
import {guns,label,color} from './sim.js';
const id=s=>document.getElementById(s);
export const clock=t=>String(floor(t/60)).padStart(2,'0')+':'+String(floor(t%60)).padStart(2,'0');
const set=(s,v)=>{let el=id(s);if(el.textContent!==String(v))el.textContent=v};
function circle(c,x,y,r,fill,stroke,w=1,a=0,b=TAU){
 c.beginPath();c.arc(x,y,r,a,b);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
}
function line(c,x,y,X,Y,stroke,w){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=stroke;c.lineWidth=w;c.stroke()
}
function newMap(){
 let map=document.createElement('canvas');map.width=map.height=390;const ctx=map.getContext('2d');
 for(let j=0;j<195;j++)for(let i=0;i<195;i++){
   let x=(i-97.5)*224/195,z=(97.5-j)*224/195,y=land(x,z);
   ctx.fillStyle=y<=0?'#154968':y<1.68?'#baa875':road(x,z)?'#b08e57':y>6?'#7e995c':y>3?'#578457':'#36694c';ctx.fillRect(i*2,j*2,2,2)
 }
 for(let h of houses){
  ctx.fillStyle='#d6dcd0';ctx.fillRect(195+(h.x-h.w*.5)*390/224,195-(h.z+h.d*.5)*390/224,h.w*390/224,h.d*390/224)
 }
 for(let i=0;i<=390;i+=65){
  line(ctx,i,0,i,390,'#e6ffff24',2);line(ctx,0,i,390,i,'#e6ffff24',2)
 }
 return map
}
export class HUD{
 constructor(view,audio){
  this.v=view;this.sound=audio;this.ctx=id('overlay').getContext('2d');this.map=id('map').getContext('2d');this.base=newMap();
  this.resize();this.reset()
 }
 resize(){
  const r=min(2,devicePixelRatio),c=this.ctx;c.canvas.width=innerWidth*r;c.canvas.height=innerHeight*r;c.setTransform(r,0,0,r,0,0)
 }
 reset(){
   this.fx=[];this.feed=[];this.rows=null;id('teamHUD').replaceChildren();id('teamHUD').hidden=true;id('lifeline').hidden=true;this.hit=0;this.shout=0;this.nextMap=0;this.mode='';this.head=false;
   this.ctx.clearRect(0,0,innerWidth,innerHeight);id('feed').replaceChildren();id('msg').hidden=true
 }
 handle(g,dt){
  for(let f of this.fx)f.life-=dt;this.fx=this.fx.filter(f=>f.life>0);
  for(let x of this.feed)x.life-=dt;
  while(this.feed.length&&this.feed[0].life<=0)this.feed.shift().el.remove();
  this.hit-=dt;this.shout-=dt;
  if(this.shout<0)id('msg').hidden=true;
  for(const e of g.events){
   if(e.recipient!=null&&e.recipient!==g.me.id)continue;
   this.sound.play(e,g.subject());
   switch(e.type){
    case 'say':set('msg',e.msg);id('msg').hidden=false;this.shout=1.18;break;
    case 'shot':
     this.fx.push({kind:'tracer',life:.092,a:e.from,b:e.to});
     if(e.first&&!e.p.human&&dist(e.p,g.me)<65)this.fx.push({kind:'blip',life:.75,x:e.p.x,z:e.p.z});
     if(e.impact&&(e.p===g.me||dist(e.to,g.me)<18))this.fx.push({kind:'spark',life:.21,at:e.to});
     break;
    case 'break':this.fx.push({kind:'spark',life:.32,at:e.at});break;
    case 'hit':this.hit=.177;this.head=e.head;this.fx.push({kind:'number',life:.61,value:e.n,at:e.at,head:e.head,off:Math.random()*24-12});break;
    case 'hurt':this.fx.push({kind:'hurt',life:.56,dir:e.dir,strength:e.strength});break;
    case 'kill':{
     let el=document.createElement('div');if(e.mine)el.className='mine';
     el.innerHTML='<span></span><b></b><svg><use href="#'+(e.head?'aim':'skull')+'"/></svg><span></span>';
     el.firstChild.textContent=e.killer;el.children[1].textContent=e.weapon;el.lastChild.textContent=e.name;
     id('feed').append(el);this.feed.push({life:4.6,el});
     if(this.feed.length>(innerWidth<600||innerHeight<470?2:4))this.feed.shift().el.remove();break
    }
   }
  }
  g.events.length=0
 }
 minimap(g){
  const c=this.map,k=390/224,pt=p=>[195+p.x*k,195-p.z*k];
  c.drawImage(this.base,0,0);
  if(g.roam){
   for(const l of landmarks)circle(c,...pt(l),10,g.visits.has(l.name)?'#69ffe2':'#ffca29','#172027',4);
  }else{
  c.save();c.beginPath();c.rect(0,0,390,390);c.arc(...pt(g.zone),max(.01,g.zone.r*k),0,TAU);c.fillStyle='#3285ef73';c.fill('evenodd');c.restore();
  circle(c,...pt(g.zone),g.zone.r*k,null,'white',4);
  c.setLineDash([11,7]);circle(c,...pt(g.next),g.next.r*k,null,'#ffd139',4);c.setLineDash([]);
  }
  if(g.me.stage==='plane')line(c,195,352,195,31,'#f5f5ffd4',3);
  for(let f of this.fx)if(f.kind==='blip'){
    circle(c,...pt(f),8,'#ff4034','#270d18',2);circle(c,...pt(f),10+(.75-f.life)*17,null,'#ff5d4cbb',3)
  }
  const focus=g.subject();
  if(g.squad)for(const mate of g.team)if(mate.alive&&mate!==focus){
   const [x,y]=pt(mate);
   circle(c,x,y,13,mate.down?'#ff6d35':'#64ffe7','#12263b',3);
   if(mate.down){line(c,x-8,y,x+8,y,'white',4);line(c,x,y-8,x,y+8,'white',4)}
  }
  if(g.outside)line(c,...pt(focus),...pt(g.zone),'#fff178',3);
  c.save();c.translate(...pt(focus));c.rotate(focus.yaw);
  c.beginPath();c.moveTo(0,-21);c.lineTo(14,15);c.lineTo(0,9);c.lineTo(-14,15);c.closePath();c.fillStyle='#ffdc39';c.fill();c.strokeStyle='#0c1524';c.lineWidth=4;c.stroke();c.restore();
  c.font='700 27px Tall';c.fillStyle='white';c.fillText('N',184,29)
 }
 mates(g){
  const box=id('teamHUD'),p=g.me;
  if(!this.rows){
   this.rows=[];box.hidden=false;
   for(const q of g.team)if(q!==p){
    const row=document.createElement('div');
    row.innerHTML='<span></span><b></b><i></i>';row.firstChild.textContent=q.name;
    this.rows.push({row,q});box.appendChild(row)
   }
  }
  for(const {row,q} of this.rows){
   row.className=!q.alive?'out':q.down?'down':'';
   const label=!q.alive?'OUT':q.down?Math.ceil(q.down)+'s':Math.ceil(q.hp);
   if(row.children[1].textContent!==label)row.children[1].textContent=label;
   row.lastChild.style.width=(q.down?q.down*100/30:q.hp)+'%'
  }
  const saving=g.team.find(q=>q.action?.type==='revive'&&q.action.target===p.id);
  id('lifeline').hidden=p.alive&&!p.down;
  if(!p.alive)set('lifeline','SPECTATING  /  '+g.subject().name);
  else if(p.down)set('lifeline',saving?'REVIVING  /  '+saving.action.left.toFixed(1)+'s':'KNOCKED  /  '+Math.ceil(p.down)+'s  ·  Crawl to a teammate')
 }
 display(g,mobile){
  const p=g.me,air=p.stage!=='live',small=innerWidth<600;
  if(g.squad)this.mates(g);
  if(g.roam){
   set('phase','FREE ROAM');set('time',g.visits.size+' / '+landmarks.length);
  }else{
  set('alive',g.alive);set('kills',p.kills);set('time',clock(g.countdown));
  set('phase',g.wait<0?(g.zone.r===0?'FINAL STORM':small?'CLOSING':'ZONE CLOSING'):small?'ZONE '+(g.phase+1):'SAFE ZONE '+(g.phase+1));
  }
  id('zone').classList.toggle('closing',g.wait<0);
  id('warning').hidden=!g.outside||air||!p.alive;
  id('drop').hidden=!air||!p.alive;id('landHud').hidden=air||!p.alive||!!p.down;
  id('joystick').style.visibility=p.stage==='plane'||!p.alive?'hidden':'visible';
  if(air){
    id('eject').hidden=p.stage!=='plane';
    set('dropHint',p.stage==='plane'?'Auto jump in '+Math.ceil(max(0,6.55-g.time))+'s':(mobile?'Drag stick to steer':'WASD to steer')+'  /  '+max(0,round(p.y-land(p.x,p.z)))+' m')
  }else{
    const q=g.squad&&g.rescueTarget(p);
    id('use').hidden=(!g.nearest&&!q)||p.action?.type==='revive';
    id('use').classList.toggle('revive',!!q);
    if(q)set('lootName','Revive '+q.name);
    else if(g.nearest)set('lootName',(g.nearest.type===9?'Open ':'Pick up ')+label[g.nearest.type]);
    set('med',p.med);set('charges',p.charges);set('armor',Math.ceil(p.helm+p.vest));set('hp',Math.ceil(p.hp));
    id('hpBar').style.width=p.hp+'%';id('hpBar').style.background=p.hp>28?'#9df27f':'#ff674a';
    id('armorBar').style.width=(p.helm+p.vest)/1.15+'%';
    set('gun',guns[p.slot].name);set('ammo',p.mag[p.slot]);set('reserve',' / '+p.reserve[p.slot]);
    id('ammo').style.color=p.mag[p.slot]<4?'#ff8a61':'white';
    for(let j=0;j<4;j++){
      let b=id('slot'+j);b.disabled=p.mag[j]<0;b.classList.toggle('active',j===p.slot)
    }
    id('duck').classList.toggle('active',p.crouch);id('aimButton').classList.toggle('active',p.ads)
  }
  if(this.nextMap<g.time){this.minimap(g);this.nextMap=g.time+.062}
 }
 compass(c,p,W,H){
   const north=((p.yaw*180/PI)%360+360)%360;
   const cx=W/2,mini=W<600,band=min(400,W*(mini?.36:.45)),spacing=band/99;
   const y=mini?49:6;
   c.save();c.translate(cx,y);
   let shade=c.createLinearGradient(-band/2,0,band/2,0);
   shade.addColorStop(0,'#00162b00');shade.addColorStop(.15,'#07152590');shade.addColorStop(.5,'#061527a8');shade.addColorStop(.85,'#07152590');shade.addColorStop(1,'#00162b00');
   c.fillStyle=shade;c.fillRect(-band/2,0,band,25);
   c.font='14px Tall';c.shadowColor='#06101d';c.shadowBlur=3;
   for(let i=Math.floor((north-50)/5)*5;i<north+50;i+=5){
     const a=(i+360)%360,x=(i-north)*spacing;
     if(Math.abs(x)<20)continue;
     c.globalAlpha=clamp((band/2-Math.abs(x))/15,0,1);
     line(c,x,2,x,a%15===0?8:5,'#fff',1);
     if(a%45===0||(!mini&&a%15===0)){
       c.fillStyle=a===0?'#ffdc39':'#fff';
       c.fillText(a%45===0?['N','NE','E','SE','S','SW','W','NW'][a/45]:a,x,16)
     }
   }
   c.globalAlpha=1;c.font='16px Tall';c.fillStyle='#ffda46';c.fillText(round(north)%360+'°',0,12);c.restore()
 }
 overlay(g){
  let p=g.subject(),c=this.ctx,W=innerWidth,H=innerHeight,x=W*.5,y=H*.5,v=this.v,t=g.time;
  c.clearRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';
  this.compass(c,p,W,H);
  if(p.stage!=='live'){
    for(let b of towns){
     const a=v.project({...b,y:8});if(!a||a.d<5)continue;
     const size=clamp(H/47,12,19);
     c.font=size+'px Tall';let w=c.measureText(b.name).width+19;
     c.fillStyle='#071728cf';c.fillRect(a.x-w/2,a.y-size*.75,w,size*1.5);
     c.fillStyle='white';c.fillText(b.name,a.x,a.y);
     c.fillStyle='#ffcf23';c.beginPath();c.moveTo(a.x-4,a.y+size*.75);c.lineTo(a.x+4,a.y+size*.75);c.lineTo(a.x,a.y+size*.75+5);c.fill()
    }
  }else if(!v.c.scope)for(let l of g.loot){
   const d=dist(p,l);if(d>18||d<1)continue;
   const pos={x:l.x,y:l.y+1.08+sin(t*2.7+l.id)*.048,z:l.z},a=v.project(pos);
   if(!a||a.x<0||a.x>W||a.y<0||a.y>H||a.d<.7)continue;
   const sight=unit(v.c,pos);if(cast(v.c,sight,sight.l,g.walls).t<sight.l-.14)continue;
   c.save();c.translate(a.x,a.y);c.globalAlpha=min(.96,(18-d)*.23);
   let size=clamp(26-d,13,22);c.font='700 '+(size*.74)+'px Tall';
   const k=l.type,tag=['AR','SMG','SG','SR','III','+','V','H','W','BOX'][k],w=max(size,c.measureText(tag).width+7);
   c.fillStyle='#07141cdc';c.fillRect(-w*.5,-size*.5,w,size);
   c.fillStyle=color[k];c.fillRect(-w*.5,size*.5-2,w,2);
   if(k<4||k===9)c.fillText(tag,0,-1);
   else{
     c.save();c.strokeStyle=color[k];c.lineWidth=1.6;c.scale(size/22,size/22);c.translate(0,-1);
     if(k===4){for(let u of [-5,0,5])c.fillRect(u-1.5,-5,3,11)}
     if(k===5){c.fillRect(-6,-2,12,4);c.fillRect(-2,-6,4,12)}
     if(k===6){c.beginPath();c.moveTo(-6,-6);c.lineTo(-3,-6);c.lineTo(0,-2);c.lineTo(3,-6);c.lineTo(6,-6);c.lineTo(6,5);c.lineTo(-6,5);c.closePath();c.fill()}
     if(k===7){circle(c,0,1,6,color[k],null,1,PI,TAU);c.fillRect(-7,0,14,2);c.fillRect(-6,2,5,3)}
     if(k===8){for(let u of [-5,0,5])c.fillRect(u-2,abs(u)*.3-6,4,10)}
     c.restore()
   }
   c.shadowBlur=11;c.shadowColor=color[k];circle(c,0,size*.5+5,2,color[k]);c.restore();
   let q=v.project({...l,y:l.y+.117});
   if(q){
    let r=min(80,v.f*H/v.h*.48/a.d);
    c.save();c.globalAlpha=.47;c.shadowColor=color[k];c.shadowBlur=9;c.beginPath();c.ellipse(q.x,q.y,r,max(1,r*min(1,abs(v.c.y-l.y)/a.d)),0,0,TAU);c.strokeStyle=color[k];c.lineWidth=2;c.stroke();c.restore()
   }
  }
  if(g.squad&&!v.c.scope)for(const mate of g.team){
   if(!mate.alive||p===mate||mate.stage==='plane')continue;
   const pos=v.project({x:mate.x,y:mate.y+(mate.crouch?1.65:2.14),z:mate.z});
   if(!pos||pos.d<.5||pos.x<0||pos.x>W||pos.y<0||pos.y>H)continue;
   const text=(mate.down?'+ ':'')+mate.name+'  '+round(dist(p,mate))+'m';
   c.font='700 14px Tall';const w=c.measureText(text).width+15;
   c.fillStyle='#041a2bdb';c.fillRect(pos.x-w/2,pos.y-11,w,22);
   c.fillStyle=mate.down?'#ffb965':'#85fff0';c.fillText(text,pos.x,pos.y);
   c.fillRect(pos.x-w/2,pos.y+10,w*(mate.down?mate.down/30:mate.hp/100),2)
  }
  if(g.outside&&p.stage==='live'){
   const grad=c.createRadialGradient(x,y,0,x,y,hypot(x,y));grad.addColorStop(.25,'#267dff0a');grad.addColorStop(1,'#0649ffe0');c.fillStyle=grad;c.fillRect(0,0,W,H)
  }
  if(v.c.scope){
   let r=min(x,y)*.9;c.beginPath();c.rect(0,0,W,H);c.arc(x,y,r,0,TAU);c.fillStyle='#03060bf4';c.fill('evenodd');
   circle(c,x,y,r,null,'#15191c',8);circle(c,x,y,r-4,null,'#a4d0cf75',1);
   for(let a of [-1,1]){
    line(c,x+a*r,y,x+3*a,y,'#06080b',1.35);line(c,x,y+a*r,x,y+3*a,'#06080b',1.35);
    for(let i=1;i<6;i++)line(c,x-4,y+i*a*r*.114,x+4,y+i*a*r*.114,'#08090a',1.4)
   }
   circle(c,x,y,2,'#ff3935')
  }else if(!g.roam&&p.stage==='live'&&!p.down){
    let gap=clamp(4+g.spread(p)*H*.624,5,min(50,H*.099));
    for(let a=0;a<4;a++){
     let u=cos(a*PI/2),z=sin(a*PI/2);
     let args=[x+u*gap,y+z*gap,x+u*(gap+8),y+z*(gap+8)];
     line(c,...args,'#0008',4);line(c,...args,'white',2)
    }
    circle(c,x,y,1.92,'white','#172127aa',1)
  }
  if(this.hit>0){
   for(let j=0;j<4;j++){
    const a=j*PI/2+PI/4,u=sin(a),v=cos(a);
    line(c,x+u*7,y+v*7,x+u*17,y+v*17,this.head?'#ff3526':'#ffe037',3)
   }
  }
  for(let f of this.fx){
    if(f.kind==='hurt'){
      let a=f.dir-p.yaw;c.save();c.translate(x,y);c.rotate(a);c.globalAlpha=min(1,f.life*3);
      let size=min(W,H)*.24;
      let edge=min(x/max(.01,abs(sin(a))),y/max(.01,abs(cos(a))));
      let glow=c.createRadialGradient(0,-edge,0,0,-edge,size*.83);glow.addColorStop(0,'#ff4c38e6');glow.addColorStop(1,'#ff1d1700');
      c.fillStyle=glow;c.fillRect(-size,-edge-size,size*2,size*2);
      line(c,-21,-edge+6,21,-edge+6,'#ff4537',5);
      circle(c,0,0,size,null,'#ff3b21',5,-1.81,-1.33);
      c.beginPath();c.moveTo(-9,-size-8);c.lineTo(9,-size-8);c.lineTo(0,-size-23);c.fillStyle='#ff4b31';c.fill();
      let grad=c.createRadialGradient(0,-size*1.98,0,0,-size*1.98,size*1.35);grad.addColorStop(0,'#ff2410ba');grad.addColorStop(1,'#f9240b00');
      c.fillStyle=grad;c.fillRect(-W,-H,W*2,H*2);c.restore()
    }else if(f.kind==='number'){
      const a=v.project(f.at);if(!a)continue;
      let X=a.x+f.off,Y=a.y-18-(.61-f.life)*85;c.save();c.globalAlpha=min(1,f.life*5);
      c.font=(f.head?35:24)+'px Anton';c.strokeStyle='#150f16';c.lineWidth=3;c.strokeText(f.value,X,Y);
      c.fillStyle=f.head?'#ff4635':'#ffe13d';c.fillText(f.value,X,Y);c.restore()
    }else if(f.kind==='spark'){
      const a=v.project(f.at);if(!a)continue;
      c.save();c.globalAlpha=min(1,f.life*6);
      for(let j=0;j<6;j++){
       let u=sin(j*2.41),v=cos(j*2.41),s=(.235-f.life)*(28+j*13);
       line(c,a.x+u*s,a.y+v*s,a.x+u*(s+4),a.y+v*(s+4),j%2?'#ffdb60':'white',1.75)
      }c.restore()
    }else if(f.kind==='tracer'&&f.life>.058){
      let a=v.project(f.a);if(!a)continue;
      let rad=clamp(100/a.d,4,32);let grd=c.createRadialGradient(a.x,a.y,0,a.x,a.y,rad);grd.addColorStop(0,'#fffcc4');grd.addColorStop(.32,'#ffbf37de');grd.addColorStop(1,'#ff541000');circle(c,a.x,a.y,rad,grd)
    }
  }
  if(p.action){
    const Y=y+min(69,H*.145);circle(c,x,Y,20,'#061726ca','#0008',4);
    circle(c,x,Y,20,null,p.action.type==='heal'?'#7aff9c':'#ffcf39',3,-PI/2,-PI/2+TAU*(1-p.action.left/p.action.total));
    c.font='16px Tall';c.fillStyle='white';c.fillText(p.action.left.toFixed(1),x,Y);
    c.font='15px Tall';c.strokeStyle='#141e29';c.lineWidth=3;
    const s=p.action.type==='revive'?'REVIVING':p.action.type==='heal'?'HEALING':'RELOADING';c.strokeText(s,x,Y+33);c.fillText(s,x,Y+33)
  }
 }
}

