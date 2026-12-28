// The evidence film of the camera converter. Every picture is calculated for its exact time.
//   node tools/convert-film.mjs <out folder> <folder with the recordings day, fine, night, proof> [--only=id,id] [--after=id] [--w=2560 --h=1440 --fps=60] [--still=.2/.8] [--data=film.json]
// Cut and music: gym/tools/film-gym.py <out folder> <film.mp4>
import {lab} from './convert-lab.mjs'
import {mkdirSync,writeFileSync,appendFileSync,readFileSync,existsSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const [out,work]=process.argv.slice(2),arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,W=+arg('w',2560),H=+arg('h',1440),fps=+arg('fps',60),only=arg('only',''),still=arg('still','');mkdirSync(out,{recursive:true})
const data=arg('data','')?JSON.parse(readFileSync(arg('data',''),'utf8')):{},{shots:all}=await import('./convert-film-shots.mjs'),shots=all(data),list=shots.filter(s=>!only||only.split(',').includes(s.id)),plain=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='function'?String(v):v]))
const l=await lab({files:{data:work,tools:path.dirname(fileURLToPath(import.meta.url))}}),p=l.page
try{
 await p.addScriptTag({type:'module',url:'/tools/convert-film-page.js'});await p.waitForFunction(()=>globalThis.film,null,{timeout:60000});await p.evaluate(({W,H,fps,d})=>film.init(W,H,fps,d),{W,H,fps,d:data})
 const before=shots.find(s=>s.id===arg('after',''));if(before)await p.evaluate(s=>film.hold(s),plain(before))
 for(const s of list){const t0=Date.now(),n=Math.round(s.secs*fps);await p.evaluate(s=>film.start(s),plain(s))
  if(still!==''){for(const t of still.split('/'))writeFileSync(path.join(out,s.id+'-'+t+'.jpg'),Buffer.from(await p.evaluate(t=>film.still(t),+t*s.secs),'base64'));console.log(s.id,'stills',((Date.now()-t0)/1000).toFixed(0)+' s');continue}
  const file=path.join(out,s.id+'.h264');writeFileSync(file,'');for(let k=0;k<n;k+=30)appendFileSync(file,Buffer.from(await p.evaluate(({k,m})=>film.frames(k,m),{k,m:Math.min(30,n-k)}),'base64'));console.log(s.id,n,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')}
 if(still==='')writeFileSync(path.join(out,'order.json'),JSON.stringify(shots.filter(s=>existsSync(path.join(out,s.id+'.h264'))).map(s=>({id:s.id,seconds:s.secs,level:s.sound?.[0]??.6,build:!!s.build}))))
}finally{await l.close()}
