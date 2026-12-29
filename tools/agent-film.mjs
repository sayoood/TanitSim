// The evidence film of the agent server. Every picture is calculated for its exact time.
//   node tools/agent-film.mjs <out folder> <data folder with film.json, runs and pictures> [--only=id,id] [--w=1920 --h=1080 --fps=30] [--still=.3/.8]
// Cut and music: FILM_FPS=30 FILM_SONG=114 gym/tools/film-gym.py <out folder> <film.mp4> (without FILM_FPS the program takes 60)
import {lab} from './convert-lab.mjs'
import {appendFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const [out,work]=process.argv.slice(2),arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,W=+arg('w',1920),H=+arg('h',1080),fps=+arg('fps',30),only=arg('only',''),still=arg('still','')
mkdirSync(out,{recursive:true});const l=await lab({files:{data:work,tools:path.dirname(fileURLToPath(import.meta.url))},page:'/agent.html?film',width:W,height:H,profile:path.join(tmpdir(),'tanitsim-agent-film')}),p=l.page
// a plain grey instead of the one road texture whose rights are not confirmed (docs/repository.md)
await p.route('**/streetRough.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFklEQVR4nGP0ORI0nwEPYMInOXwUAAAVKAIRu+mJ/gAAAABJRU5ErkJggg==','base64')}))
try{
 await p.addScriptTag({type:'module',url:'/tools/agent-film-page.js'});await p.waitForFunction(()=>globalThis.film,null,{timeout:90000})
 const shots=await p.evaluate(({W,H,fps,d})=>film.init(W,H,fps,d),{W,H,fps,d:JSON.parse(readFileSync(path.join(work,'film.json'),'utf8'))})
 for(const s of shots.filter(s=>!only||only.split(',').includes(s.id))){
  const t0=Date.now(),n=Math.round(s.secs*fps);await p.evaluate(id=>film.start(id),s.id)
  if(still){for(const t of still.split('/'))writeFileSync(path.join(out,s.id+'-'+t+'.jpg'),Buffer.from(await p.evaluate(t=>film.still(t),+t*s.secs),'base64'));console.log(s.id,'stills',((Date.now()-t0)/1000).toFixed(0)+' s');continue}
  const file=path.join(out,s.id+'.h264');writeFileSync(file,'');for(let k=0;k<n;k+=15)appendFileSync(file,Buffer.from(await p.evaluate(m=>film.frames(m),Math.min(15,n-k)),'base64'));console.log(s.id,n,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')
 }
 if(!still)writeFileSync(path.join(out,'order.json'),JSON.stringify(shots.filter(s=>existsSync(path.join(out,s.id+'.h264'))).map(s=>({id:s.id,seconds:s.secs,level:s.level,build:s.build}))))
}finally{await l.close()}
