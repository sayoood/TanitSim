// Paired radiometry. Actors stay in one pose through every comparison.
// No images are composited. IDs and depth come from the production sensor.
import {launch} from './browser.mjs'
import {zipSync} from '../vendor/fflate.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {decodePair} from '../src/raster.js'
import {kindIndex,vehicles} from '../src/catalog.js'
const quick=process.argv.includes('--short')
const tag=process.argv.includes('--installed')?'installed':quick?'test':'full'
const prefix='evidence/rear86-'+tag,files={},rows=[],errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const info=await page.evaluate(async()=>{
  const {createSim}=await import('./src/sim.js'),{skies}=await import('./src/view.js')
  const {flash}=await import('./src/circulation.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {build}=await import('./src/build.js')
  const v=lab.view,s=createSim(0,{egoModel:'q4'}),cam=calibratedRig()[0],target={...s.cars[0]}
  s.cars=[target];s.people=[];s.elevated=[]
  v.prepareRig(rigCost([cam]))
  window.readLamp=async(id,d,mode,on,save)=>{
   s.tick=0
   while(!flash(s.tick,id))s.tick++
   const w={...skies,hour:mode.startsWith('day')?14.2:22.3,rearOptics:on}
   Object.assign(target,{id,d:s.ego.x,x:s.ego.x,s:d,z:-d,h:mode==='front'?Math.PI:0,
    brake:mode.endsWith('brake')||mode==='turn'||mode==='front',indicator:mode==='turn'?1:0,lamps:0})
   v.resetOptics();v.update(s,w)
   const jpeg=v.captureRig(s,w,[cam],{},true).CAM_F0.split(',')[1]
   if(!save)return {jpeg}
   const r=await v.raster(s,cam)
   return {jpeg,ids:r.instance.toBase64(),depth:r.depth.toBase64()}
  }
  return {build,cam}
 })
 const buf=s=>Buffer.from(s,'base64')
 for(const id of [0,1,2,3,4,5]){
  for(const d of quick?[6,24]:[6,12,24,40,60]){
   const key=id+'-'+d
   for(const mode of ['run','brake',...(d===6||d===24?['day','day-brake','turn','front']:[])]){
    for(const on of [false,true]){
     const save=mode==='run'||mode==='brake'
     const a=await page.evaluate(args=>window.readLamp(...args),[id,d,mode,on,save])
     const name=key+'-'+mode+(on?'-new':'-old')+'.jpg'
     files[name]=buf(a.jpeg)
     if(save){
      const ids=buf(a.ids),depth=buf(a.depth)
      if(!on&&mode==='run'){
       files[key+'-ids.png']=ids;files[key+'-z.png']=depth
       const {instance}=decodePair(depth,ids,960,512)
       const pixels=instance.reduce((n,x)=>n+(x===id+1),0)
       assert.ok(pixels>50,key+' visible')
       rows.push({id,d,pixels,model:vehicles[kindIndex(id)][0]})
      }else{
       assert.ok(ids.equals(files[key+'-ids.png']),name+' IDs')
       assert.ok(depth.equals(files[key+'-z.png']),name+' depth')
      }
     }
     if(on&&['day','front'].includes(mode))assert.ok(files[name].equals(files[key+'-'+mode+'-old.jpg']),name+' unlit')
    }
   }
  }
  console.log(id,rows.at(-1),errors.length)
 }
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.zip',zipSync(files,{level:0}))
 await writeFile(prefix+'.json',JSON.stringify({...info,rows,errors},null,2))
}finally{await close()}