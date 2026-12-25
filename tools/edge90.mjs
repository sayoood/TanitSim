// Render identical captured views on either side of the change. Use --film for a continuous drive.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {decodePair} from '../src/raster.js'
import {zipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const tag=process.argv.find((arg,i)=>i>1&&!arg.startsWith('--'))
assert.match(tag,/^[a-z0-9-]+$/)
const name='evidence/edge90-'+tag,film=process.argv.includes('--film')
const hash=b=>createHash('sha256').update(b).digest('hex')
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const meta=await page.evaluate(async()=>{
  const {createSim,at,width,zones}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {build}=await import('./src/build.js')
  const v=lab.view,s=createSim(5,{egoModel:'q4',density:0,walkers:0,shopWalkers:0}),rig=calibratedRig()
  v.prepareRig(rigCost(rig))
  s.people=[];s.cars=[];s.elevated=[]
  const close={back:0,side:1.43,height:1.52,tilt:9.1,fov:43}
  function pose(a,k=0){
   const d=a<3500?1.85:1.52
   Object.assign(s.ego,at(a,d),{s:a,d})
   s.time=k/24;s.tick=Math.round(60*s.time)
  }
  window.frame90=async([station,view,w,store,k=0])=>{
   const sky={...skies,...w};pose(station,k)
   v.resetOptics();v.update(s,sky)
   v.show(s,sky,'drone',view===0?droneDefault:view===1?close:{...close,side:2,height:1.13,tilt:8,fov:30})
   const jpeg=v.renderer.domElement.toDataURL('image/jpeg',.962).split(',')[1]
   if(!store)return jpeg
   const {calls,triangles}=v.renderer.info.render
   const rgb=v.captureRig(s,sky,rig,{},true),files={}
   for(const c of rig){
    const r=await v.raster(s,c)
    files[c.name+'.jpg']=rgb[c.name].split(',')[1]
    files[c.name+'-z.png']=r.depth.toBase64()
    files[c.name+'-id.png']=r.instance.toBase64()
   }
   return {jpeg,files,calls,triangles}
  }
  window.cost90=(a,n)=>{
   const times=[]
   for(let j=0;j<n+6;j++){
    pose(a+j*.19,j)
    const start=performance.now()
    v.update(s,skies)
    const rgb=v.captureRig(s,skies,rig,{},true)
    const elapsed=performance.now()-start
    if(!rig.every(c=>rgb[c.name]?.length>1024))throw Error('Missing capture')
    if(j>=6)times.push(elapsed)
   }
   return times
  }
  return {build,rig,scenery:v.world.meadowStats,gl:v.renderer.getContext().getParameter(0x9246)}
 })
 const shots=[
  ['merge',420,0,{}],['rural',2612.170568,1,{}],['wall',3580.460590,1,{}],['post',3559,2,{}],
  ['night',3543,1,{hour:22.3}],['winter',3502,1,{season:'winter',snow:.82,clouds:.9,fog:.29}],
  ['wind',2612.170568,1,{wind:21}],['calm',2612.170568,1,{wind:0}],
  ['autumn',2511,1,{season:'autumn',hour:16.5,wind:6}]]
 const out={},stats=[],costs=[],rows=[]
 for(const [place,a,view,w] of shots){
  const shot=await page.evaluate(x=>window.frame90(x),[a,view,w,true])
  const jpg=Buffer.from(shot.jpeg,'base64')
  await writeFile(name+'-'+place+'.jpg',jpg)
  const hashes={}
  for(const [item,data] of Object.entries(shot.files)){
   const buf=Buffer.from(data,'base64')
   out[place+'/'+item]=buf;hashes[item]=hash(buf)
  }
  for(const {name:id,width,height} of meta.rig){
   const {depth,stats:actors}=decodePair(out[place+'/'+id+'-z.png'],out[place+'/'+id+'-id.png'],width,height)
   const visible=depth.reduce((n,x)=>n+(x>0),0)
   assert.ok(visible>width*height*.22)
   rows.push({place,id,visible,actors:actors.size})
  }
  stats.push({place,a,view,w,hashes,sha256:hash(jpg),triangles:shot.triangles,calls:shot.calls})
 }
 for(const a of [420,2612,3580]){
  const ms=await page.evaluate(x=>window.cost90(x,21),a)
  const sorted=[...ms].sort((a,b)=>a-b)
  costs.push({a,ms,median:sorted[10],p95:sorted[19]})
 }
 const zip=zipSync(out,{level:0})
 await writeFile(name+'.zip',zip)
 console.log(meta.build,meta.scenery,stats.map(x=>x.triangles),costs.map(c=>[c.median,c.p95]))
 if(film){
  const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','24','-i','-','-pix_fmt','yuv420p','-preset','fast','-crf','15','-movflags','+faststart',name+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(proc,'close')
  try{
   for(const [a,view,w] of [[2602,1,{}],[3543,1,{}],[3537,1,{hour:22.3}]]){
    for(let i=0;i<120;i++){
     const jpeg=await page.evaluate(x=>window.frame90(x),[a+i*.265,view,w,false,i])
     if(!proc.stdin.write(Buffer.from(jpeg,'base64')))await once(proc.stdin,'drain')
    }
   }
  }finally{proc.stdin.end()}
  assert.equal((await done)[0],0)
 }
 assert.deepEqual(errors,[])
 await writeFile(name+'.json',JSON.stringify({meta,rows,stats,costs,archive:hash(zip)},null,2))
}finally{await close()}

