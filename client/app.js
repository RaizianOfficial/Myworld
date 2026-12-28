import {Room} from './network.js';
import {TouchControls,readSensitivity,saveSensitivity,defaultSensitivity,rotate} from './controls.js';
import {clamp,hypot,min,max,PI,rng} from './island.js';
import {Match,guns} from './sim.js';
import {View} from './renderer.js';
import {makeIsland,actors} from './scene.js';
import {AudioFX} from './audio.js';
import {HUD,clock} from './hud.js';
let makeLighting;
if(typeof WebGL2RenderingContext!=='undefined'){
 try{makeLighting=(await import('./lighting.js')).createLighting}
 catch(error){console.warn('Using the built-in renderer.',error)}
}
const $=s=>document.getElementById(s),on=(s,fn)=>$(s).addEventListener('click',fn);
const world=$('world'),home=$('home'),modal=$('modal'),game=$('game'),audio=new AudioFX();
let advanceTimer=0,lastPaint=0,party=null,joining=false,memberSignature='',state='home',g=null,v=null,hud=null,mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&innerWidth<900&&!matchMedia('(pointer:fine)').matches;
let held=new Set(),press={},fire=false,ads=false,tuning=readSensitivity();
let last=0,acc=0,activeFrame=0,locked=false,lastMouse=null,menuFrom='home',noteTimer,screenFrames=0,perf=0;
document.body.classList.toggle('mobile',mobile);
function wear(){
 let c=document.createElement('canvas');c.width=620;c.height=642;let m=c.getContext('2d'),random=rng(912);
 m.fillRect(0,0,620,642);m.globalCompositeOperation='destination-out';
 for(let i=0;i<6400;i++){
   let x=random()*620,y=random()*642,s=random()**7*3;
   m.globalAlpha=.36+random()*.6;m.fillRect(x,y,.48+s*(1+random()*1.7),.64+random()*s);
   if(i%115===0){m.save();m.translate(x,y);m.rotate(-.48);m.fillRect(0,0,random()*49,.64+random()*1.2);m.restore()}
 }
 document.documentElement.style.setProperty('--wear','url('+c.toDataURL()+')')
}
wear();
function note(msg){
 $('note').textContent=msg;$('note').hidden=false;clearTimeout(noteTimer);noteTimer=setTimeout(()=>$('note').hidden=true,2900)
}
function menu(s){
 state=s;const playing=state==='play';
 if(!playing)audio.ambience(null);
 home.hidden=!!g;game.hidden=!g;
 document.body.classList.toggle('exploring',!!g?.roam);
 document.body.classList.toggle('playing',!!g);document.body.classList.toggle('squad',!!g?.squad);
 $('guide').hidden=!!g;$('pauseButton').hidden=!playing;
 modal.hidden=playing||state==='home';
 for(let k of ['pause','controls','results','settings','lobby'])$(k).hidden=state!==k;
 $('tools').hidden=modal.hidden===false;
 $('tune').hidden=!!g;
 document.activeElement?.blur()
}
let quality='auto';
try{quality=localStorage.getItem('lastdrop.quality')||'auto'}catch{}
const qualityButtons=[...document.querySelectorAll('[data-level]')];
function setQuality(level,persist=false){
 quality=['auto','low','high'].includes(level)?level:'auto';
 for(const b of qualityButtons)b.setAttribute('aria-pressed',String(b.dataset.level===quality));
 if(v){
   v.quality=quality;v.low=quality==='low'||(!v.gl&&quality==='auto');
   if(v.low&&!v.gl)v.lite??=makeIsland(true);
   v.scale=v.low?.66:1;
   v.resize();screenFrames=perf=0;
   if(g&&state!=='play')paint()
 }
 if(persist)try{localStorage.setItem('lastdrop.quality',quality)}catch{}
}
for(const b of qualityButtons)b.addEventListener('click',()=>setQuality(b.dataset.level,true));
setQuality(quality);
function init(){
 if(!v){v=new View(world,makeIsland(),makeLighting);hud=new HUD(v,audio);setQuality(quality)}
}
function clear(){
 fire=ads=false;touch.reset();press={};held.clear();lastMouse=null;
 if(g){g.me.jumpBuffer=0;g.me.ads=false}
}
function release(){
 cancelAnimationFrame(activeFrame);clearInterval(advanceTimer);clear();locked=false;
 if(document.pointerLockElement)document.exitPointerLock()
}
function fallback(){
 if(state==='play'&&!mobile&&!document.pointerLockElement)note('Move the mouse or use arrow keys to look. Press P to pause.')
}
function capture(){
 if(mobile)return;
 try{
   if(!world.requestPointerLock)return fallback();
   const req=world.requestPointerLock();if(req?.catch)req.catch(fallback)
 }catch{fallback()}
}
document.addEventListener('pointerlockchange',()=>{
 const has=document.pointerLockElement===world;
 if(has&&state!=='play'){document.exitPointerLock();return}
 if(locked&&!has&&state==='play')pause();
 locked=has;lastMouse=null
});
document.addEventListener('pointerlockerror',fallback);
function play(){
 cancelAnimationFrame(activeFrame);clear();audio.init();menu('play');if(!party||navigator.userActivation?.isActive)capture();acc=0;last=lastPaint=performance.now();perf=screenFrames=0;
 clearInterval(advanceTimer);
 if(party)advanceTimer=setInterval(()=>{if(party&&g&&!g.end)advance(performance.now())},33);
 activeFrame=requestAnimationFrame(loop)
}
function start(){
 init();g=new Match();hud.reset();play()
}
function pause(){
 if(state!=='play')return;
 $('pauseTitle').textContent=party?'SQUAD MENU':'PAUSED';
 $('onlinePause').hidden=!party;
 if(party)$('onlinePause').textContent=(party.realtime?'Firebase live':'Room relay')+'  /  '+(party.id?'Match continues while this menu is open.':'Keep this tab open. Your squad is still playing.');
 $('leave').textContent=party?(party.id?'Leave match':'End room for everyone'):'Back to title';
 menu('pause');
 if(!party)release();
 else{clear();locked=false;if(document.pointerLockElement)document.exitPointerLock()}
}
function back(){
 if(party){party.close();return}
 release();g=null;menu('home')
}
function result(){
 const r=g.end;menu('results');release();
 $('outcome').textContent=r.placement===1?'VICTORY':'ELIMINATED';$('outcome').classList.toggle('win',r.placement===1);
 $('by').textContent=r.placement===1?'LAST SURVIVOR':'Eliminated by '+r.by;
 $('rank').textContent='#'+r.placement+' / 20';$('totalKills').textContent=r.kills;$('totalDamage').textContent=r.damage;
 $('duration').textContent=clock(r.time);
 $('teamStats').hidden=!party;
 $('back').textContent=party&&!party.id?'Close room for everyone':'Back to title';
 $('replay').hidden=!!party?.id;
 $('replay').disabled=false;
 $('replay').lastChild.textContent=party?'BACK TO ROOM':'PLAY AGAIN';
 if(party){
  $('by').textContent=r.placement===1?'SQUAD VICTORY':'SQUAD ELIMINATED';
  $('teamStats').textContent=g.team.reduce((a,p)=>a+p.kills,0)+' squad kills  /  '+r.revives+' revives by you.'+(party.id?' Waiting for host to return to room.':'')
 }
}
function controls(){menuFrom=state;menu('controls')}
function closeControls(){menu(menuFrom)}
function setRanges(){
 for(const k of Object.keys(tuning)){
   const el=$('sens-'+k);
   el.value=String(tuning[k]);$('pct-'+k).textContent=tuning[k]+'%';
   el.style.setProperty('--fill',((tuning[k]-25)/175*100)+'%')
 }
}
function settings(){
 menuFrom=state;setRanges();menu('settings')
}
function updateTuning(){
 setRanges();
 $('savedHint').textContent=saveSensitivity(tuning)?'Saved on this device':'Applied for this session'
}
for(const k of Object.keys(tuning)){
 const el=$('sens-'+k);
 el.addEventListener('input',()=>{tuning[k]=Number(el.value);updateTuning()})
}
on('tune',settings);on('tunePaused',settings);on('closeSettings',closeControls);
on('resetSettings',()=>{tuning={...defaultSensitivity};setQuality('auto',true);updateTuning()});
on('applySettings',closeControls);
function sound(){
 audio.toggle();$('mute').querySelector('use').setAttribute('href',audio.muted?'#silent':'#vol');
 $('mute').setAttribute('aria-label',audio.muted?'Unmute audio':'Mute audio');$('mute').title=(audio.muted?'Unmute':'Mute')+' audio (M)';$('mute').setAttribute('aria-pressed',audio.muted)
}
function fullscreen(){
 try{
  let p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  p?.catch(()=>note('Fullscreen is blocked in this view. Open the game in its own tab.'))
 }catch{note('Fullscreen is unavailable in this browser.')}
}
if(!document.fullscreenEnabled)$('full').hidden=true;
document.addEventListener('fullscreenchange',()=>{
 const fs=!!document.fullscreenElement;
 $('full').querySelector('use').setAttribute('href',fs?'#shrink':'#expand');
 $('full').setAttribute('aria-label',fs?'Exit fullscreen':'Enter fullscreen');$('full').title=fs?'Exit fullscreen':'Enter fullscreen'
});
on('guide',controls);on('gotIt',closeControls);on('closeGuide',closeControls);on('seeControls',controls);
on('explore',()=>{init();g=new Match().explore();hud.reset();play()});
on('start',start);on('replay',async()=>{
 if(!party){start();return}
 $('replay').disabled=true;
 try{await party.change('reset')}catch(e){note(e.message)}
 finally{$('replay').disabled=false}
});on('leave',back);on('back',back);on('resume',play);
function queue(k,v=true){if(state==='play')press[k]=v}
const recentContact=new Map();
function act(role){
 if(role==='sound'){sound();return}
 if(role==='fullscreen'){fullscreen();return}
 if(state!=='play')return;
 if(role==='pause')pause();
 else if(role==='aim')ads=!ads;
 else if(role.startsWith('slot'))queue('slot',Number(role.at(-1)));
 else queue(role==='altFire'?'fire':role)
}
const touch=new TouchControls({
 stick:$('joystick'),world,active:()=>state==='play',stage:()=>g.me.stage,
 act(role){recentContact.set(role,performance.now());act(role)},
 enable(){if(!mobile){mobile=true;document.body.classList.add('mobile')}},
 look:(dx,dy)=>look(dx,dy,true)
});
const actions={eject:'jump',heal:'med',deploy:'wall',weapon:'reload',use:'use',reloadButton:'reload',leap:'jump',duck:'crouch',
 aimButton:'aim',shoot:'fire',leftFire:'altFire',pauseButton:'pause',mute:'sound',full:'fullscreen'};
guns.forEach((w,i)=>{
 const b=document.createElement('button');b.id='slot'+i;b.setAttribute('aria-label','Equip '+w.name);
 b.innerHTML='<kbd>'+(i+1)+'</kbd><svg class="gun-shape"><use href="#gun'+i+'"/></svg><span>'+w.code+'</span>';
 actions[b.id]=b.id;$('slots').append(b)
});
$('joystick').dataset.game='move';
for(const [id,role] of Object.entries(actions)){
 const el=$(id);el.dataset.game=role;
 // Touch actions run on contact. Retain click activation for mouse and keyboard.
 el.addEventListener('click',e=>{
   if(performance.now()-(recentContact.get(role)??-Infinity)<640)return;
   if(state==='play'&&(e.pointerType==='touch'||e.pointerType==='pen'))return;
   act(role)
 })
}
touch.bind(window);
const mapKeys={Space:'jump',KeyC:'crouch',KeyQ:'wall',KeyG:'wall',KeyH:'med',KeyE:'use',KeyR:'reload'};
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(state==='lobby'){
   if(e.code==='Escape'&&!party)closeLobby();
   if(e.code==='Enter'&&!e.repeat&&e.target?.tagName==='INPUT')enter(e.target.id==='roomCode'||!!$('roomCode').value);
   return
 }
 const k=e.code;
 if(k==='Escape'||k==='KeyP'){
   if(!e.repeat){
     if(state==='play')pause();else if(state==='controls'||state==='settings')closeControls();else if(state==='pause'&&k==='KeyP')play()
   }return
 }
 if(k==='KeyM'&&!e.repeat){sound();return}
 if(state!=='play')return;
 if(k.startsWith('Arrow')||k==='Space'||k==='Tab')e.preventDefault();
 held.add(k);if(e.repeat)return;
 if(mapKeys[k])queue(mapKeys[k]);
 if(/^Digit[1-4]$/.test(k))queue('slot',Number(k.at(-1))-1)
});
window.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',()=>{if(state==='play')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
function look(dx,dy,touch=false){
 if(state!=='play')return;
 rotate(g.me,dx,dy,touch,tuning,guns[g.me.slot].zoom)
}
document.addEventListener('mousemove',e=>{
 if(state!=='play'||mobile)return;
 if(locked||lastMouse&&(e.target===world||e.buttons))look(e.movementX,e.movementY);
 lastMouse={x:e.clientX,y:e.clientY,over:e.target!==world}
});
world.addEventListener('mousedown',e=>{
 if(state!=='play'||mobile)return;
 if(party&&!locked)capture();
 if(e.button===0){fire=true;queue('fire',true)}if(e.button===2)ads=true;
 lastMouse={x:e.clientX,y:e.clientY,over:e.target!==world}
});
window.addEventListener('mouseup',e=>{
 if(mobile)return;
 if(e.button===0)fire=false;if(e.button===2)ads=false
});
document.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('wheel',e=>{
 if(state==='play'){e.preventDefault();queue('wheel',e.deltaY>0?1:-1)}
},{passive:false});
window.addEventListener('resize',()=>{if(v){v.resize();hud.resize();if(g&&state!=='play')paint()}});
function paint(){
 if(state==='play')audio.ambience(g.subject());
 v.setup(g.camera());actors(g,v,hud.fx);hud.display(g,mobile);hud.overlay(g)
}
// Advance the shared simulation even when a slow GPU delays the next animation frame.
function advance(now){
 let delta=min(!party ? .095 : party.id ? .16 : 1.25,max(0,(now-last)/1000));
 last=now;acc+=delta;
 const down=k=>held.has(k)?1:0;
 let pan=!locked&&!mobile&&lastMouse&&!lastMouse.over?(lastMouse.x<16?-1:lastMouse.x>innerWidth-16?1:0):0;
 look((down('ArrowRight')-down('ArrowLeft')+pan)*delta*689,(down('ArrowDown')-down('ArrowUp'))*delta*450);
 while(acc>=1/60&&!g.end){
   const i={...press,f:down('KeyW')-down('KeyS')+touch.f,s:down('KeyD')-down('KeyA')+touch.s,
    sprint:held.has('ShiftLeft')||held.has('ShiftRight')||touch.sprint,fire:fire||touch.firing||press.fire,ads};
   if(party)party.step(1/60,i,press);else g.step(1/60,i);press={};acc-=1/60
 }
 party?.collect();hud.handle(g,delta)
}
let timings=[],elapsed=0;
const meter=$('meter'),showMeter=$('showMeter');
try{showMeter.checked=localStorage.getItem('lastdrop.meter')==='on'}catch{}
function toggleMeter(){
 meter.hidden=!showMeter.checked;timings=[];elapsed=0;meter.textContent='Measuring…';
 try{localStorage.setItem('lastdrop.meter',showMeter.checked?'on':'off')}catch{}
}
showMeter.addEventListener('change',toggleMeter);toggleMeter();
function measure(delta){
 if(meter.hidden)return;
 timings.push(delta);elapsed+=delta;
 if(elapsed>=1){
   timings.sort((a,b)=>a-b);
   const p95=timings[Math.ceil(.95*timings.length)-1];
   meter.textContent=Math.round(timings.length/elapsed)+' FPS  ·  '+(p95*1000).toFixed(1)+' ms p95  ·  '+(v.pbr?'PBR':v.gl?'GL':'CPU');
   timings.length=0;elapsed=0
 }
}
function loop(){
 if(state!=='play'&&(!party||!g||g.end&&state==='results'))return;
 const now=performance.now(),delta=max(.001,(now-lastPaint)/1000);lastPaint=now;
 advance(now);paint();measure(delta);
 if(g.end){result();return}
 if(quality!=='auto'){activeFrame=requestAnimationFrame(loop);return}
 if(v.gl){
   perf+=delta;screenFrames++;
   if(screenFrames===45){
     // 16.67 ms is the target. Downshift quickly on slow frames and use
     // hysteresis to avoid changing resolution on a lone missed v-sync.
     const ms=1000*perf/screenFrames;
     const next=ms>18.7?max(.56,v.scale-(ms>25?.15:.075)):ms<16.98?min(1,v.scale+.025):v.scale;
     if(next!==v.scale){
       v.scale=next;v.low=next<.8;v.resize()
     }
     screenFrames=perf=0
   }
 }else{
  perf+=delta;screenFrames++;

  if(screenFrames===32){
    if(perf>.81&&v.scale>.47){v.scale=max(.47,v.scale-.1);v.resize()}
    else if(perf<.55&&v.scale<1.16){v.scale+=.09;v.resize()}
    perf=screenFrames=0
  }
 }
 activeFrame=requestAnimationFrame(loop)
}
function busy(flag){
 joining=flag;
 for(const id of ['createRoom','joinRoom','callSign','roomCode'])$(id).disabled=flag
}
function resetLobby(){
 $('entry').hidden=false;$('room').hidden=true;$('lobbyTitle').textContent='SQUAD UP';
 $('roomMsg').textContent='';$('closeLobby').hidden=false;busy(false);memberSignature=''
}
function openLobby(){
 resetLobby();
 if(!$('callSign').value)try{$('callSign').value=localStorage.getItem('lastdrop.name')||''}catch{}
 menu('lobby')
}
function closeLobby(){
 if(party){party.close();return}
 menu('home')
}
function roomView(r){
 if(!party)return;
 if(g){release();g=null;memberSignature=''}
 if(state!=='lobby')menu('lobby');
 const list=r.players.filter(Boolean),host=!r.seat;
 $('entry').hidden=true;$('room').hidden=false;$('closeLobby').hidden=true;
 $('showCode').textContent=r.code;$('lobbyTitle').textContent='SQUAD  /  '+list.length+' OF 4';
 const signature=JSON.stringify([r.players,r.seat]);
 if(memberSignature===signature)return;
 memberSignature=signature;$('roomMsg').textContent='';
 const members=$('members');members.replaceChildren();
 for(let i=0;i<4;i++){
   const item=list[i],div=document.createElement('div');
   div.innerHTML='<b></b><strong></strong><span></span>';
   div.children[0].textContent='0'+(i+1);
   if(!item)div.className='empty';
   div.children[1].textContent=item?.name||'Open slot';
   div.lastChild.textContent=!item?'':item.away?'RECONNECTING':item===r.players[r.seat]?(i?'YOU':'YOU · HOST'):i?'READY':'HOST';
   members.append(div)
 }
 $('launch').hidden=!host;
 $('launch').disabled=list.length<2||list.some(p=>p.away);
 $('leaveRoom').textContent=host?'Close room':'Leave room';
 $('sizeHint').textContent=host?(list.length<2?'Share your code with a friend to start.':'Your team vs '+(20-list.length)+' bots.')+' Keep this tab open during the match.':'Waiting for the host to start. Teammates are marked in teal.'
}
async function enter(join){
 if(joining||party)return;
 const name=$('callSign').value.trim(),code=$('roomCode').value.trim().toUpperCase();
 if(!name){$('roomMsg').textContent='Choose a call sign first.';$('callSign').focus();return}
 if(join&&code.length!==7){$('roomMsg').textContent='Enter the 7-character code from your host.';$('roomCode').focus();return}
 busy(true);$('roomMsg').textContent=join?'Joining room…':'Creating room…';
 audio.init();init();
 const session=new Room({
  lobby:roomView,
  playing(match,owner){if(party===owner){memberSignature='';g=match;hud.reset();play()}},
  status(text){
   $('netBadge').textContent=text;$('netBadge').hidden=!text;
   if(state==='lobby')$('roomMsg').textContent=text
  },
  closed(reason){
   if(party!==session)return;
   release();party=null;g=null;resetLobby();menu('home');
   if(reason)note(reason)
  }
 });
 party=session;
 try{
  await session.enter(name,join?code:undefined);
  try{localStorage.setItem('lastdrop.name',name)}catch{}
 }catch(e){
  if(party!==session)return;
  party=null;busy(false);$('roomMsg').textContent=e.message
 }
}
on('online',openLobby);on('closeLobby',closeLobby);on('leaveRoom',closeLobby);
on('createRoom',()=>enter(false));on('joinRoom',()=>enter(true));
$('roomCode').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')});
on('copyCode',async()=>{
 const code=party?.credentials?.code;if(!code)return;
 try{await navigator.clipboard.writeText(code);$('roomMsg').textContent='Room code copied.'}
 catch{
  const selection=window.getSelection(),range=document.createRange();range.selectNodeContents($('showCode'));
  selection.removeAllRanges();selection.addRange(range);
  $('roomMsg').textContent='Share this code with your friends — '+code
 }
});
on('launch',async()=>{
 if(!party||party.changing)return;
 $('launch').disabled=true;$('roomMsg').textContent='Preparing island…';audio.init();
 try{await party.change('start')}
 catch(e){$('roomMsg').textContent=e.message;$('launch').disabled=false}
});
window.addEventListener('pagehide',()=>party?.close());
menu('home');
if(window.requestIdleCallback)requestIdleCallback(init,{timeout:2000});else setTimeout(init,380)

