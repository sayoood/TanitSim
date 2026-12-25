import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {planVillage,entrances} from '../src/court-layout.js'
import {zones,length} from '../src/sim.js'
const tag=process.argv.find((x,i)=>i>1&&!x.startsWith('--'))
assert.match(tag,/^[a-z0-9-]+$/)
const {page,close}=await launch(1504,856,'?test&vehicle=q4')
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const gates=entrances(planVillage().houses).filter(g=>g.side>0)
const poses={cross:48,city:170,taper:272,entry:304,cone:319,plant:330,crew:348,crane:377,exit:404,merge:420,round:477,
 highway:997,shrink:zones[4].s-151,rural:zones[4].s+15,stone:zones[5].s,gate:gates[1].s-6,gate2:gates[4].s-10,market:length-108}
try{
 await page.evaluate(async()=>{
  const {createSim,at,zones,narrow}=await import('./src/sim.js')
  const {skies,droneDefault}=await import('./src/view.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const rig=calibratedRig(),v=lab.view,s=createSim(1,{egoModel:'q4',smoothTraffic:true,workCrew:true})
  s.cars=[];s.people=s.people.filter(a=>a.site);s.elevated=[]
  v.prepareRig(rigCost(rig))
  window.roadShot=(name,pos)=>{
   const d=narrow(pos)?1.52:1.85
   Object.assign(s.ego,at(pos,d),{s:pos,d})
   const draw=(name,cfg)=>{v.show(s,skies,name,cfg);return v.renderer.domElement.toDataURL('image/jpeg',.965).split(',')[1]}
   v.resetOptics();v.update(s,skies)
   const f=v.captureRig(s,skies,rig,{},true).CAM_F0.split(',')[1]
   const drone=draw('drone',droneDefault)
   const close=draw('drone',{back:0,side:1.43,height:1.52,tilt:9.1,fov:43})
   return {f,drone,close}
  }
 })
 for(const [name,pos] of Object.entries(poses)){
  const batch=await page.evaluate(a=>window.roadShot(...a),[name,pos])
  for(const [view,j] of Object.entries(batch))await writeFile('survey87-'+tag+'-'+name+'-'+view+'.jpg',Buffer.from(j,'base64'))
 }
 console.log(tag,Object.keys(poses).length,errors.length)
 assert.deepEqual(errors,[])
}finally{await close()}