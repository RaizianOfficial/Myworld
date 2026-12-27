import {max,min,sin,dist,atan2,hypot,shore,houses} from './island.js';
export class AudioFX{
 constructor(){this.muted=false}
 init(){
  try{
   if(!this.ctx){
    let Audio=window.AudioContext||window.webkitAudioContext;
    const c=this.ctx=new Audio(),buf=this.noise=c.createBuffer(1,c.sampleRate*.8,c.sampleRate),data=buf.getChannelData(0);
    for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1;
    const out=this.out=c.createGain(),compress=c.createDynamicsCompressor();out.connect(compress);compress.connect(c.destination);out.gain.value=this.muted?0:.55
   }
   if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
  }catch{}
 }
 toggle(){this.init();this.muted=!this.muted;if(this.out)this.out.gain.value=this.muted?0:.55;if(!this.muted)this.play({type:'pickup'})}
 ambience(p){
  if(!this.ctx||!this.out)return;
  const c=this.ctx,t=c.currentTime;
  if(!p){
   if(this.wind)this.wind.gain.setTargetAtTime(0,t,.056);
   this.nextAir=0;return
  }
  if(t<this.nextAir)return;
  this.nextAir=t+.16;
  if(!this.wind){
   const src=c.createBufferSource(),band=this.low=c.createBiquadFilter();
   src.buffer=this.noise;src.loop=true;band.type='lowpass';
   this.wind=c.createGain();this.wind.gain.value=0;
   src.connect(band);band.connect(this.wind);this.wind.connect(this.out);src.start()
  }
  const coast=max(0,1-(shore(p.x,p.z)-hypot(p.x,p.z))/24);
  const inside=houses.some(h=>Math.abs(p.x-h.x)<h.w/2&&Math.abs(p.z-h.z)<h.d/2&&p.y<h.roof);
  const air=p.stage!=='live',swell=.58+.36*sin(t*1.6)+.06*sin(t*3);
  this.wind.gain.setTargetAtTime(inside?.018:air?.36:.051+.22*coast*swell+.003*p.speed,t,.18);
  this.low.frequency.setTargetAtTime(inside?218:air?660:335+coast*swell*1500+120*sin(t*.63),t,.23);
  if(!inside&&!air&&t>(this.gull||0)){
   this.gull=t+6+Math.random()*10;
   this.play({type:'gull'})
  }
 }
 play(e,p){
  if(!this.ctx||this.muted||!this.out)return;
  const c=this.ctx,t=c.currentTime;let vol=1,pan=0;
  const at=e.p||e.at;
  if(at&&p&&at!==p&&!['hit','kill'].includes(e.type)){
    const d=dist(p,at);if(d>79)return;
    vol=min(.74,5/(d+3));pan=.89*sin(atan2(at.x-p.x,at.z-p.z)-p.yaw)
  }
  const tone=(freq,to,amp,dur,mode='sine',delay=0)=>{
    const o=c.createOscillator();o.type=mode;o.frequency.setValueAtTime(freq,t+delay);o.frequency.exponentialRampToValueAtTime(to,t+delay+dur);connect(o,o,amp,dur,delay)
  };
  const hiss=(freq,amp,dur,delay=0)=>{
    const o=c.createBufferSource();o.buffer=this.noise;const filt=c.createBiquadFilter();filt.type='lowpass';filt.frequency.value=freq;o.connect(filt);connect(o,filt,amp,dur,delay)
  };
  const connect=(o,input,amp,dur,delay)=>{
   const g=c.createGain(),s=t+delay;
   g.gain.setValueAtTime(amp*vol,s);g.gain.exponentialRampToValueAtTime(.0001,s+dur);input.connect(g);
   if(pan&&c.createStereoPanner){let loc=c.createStereoPanner();loc.pan.value=pan;g.connect(loc);loc.connect(this.out)}else g.connect(this.out);
   o.start(s);o.stop(s+dur+.005)
  };
  switch(e.type){
   case 'shot':if(e.first){
     const k=e.s;
     hiss([5200,7200,2950,6350][k],[1.07,.72,1.5,1.35][k],[.21,.118,.42,.34][k]);
     tone([205,298,127,176][k],[46,88,32,37][k],[.65,.37,.97,.86][k],[.152,.089,.32,.38][k],'triangle');
     if(k===2)hiss(1100,.7,.31,.065);
     if(k===3){tone(970,56,.23,.32,'sawtooth');hiss(4400,.5,.14,.5);hiss(3700,.4,.11,.67)}
    }break;
   case 'reload':hiss(4100,.44,.14);tone(450,92,.24,.1,'square',.12);hiss(5600,.47,.129,.7);break;
   case 'gull':tone(1560,1100,.027,.47);tone(1230,780,.017,.32,'sine',.32);break;
   case 'step':{
    const [hz,bass,time]=({wood:[660,146,.093],stone:[2340,105,.078],surf:[4100,54,.28],grass:[1790,71,.165],gravel:[3150,85,.136],sand:[690,63,.19]})[e.surface]||[920,86,.144];
    if(e.p?.crouch)vol*=.54;
    hiss(hz*(.9+Math.random()*.2),.246,time);tone(bass,33,.116,.083);
    if(e.surface==='gravel'||e.surface==='surf')hiss(2600,.09,.126,.049);
    break
   }
   case 'hit':tone(e.head?1470:790,e.head?2280:433,.44,.096,'triangle');if(e.head)tone(2315,2240,.29,.31,'sine',.052);break;
   case 'hurt':hiss(1100,.64,.23);tone(120,39,.3,.17);break;
   case 'wall':tone(84,1206,.49,.48,'triangle');hiss(1600,.42,.48);break;
   case 'break':hiss(4600,.68,.37);tone(513,82,.34,.39,'triangle');break;
   case 'heal':tone(380,741,.22,.32);hiss(1310,.22,.37);break;
   case 'healed':case 'end':(e.type==='healed'?[620,860,1210]:e.win?[440,554,659,880,1108]:[246,195,164,123]).forEach((f,j)=>tone(f,f,.35,.64,'triangle',.127*j));break;
   case 'warning':tone(440,291,.23,.285,'triangle');break;
   case 'deploy':hiss(620,.54,.66);hiss(1420,.44,.37,.115);break;
   case 'land':hiss(1510,.48,.26);tone(100,31,.43,.276);break;
   case 'pickup':tone(690,1230,.212,.163);break;
   case 'switch':hiss(4950,.31,.107);tone(420,210,.17,.12,'triangle');break;
   case 'kill':if(e.mine){tone(570,910,.39,.14);tone(1270,1200,.24,.25,'sine',.1)}break
  }
 }
}

