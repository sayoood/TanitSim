// Fixed native controls, old traffic and four calibrated sensors. No bridge is needed.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before')||process.argv.includes('--trial')
const tag=process.argv.includes('--trial')?'trial':legacy?'40':'41'
const prefix='evidence/surface-'+tag
const errors=[]
const {page,close}=await launch(1504,900,'?test',async page=>{
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})

})
const {rows}=JSON.parse(await readFile('evidence/turn-2-11-24-native37.json','utf8'))
try{
 const frames=[]
 await page.evaluate(async ({rows,legacy})=>{
  const {step}=await import('./src/sim.js'),{beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  const rig=calibratedRig(),s=beginTrip(2,11,'refe',{orbitPreview:false})
  const {impressions}=await import('./src/imprints.js')
  const {observation}=await import('./src/data.js')
  const settings={...skies,orchardWear:!legacy}
  window.photo=({tick,weather})=>{
   const w={...settings,...weather}
   // Advance tire centers even for dry poses so the snow variant of the
   // same instant has six seconds of real traffic history to draw.
   while(s.tick<tick){step(s,rows[Math.floor(s.tick/24)]);impressions(s,1)}
   const cmd=rows[tick/24]
   const delta=Math.hypot(s.ego.x-cmd.x,s.ego.z-cmd.z,s.ego.h-cmd.h)
   v.resetOptics();v.update(s,w)
   const images=rig.map(c=>v.sensor(s,w,c,false,null,.92))
   const packet=observation(s,{},rig)
   return {images,delta,history:w.snow?s.snowTracks.length:0,pose:[s.ego.x,s.ego.z,s.ego.h],packet,tick,weather:w,glError:gl.getError()}
  }
  window.profile=()=>{
   const runs=[]
   for(let j=0;j<20;j++){
    const t=performance.now()
    v.update(s,settings)
    for(const c of rig)v.sensor(s,settings,c,false,null,.92)
    const dt=performance.now()-t
    if(j>=4)runs.push(dt)
   }
   return {runs,glError:gl.getError(),textures:r.info.memory.textures,geometries:r.info.memory.geometries}
  }
 },{rows,legacy})
 const snow={hour:12.3,season:'winter',snow:.79,clouds:.85,fog:.29}
 for(const [label,tick,weather={}] of [
  ['approach',624],['entry',984],['winter',984,snow],['yield',1224],['cross',1368],['ring',1464],['exit',1656],
  ['snow',1656,snow],['wet',1656,{hour:16.9,rain:.85,clouds:.53}],['night',1656,{hour:22.1,rain:.51,clouds:.36}],

 ]){
  const {images,...entry}=await page.evaluate(opts=>photo(opts),{tick,weather})
  assert.ok(entry.delta<1e-7)
  assert.equal(entry.glError,0)
  assert.deepEqual(errors,[])
  assert.equal(images.length,4)
  for(const [i,image] of images.entries()){
   const name=prefix+'-'+label+['','-left','-right','-rear'][i]+'.jpg'
   await writeFile(name,Buffer.from(image.split(',')[1],'base64'))
  }
  frames.push({label,...entry})
 }
 const bench=await page.evaluate(()=>profile())
 assert.equal(bench.glError,0)
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.json',JSON.stringify({material:legacy?'original':'revised',frames,bench,errors},null,2))
 console.log(tag,bench)
}finally{await close()}
