// Score the vision module on recorded, unaltered C1 JPEGs. Ground truth
// stays in this Node process. Only lens calibration and bytes go to Chrome.
import {chromium} from 'playwright-core'
import {serve} from '../server.mjs'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import {brakeStep} from '../src/signal-assist.js'
import {egoSize} from '../src/catalog.js'
import assert from 'node:assert/strict'
const server=serve(0)
await once(server,'listening')
const b=await chromium.launch({channel:'chrome',headless:true})
const page=await b.newPage()
const detail={}
try{
 const url='http://127.0.0.1:'+server.address().port+'/'
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><title>Signal evaluation</title>'}))
 await page.goto(url)
 const assisted=process.argv.includes('--assisted')
 const stock=process.argv.includes('--stock')
 assert.ok(!stock||!assisted)
 const ids=assisted||stock?['signal','turn'].filter(id=>process.argv.includes(id)||process.argv.includes('--all')):process.argv.includes('--all')?['signal','turn','follow','circle','bends','unmarked','q4']:['signal','turn']
 for(const id of ids){
  const r=JSON.parse(await readFile('evidence/'+(assisted||stock?'assist57-':'quick54-')+id+'.json'))[stock?'original':'updated']
  let carry=null,first=null
  const logs=[]
  for(const z of r.files){
   const raw=await readFile(z.path)
   assert.equal(digest(raw),z.sha256)
   const {meta,files}=await unpack(new Blob([raw]))
   const obs=meta.frames.filter(f=>f.result)
   if(!logs.length)await page.evaluate(async c=>{
    window.scan=(await import('./src/signal-assist.js')).jpegReader(c)
   },meta.rig[0])
   for(let i=0;i<obs.length;i+=16){
    const records=obs.slice(i,i+16)
    const result=await page.evaluate(async frames=>{
     const rows=[]
     for(const frame of frames){
      const start=performance.now()
      const y=await scan(Uint8Array.fromBase64(frame))
      rows.push({...y,ms:performance.now()-start})
     }
     return rows
    },records.map(f=>Buffer.from(files[f.paths.CAM_F0]).toString('base64')))
    for(const [j,f] of records.entries()){
     const row=r.frames.find(x=>x.tick===f.tick)
     const {tick,v,margin,color}=row
     if(assisted){
      const seen=f.result.plan.cameraBrake
      assert.equal(result[j].color,seen.color)
      assert.deepEqual(result[j].heads,seen.heads)
      assert.equal(result[j].line,seen.line)
     }
     if(stock&&!first){
      // A matched-input check ends on the first change. Subsequent
      // unassisted imagery cannot predict a counterfactual drive.
      const {steer,throttle,brake}=f.result
      const {trace,applied}=brakeStep(carry,result[j],f.ego.v,egoSize(f.ego)[2]/2,{steer,throttle,brake})
      carry=trace.state
      assert.equal(applied.steer,steer)
      if(throttle!==applied.throttle||brake!==applied.brake)
       first={tick,v,margin,truth:color,trace,applied}
     }
     logs.push({tick,v,margin,truth:color,...result[j]})
    }
   }
  }
  assert.equal(logs.length,r.result.count)
  const red=logs.filter(f=>f.truth==='red'&&f.margin>=0&&f.margin<22)
  const summary={frames:logs.length,red:red.length,redFound:red.filter(x=>x.color==='red').length,
   pairs:logs.filter(x=>x.heads).length,stripes:logs.filter(x=>x.line!=null).length}
  console.log(id,summary)
  detail[id]={logs,summary,...(stock?{first}:{})}
 }
 assert.ok(ids.length)
 const out=stock?'evidence/shadow57-'+ids.join('-')+'.json':assisted?'evidence/recheck57-'+ids.join('-')+'.json':process.argv.includes('--all')?'evidence/signal57-pixels.json':'probe57.json'
 await writeFile(out,JSON.stringify(detail))
}finally{await b.close();server.close()}
