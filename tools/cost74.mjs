import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const ref=process.argv.includes('--ref')
const label=ref?'old':process.argv.includes('--installed')?'installed':'stage'
const sha=b=>createHash('sha256').update(b).digest('hex')
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref){
  const archive=JSON.parse(await readFile(new URL('./display-73.json',import.meta.url)))
  for(const [name,{body,sha256}] of Object.entries(archive)){
   assert.equal(sha(body),sha256)
   await p.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
  }
 }
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 const measured=await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js'),{camera}=await import('./src/data.js')
  const {skies,droneDefault}=await import('./src/view.js'),{build}=await import('./src/build.js')
  const v=lab.view,w={...skies,hour:14.2},gl=v.renderer.getContext()
  const adapter=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  const c={...camera('Front',0,0,0),width:1280,height:720,yaw:0,fov:92,up:1.55,pitch:-2}
  const sizes={},samples={}
  for(const name of ['drone','jpeg']){
   v.resetOptics()
   const s=createSim(0,{...lab.state.cfg,egoModel:'q4'})
   const list=[]
   const raf=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())))
   // Wait for real animation callbacks on the display run. JPEG readback
   // already synchronizes with the GPU, so do not throttle the sensor run.
   let prior=await raf()
   for(let i=0;i<360;i++){
    const t=performance.now()
    step(s,pilot(s));v.update(s,w)
    if(name==='drone')v.show(s,w,'drone',droneDefault)
    else v.sensor(s,w,c)
    const end=name==='drone'?await raf():performance.now()
    const {calls,triangles}=v.renderer.info.render
    list.push([s.tick,s.ego.x,s.ego.z,s.ego.v,s.contacts,calls,triangles,end-(name==='drone'?prior:t)])
    prior=end
   }
   samples[name]=list
   sizes[name]=[gl.drawingBufferWidth,gl.drawingBufferHeight]
  }
  return {adapter,build,sizes,samples}
 })
 assert.deepEqual(errors,[])
 for(const [name,rows] of Object.entries(measured.samples)){
  assert.equal(rows.length,360)
  assert.ok(rows.every((r,i)=>r[0]===i+1&&r[4]===0&&r[7]>0))
  const t=rows.slice(120).map(r=>r[7]).sort((a,b)=>a-b)
  console.log(measured.build,name,measured.sizes[name],t[119],t[227],240000/t.reduce((a,b)=>a+b,0))
 }
 await writeFile('evidence/cost74-'+label+'.json',JSON.stringify({...measured,errors}))
}finally{await close()}
