// The films about the operation center. Every picture is calculated for its exact time in the running simulation.
//   node tools/ops-film.mjs <out folder> <data.json> [--film=fleet|learn] [--only=id,id] [--w=1920 --h=1080 --fps=30] [--still=.3/.8] [--quality=Ultra] [--plain=1: no text, for the report]
//   First, after every change of the simulation: --list=town:16,night:4,learned:4 writes the moments of the runs into data.json
// Cut and music: FILM_FPS=30 FILM_SONG=120 (fleet) or 121 (learn) gym/tools/film-gym.py <out folder> <film.mp4>
import {createServer} from 'node:http'
import {createReadStream,existsSync,statSync,mkdirSync,readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const [out,dataFile]=process.argv.slice(2),arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,W=+arg('w',1920),H=+arg('h',1080),fps=+arg('fps',30),only=arg('only',''),still=arg('still',''),film=arg('film','fleet'),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const need=createRequire(process.env.TANITSIM_MODULES??path.join(root,'package.json')),{chromium}=need('playwright-core')
mkdirSync(out,{recursive:true})
const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.wasm':'application/wasm'}
// a plain grey instead of the one road texture whose rights are not confirmed (docs/repository.md)
const grey=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFklEQVR4nGP0ORI0nwEPYMInOXwUAAAVKAIRu+mJ/gAAAABJRU5ErkJggg==','base64')
const server=createServer((q,r)=>{const u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/streetRough.png')){r.writeHead(200,{'content-type':'image/png'});r.end(grey);return}
 const f=path.join(root,u);if(!f.startsWith(root)||/(^|[\\/])(\.|Keys)/.test(path.relative(root,f))||!existsSync(f)||!statSync(f).isFile()){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':type[path.extname(f)]??'application/octet-stream','cache-control':'no-store'});createReadStream(f).pipe(r)})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:W,height:H}});p.setDefaultTimeout(0)
p.on('pageerror',e=>console.log('page error',String(e.stack??e).slice(0,600)));p.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))console.log('console',m.text().slice(0,300))})
try{
 await p.goto(`http://127.0.0.1:${server.address().port}/tools/ops-film.html`);await p.waitForFunction(()=>globalThis.film,null,{timeout:120000})
 const shots=await p.evaluate(a=>film.init(...a),[W,H,fps,JSON.parse(readFileSync(dataFile,'utf8')),film,arg('quality','Ultra')])
 if(arg('plain',''))await p.evaluate(()=>{globalThis.plain=true})
 if(arg('list','')){const D=JSON.parse(readFileSync(dataFile,'utf8'));D.scout={};D.track={};for(const q of arg('list').split(',')){const [key,min]=q.split(':');const L=await p.evaluate(a=>film.list(...a),[key,+min]);D.scout[key]=L.rows;D.track[key]=L.track;console.log(key,D.scout[key].length,'moments')}writeFileSync(dataFile,JSON.stringify(D))}
 else for(const s of shots.filter(s=>!only||only.split(',').includes(s.id))){
  const t0=Date.now(),n=Math.round(s.secs*fps);await p.evaluate(id=>film.start(id),s.id)
  if(still){for(const t of still.split('/'))writeFileSync(path.join(out,s.id+'-'+t+'.jpg'),Buffer.from(await p.evaluate(t=>film.still(t),+t*s.secs),'base64'));console.log(s.id,'stills',((Date.now()-t0)/1000).toFixed(0)+' s');continue}
  const file=path.join(out,s.id+'.h264');writeFileSync(file,'');for(let k=0;k<n;k+=15)appendFileSync(file,Buffer.from(await p.evaluate(m=>film.frames(m),Math.min(15,n-k)),'base64'));console.log(s.id,n,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')
 }
 if(!still&&!arg('list',''))writeFileSync(path.join(out,'order.json'),JSON.stringify(shots.filter(s=>existsSync(path.join(out,s.id+'.h264'))).map(s=>({id:s.id,seconds:s.secs,level:s.level,build:s.build}))))
}finally{await b.close();server.close()}
