import {launch} from './browser.mjs'
import {decodePair} from '../src/raster.js'
import {inspect} from './night-audit.mjs'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {plans,states}=await inspect(46,6)
const controls=plans.map(([tick,,steer,throttle,brake])=>({tick,steer,throttle,brake}))
const verify=process.argv.includes('--verify')
const checks=[]
const errors=[],missing=[]
const {page,close}=await launch(1600,964,'?test',async page=>{

 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})

const hash=b=>createHash('sha256').update(b).digest('hex')
try{
 await page.click('#weather')
 assert.equal(await page.inputValue('#lensGlare'),'Original')
 await page.selectOption('#lensGlare','Lens')
 await page.selectOption('#streetReflections','Streets + windshields')
 assert.equal(await page.inputValue('#crossLight'),'Original')
 await page.selectOption('#crossLight','Crossings')
 await page.click('#snow')
 assert.equal(await page.inputValue('#crossLight'),'Crossings')
 assert.equal(await page.inputValue('#streetReflections'),'Streets + windshields')
 assert.equal(await page.inputValue('#lensGlare'),'Lens')
 await page.evaluate(async({controls,states})=>{
  const {beginTrip}=await import('./src/navigator.js')
  const {step}=await import('./src/sim.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const {observation}=await import('./src/data.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  const rig=calibratedRig()
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(n=>n.toString(16).padStart(2,'0')).join('')

  const {createSim}=await import('./src/sim.js')
  const {kindIndex,vehicles}=await import('./src/catalog.js')
  window.inspectGlass=({id,yaw,on})=>{
   const s=beginTrip(0,7,'refe',{orbitPreview:true})
   while(s.tick<720)step(s,controls[Math.floor(s.tick/6)])
   const w={...skies,streetReflections:true,lensGlare:true,sideLighting:true,crossLight:true,windscreen:on,season:'autumn',hour:14.2}
   const e=s.ego,d=7.6
   const c={...s.cars.find(c=>c.id===11),id,x:e.x+Math.sin(e.h)*d,z:e.z-Math.cos(e.h)*d,h:e.h+Math.PI+yaw,brake:false}
   s.cars=[c];s.people=[]
   v.resetOptics();v.update(s,w)
   const image=v.sensor(s,w,{name:'test',width:960,height:540,right:0,up:1.55,forward:.25,yaw:0,pitch:-2.7,roll:0,exposure:1,fov:36})
   return {type:vehicles[kindIndex(id)][0],image,err:gl.getError()}
  }
 },{controls,states})
 const names=new Set()
 for(const id of [2,11,0,4,1,5])for(const yaw of [0,.45])for(const on of [false,true]){
   const {image,err,type}=await page.evaluate(p=>inspectGlass(p),{id,yaw,on})
   assert.equal(err,0);assert.deepEqual(errors,[]);names.add(type)
   await writeFile('evidence/pane-50-test-'+(on?'on':'off')+'-'+(yaw?'angle':'front')+'-'+type+'.jpg',Buffer.from(image.split(',')[1],'base64'))
 }
 assert.equal(names.size,6)
 console.log([...names])
}finally{await close()}
