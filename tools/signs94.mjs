import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1500,908,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const shots=await page.evaluate(async()=>{
  const {createSim,at}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {quarter,rotate,zc,hub}=await import('./src/round.js')
  const v=lab.view,s=createSim(3,{egoModel:'q4',density:0,walkers:0,shopWalkers:0,cityScan:false})
  s.cars=[];s.people=[];s.elevated=[]
  const shots={}
  function shot(name,o,t,hour=14){
   Object.assign(s.ego,o,{s:o.s??534,d:1.85,h:Math.atan2(t.x-o.x,o.z-t.z)})
   const w={...skies,hour}
   v.update(s,w);v.show(s,w,'front',droneDefault)
   shots[name]=v.renderer.domElement.toDataURL('image/jpeg',.952).split(',')[1]
  }
  for(let i=0;i<4;i++){
   const a=i*quarter-.91
   shot('exit'+i,{x:hub.R*Math.sin(a),z:zc+hub.R*Math.cos(a)},rotate(i,-7.32,21.66))
   shot('enter'+i,rotate(i,1.85,36),rotate(i,2,16))
   shot('plan'+i,rotate(i,1.85,67),rotate(i,6.981,51.58))
  }
  shot('night',rotate(0,1.85,39),rotate(0,2,16),22)
  for(const [name,station,dist,side,target] of [['speed',21,10,1.85,11],['work',272,15,2,11],['highway',744,26,2,4],['ice',935,15,5,9]]){
   shot(name,{...at(station-dist,side),s:station-dist},at(station,target))
  }
  return shots
 })
 for(const [k,v] of Object.entries(shots))await writeFile('evidence/sign94-'+id+'-'+k+'.jpg',Buffer.from(v,'base64'))
 assert.deepEqual(errors,[])
 console.log('Rendered',Object.keys(shots).length,'sign approaches')
}finally{await close()}
