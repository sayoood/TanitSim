// Encode the same lossless 8-bit RGB twice. No second WebGL pass.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1280,790,'?test',async p=>p.on('pageerror',err=>errors.push(String(err))))
try{
 const root=process.env.TANI_INSTALL||'.'
 await page.setInputFiles('#upload',root+'/evidence/REFe-nav-serial42-0-7-trt-graph-fast-ticks6-1.zip')
 await page.waitForFunction(()=>lab.clip?.rows.length>120)
 const stats=await page.evaluate(async()=>{
  const {jpegPool}=await import('./src/sync-jpeg.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {decodeURL}=await import('./src/data.js')
  const rig=calibratedRig(),view=lab.view,pool=jpegPool()
  const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
  const original=HTMLCanvasElement.prototype.toDataURL
  const alternate=new OffscreenCanvas(960,512)
  const cc=alternate.getContext('2d',{alpha:false})
  let pixels=null
  HTMLCanvasElement.prototype.toDataURL=function(...params){
   const url=original.apply(this,params)
   if(this.width===960&&this.height===512&&params[0]==='image/jpeg'){
    pixels=this.getContext('2d').getImageData(0,0,960,512)
   }
   return url
  }
  const rows=[]
  try{
   for(let j=0;j<60;j++){
    await lab.seek(j*2)
    const s=lab.clip.current,w=s.weather
    if(s.tick!==j*6)throw Error('Missing archived pose')
    view.update(s,w)
    const work=[]
    for(const c of rig){
     pixels=null
     const bytes=decodeURL(view.sensor(s,w,c,false,null,.92))
     if(!pixels)throw Error('Missing lossless source')
     const input=pixels
     cc.putImageData(input,0,0)
     const copy=cc.getImageData(0,0,960,512)
     const parallel=pool.capture(alternate,.92)
     work.push(Promise.all([sha(input.data),sha(copy.data),sha(bytes),parallel.then(sha)]).then(([rgb,replica,serial,worker])=>
       ({tick:s.tick,camera:c.name,rgb,replica,serial,worker})))
    }
    rows.push(...await Promise.all(work))
   }
  }finally{HTMLCanvasElement.prototype.toDataURL=original}
  return {rows,build:lab.clip.meta.build,retries:pool.retries}
 })
 const summary={pairs:stats.rows.length,samePixels:stats.rows.filter(r=>r.rgb===r.replica).length,sameJPEG:stats.rows.filter(r=>r.serial===r.worker).length}
 console.log(summary)
 await writeFile('evidence/same-rgb-42.json',JSON.stringify({summary,...stats,errors},null,2))
 assert.deepEqual(errors,[])
 assert.equal(summary.pairs,240)
 assert.equal(summary.samePixels,240)
 assert.equal(summary.sameJPEG,240)
}finally{await close()}
