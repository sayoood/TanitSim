// The evidence film of TanitRLGym. Every picture is computed for its exact time: physics of all robots, monitor films, camera, text.
//   node gym/tools/film-gym.mjs <out.h264 folder> [--only=shot,shot] [--w=2560 --h=1440 --fps=60] [--still=time] [--snaps=<folder with snapshots>] [--set=rig for halls 2 and 3, --set=charge for the integration hall, --set=look for hall 4] [--shots=<own list of shots>] [--pics=<folder with one folder per picture list>]
import {createRequire} from 'node:module'
import {serve} from '../../server.mjs'
import {mkdirSync,writeFileSync,appendFileSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const [,,out]=process.argv,arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const need=createRequire(path.join(process.env.TANI_MODULES??process.cwd(),'x.js')),{chromium}=need('playwright-core');mkdirSync(out,{recursive:true})
const W=+arg('w',2560),H=+arg('h',1440),fps=+arg('fps',60),only=arg('only',''),still=arg('still',''),snaps=arg('snaps',''),set=arg('set','gym')
// names of learning stages in the shots stand for iterations of the training run
// (first written picture after so many seconds of training; the label in the film is the measured time)
const log=arg('log','')?readFileSync(arg('log',''),'utf8').trim().split('\n').map(l=>JSON.parse(l)):[],have=snaps?readdirSync(snaps).filter(f=>/\.\d{5}$/.test(f)).map(f=>+f.slice(-5)).sort((a,b)=>a-b):[]
const secondsAt=it=>log.findLast(l=>l.it<=it)?.s??0,after=s=>have.find(it=>secondsAt(it)>=s)??have.at(-1),stages=!have.length?{}:set==='rig'?{BAD:after(30),S1:after(60),S2:after(240)}:set==='look'?{BAD:after(1),S1:after(60),S2:after(240)}:{BAD:after(20),S1:after(58),S2:after(178)},named=q=>stages[q]??q
const clock=s=>'After '+Math.floor(s/60)+' min '+String(Math.round(s%60)).padStart(2,'0')+' s',labels=have.length?['First tries',clock(secondsAt(stages.S1)),clock(secondsAt(stages.S2)),'Trained, '+clock(log.at(-1).s).slice(6)]:null
const {shots}=await import(arg('shots','')?pathToFileURL(arg('shots','')).href:`./film-${set}-shots.mjs`),list=shots.filter(s=>!only||only.split(',').includes(s.id))
const server=serve(0);await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port+(set==='look'?'/look.html?robots=8&quality=low':set==='charge'?'/rig.html?hall=3&robots=8&quality=low':set==='rig'?'/rig.html?hall=2&robots=8&quality=low':'/gym.html?robots=8&quality=low')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},bypassCSP:true});page.setDefaultTimeout(0);page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,500))});page.on('pageerror',e=>console.log('page error',e.message))
 await page.goto(url,{timeout:180000});await page.waitForFunction(()=>globalThis.gym?.ready,null,{timeout:180000})
 await page.addScriptTag({type:'module',content:readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),`film-${set==='charge'?'rig':set}-page.js`),'utf8')});await page.waitForFunction(()=>globalThis.film)
 if(snaps)for(const f of readdirSync(snaps).filter(f=>/\.\d{5}$/.test(f)).sort())await page.evaluate(({k,b})=>film.snap(k,b),{k:+f.slice(-5),b:readFileSync(path.join(snaps,f)).toString('base64')})
 await page.evaluate(({W,H,fps})=>film.init(W,H,fps),{W,H,fps});if(arg('log','')){await page.evaluate(({l,n})=>film.log(l,n),{l:log,n:labels});console.log('stages',JSON.stringify(stages),labels)}
 if(arg('ui','')){const d=arg('ui','');for(const q of JSON.parse(readFileSync(path.join(d,'ui.json'),'utf8')))await page.evaluate(({q,p,b})=>film.uiAdd(q,p,b),{q,p:readFileSync(path.join(d,q.f+'.png')).toString('base64'),b:existsSync(path.join(d,q.f+'.bin'))?readFileSync(path.join(d,q.f+'.bin')).toString('base64'):null})}
 if(arg('pics',''))for(const d of readdirSync(arg('pics',''),{withFileTypes:true}).filter(d=>d.isDirectory()))for(const f of readdirSync(path.join(arg('pics',''),d.name)).sort())await page.evaluate(({n,b})=>film.picture(n,b),{n:d.name,b:readFileSync(path.join(arg('pics',''),d.name,f)).toString('base64')})
 for(const s of list){
  // --audition=<number of tries>: looks for good examples among many seeds and writes them to look-picks.json (in the folder FILM_DATA)
  if(arg('audition','')){if(!s.seeds||!s.want)continue;const at=path.join(process.env.FILM_DATA??'.','look-picks.json'),picks=existsSync(at)?JSON.parse(readFileSync(at,'utf8')):{},plain=q=>Object.fromEntries(Object.entries(q).map(([k,v])=>[k,typeof v==='function'?String(v):v])),R=s.seeds[0][0],w=s.want;let best=null
   for(let q=0;q<+arg('audition','');q++){const seed=1000+q*37+s.id.length*1000;await page.evaluate(s=>film.start(s),plain({...s,seeds:[[R,seed]]}));const o=await page.evaluate(i=>film.audition(i),R),sides=w.sides.reduce((a,j)=>a+Math.min(2,o.looks[j]),0),off=o.go===null?9:o.go<w.go[0]?w.go[0]-o.go:Math.max(0,o.go-w.go[1]),score=(o.ok?10:o.end?0:w.long?8:4)+sides*1.2-off*1.5+(w.wait?Math.min(3,o.still)*1.2:0);console.log(s.id,seed,o.ok?'right':o.end?'wrong':'not finished','go',o.go?.toFixed(1),'end',o.end?.toFixed(1),'looks',o.looks.join(' '),'score',score.toFixed(1));if(!best||score>best.score)best={seed,score,...o}}
   picks[s.id]=best.seed;writeFileSync(at,JSON.stringify(picks));console.log(s.id,'takes',best.seed,'score',best.score.toFixed(1),best.ok);continue}
  const t0=Date.now(),n=Math.round(s.secs*fps);if(s.missing){console.log(s.id,'left out:',s.missing);continue}await page.evaluate(s=>film.start(s),Object.fromEntries(Object.entries(s).map(([k,v])=>[k,typeof v==='function'?String(v):Array.isArray(v)&&k==='policy'?v.map(named):k==='policy'?named(v):v])))
  if(still!==''){for(const t of still.split('/')){const b=await page.evaluate(t=>film.still(t),+t*s.secs);writeFileSync(path.join(out,s.id+'-'+t+'.jpg'),Buffer.from(b,'base64'))}console.log(s.id,'stills',((Date.now()-t0)/1000).toFixed(0)+' s');continue}
  const file=path.join(out,s.id+'.h264');writeFileSync(file,'');for(let k=0;k<n;k+=30){const b=await page.evaluate(({k,m})=>film.frames(k,m),{k,m:Math.min(30,n-k)});appendFileSync(file,Buffer.from(b,'base64'))}
  spawnSync('ffmpeg',['-y','-loglevel','error','-r',String(fps),'-i',file,'-c','copy',path.join(out,s.id+'.mp4')],{stdio:'inherit'});console.log(s.id,n,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')
 }
 // list for film-gym.py: every shot of the film whose pictures exist, in the order of the letters
 if(still==='')writeFileSync(path.join(out,'order.json'),JSON.stringify([...shots,...(existsSync(path.join(out,'extra.json'))?JSON.parse(readFileSync(path.join(out,'extra.json'),'utf8')):[])].filter(s=>existsSync(path.join(out,s.id+'.h264'))).sort((a,b)=>a.id<b.id?-1:1).map(s=>({id:s.id,seconds:s.secs,level:s.sound?.[0]??.6,build:!!s.build,road:s.road}))))
}finally{await browser.close();server.close()}
