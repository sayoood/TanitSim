// Pictures and measurements of halls 2 and 3 in a real Chrome with the graphics card.
//   node gym/tools/rig-shots.mjs <out folder> [--query=hall=2&robots=48] [--views=hall,robot,name:dx/y/dz/dist/az/el/fov] [--robot=17] [--train=seconds] [--w=1920 --h=1080]
import {createRequire} from 'node:module'
import {serve} from '../../server.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
const [,,out]=process.argv,arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const need=createRequire(path.join(process.env.TANI_MODULES??process.cwd(),'x.js')),{chromium}=need('playwright-core');mkdirSync(out,{recursive:true})
const server=serve(0);await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port+'/rig.html?'+arg('query','hall=2&robots=48')
const browser=await chromium.launch({channel:'chrome',headless:arg('headed','')!=='1',args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']})
try{
 const page=await browser.newPage({viewport:{width:+arg('w',1920),height:+arg('h',1080)}});page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,700))});page.on('pageerror',e=>console.log('page error',e.message))
 const t0=Date.now();await page.goto(url,{timeout:120000});await page.waitForFunction(()=>globalThis.gym?.ready||/could not/.test(document.getElementById('loadText').textContent),null,{timeout:180000});console.log('ready after',Date.now()-t0,'ms',await page.evaluate(()=>[crossOriginIsolated,document.getElementById('loadText').textContent]))
 if(!await page.evaluate(()=>!!globalThis.gym))throw Error('not started')
 const status=()=>page.evaluate(()=>({fps:document.getElementById('fps').textContent,rtf:+gym.S.rtf.toFixed(2),stats:gym.hall.stats,showMs:+gym.show.ms.toFixed(1),workers:gym.show.workers.length,done:(()=>{let a=[0,0,0,0];for(let i=0;i<gym.S.robots;i++){const q=gym.hall.stations.info(i);a=a.map((v,k)=>v+q[20+k])}return a})(),size:[gym.hall.w,gym.hall.h],gl:gym.hall.renderer.getContext().getError()}))
 await page.waitForTimeout(+arg('wait',6)*1000);console.log(JSON.stringify(await status()))
 if(arg('clean',''))await page.addStyleTag({content:'header,section,nav{display:none!important}'})
 for(const w of (await page.evaluate(i=>{if(i>=0)gym.hall.selected=i},+arg('robot',-1)),arg('views','hall')).split(/[,;]/).filter(Boolean)){const v=w.split(':')[0];await page.evaluate(w=>{const [k,q]=w.split(':');if(!q)gym.hall.home(k);else{const [x,y,z,dist,az,el,fov]=q.split('/').map(Number),p=gym.hall.pickFocus();Object.assign(gym.hall.goal,{x:p.x+x,y,z:p.z+z,dist,az,el,fov})}gym.hall.view={...gym.hall.goal}},w);await page.waitForTimeout(1500);writeFileSync(path.join(out,arg('tag','rig')+'-'+v+'.png'),await page.screenshot());console.log(v,JSON.stringify(await status()))}
 if(+arg('train',0)){await page.evaluate(({goal})=>{if(goal!=='')gym.choose(+goal);gym.train('new')},{goal:arg('task','')});const T=+arg('train',0);for(let t=0;t<T;t+=10){await page.waitForTimeout(10000);console.log(await page.evaluate(()=>{const s=gym.S,l=s.log.at(-1),m=s.last;return [s.state,m&&{it:m.it,steps:m.steps,s:+m.seconds.toFixed(1),speed:Math.round(s.speed),sim:+m.sim.toFixed(3),learn:+m.learn.toFixed(3),mb:Math.round(m.bytes/1048576),lr:m.lr},l&&{fail:+l.fail.toFixed(1),rate:+l.rate.toFixed(2),pelvis:Math.round(l.pelvis),hand:Math.round(l.hand)},document.getElementById('fps').textContent,'rtf '+s.rtf.toFixed(2),document.getElementById('message').textContent].map(x=>typeof x==='object'?JSON.stringify(x):x).join(' ')}))}
  writeFileSync(path.join(out,arg('tag','rig')+'-train.png'),await page.screenshot())}
}finally{await browser.close();server.close()}
