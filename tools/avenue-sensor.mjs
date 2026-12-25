// Simulator pilot in central traffic and four calibrated sensors. No bridge is needed.
import {launch} from './browser.mjs'
import {avenueReference} from './avenue-reference.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before')
const tag=process.argv.includes('--trial')?'trial':legacy?'42':'43'
const prefix='evidence/avenue-sensor-'+tag
const cost=process.argv.find(v=>v.startsWith('--cost='))?.slice(7)
if(cost)assert.match(cost,/^[12]$/)
const errors=[]
const {page,close}=await launch(1504,900,'?test',async page=>{
 await avenueReference(page,legacy?42:43)
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})

})
const {frames:rows}=JSON.parse(await readFile('evidence/avenue-42.json','utf8'))
try{
 const frames=[]
 await page.evaluate(async ({rows,cost})=>{
  const {step,createSim,pilot}=await import('./src/sim.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  const rig=calibratedRig();let s
  const {impressions}=await import('./src/imprints.js')
  const {observation}=await import('./src/data.js')
  const settings={...skies}
  window.photo=({tick,weather})=>{
   const w={...settings,...weather}
   s=createSim(0)
   while(s.tick<tick){step(s,pilot(s));impressions(s,w.snow)}
   const frame=rows.find(f=>f.tick===tick)
   const delta=Math.hypot(s.ego.x-frame.x,s.ego.z-frame.z)
   v.resetOptics();v.update(s,w)
   const images=rig.map(c=>v.sensor(s,w,c,false,null,.92))
   const packet=observation(s,{},rig)
   return {images,delta,history:w.snow?s.snowTracks.length:0,pose:[s.ego.x,s.ego.z,s.ego.h],packet,tick,weather:w,glError:gl.getError()}
  }
  window.profile=()=>{
   const runs=[]
   const warm=cost?16:4
   for(let j=0;j<warm+(cost?48:16);j++){
    const t=performance.now()
    v.update(s,settings)
    for(const c of rig)v.sensor(s,settings,c,false,null,.92)
    const dt=performance.now()-t
    if(j>=warm)runs.push(dt)
   }
   return {runs,glError:gl.getError(),textures:r.info.memory.textures,geometries:r.info.memory.geometries}
  }
 },{rows,cost})
 for(const {key:label,tick,weather} of rows.slice(0,10)){
  const {images,...entry}=await page.evaluate(opts=>photo(opts),{tick,weather})
  assert.ok(entry.delta<1e-7)
  assert.equal(entry.glError,0)
  assert.deepEqual(errors,[])
  assert.equal(images.length,4)
  for(const [i,image] of images.entries()){
   const name=prefix+'-'+label+['','-left','-right','-rear'][i]+'.jpg'
   const buffer=Buffer.from(image.split(',')[1],'base64')
   if(!cost)await writeFile(name,buffer)
   else entry.matched=(entry.matched||0)+Number((await readFile(name)).equals(buffer))
  }
  frames.push({label,...entry})
 }
 const bench=await page.evaluate(()=>profile())
 assert.equal(bench.glError,0)
 assert.deepEqual(errors,[])
 await writeFile(prefix+(cost?'-cost'+cost:'')+'.json',JSON.stringify({material:legacy?'original':'revised',frames,bench,errors},null,2))
 const ordered=bench.runs.slice().sort((a,b)=>a-b),mid=ordered.length/2
 console.log(tag,cost,{matches:frames.reduce((n,x)=>n+(x.matched||0),0),median:(ordered[mid]+ordered[mid-1])/2,p95:ordered[Math.ceil(.95*ordered.length)-1]})
}finally{await close()}

