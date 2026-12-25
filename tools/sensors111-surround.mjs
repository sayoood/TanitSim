// Surround view check. node sensors111-surround.mjs zone ticks 'weather' outPrefix [mode top|bowl] [egoModel]
import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const [zone=0,ticks=420,weatherArg='{"hour":12.6}',out='sv',mode='top',ego='q4',extra='{}']=process.argv.slice(2)
await mkdir(path.dirname(out),{recursive:true})
const L=await launch({width:1600,height:900});const {page}=L
await page.evaluate(POSE_JS)
await page.evaluate(([zone,ticks,weather,ego])=>window.sensorPose({zone:+zone,ticks:+ticks,weather:JSON.parse(weather),egoModel:ego}),[zone,ticks,weatherArg,ego])
const res=await page.evaluate(async([mode,extra])=>{
 const {makeSurround}=await import('./src/surround.js')
 const v=lab.view,s=window.pose,w=window.wx
 v.update(s,w)
 const sv=makeSurround(v,{model:s.ego.model||'concept'})
 sv.setConfig({view:{mode},...JSON.parse(extra)})
 sv.render(s,w)
 const t0=performance.now()
 for(let i=0;i<5;i++){v.update(s,w);sv.render(s,w)}
 const ms=(performance.now()-t0)/5
 const top=sv.readTop(),raw=sv.frames()
 let ref=null
 if(mode==='top'){sv.renderReference(s,w);const r=sv.readReference();ref={w:r.width,h:r.height,d:b64(r.data)}}
 const enc=im=>b64(im.data)
 const ic=sv.readIcon()
 return {ms,icon:{w:ic.width,h:ic.height,d:b64(ic.data)},ref,scale:sv.mapping().scale,gl:v.renderer.getContext().getError(),top:{w:top.width,h:top.height,d:enc(top)},raw:Object.fromEntries(Object.entries(raw).map(([k,i])=>[k,{w:i.width,h:i.height,d:enc(i)}]))}
},[mode,extra])
console.log('ms',res.ms,'gl',res.gl)
const png=async(im,file)=>{
 // write raw RGBA to a tiny PPM-like .rgba file next to a PNG built in the page would need canvas; use Python later
 await writeFile(file+'.rgba',Buffer.from(im.d,'base64'));await writeFile(file+'.txt',im.w+' '+im.h)
}
await png(res.top,out+'-top')
await png(res.icon,out+'-icon')
if(res.ref){await png(res.ref,out+'-ref');await writeFile(out+'-scale.txt',String(res.scale))}
for(const [k,im] of Object.entries(res.raw))await png(im,out+'-'+k)
await L.close()
