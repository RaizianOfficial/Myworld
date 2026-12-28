import {readFileSync,readdirSync,appendFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const files={};
for(const name of readdirSync(new URL('client/',root)).sort()){
 const ext=name.split('.').pop();
 const type={hdr:'image/vnd.radiance',html:'text/html',js:'text/javascript',css:'text/css',txt:'text/plain',woff2:'font/woff2',webp:'image/webp'}[ext];
 if(!type)throw Error('Unknown client asset '+name);
 const binary=['woff2','webp','hdr'].includes(ext);
 files[name]=[binary?type:type+'; charset=utf-8',readFileSync(new URL('client/'+name,root),binary?'base64':'utf8'),binary];
}
appendFileSync(new URL('dist/server/index.js',root),'\nconst FILES='+JSON.stringify(files)+';\n');
