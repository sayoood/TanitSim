import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1440,864,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 await page.click('#rig');await page.click('#opticalRig')
 const width=page.locator('#panel input[type=number]').first()
 await width.fill('960.5');await width.press('Tab')
 assert.equal(await width.inputValue(),'961')
 const download=page.waitForEvent('download')
 await page.click('#saveRig')
 const file=await download
 const text=await readFile(await file.path())
 assert.equal(JSON.parse(text).rig[0].width,961)
 await page.click('#single')
 await page.setInputFiles('#rigFile',{name:'example.json',mimeType:'application/json',buffer:text})
 await page.waitForFunction(()=>lab.rig[0].width===961)
 const report=await page.evaluate(async()=>{
  const {rigCost}=await import('./src/rig.js')
  const {skies}=await import('./src/view.js')
  const rig=[-.12,-.047].map((cornerK,i)=>({...lab.rig[i],cornerK,width:3840,height:2160}))
  const readings=[]
  const small={...lab.rig[2],width:456,height:274}
  const camera=async c=>{
   let measurement
   const bytes=await lab.view.sensor(lab.state,skies,c,true,p=>measurement=p)
   const {gain}=await measurement
   const bmp=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
   const shape=[bmp.width,bmp.height]
   bmp.close()
   const stats=lab.view.opticsStats()
   readings.push({shape,gain,bytes:bytes.length,...stats})
   return bytes
  }
  lab.render()
  lab.view.prepareRig(rigCost([small]))
  const before=await camera(small)
  lab.view.prepareRig(rigCost(rig))
  for(const c of [...rig,...rig])await camera(c)
  const after=await camera(small)
  const repeat=await camera(small)
  lab.view.prepareRig(rigCost([small]))
  const restored=await camera(small)
  lab.render()
  async function decode(jpeg){
   const b=await createImageBitmap(new Blob([jpeg],{type:'image/jpeg'}))
   const ctx=new OffscreenCanvas(b.width,b.height).getContext('2d',{willReadFrequently:true})
   ctx.drawImage(b,0,0);b.close()
   return ctx.getImageData(0,0,small.width,small.height).data
  }
  const u=await decode(before),v=await decode(after)
  let sum=0,square=0,peak=0,n=0
  for(let i=0;i<u.length;i++)if(i%4!==3){
   const d=Math.abs(u[i]-v[i])
   sum+=d;square+=d*d;peak=Math.max(peak,d);n++
  }
  const decoded={restored:before.length===restored.length&&before.every((v,i)=>restored[i]===v),meanAbs:sum/n,rmse:Math.sqrt(square/n),peak,repeat:after.length===repeat.length&&after.every((v,i)=>repeat[i]===v)}
  return {decoded,profile:lab.rig.map(c=>[c.name,c.width]),cost:rigCost(rig),readings,identical:before.length===after.length&&before.every((v,i)=>after[i]===v)}
 })
 console.log(report)
 assert.equal(report.readings.at(-2).allocations,report.readings[1].allocations)
 assert.equal(report.profile.length,6)
 assert.ok(report.decoded.meanAbs<.5&&report.decoded.repeat&&report.decoded.restored)
 for(const r of report.readings.slice(1,5)){
  assert.deepEqual(r.shape,[3840,2160])
  assert.ok(r.gain>0&&r.bytes>50000)
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/rig-check.json',JSON.stringify(report,null,2))
}finally{await close()}
