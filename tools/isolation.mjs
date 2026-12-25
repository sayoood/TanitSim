// Confirm adjacent views/exposures cannot leave content in the shared canvas.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1440,874,'?test')
try{
 const results=await page.evaluate(async()=>{
  const {skies}=await import('./src/view.js'),{camera}=await import('./src/data.js')
  lab.setMode(1);lab.reset(9);lab.advance(1470);lab.render()
  const {view,state}=lab
  const gl=view.renderer.getContext(),frames=[],c=camera()
  const w={...skies,hour:7.18,azimuth:-12,fog:.24,clouds:.04}
  for(const quality of ['Balanced','Eco']){
   lab.setQuality(quality)
   for(const worker of [false,true]){
    let prev=null,reference=null
    for(const [i,yaw] of [0,90,0,-80,0,180,0,0,0,0].entries()){
     view.update(state,w)
     const job=view.sensor(state,w,{...c,yaw,exposure:yaw===0?1:yaw===90?4:.1},worker)
     if(yaw!==0){await job;continue}
     // Chrome may clear its drawing buffer while the JPEG worker runs.
     const pixels=new Uint8Array(4*c.width*c.height)
     gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
     const data=await job
     const bytes=typeof data==='string'?Uint8Array.from(atob(data.split(',')[1]),a=>a.charCodeAt(0)):data
     let changed=0,peak=0
     if(prev)for(let k=0;k<pixels.length;k++)if(prev[k]!==pixels[k]){
      changed++;peak=Math.max(peak,Math.abs(prev[k]-pixels[k]))
     }
     const same=reference===null||reference.length===bytes.length&&reference.every((a,k)=>a===bytes[k])
     frames.push({quality,worker,index:i,bytes:bytes.length,same,changed,peak,error:gl.getError()})
     if(!prev){prev=pixels;reference=bytes}
    }
   }
  }
  return frames
 })
 await writeFile('evidence/camera-isolation.json',JSON.stringify(results,null,2))
 const errors=results.filter(a=>(!a.same&&!a.changed)||a.peak>1||a.changed>10||a.error)
 console.log('identical JPEGs',results.filter(x=>x.same).length,'of',results.length,'different raw pixels or JPEGs',results.filter(x=>!x.same||x.changed))
 assert.equal(errors.length,0)
}finally{await close()}
