// Paired driving workload. Start each 3-second view from the same clock and state.
// An explicit 1-pixel fence after each six frames drains queued work.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1600,964,'?test',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 const stats=await page.evaluate(async()=>{
  const {step,pilot}=await import('./src/sim.js'),{beginTrip}=await import('./src/navigator.js')
  const {skies,droneDefault}=await import('./src/view.js')
  const v=lab.view,r=v.renderer,gl=r.getContext(),pixel=new Uint8Array(4)
  const weather={...skies,season:'autumn',windscreen:true,streetReflections:true,sideLighting:true}
  v.update(beginTrip(0,7,'pilot',{egoModel:'a6'}),weather)
  if(!await v.driver.ready)throw Error('Cabin grain missing')
  const out=[]
  const fence=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  function measure(quality,mode,index){
   v.resize(quality)
   const start=()=>beginTrip(0,7,'pilot',{egoModel:'a6',orbitPreview:true})
   const draw=s=>{
    step(s,pilot(s))
    v.update(s,weather);v.show(s,weather,mode,{...droneDefault,cabinIndex:index})
   }
   const warm=start()
   for(let j=0;j<20;j++)draw(warm)
   fence()
   const s=start(),ms=[]
   let renders=0
   const render=r.render
   r.render=function(scene,cam){if(scene===v.scene)renders++;return render.apply(this,arguments)}
   for(let i=0;i<30;i++){
    const t=performance.now()
    for(let k=0;k<6;k++)draw(s)
    fence()
    ms.push((performance.now()-t)/6)
   }
   r.render=render
   const sorted=[...ms].sort((a,b)=>a-b)
   out.push({quality,mode,index,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,rendersPerFrame:renders/180,tick:s.tick,contacts:s.contacts,
    medianMs:(sorted[14]+sorted[15])*.5,p95Ms:sorted[28],meanFps:30000/ms.reduce((a,b)=>a+b),ms,err:gl.getError()})
  }
  for(const mode of ['front','drone','cabin'])measure('Balanced',mode,0)
  measure('Balanced','cabin',1)
  measure('Balanced','cabin',2)
  measure('Eco','cabin',0)
  measure('Ultra','cabin',0)
  return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
   build:(await import('./src/build.js')).build,out}
 })
 assert.deepEqual(errors,[])
 assert.ok(stats.out.every(x=>x.err===0&&x.tick===180&&x.contacts===0))
 console.table(stats.out.map(({ms,...x})=>x))
 await writeFile('evidence/a6-51-cost.json',JSON.stringify(stats,null,2))
}finally{await close()}
