import {chromium} from 'playwright-core'
import {once} from 'node:events'
import {serve} from '../server.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import {rearOffset} from '../src/catalog.js'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'

const digest=b=>createHash('sha256').update(b).digest('hex')
const json=b=>JSON.parse(new TextDecoder().decode(b))
export async function decoder109(){
 const server=serve(0)
 await once(server,'listening')
 let browser
 try{
  browser=await chromium.launch({channel:'chrome',headless:true})
  const page=await browser.newPage()
  const url='http://127.0.0.1:'+server.address().port+'/'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><title>Road test</title>'}))
  await page.goto(url)
  return {close:async()=>{await browser.close();server.close()},async scan(cam,rear,jpegs,divider=false){
   await page.evaluate(async({cam,rear,divider})=>{
    window.scan109=(await import('./src/road-probe.js')).probeJPEG(cam,rear,divider)
   },{cam,rear,divider})
   const result=[]
   for(let i=0;i<jpegs.length;i+=20){
    const r=await page.evaluate(async batch=>{
     const out=[]
     for(const frame of batch){
      const t=performance.now(),probe=await scan109(Uint8Array.fromBase64(frame))
      out.push({probe,ms:performance.now()-t})
     }
     return out
    },jpegs.slice(i,i+20).map(b=>Buffer.from(b).toString('base64')))
    result.push(...r)
   }
   return result
  }}
 }catch(err){await browser?.close();server.close();throw err}
}

export const historical=['quick54-signal','quick54-turn','quick54-follow','quick54-unmarked','quick54-bends','quick54-circle','quick54-q4','assist57-turn','assist57-signal','q4-58-turn','tires59-turn']
export const pairs=['mill','vision'].flatMap(n=>['day','night'].map(t=>'drive108-'+n+'-installed-'+t+'-new'))
export function inputs(name){
 if(name.startsWith('obstacles')||name.startsWith('drive')){
  const raw=readFileSync('evidence/'+name+'.zip')
  const files=unzipSync(raw,{filter:f=>name.startsWith('obstacles')||f.name==='manifest.json'||f.name.endsWith('CAM_F0.jpg')})
  const {rows,cam,rig}=json(files['manifest.json'])
  const jpegs=rows.map(r=>{
   const b=files[r.path??r.tick+'-CAM_F0.jpg']
   assert.equal(digest(b),r.path?r.sha:r.sha.CAM_F0)
   return b
  })
  return {hashes:[digest(raw)],rows,cam:cam??rig[0],rear:1.324,jpegs}
 }
 assert.ok(historical.includes(name))
 const data=JSON.parse(readFileSync('evidence/'+name+'.json')).updated
 const rows=[],jpegs=[],hashes=[]
 let cam,rear
 for(const part of data.files){
  const raw=readFileSync(part.path)
  assert.equal(digest(raw),part.sha256);hashes.push(part.sha256)
  const files=unzipSync(raw)
  const meta=json(files['manifest.json'])
  cam??=meta.rig[0];assert.deepEqual(cam,meta.rig[0])
  for(const f of meta.frames.filter(f=>f.result)){
   rear??=rearOffset(f.ego)
   assert.equal(rear,rearOffset(f.ego))
   rows.push({tick:f.tick,ego:{vx:f.ego.v},answer:f.result,model:f.ego.model,navigation:f.nav})
   jpegs.push(files[f.paths.CAM_F0])
  }
 }
 assert.equal(rows.length,data.result.count)
 return {hashes,cam,rear,jpegs,rows}
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const engine=await decoder109()
 try{
  const args=process.argv.slice(2)
  const keys=args.includes('--obstacles')?['obstacles109-'+(args.includes('--holdout')?'extra-':'')+(args.includes('--installed')?'installed':'stage')]:args.includes('--history')?historical:pairs
  for(const key of keys){
   const {cam,rear,hashes,jpegs}=inputs(key)
   const results=await engine.scan(cam,rear,jpegs)
   writeFileSync('evidence/probes109-'+key+'.json',JSON.stringify({hashes,results}))
   console.log(key,results.length,results.filter(r=>r.probe.lane).length,results.filter(r=>r.probe.signal.color==='red').length)
  }
 }finally{await engine.close()}
}
