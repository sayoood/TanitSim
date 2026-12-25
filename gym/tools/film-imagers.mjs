// Film part about the image sensors of the cameras, made in the main simulator:
//   node gym/tools/film-imagers.mjs <out folder> [--only=shot,shot] [--w=2560 --h=1440 --fps=60] [--still=part of the shot, from 0 to 1, more with /]
import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,appendFileSync,readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {serve} from '../../server.mjs'
import {shots,PANELS} from './film-imagers-shots.mjs'
const out=process.argv[2],arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,{chromium}=createRequire(path.join(process.env.TANI_MODULES??process.cwd(),'x.js'))('playwright-core');mkdirSync(out,{recursive:true})
const W=+arg('w',2560),H=+arg('h',1440),fps=+arg('fps',60),only=arg('only',''),still=arg('still',''),server=serve(0);await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port+'/?bench&fixed'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling']})
const open=async o=>{const c=await browser.newContext({bypassCSP:true,...o}),p=await c.newPage();p.setDefaultTimeout(0);p.on('pageerror',e=>console.log('page error',e.message.slice(0,600)));await p.goto(url,{timeout:180000});await p.waitForFunction(()=>globalThis.lab?.view,null,{timeout:180000});await p.waitForTimeout(4000);return p}
try{
 // the real panel of the program, one picture for each imager of the first shot
 const panels={};{const p=await open({viewport:{width:1280,height:1100},deviceScaleFactor:2});await p.evaluate(()=>document.getElementById('rig').click());for(const k of PANELS){await p.evaluate(async k=>{const {LOOK_PRESETS}=await import('/src/camera-look.js'),s=document.getElementById('sensorPreset');s.selectedIndex=Object.keys(LOOK_PRESETS).indexOf(k);s.onchange();const h=[...document.querySelectorAll('#panel h3')].find(h=>h.textContent==='Imager');h.scrollIntoView({block:'start'})},k);await p.waitForTimeout(300);const r=await p.evaluate(()=>{const b=document.getElementById('panel').getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}});panels[k]=(await p.screenshot({clip:r})).toString('base64')}await p.context().close()}
 const page=await open({viewport:{width:1280,height:720}});await page.addScriptTag({type:'module',content:readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'film-imagers-page.js'),'utf8')});await page.waitForFunction(()=>globalThis.film);await page.evaluate(([w,h,f])=>film.init(w,h,f),[W,H,fps]);for(const k in panels)await page.evaluate(([n,b])=>film.picture(n,b),['panel-'+k,panels[k]])
 for(const s of shots.filter(s=>!only||only.split(',').includes(s.id))){
  await page.setViewportSize(s.main?{width:W,height:H}:{width:1280,height:720});await page.waitForTimeout(500);const t0=Date.now(),n=Math.round(s.secs*fps),r=await page.evaluate(s=>film.start(s),s)
  if(still!==''){for(const t of still.split('/')){const b=await page.evaluate(t=>film.still(t),+t*s.secs);writeFileSync(path.join(out,s.id+'-'+t+'.jpg'),Buffer.from(b,'base64'))}console.log(s.id,'stills',((Date.now()-t0)/1000).toFixed(0)+' s',JSON.stringify(r));continue}
  const file=path.join(out,s.id+'.h264');writeFileSync(file,'');for(let k=0;k<n;k+=30)appendFileSync(file,Buffer.from(await page.evaluate(({k,m})=>film.frames(k,m),{k,m:Math.min(30,n-k)}),'base64'))
  spawnSync('ffmpeg',['-y','-loglevel','error','-r',String(fps),'-i',file,'-c','copy',path.join(out,s.id+'.mp4')],{stdio:'inherit'});console.log(s.id,n,'pictures',((Date.now()-t0)/1000).toFixed(0)+' s')
 }
 if(still==='')writeFileSync(path.join(out,'order.json'),JSON.stringify(shots.map(s=>({id:s.id,seconds:s.secs,level:s.sound?.[0]??.6}))))
}finally{await browser.close();server.close()}
