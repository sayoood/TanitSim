// Diagnose rendering and JPEG variability independently at fixed recorded poses.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1280,790,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
try{
 const base='evidence/REFe-nav-0-7-trt-graph-fast'
 await page.setInputFiles('#upload',base+'-1.zip')
 await page.waitForFunction(()=>lab.clip?.rows.length>100)
 const rows=await page.evaluate(async()=>{
  const {calibratedRig}=await import('./src/calibrated.js')
  const {decodeURL}=await import('./src/data.js')
  const v=lab.view,rig=calibratedRig(),rows=[]
  const sha=async input=>new Uint8Array(await crypto.subtle.digest('SHA-256',input)).toHex()
  const original=HTMLCanvasElement.prototype.toDataURL
  let pixels
  HTMLCanvasElement.prototype.toDataURL=function(...args){
   const url=original.apply(this,args)
   if(this.width===960&&this.height===512&&args[0]==='image/jpeg'){
    const ctx=this.getContext('2d')
    pixels=ctx.getImageData(0,0,this.width,this.height).data
   }
   return url
  }
  try{
   for(const tick of [0,6,12,18,24,90,120,240]){
    await lab.seek(tick/3)
    const s=lab.clip.current,w=s.weather
    if(s.tick!==tick)throw Error('Incorrect replay tick')
    const first=[]
    for(let i=0;i<6;i++){
     v.update(s,w)
     const jobs=[]
     for(const [j,c] of rig.entries()){
      pixels=null
      const encoded=decodeURL(v.sensor(s,w,c,false,null,.92))
      const p=pixels
      if(!p)throw Error('Missing lossless camera pixels')
      const row={tick,i,c:c.name}
      const original=first[j]??=p
      let changed=0,peak=0
      for(let k=0;k<p.length;k+=4){
       const d=Math.max(Math.abs(p[k]-original[k]),Math.abs(p[k+1]-original[k+1]),Math.abs(p[k+2]-original[k+2]))
       if(d){changed++;peak=Math.max(d,peak)}
      }
      Object.assign(row,{changed,peak})
      jobs.push(Promise.all([sha(p),sha(encoded)]).then(([rgb,jpeg])=>Object.assign(row,{rgb,jpeg})))
      rows.push(row)
     }
     await Promise.all(jobs)
    }
   }
  }finally{HTMLCanvasElement.prototype.toDataURL=original}
  return rows
 })
 const refs=new Map()
 for(const r of rows)if(!r.i)refs.set(r.tick+r.c,r)
 const differences=rows.filter(r=>r.rgb!==refs.get(r.tick+r.c).rgb)
 const inconsistent=rows.filter(r=>r.jpeg!==refs.get(r.tick+r.c).jpeg)
 const pairs=new Map(),faults=[]
 for(const r of rows){
  if(pairs.has(r.rgb)&&pairs.get(r.rgb)!==r.jpeg)faults.push(r)
  pairs.set(r.rgb,r.jpeg)
 }
 const summary={draws:rows.length,repeats:rows.length-refs.size,differentPixels:differences.length,differentJPEGs:inconsistent.length,identicalRGBdifferentJPEG:faults.length,peakPixels:Math.max(...rows.map(r=>r.changed)),maxChannel:Math.max(...rows.map(r=>r.peak))}
 console.log(summary,rows.filter(r=>r.tick===18&&r.i===0).map(r=>[r.c,r.jpeg]))
 await writeFile('evidence/repeated-32.json',JSON.stringify({summary,rows,errors}))
 assert.deepEqual(errors,[])
}finally{await close()}
