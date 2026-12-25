// Paired forward images at 10 Hz. Save the other three views and compare
// the four registered depth and ID passes at every tenth sample.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {zipSync} from '../vendor/fflate.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const short=process.argv.includes('--short')
const prefix='evidence/rear86-'+(short?'smoke':'drive')
const errors=[],samples=[],files={}
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 await page.click('#weather')
 const ctrl=page.locator('#rearOptics')
 assert.equal(await ctrl.inputValue(),'Light guides')
 await ctrl.selectOption('Original')
 await page.click('#rain')
 assert.equal(await ctrl.inputValue(),'Original')
 await page.selectOption('#coachwork','Original scan')
 assert.ok(await ctrl.isDisabled())
 await page.selectOption('#coachwork','Light road dust')
 await ctrl.selectOption('Light guides')
 await page.click('#clear')
 assert.equal(await ctrl.inputValue(),'Light guides')
 await page.click('#rig');await page.click('#brown')
 await page.click('[data-view="front"]')
 const info=await page.evaluate(async()=>{
  const {build}=await import('./src/build.js'),{skies}=await import('./src/view.js')
  const {step,pilot,createSim,signal}=await import('./src/sim.js')
  const {observation,calibrate}=await import('./src/data.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {rigCost}=await import('./src/rig.js')
  const v=lab.view,r=v.renderer,rig=calibratedRig(),gl=r.getContext()
  const cfg={egoModel:'q4',smoothTraffic:true,orbitPreview:true,repeaters:true,refeMode:'feedback',pace:.79}
  const s=createSim(0,cfg),w={...skies,hour:22.3,streetReflections:true,crossLight:true,sideLighting:true,windscreen:true,lensGlare:true}
  v.resetOptics();v.prepareRig(rigCost(rig));v.warm(s,w,rig)
  const hash=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)).toHex()
  window.frame86=async i=>{
   while(s.tick<480+6*i)step(s,pilot(s))
   const save=i%10===0
   const render=async on=>{
    const ww={...w,rearOptics:on}
    v.resetOptics()
    const begin=performance.now()
    v.update(s,ww)
    const images=v.captureRig(s,ww,rig,{},true)
    const ms=performance.now()-begin
    const maps=[]
    if(save)for(const cam of rig){
     const result=await v.raster(s,cam)
     maps.push([await hash(result.depth),await hash(result.instance)])
    }
    const jpg=rig.map(cam=>images[cam.name].split(',')[1])
    const sha=await Promise.all(jpg.map(j=>hash(Uint8Array.fromBase64(j))))
    v.show(s,ww,'front')
    return {jpg:save?jpg:[jpg[0]],ms,sha,maps}
   }
   const a=await render(i%2!==0),b=await render(i%2===0)
   const {ego,navigation,t_us}=observation(s,{},rig),l=s.cars[0]
   return {i,tick:s.tick,ego,navigation,t_us,metres:s.meters,contacts:s.contacts,guard:s.emergencyClamps,
    lead:{v:l.v,id:l.id,brake:l.brake,hold:l.lamps,stop:l.lamps>0||!!l.brake,range:Math.hypot(s.ego.x-l.x,s.ego.z-l.z)},signal:signal(186,s.time),off:i%2?b:a,on:i%2?a:b}
  }
  return {build,rig:rig.map(calibrate),cfg,weather:w,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 })
 for(let i=0;i<=200;i++){
  if(short&&![0,50,60,100,150,160,200].includes(i))continue
  const row=await page.evaluate(i=>window.frame86(i),i)
  assert.deepEqual(row.off.maps,row.on.maps)
  assert.equal(row.contacts,0);assert.equal(row.guard,0)
  for(const key of ['on','off']){
   const {jpg,sha}=row[key]
   for(const [j,str] of jpg.entries()){
    const data=Buffer.from(str,'base64')
    assert.equal(digest(data),sha[j])
    files[i+'-'+key+'-'+info.rig[j].name+'.jpg']=data
   }
   delete row[key].jpg
  }
  if(i%40===0||short)console.log(i,row.lead.range.toFixed(2),row.lead.stop,row.on.sha.map((v,j)=>v===row.off.sha[j]?'=':'x').join(''))
  samples.push(row)
  assert.deepEqual(errors,[])
 }
 await writeFile(prefix+'.zip',zipSync(files,{level:0}))
 await writeFile(prefix+'.json',JSON.stringify({...info,samples,errors}))
}finally{await close()}