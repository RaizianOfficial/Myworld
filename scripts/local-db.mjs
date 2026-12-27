import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function database(){
 const db=new DatabaseSync(':memory:');
 const base=new URL('../drizzle/',import.meta.url);
 for(const file of readdirSync(base).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(file,base),'utf8'));
 return {prepare(sql){
  return {bind(...args){
   const q=db.prepare(sql);
   return {first:()=>q.get(...args)||null,run:()=>({meta:q.run(...args)})}
  }}
 }}
}
