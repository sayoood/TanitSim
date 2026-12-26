// The evidence film of hall 5. Every picture is computed for its exact time: physics of all robots, traffic, camera, text.
//   node gym/tools/truck-film.mjs <out folder> [--only=shot,shot] [--w=2560 --h=1440 --fps=60] [--still=0.2/0.8] [--audition=12] [--pics=<folder with one folder per picture list>] [--data=<film.json>] [--snaps=<folder of name.bin>] [--shots=truck-pictures.mjs]
// The cut and the music: gym/tools/film-gym.py <out folder> <film.mp4>. From film-gym.mjs of the other halls; own server, because server.mjs does not know truck.html yet
import http from 'node:http'
import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {mkdirSync,writeFileSync,appendFileSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../..'),[,,out]=process.argv,arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const {chromium}=createRequire(path.join(root,'x.js'))('playwright-core');mkdirSync(out,{recursive:true})
const W=+arg('w',2560),H=+arg('h',1440),fps=+arg('fps',60),only=arg('only',''),still=arg('still',''),pics=arg('pics',''),snaps=arg('snaps',''),picks=path.join(out,'picks.json'),pick=existsSync(picks)?JSON.parse(readFileSync(picks,'utf8')):{}
const data=arg('data','')?JSON.parse(readFileSync(arg('data',''),'utf8')):{},{shots:all}=await import(pathToFileURL(path.join(here,arg('shots','truck-film-shots.mjs'))).href),shots=all(pick,data),list=shots.filter(s=>!only||only.split(',').includes(s.id))
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',woff2:'font/woff2',wasm:'application/wasm',json:'application/json'}
const server=http.createServer(async(q,s)=>{const p=decodeURIComponent(q.url.split('?')[0]);if(!/^\/(?:truck\.html|(?:src|public|vendor)\/[A-Za-z0-9_.\/-]+)$/.test(p)||p.includes('..')){s.writeHead(404).end();return}
 try{const d=await readFile(path.join(root,p));s.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[p.split('.').at(-1)]??'application/octet-stream','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}).end(d)}catch{s.writeHead(404).end()}}).listen(0,'127.0.0.1')
await new Promise(r=>server.once('listening',r));const plain=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='function'?String(v):v])),b64=f=>readFileSync(f).toString('base64')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},bypassCSP:true});page.setDefaultTimeout(0);page.on('console',m=>{if(m.type()==='error')console.log('page:',m.text().slice(0,500))});page.on('pageerror',e=>console.log('page error',e.message))
 await page.goto(`http://127.0.0.1:${server.address().port}/truck.html?robots=4&quality=low`,{timeout:180000});await page.waitForFunction(()=>globalThis.gym?.ready,null,{timeout:180000})
 await page.addScriptTag({type:'module',content:readFileSync(path.join(here,'truck-film-page.js'),'utf8')});await page.waitForFunction(()=>globalThis.film,null,{timeout:60000});await page.evaluate(({W,H,fps,d})=>film.init(W,H,fps,d),{W,H,fps,d:data})
 if(snaps)for(const f of readdirSync(snaps).filter(f=>f.endsWith('.bin')))await page.evaluate(({k,b})=>film.snap(k,b),{k:f.slice(0,-4),b:b64(path.join(snaps,f))})
 if(pics)for(const d of readdirSync(pics,{withFileTypes:true}).filter(d=>d.isDirectory()&&list.some(s=>JSON.stringify(plain(s)).includes('pics.'+d.name))))for(const f of readdirSync(path.join(pics,d.name)).sort())await page.evaluate(({n,b})=>film.picture(n,b),{n:d.name,b:b64(path.join(pics,d.name,f))})
 for(const s of list){
  // looks for a good example among many seeds: the watched robot has to do it right, look where the danger is, and go within the wanted time
  if(arg('audition','')){if(!s.want)continue;const w=s.want,i=w.robot??0;let best=null;for(let q=0;q<+arg('audition','');q++){const seed=1000+q*37+s.id.length*1000;await page.evaluate(s=>film.start(s),plain({...s,seeds:[[i,seed]]}));const o=await page.evaluate(i=>film.audition(i),i),sides=(w.sides??[]).reduce((a,j)=>a+Math.min(2,o.looks[j]),0),off=o.go===null?9:o.go<w.go[0]?w.go[0]-o.go:Math.max(0,o.go-w.go[1]),ok=w.wrong?!o.ok&&o.end!==null:o.ok,score=(ok?10:o.end?0:3)+(w.why&&w.why===o.why?8:0)+sides*1.2-off*1.5+(w.wait?Math.min(4,o.still)*1.2:0);console.log(s.id,seed,o.ok?'right':o.end?'wrong':'not finished','go',o.go?.toFixed(1),'end',o.end?.toFixed(1),o.ok||!o.end?'':['late','crash','cut','red','wheel lost','late','tipped over'][o.why],'looks',o.looks.join(' '),'score',score.toFixed(1));if(!best||score>best.score)best={seed,score}}
   pick[s.id]=best.seed;writeFileSync(picks,JSON.stringify(pick));console.log(s.id,'takes',best.seed);continue}
  const t0=Date.now(),n=Math.round(s.secs*fps);await page.evaluate(s=>film.start(s),plain(s))
  if(still!==''){for(const t of still.split('/')){const b=await page.evaluate(t=>film.still(t),+t*s.secs);writeFileSync(path.join(out,s.id+'-'+t+'.jpg'),Buffer.from(b,'base64'))}console.log(s.id,'stills',((Date.now()-t0)/1000).toFixed(0)+' s');continue}
  const file=path.join(out,s.id+'.h264');writeFileSync(file,'');for(let k=0;k<n;k+=30){const b=await page.evaluate(({k,m})=>film.frames(k,m),{k,m:Math.min(30,n-k)});appendFileSync(file,Buffer.from(b,'base64'))}console.log(s.id,n,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')
 }
 if(still==='')writeFileSync(path.join(out,'order.json'),JSON.stringify(shots.filter(s=>existsSync(path.join(out,s.id+'.h264'))).map(s=>({id:s.id,seconds:s.secs,level:s.sound?.[0]??.6,build:!!s.build}))))
}finally{await browser.close();server.close()}
