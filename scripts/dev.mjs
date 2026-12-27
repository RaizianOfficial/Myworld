import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {database} from './local-db.mjs';
execFileSync('bash',['scripts/build.sh']);
const worker=(await import('../dist/server/index.js')).default;
const env={DB:database()};
const argv=process.argv.slice(2),param=k=>argv.includes(k)?argv[argv.indexOf(k)+1]:argv.find(s=>s.startsWith(k+'='))?.split('=')[1];
const port=Number(param('--port')||process.env.PORT||5173);
const host=param('--host')||'127.0.0.1';
createServer(async(req,res)=>{
 try{
  const parts=[];for await(const part of req)parts.push(part);
  const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:parts.length?Buffer.concat(parts):undefined}),env);
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(port,host,()=>console.log('Preview running at http://'+host+':'+port));
