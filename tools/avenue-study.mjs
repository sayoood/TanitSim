import {launch} from './browser.mjs'
import {avenueReference} from './avenue-reference.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before')
const repeat=process.argv.includes('--repeat')
const prefix='evidence/avenue-'+(legacy?'42':'43')+(repeat?'-repeat':'')
const errors=[]
const {page,close}=await launch(1600,964,'?test',async page=>{
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
 await avenueReference(page,legacy?42:43)
})
const frames=[]
const autumn={hour:14.8,azimuth:84,season:'autumn',clouds:.32,fog:.13}
const winter={hour:11.4,season:'winter',clouds:.92,fog:.38,snow:.85}
const night={hour:22.3,fog:.21,season:'winter',clouds:.55}
const views={
 autumn:[0,96,autumn],kerb:[0,280,{...autumn,azimuth:56}],market:[0,646,autumn],
 canopy:[0,510,{...autumn,azimuth:63,hour:15.8}],winter:[0,96,winter],snow:[0,264,winter],
 clear:[0,186,{}],avenue:[0,320,night],crossing:[0,890,night],
 amber:[0,96,night],highway:[13,554,{hour:13,season:'winter',clouds:.07}],
 countryside:[14,385,winter]
}
try{
 await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js'); const {impressions}=await import('./src/imprints.js')
  const {renderer,cam}=lab.view,gl=renderer.getContext()
  window.shot=([zone,tick,weather],perf=false)=>{
   const s=createSim(zone),w={...skies,...weather},v=lab.view
   while(s.tick<tick){step(s,pilot(s));impressions(s,w.snow)}
   Object.assign(lab.state,s)
   lab.configure(w);lab.chooseView('front');lab.render()
   const stats={tick:s.tick,contacts:s.contacts,meters:s.meters,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,
    glError:gl.getError(),x:s.ego.x,z:s.ego.z,cam:cam.position.toArray(),weather:w}
   if(!perf)return {jpg:document.getElementById('world').toDataURL('image/jpeg',.965),...stats}
   const pixels=new Uint8Array(4)
   function batch(n){
    for(let i=0;i<n;i++){step(s,pilot(s));impressions(s,w.snow);v.update(s,w);v.show(s,w,'front')}
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   }
   batch(30)
   const start=performance.now(),times=[]
   for(let i=0;i<32;i++){const t=performance.now();batch(6);times.push((performance.now()-t)/6)}
   const elapsed=performance.now()-start
   return {msPerFrame:times,frames:192,elapsed,fps:192000/elapsed,quality:'Balanced',view:'front',resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],contacts:s.contacts,glError:gl.getError()}
  }
 })
 for(const [key,pose] of Object.entries(views)){
  const {jpg,...details}=await page.evaluate(a=>shot(a),pose)
  assert.equal(details.glError,0)
  assert.equal(details.contacts,0)
  assert.deepEqual(errors,[])
  frames.push({key,...details})
  if(!repeat)await writeFile(prefix+'-'+key+'.jpg',Buffer.from(jpg.split(',')[1],'base64'))
  console.log(key,details.tick,details.calls,details.triangles)
 }
 const measurements={}
 const tests=['autumn','clear','avenue','snow']
 if(repeat){
  for(const key of tests)await page.evaluate(a=>shot(a,true),views[key])
  tests.push(...[...tests].reverse())
 }
 for(const key of tests){
  const perf=await page.evaluate(a=>shot(a,true),views[key])
  assert.equal(perf.glError,0)
  assert.deepEqual(errors,[])
  measurements[measurements[key]?key+'Second':key]=perf
  console.log(key,perf.fps,perf.resolution)
 }
 await writeFile(prefix+'.json',JSON.stringify({frames,measurements},null,2))
}finally{await close()}

