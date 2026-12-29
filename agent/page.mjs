// A Chrome without a window for what needs the graphics card: pictures of a run and the conversion of real videos.
// It starts when it is needed and closes after ten quiet minutes. It loads pages of this program only.
import {randomBytes} from 'node:crypto'
import {createReadStream,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {host} from './web.mjs'
import {repo} from './home.mjs'
import {ToolError} from './mcp.mjs'
const files=new Map(),QUIET=600000;let open=null,timer=null,line=Promise.resolve()
// The server of the program, plus single files that the user named. A file has a random address and can only be read.
async function start(){
 let chromium;try{({chromium}=createRequire(join(repo,'x.js'))('playwright-core'))}catch{throw new ToolError('Pictures and conversions need the package playwright-core, which is not in '+repo+'. Run "npm install" there, or use a copy of the program that has it (docs/agent.md). All other tools work without it.')}
 const server=await host(0,(q,s)=>{
  const f=files.get(/^\/agent-file\/([a-f0-9]+)$/.exec(q.url)?.[1]);if(!f)return false
  s.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':statSync(f).size,'Cache-Control':'no-store'});createReadStream(f).pipe(s);return true
 })
 // An own profile in the folder for temporary files keeps the compiled graphics programs: the first picture ever takes one to two minutes, later starts some seconds.
 const options={channel:'chrome',headless:true,viewport:{width:640,height:360},acceptDownloads:true,args:['--disk-cache-size=1000000','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']}
 let browser;try{browser=await chromium.launchPersistentContext(join(tmpdir(),'tanitsim-agent-browser'),options).catch(e=>{if(/executable|not found|install/i.test(e.message))throw e;return chromium.launchPersistentContext('',options)})}catch(e){server.close();throw Error('Pictures and conversions need Google Chrome on this computer. '+e.message.split('\n')[0])}
 const it={browser,server,url:'http://127.0.0.1:'+server.address().port,pages:{}};browser.on('close',()=>{if(open===it)open=null;server.close()});return it
}
/** One page per purpose; the work on all pages goes one after another, because the graphics card is one. */
export function use(kind,work){
 const mine=line.then(async()=>{
  clearTimeout(timer);open??=await start()
  try{
   if(!open.pages[kind]){
    const p=await open.browser.newPage();p.setDefaultTimeout(0);p.faults=[];p.on('pageerror',e=>{p.faults.push(e.message);console.error('page:',e.message.slice(0,400))})
    await p.goto(open.url+(kind==='world'?'/agent.html?view':'/camera.html'));await p.waitForFunction(()=>window.agentStage||window.converterPage||window.agentFault,null,{timeout:120000});const fault=await p.evaluate(()=>window.agentFault);if(fault){await p.close();throw Error('The 3D page did not start: '+fault)}open.pages[kind]=p
   }
   return await work(open.pages[kind],open)
  }finally{timer=setTimeout(close,QUIET);timer.unref()}
 })
 line=mine.catch(()=>{});return mine
}
export async function close(){clearTimeout(timer);const o=open;open=null;if(o){await o.browser.close().catch(()=>{});o.server.close()}}
/** Is the page for this work open already? The first picture takes long, the next ones do not. */
export const isOpen=kind=>!!open?.pages[kind]
export const offer=file=>{const key=randomBytes(12).toString('hex');files.set(key,file);return {url:'/agent-file/'+key,end:()=>files.delete(key)}}
/** Pictures of a run at some moments. run: {model|o, seed, commands}; the page repeats the run step by step. */
export const pictures=(run,{times,view='drone',width=640,height=360,weather={},quality=.8,drone={}})=>use('world',async page=>{
 await page.setViewportSize({width,height})
 return page.evaluate(async({run,times,view,weather,quality,drone})=>{
  const s=agentStage,out=[];s.set({view,weather,drone,draw:false});await s.open(run)
  for(const t of times){s.seek(t);await s.v.actors.ready?.();s.draw();const e=s.sim.ego;out.push({t:+s.time.toFixed(2),ego:[e.x,e.z,e.h,e.v],data:s.v.renderer.domElement.toDataURL('image/jpeg',quality).split(',')[1]})}
  return out
 },{run:{model:run.model,o:run.o,seed:run.seed,commands:run.commands},times:[...times].sort((a,b)=>a-b),view,weather,quality,drone})
})
/** Converts a real video. The result is saved to `out`; numbers and, if wanted, one picture come back. */
export const convert=({file,name,source,target,by,limit,out,picture},{signal,progress})=>use('camera',async page=>{
 const f=offer(file);let tick
 try{
  const about=await page.evaluate(async({url,name,source,target,by})=>{
   const c=converterPage;c.from.hand={};await c.open(await (await fetch(url)).blob(),name,source);if(!c.video)throw Error(document.querySelector('#message')?.textContent||'The video could not be opened')
   await c.set({to:{hfov:null,auto:true,...target},from:{key:source,hand:by}})
   for(let i=0;i<600&&document.getElementById('work').textContent;i++)await new Promise(r=>setTimeout(r,100))
   const v=c.video,s=c.study;return {width:v.width,height:v.height,fps:v.fps,pictures:c.pictures(),study:s&&{sharpened:s.seam?.amount??0,sigma:s.sharp?.sigma??null,noise:s.common??null}}
  },{url:f.url,name,source,target,by})
  const stop=()=>page.evaluate(()=>converterPage.stop()).catch(()=>{});signal?.addEventListener('abort',stop,{once:true})
  const total=Math.min(limit??Infinity,about.pictures);tick=setInterval(()=>page.evaluate(()=>converterPage.at).then(k=>progress?.(k+1,total,'pictures')).catch(()=>{}),2000)
  const down=out?page.waitForEvent('download',{timeout:0}):null,saved=out?await page.evaluate(limit=>converterPage.save({limit}),limit??1e9):null
  if(saved?.error)throw Error(saved.error);if(out&&!saved)throw Error('Stopped');if(out)await (await down).saveAs(out)
  const end=await page.evaluate(async({picture,mid})=>{
   const c=converterPage;await c.set({k:mid});for(let i=0;i<100&&!c.shown;i++)await new Promise(r=>setTimeout(r,50));const n=c.R().certificate(c.shown),{rows,...numbers}=n;let data=null
   if(picture){await c.set({view:'pair'});c.draw();const g=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0],k=Math.min(1,640/g.width),t=document.createElement('canvas');t.width=Math.round(g.width*k);t.height=Math.round(g.height*k);t.getContext('2d').drawImage(g,0,0,t.width,t.height);data=t.toDataURL('image/jpeg',.82).split(',')[1]}
   return {numbers,settings:c.settings(),data}
  },{picture,mid:Math.floor(total/2)})
  return {about,saved,...end}
 }finally{clearInterval(tick);f.end()}
})
