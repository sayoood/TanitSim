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
 await page.selectOption('#streetReflections','Boulevard + side streets')
 assert.equal(await page.inputValue('#crossLight'),'Original')
 await page.selectOption('#crossLight','Crossings')
 await page.click('#snow')
 assert.equal(await page.inputValue('#crossLight'),'Crossings')
 assert.equal(await page.inputValue('#streetReflections'),'Boulevard + side streets')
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

  const s=beginTrip(0,7,'refe',{orbitPreview:true})
  const base={...skies,streetReflections:true,lensGlare:true,sideLighting:true,season:'winter',hour:22.3,clouds:.92,fog:.29,snow:.73}
  const camera=rig.find(c=>c.name==='CAM_R0')
  let fixed
  window.testLamps=async (tick)=>{
   while(s.tick<tick){step(s,controls[Math.floor(s.tick/6)]);impressions(s,base.snow)}
   const [,x,z]=states[tick/3]
   if(Math.hypot(s.ego.x-x,s.ego.z-z)>1e-7)throw Error('Pose mismatch')
   if(!fixed)fixed=structuredClone(s)
   const images=[]
   for(const [pose,motion] of [[s,'moving'],[fixed,'fixed']])for(const mode of ['base','local']){
    const w={...base,crossLight:mode==='local'}
    v.resetOptics();v.update(pose,w)
    // Keep the camera, participants and snow still. Move just the
    // lamp query point through the recorded sequence for the fixed test.
    if(motion==='fixed'){
     v.update(s,w)
     const moved=v.world.lampSources.value.map(q=>q.clone())
     v.update(pose,w)
     v.world.lampSources.value.forEach((v,i)=>v.copy(moved[i]))
    }
    const lights=v.world.lampSources.value.map(q=>q.toArray())
    const cars=pose.cars.filter(c=>[300,301,310,311].includes(c.id)).map(c=>({
     id:c.id,x:c.x,z:c.z,power:lights.slice(0,mode==='base'?8:12).reduce((a,[x,y,z,p])=>a+Math.abs(p)/Math.max(1,(x-c.x)**2+(y-1)**2+(z-c.z)**2),0)
    }))
    const jpg=v.sensor(pose,w,camera,false,null,.92)
    const {instance,depth}=await v.raster(pose,camera)
    const bytes=Array.from(instance)
    images.push({tick,x,z,mode,motion,lights,cars,jpg,ids:bytes,depth:await digest(depth),err:gl.getError()})
   }
   return images
  }
 },{controls,states})
 const results=[]
 for(let t=720;t<=750;t+=3){
  const frames=await page.evaluate(t=>testLamps(t),t)
  for(const {jpg,ids,...stats} of frames){
   const b=Buffer.from(jpg.split(',')[1],'base64'),m=Buffer.from(ids)
   const prefix='evidence/cross-49-transition-'+stats.motion+'-'+stats.mode+'-'+t
   assert.equal(stats.err,0);assert.deepEqual(errors,[])
   const same=results.find(f=>f.tick===t&&f.motion===stats.motion)
   if(same){assert.equal(stats.depth,same.depth);assert.equal(hash(m),same.instance)}
   await writeFile(prefix+'.jpg',b);if(!same)await writeFile(prefix.replace('base','ids')+'.png',m)
   results.push({...stats,image:hash(b),instance:hash(m)})
  }
  console.log(t,...frames.slice(0,2).map(f=>f.cars.map(c=>Math.round(c.power*1000)/1000)))
 }
 await writeFile('evidence/cross-49-transition.json',JSON.stringify(results,null,2))
}finally{await close()}
