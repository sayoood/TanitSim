// Matched simulation clock and scene settings. Control comes exclusively from pilot().
import {launch} from './browser.mjs'
import {display53} from './avenue-reference.mjs'
import {scenarios,digest} from './cases.mjs'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('comparison52',{recursive:true})
const versions=process.argv.includes('--51')?[51]:process.argv.includes('--52')?[52]:[51,52]
for(const version of versions){
 const errors=[]
 const {page,close}=await launch(1280,790,'?test',async p=>{
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
  await display53(p,version)
 })
 try{
  for(const c of scenarios.filter(c=>c.version===version)){
   const result=JSON.parse(await readFile('evidence/case-'+c.id+'.json')).pilot
   const cfg=await page.evaluate(async c=>{
    const {beginTrip}=await import('./src/navigator.js')
    const {step,pilot}=await import('./src/sim.js')
    const {calibratedRig}=await import('./src/calibrated.js')
    const {build}=await import('./src/build.js')
    const {skies}=await import('./src/view.js')
    const s=beginTrip(c.from,c.to,'pilot',{egoModel:'a6',orbitPreview:true})
    const w={...skies,streetReflections:true,sideLighting:true,windscreen:true,...(c.id==='unmarked'?{unmarked:true}:{})}
    const v=lab.view,r=v.renderer,rig=calibratedRig()
    const cam=rig.find(x=>x.name==='CAM_F0')
    v.update(s,w)
    if(!await v.driver.ready)throw Error('Missing leather')
    v.resetOptics();v.prepareRig((await import("./src/rig.js")).rigCost(rig))
    window.nextCaseFrame=t=>{
     while(s.tick<t&&s.trip.status==='driving')step(s,pilot(s))
     v.update(s,w)
     const uri=v.sensor(s,w,cam)
     return {tick:s.tick,x:s.ego.x,z:s.ego.z,uri,err:r.getContext().getError()}
    }
    return {build,seed:s.cfg.seed,camera:cam.name,weather:w}
   },c)
   assert.equal(cfg.build,'TaniWorld 0.'+version+'.0')
   const pictures=[]
   let error=0
   for(const f of result.frames){
    const val=await page.evaluate(t=>nextCaseFrame(t),f.tick)
    assert.equal(val.tick,f.tick);assert.equal(val.err,0)
    error=Math.max(error,Math.hypot(f.x-val.x,f.z-val.z))
    pictures.push(Buffer.from(val.uri.split(',')[1],'base64'))
   }
   assert.ok(error<1e-7);assert.deepEqual(errors,[])
   const stream=Buffer.concat(pictures)
   await writeFile('comparison52/'+c.id+'-pilot.mjpg',stream)
   await writeFile('evidence/capture-'+c.id+'.json',JSON.stringify({cfg,frames:pictures.length,maxPoseError:error,errors,sha256:digest(stream)},null,2))
   console.log(c.id,pictures.length,error,stream.length)
  }
 }finally{await close()}
}
