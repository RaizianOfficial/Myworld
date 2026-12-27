// The game only needs Database. No Analytics or user account data.
import {initializeApp,deleteApp} from '@firebase/app';
import {getDatabase,ref,onValue,set,onDisconnect,remove,goOffline,forceWebSockets} from '@firebase/database';
const firebaseConfig={
 projectId:'raja-mantri-chor-sipahi-8cdff',
 appId:'1:632064851361:web:5162ea06036f1d26b9dfe0',
 databaseURL:'https://raja-mantri-chor-sipahi-8cdff-default-rtdb.firebaseio.com'
};
export function openRealtime(channel,id,count,receive,failed){
 forceWebSockets();
 const app=initializeApp(firebaseConfig,'lastDrop-'+crypto.randomUUID()),db=getDatabase(app);
 const node=i=>ref(db,'lastDrop/v3/'+channel+'/'+i),out=node(id),unsubs=[];
 let closed=false,writing=false,latest=null,active=false;
 const fail=()=>{if(!closed){failed();close()}};
 const watchdog=setTimeout(fail,4800);
 function close(){
  if(closed)return;closed=true;clearTimeout(watchdog);
  for(const stop of unsubs)stop();
  const done=()=>{goOffline(db);deleteApp(app).catch(()=>{})};
  if(active)Promise.race([remove(out),new Promise(resolve=>setTimeout(resolve,750))]).then(done,done);
  else done()
 }
 async function flush(){
  if(closed||!active||writing||!latest)return;
  const value=latest;latest=null;writing=true;
  try{await set(out,value);clearTimeout(watchdog)}catch{fail()}
  writing=false;if(latest)flush()
 }
 for(let k=0;k<count;k++)if(id===0?k!==0:k===0){
   unsubs.push(onValue(node(k),s=>{
    const value=s.val();
    if(!closed&&typeof value==='string'&&value.length<100000)receive(k,value)
   },fail))
 }
 onDisconnect(out).remove().then(()=>{active=true;flush()},fail);
 return {send(value){latest=value;flush()},close}
}
