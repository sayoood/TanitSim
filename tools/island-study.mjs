// Re-render fixed C1 camera poses by reapplying archived controls, without invoking REFe.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before')
const prefix='evidence/island-'+(legacy?'34':'36')
const errors=[]
const {page,close}=await launch(1280,790,'?test',async page=>{
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
 if(legacy){
  const body=await readFile('plaza34.js','utf8')
  await page.route('**/src/plaza.js',r=>r.fulfill({contentType:'text/javascript',body}))
 }
})
const frames=[]
try{
 await page.evaluate(async()=>{
  const {step}=await import('./src/sim.js'),{beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  window.photo=({rows,tick,ticks,weather,channel})=>{
   const s=beginTrip(2,11,'refe'),w={...skies,...weather},c=calibratedRig()[channel]
   while(s.tick<tick)step(s,rows[Math.floor(s.tick/ticks)])
   const cmd=rows[tick/ticks]
   const delta=Math.hypot(s.ego.x-cmd.x,s.ego.z-cmd.z,s.ego.h-cmd.h)
   v.resetOptics();v.update(s,w)
   const image=v.sensor(s,w,c,false,null,.92)
   return {image,delta,pose:[s.ego.x,s.ego.z,s.ego.h],camera:c.name,tick,weather:w,glError:gl.getError(),finalPassCalls:r.info.render.calls,finalPassTriangles:r.info.render.triangles}
  }
 })
 for(const [label,tick,ticks,weather={},channel=0] of [
  ['approach',936,6],['entry',1248,6],['reverse',2424,24],['bend',1800,24],
  ['snow',1248,6,{hour:12.3,season:'winter',snow:.79,clouds:.85,fog:.29}],
  ['dusk',2424,24,{hour:20.9,rain:.45,season:'autumn',clouds:.42,fog:.16}],
  ['rear',2424,24,{},3],['left',2424,24,{},1]
 ]){
  const {rows}=JSON.parse(await readFile('evidence/turn-2-11-'+ticks+'.json','utf8'))
  const {image,...entry}=await page.evaluate(opts=>photo(opts),{rows,tick,ticks,weather,channel})
  assert.ok(entry.delta<1e-7)
  assert.equal(entry.glError,0)
  assert.deepEqual(errors,[])
  await writeFile(prefix+'-'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  frames.push({label,ticks,...entry})
  console.log(label,entry.delta,entry.finalPassCalls,entry.finalPassTriangles)
 }
 await writeFile(prefix+'.json',JSON.stringify({frames,errors},null,2))
}finally{await close()}
