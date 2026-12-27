// Each invite is an unlisted room. A private per-seat capability, never the invite,
// authorizes match traffic. A revision fences off stale lobby and rematch packets.
const noStore={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(body,status=200)=>Response.json(body,{status,headers:noStore});
const bad=(error,status=400)=>json({error},status);
const fresh=()=>crypto.randomUUID().replaceAll('-','');
const seat=()=>({token:fresh()});
function invite(){
 const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 return Array.from(crypto.getRandomValues(new Uint8Array(7)),v=>chars[v%32]).join('')
}
async function api(req,db){
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return bad('Use a JSON request.',405);
 if(req.headers.get('sec-fetch-site')==='cross-site')return bad('Open the game first.',403);
 if(+req.headers.get('content-length')>80000)return bad('Frame too large.',413);
 const text=await req.text();if(text.length>80000)return bad('Frame too large.',413);
 let b;try{b=JSON.parse(text)}catch{return bad('Invalid request.')}
 if(!b||typeof b.op!=='string')return bad('Invalid request.');
 const {op,token}=b,now=Date.now(),name=String(b.name||'').trim();
 let code=String(b.code||'').toUpperCase();
 const run=(sql,...a)=>db.prepare(sql).bind(...a).run();
 const first=(sql,...a)=>db.prepare(sql).bind(...a).first();
 if(op==='create'||op==='join'){
  if(!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.-]{0,13}$/u.test(name))return bad('Use 1–14 letters or numbers in your call sign.');
 }
 const member=(op==='create'||op==='join')?{name,...seat()}:null;
 const readFrame=(raw)=>raw?.startsWith('@')?raw.slice(11):raw;
 const send=(r,i,grant=false)=>{
   const list=JSON.parse(r.roster);
   return json({code:r.code,seat:i,token:grant?list[i].token:undefined,rev:r.rev,
     players:list.map((p,k)=>p?{name:p.name,away:now-r['t'+k]>10000}:null),
     game:r.game,seed:r.seed,channel:r.channel,key:r.shared,delay:Math.max(0,r.launch-now),
     frames:r.game&&op==='pulse'&&b.relay!==false?list.map((p,k)=>p&&(i===0?k!==0:k===0)?readFrame(r['m'+k]):null):undefined})
 };
 if(op==='create'){
  await run('DELETE FROM squads WHERE t0 < ?',now-90000);
  for(let a=0;a<4;a++){
   code=invite();
   const r=await first('INSERT OR IGNORE INTO squads (code,roster,t0) VALUES (?,?,?) RETURNING *',code,JSON.stringify([member]),now);
   if(r)return send(r,0,true)
  }
  return bad('Try creating a room again.',503)
 }
 if(!/^[A-Z2-9]{7}$/.test(code))return bad('Enter the 7-character room code.');
 // A match pulse usually needs a single round trip. Authenticate in the UPDATE,
 // fence delayed packets by game and seat, and only retain the newest sequence.
 if(op==='pulse'&&typeof b.game==='string'&&typeof token==='string'&&Number.isInteger(b.seat)&&b.seat>=0&&b.seat<4){
  const slot=b.seat,column='m'+slot,stamp='t'+slot;
  let fields=stamp+'=MAX('+stamp+',?)';
  const values=[now];
  if(typeof b.frame==='string'){
   if(b.frame.length>(slot===0?70000:4500)||!Number.isSafeInteger(b.seq)||b.seq<1||b.seq>9999999999)return bad('Invalid frame.',413);
   fields+=','+column+'=CASE WHEN substr('+column+',1,1)=\'@\' AND CAST(substr('+column+',2,10) AS INTEGER)>=? THEN '+column+' ELSE ? END';
   values.push(b.seq,'@'+String(b.seq).padStart(10,'0')+b.frame)
  }
  const row=await first("UPDATE squads SET "+fields+" WHERE code=? AND game=? AND t0>? AND json_extract(roster,'$["+slot+"].token')=? RETURNING *",
     ...values,code,b.game,now-45000,token);
  if(row)return send(row,slot)
 }
 for(let a=0;a<5;a++){
  const r=await first('SELECT * FROM squads WHERE code=?',code);
  if(!r||now-r.t0>45000)return bad('Room closed. Create or join another room.',410);
  const members=JSON.parse(r.roster);
  let i=members.findIndex(s=>s&&s.token===token);
  if(op!=='join'&&i<0)return bad('You left this room.',403);
  if(!r.game){
   for(let k=1;k<members.length;k++)if(k!==i&&now-r['t'+k]>25000)members[k]=null
  }
  if(op==='join'){
   if(r.game)return bad('Match in progress. Join after this round.',409);
   if(members.some(m=>m&&m.name.toLowerCase()===name.toLowerCase()))return bad('That call sign is taken. Choose another.',409);
   i=members.findIndex(p=>!p);if(i<0)i=members.length;
   if(i>3)return bad('Room full. All four slots are taken.',409);
   members[i]=member;
   const next=await first('UPDATE squads SET rev=rev+1,roster=?,t'+i+'=?,m'+i+'=NULL WHERE code=? AND rev=? AND game IS NULL RETURNING *',
     JSON.stringify(members),now,code,r.rev);
   if(next)return send(next,i,true);
   continue
  }
  if(op==='leave'){
   if(i===0){
     const gone=await first('DELETE FROM squads WHERE code=? AND rev=? RETURNING code',code,r.rev);
     if(gone)return json({left:true});continue
   }
   members[i]=null;
   const next=await first('UPDATE squads SET rev=rev+1,roster=?,t'+i+'=0,m'+i+'=NULL WHERE code=? AND rev=? RETURNING code',JSON.stringify(members),code,r.rev);
   if(next)return json({left:true});continue
  }
  if(op==='start'||op==='reset'){
   if(i!==0)return bad('Only the host can start a round.',403);
   if(op==='start'&&r.game||op==='reset'&&b.game!==r.game)return send(r,i);
   const start=op==='start';
   const packed=members.map((m,k)=>[m,r['t'+k]]).filter(([m,t])=>m&&now-t<20000);
   if(start&&packed.length<2)return bad('Invite a teammate to start.',409);
   if(start&&packed.some(([,t])=>now-t>10000))return bad('Waiting for a teammate to reconnect.',409);
   const next=await first('UPDATE squads SET rev=rev+1,roster=?,game=?,seed=?,channel=?,shared=?,launch=?,t0=?,t1=?,t2=?,t3=?,m0=NULL,m1=NULL,m2=NULL,m3=NULL WHERE code=? AND rev=? RETURNING *',
    JSON.stringify(packed.map(([m])=>m)),start?fresh():null,start?crypto.getRandomValues(new Uint32Array(1))[0]:null,
    start?fresh():null,start?fresh():null,start?now+2200:null,now,...[1,2,3].map(k=>packed[k]?.[1]||0),code,r.rev);
   if(next)return send(next,0);continue
  }
  if(op!=='pulse')return bad('Unknown action.');
  const update=!!r.game&&b.game===r.game&&typeof b.frame==='string';
  if(update&&b.frame.length>(i===0?70000:4500))return bad('Frame too large.',413);
  const prune=!r.game&&JSON.stringify(members)!==r.roster;
  const args=[now];let sql='UPDATE squads SET t'+i+'=?';
  if(update){sql+=',m'+i+'=?';args.push(b.frame)}
  if(prune){sql+=',roster=?,rev=rev+1';args.push(JSON.stringify(members))}
  const result=await run(sql+' WHERE code=? AND rev=?',...args,code,r.rev);
  if(!result.meta.changes)continue;
  r['t'+i]=now;if(prune){r.roster=JSON.stringify(members);r.rev++}
  return send(r,i)
 }
 return bad('Room busy. Please retry.',503)
}

export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path==='/api/squad'){
    if(!env.DB)return bad('Rooms are temporarily unavailable.',503);
    try{return await api(req,env.DB)}catch{return bad('Room service is reconnecting.',503)}
  }
  const key=path==='/'?'index.html':path.slice(1);
  if(!Object.hasOwn(FILES,key))return new Response('Not found',{status:404});
  const [type,data,bin]=FILES[key];
  return new Response(req.method==='HEAD'?null:bin?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data,
   {headers:{'content-type':type,'cache-control':bin?'public, max-age=86400':'no-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}})
 }
};
