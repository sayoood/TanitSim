// Headless Chrome harness for the 0.111 sensor work. Serves an overlay: private patched copies first,
// then stage/, then the installed project. Usage: import {launch} from './sensors111-lab.mjs'
import http from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url))
export const stage=path.resolve(here,'..'),project=path.resolve(stage,'..')
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',svg:'image/svg+xml',woff2:'font/woff2',glb:'model/gltf-binary'}
export function serve(patched){
 const roots=[...(patched?[path.resolve(patched)]:[]),stage,project]
 return http.createServer(async(req,res)=>{
  const raw=decodeURIComponent(req.url.split('?')[0]),name=raw==='/'?'/index.html':raw
  if(!/^\/(?:index\.html|(?:src|public|vendor)\/[A-Za-z0-9_.-]+\.(?:png|jpg|hdr|css|js|svg|woff2|glb))$/.test(name)){res.writeHead(404).end();return}
  for(const root of roots){
   const file=path.join(root,name)
   if(!existsSync(file))continue
   res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[name.split('.').at(-1)]??'application/octet-stream'})
   res.end(await readFile(file));return
  }
  res.writeHead(404).end()
 }).listen(0,'127.0.0.1')
}
export async function launch({patched=null,width=1600,height=900,query='?test&vehicle=q4'}={}){
 const server=serve(patched);await once(server,'listening')
 const base=process.env.TANI_MODULES
 const {chromium}=createRequire(pathToFileURL(path.join(base,'x.js')))('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 const page=await browser.newPage({viewport:{width,height}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',String(e).slice(0,1500))})
 page.on('console',m=>{if(['error','warning'].includes(m.type())){const t=m.text();if(m.type()==='error')errors.push(t.slice(0,1500));console.log(m.type(),t.slice(0,1500))}})
 await page.goto('http://127.0.0.1:'+server.address().port+'/'+query)
 await page.waitForFunction(()=>window.ready,null,{timeout:240000})
 return {page,browser,errors,close:async()=>{await browser.close();server.close()}}
}
// Reach a pose with the built-in pilot (zone index of sim.js zones, 21 is the garage).
export const POSE_JS=`
window.sensorPose=async function({zone=0,ticks=420,egoModel='q4',cfg={},weather={}}){
 const S=await import('./src/sim.js'),V=await import('./src/view.js')
 const v=lab.view
 const s=S.createSim(zone,{workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,cityScan:false,egoModel,curbMode:'profile',...cfg})
 for(let i=0;i<ticks;i++)S.step(s,{...S.pilot(s),reverse:false})
 window.pose=s;window.wx={...V.skies,...weather}
 return {tick:s.tick,x:s.ego.x,z:s.ego.z,h:s.ego.h,v:s.ego.v}
}
window.b64=a=>{const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}
`
