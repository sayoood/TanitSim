// Capture the real scene with a scripted camera. No optical-flow retiming.
import {launch} from './browser.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const dir='cuts89/'
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1920,1144,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
const shots=[
 ['open',8,3,10,'drone',[7.6,1.3,1.12,3,34],[10,-1.7,3.8,11,45],{hour:16.5}],
 ['cockpit',3,2,9,'cabin'],
 ['wipe',3,4,9,'cabin',null,null,{rain:.81,clouds:.88,fog:.16,hour:15}],
 ['turn',9,15.8,9,'drone',[8,2.4,4,15,51],[8,-1.4,3.2,11,46]],
 ['circle',2,5,10,'drone',[9,.1,9,38,53],[10,1.1,4,14,50]],
 ['hill',14,3,10,'drone',[18,-3,14,29,53],[8,-.4,3,11,47],{hour:16.75,season:'autumn'}],
 ['snow',5,4,9,'front',null,null,{hour:12.5,snow:.92,clouds:.95,fog:.39,season:'winter'}],
 ['night',0,1.8,10,'drone',[7.6,-1.25,2.1,6.3,46],[9.2,1.2,3.45,10,49],{hour:21,rain:.32,clouds:.44,streetReflections:true,lensGlare:true,sideLighting:true}],
 ['flow',13,3,9,'front'],
 ['close',3,4,10,'drone',[7.2,1.8,1.17,3.1,35],[18,.05,12,24,51],{hour:17,season:'autumn'}],
 ['cross',6,1,8,'cabin'],
 ['city',20,2,9,'front'],
 ['palm',8,5,9,'drone',[8,.1,4.4,15,52],[9.7,.1,2.1,5,43]],
 ['dusk',7,2,9,'front',null,null,{hour:18.3,clouds:.32,season:'autumn'}]
]
try{
 await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {wipe}=await import('./src/wipers.js')
  const v=lab.view
  window.setup89=([name,zone,start,sec,view,p,q,weather])=>{
   const w={...skies,...weather},s=createSim(zone,{workCrew:true,cityScan:true,suspension:1,smoothTraffic:true,egoModel:'q4',flowPaint:true,cycleDocks:true,repeaters:true})
   v.resetOptics()
   const trace=[]
   window.frame89=i=>{
    const f=i/(sec*30-1),t=f*f*(3-2*f)
    while(s.tick<Math.round(60*start)+i*2){step(s,pilot(s));wipe(s,w)}
    const [back,side,height,tilt,fov]=p?p.map((x,j)=>x+(q[j]-x)*t):[]
    const cam=p?{back,side,height,tilt,fov,yaw:-Math.atan2(side,back+3)*180/Math.PI}:droneDefault
    v.update(s,w);v.show(s,w,view,cam)
    trace.push([s.tick,s.ego.x,s.ego.z,s.ego.h,s.ego.v,s.contacts])
    return v.renderer.domElement.toDataURL('image/jpeg',.952).split(',')[1]
   }
   window.report89=()=>({trace,contacts:s.contacts,config:s.cfg,w})
  }
 })
 for(const spec of shots){
  const [name,,,sec]=spec
  if(process.argv.some(k=>k.startsWith('--only='))&&!process.argv.includes('--only='+name))continue
  await page.evaluate(a=>setup89(a),spec)
  const out=dir+name
  const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','30','-i','-','-pix_fmt','yuv420p','-c:v','h264_nvenc','-preset','p5','-rc','constqp','-qp','15','-movflags','+faststart',out+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(proc,'close')
  try{
   for(let i=0;i<sec*30;i++){
    const data=await page.evaluate(i=>frame89(i),i)
    if(!proc.stdin.write(Buffer.from(data,'base64')))await once(proc.stdin,'drain')
   }
  }finally{proc.stdin.end()}
  assert.equal((await done)[0],0);assert.deepEqual(errors,[])
  const data=await page.evaluate(()=>report89())
  await writeFile(out+'.json',JSON.stringify({spec,...data}))
  console.log(name,data.trace.length,data.contacts)
 }
}finally{await close()}
