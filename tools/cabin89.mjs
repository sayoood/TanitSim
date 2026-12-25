import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],tag=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1600,964,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {wipe}=await import('./src/wipers.js')
  const v=lab.view
  window.shot89=([zone,lift,rain,tick])=>{
   const s=createSim(zone,{egoModel:'q4',smoothTraffic:true,suspension:1,cityScan:true}),w={...skies,rain,clouds:rain?.87:.24}
   for(let i=0;i<tick;i++){step(s,pilot(s));wipe(s,w)}
   v.update(s,w);v.show(s,w,'cabin',{...droneDefault,lift})
   return v.renderer.domElement.toDataURL('image/jpeg',.965).split(',')[1]
  }
 })
 for(const [id,...args] of [['road',3,8,0,180],['city',0,8,0,80],['wipe',3,8,.83,178],['peak',3,8,.83,190],['lower',3,-4,0,150],['higher',3,16,0,150]]){
  const shot=await page.evaluate(a=>shot89(a),args)
  await writeFile('evidence/cabin89-'+tag+'-'+id+'.jpg',Buffer.from(shot,'base64'))
 }
 assert.deepEqual(errors,[])
}finally{await close()}
