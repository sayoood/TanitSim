import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before')
const prefix='evidence/light-'+(legacy?'26':'28')
const errors=[]
const {page,close}=await launch(1600,964,'?test',async page=>{
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
 if(legacy)for(const path of ['world','pavement','plaza','lighting','view','sky','orchard','slush','expressway','daylight','furniture','verge']){
  const body=await readFile('checkpoint26/src/'+path+'.js','utf8')
  await page.route('**/src/'+path+'.js',r=>r.fulfill({contentType:'text/javascript',body}))
 }
})
const frames=[]
const autumn={hour:14.8,azimuth:84,season:'autumn',clouds:.32,fog:.13}
const winter={hour:11.4,season:'winter',clouds:.92,fog:.38,snow:.85}
const night={hour:22.3,fog:.21,season:'winter',clouds:.55}
const views={
 kerb:[0,280,{...autumn,azimuth:56}],ice:[13,576,{hour:12.45,clouds:.023,season:'winter'}],autumn:[0,96,autumn],market:[0,646,autumn],central:[0,186,{}],
 clear:[13,554,{hour:13,season:'winter',clouds:.07}],
 pass:[14,385,{hour:14.1,season:'autumn'}],avenue:[0,320,night],
 crossing:[0,890,night],bridge:[8,385,night],rain:[0,712,{...night,rain:.6}],
 powder:[14,385,winter],snow:[0,264,winter],motorway:[13,554,winter]
}
try{
 await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {renderer,cam}=lab.view,gl=renderer.getContext()
  window.shot=([zone,tick,weather],perf=false)=>{
   const s=createSim(zone),w={...skies,...weather},v=lab.view
   while(s.tick<tick)step(s,pilot(s))
   Object.assign(lab.state,s)
   lab.configure(w);lab.chooseView('front');lab.render()
   const stats={tick:s.tick,contacts:s.contacts,meters:s.meters,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,
    calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,
    glError:gl.getError(),x:s.ego.x,z:s.ego.z,cam:cam.position.toArray(),weather:w}
   if(!perf)return {jpg:document.getElementById('world').toDataURL('image/jpeg',.965),...stats}
   const pixels=new Uint8Array(4)
   function batch(n){
    for(let i=0;i<n;i++){step(s,pilot(s));v.update(s,w);v.show(s,w,'front')}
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
  await writeFile(prefix+'-'+key+'.jpg',Buffer.from(jpg.split(',')[1],'base64'))
  console.log(key,details.tick,details.calls,details.triangles)
 }
 const measurements={}
 for(const key of ['autumn','clear','avenue','snow']){
  const perf=await page.evaluate(a=>shot(a,true),views[key])
  assert.equal(perf.glError,0)
  assert.deepEqual(errors,[])
  measurements[key]=perf
  console.log(key,perf.fps,perf.resolution)
 }
 await writeFile(prefix+'.json',JSON.stringify({frames,measurements},null,2))
}finally{await close()}
