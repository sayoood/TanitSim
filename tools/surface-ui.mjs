// Verify exposed selector, preset changes, lock and archive round trip.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1504,914,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
try{
 const results=[]
 await page.evaluate(()=>{lab.reset(2);lab.chooseView('front');lab.setMode(1);lab.advance(420);lab.render()})
 await page.click('#weather')
 assert.equal(await page.inputValue('#orchardSurfaces'),'Curve wear')
 for(const v of ['Original','Curve wear']){
  await page.selectOption('#orchardSurfaces',v)
  await page.click('#snow')
  assert.equal(await page.inputValue('#orchardSurfaces'),v)
  await page.evaluate(()=>lab.render())
  if(v==='Curve wear')await page.screenshot({path:'evidence/surface-control-41.jpg',quality:94})
  await page.evaluate(()=>{lab.startRecording();lab.advance(18)})
  await page.click('#weather')
  assert.equal(await page.isDisabled('#orchardSurfaces'),true)
  const result=await page.evaluate(async()=>{
   const saved=await lab.stopRecording()
   await lab.openRun(saved.blob)
   const {rows,meta}=lab.clip
   await lab.seek(rows.length-1)
   lab.render()
   const end=lab.clip.current.weather.orchardWear
   await lab.seek(0)
   lab.render()
   const start=lab.clip.current.weather.orchardWear
   const values=meta.frames.map(f=>f.weather.orchardWear)
   lab.exitReplay()
   return {build:meta.build,header:meta.orchardWear,start,end,values}
  })
  assert.ok(result.values.length>2)
  assert.ok([result.header,result.start,result.end,...result.values].every(b=>b===(v==='Curve wear')))
  results.push({setting:v,...result})
  await page.click('#weather')
 }
 assert.deepEqual(errors,[])
 console.log(results)
 await writeFile('evidence/surface-control-41.json',JSON.stringify({results,errors},null,2))
}finally{await close()}
