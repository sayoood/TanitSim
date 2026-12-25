// Test the browser's real decoder against the legacy conversion on each stored JPEG.
import {chromium} from 'playwright-core'
import {serve} from '../server.mjs'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
const server=serve(0)
try{
 await once(server,'listening')
 const page=await browser.newPage()
 await page.goto('http://127.0.0.1:'+server.address().port+'/src/build.js')
 await page.evaluate(()=>document.body.innerHTML='<input multiple type=file>')
 const name='evidence/REFe-nav-0-7-trt-graph-fast'
 const runs=[]
 const pairs=[]
 for(const s of ['','-32']){
  const frames=[]
  const counts={images:0,bytes:0,matchedBoth:0,parts:[],controls:0}
  for(let i=1;i<=3;i++){
   const path=name+s+'-'+i+'.zip'
   await page.setInputFiles('input',path)
   const result=await page.evaluate(async()=>{
    const {unpack,decodeURL}=await import('/src/data.js')
    if(!Uint8Array.fromBase64)throw Error('Missing native decoder')
    const hash=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)).toHex()
    const archive=document.querySelector('input').files[0]
    const {meta,files}=await unpack(archive)
    const pair=[]
    const result={sha256:await hash(await archive.arrayBuffer()),images:0,bytes:0,controls:0,frames:[]}
    for(const f of meta.frames){
     const images={},urls=[]
     for(const [camera,path] of Object.entries(f.paths)){
      const raw=files[path],base64=raw.toBase64()
      const url='data:image/jpeg;base64,'+base64
      urls.push(url)
      const decoded=decodeURL(url)
      const legacy=Uint8Array.from(atob(base64),c=>c.charCodeAt(0))
      if(decoded.length!==raw.length||legacy.length!==raw.length)throw Error('Size mismatch')
      for(let j=0;j<raw.length;j++)if(raw[j]!==decoded[j]||raw[j]!==legacy[j])throw Error('Byte mismatch')
      result.images++
      result.bytes+=raw.length
      images[camera]=await hash(raw)
     }
     if(urls.length===4&&pair.length<16){
      const convert=u=>Uint8Array.from(atob(u.slice(u.indexOf(',')+1)),c=>c.charCodeAt(0))
      const read=fn=>{
       const begin=performance.now()
       const out=urls.map(fn)
       return [performance.now()-begin,out]
      }
      const first=pair.length%4===0||pair.length%4===3
      const [[a,left],[b,right]]=first?[read(decodeURL),read(convert)]:[read(convert),read(decodeURL)].reverse()
      for(let j=0;j<4;j++)if(left[j].length!==right[j].length||!left[j].every((v,k)=>v===right[j][k]))throw Error('Different decoder result')
      pair.push({tick:f.tick,nativeFirst:first,nativeMs:a,legacyMs:b})
     }
     const r=f.result
     if(r)result.controls++
     result.frames.push({tick:f.tick,images,ego:f.ego,controls:r?[r.steer,r.throttle,r.brake]:null,proposal:r?.plan.index})
    }
    result.pair=pair
    return result
   })
   for(const row of result.pair)pairs.push({path,...row})
   counts.parts.push({file:path,sha256:result.sha256})
   counts.images+=result.images
   counts.matchedBoth+=result.images
   counts.bytes+=result.bytes
   counts.controls+=result.controls
   frames.push(...result.frames)
   console.log(path,result.images)
  }
  counts.states=frames.length
  runs.push({counts,frames})
 }
 assert.equal(runs[0].counts.images,988)
 assert.equal(runs[1].counts.images,992)
const [a,b]=runs
const field=k=>a.frames.findIndex((f,i)=>JSON.stringify(f[k])!==JSON.stringify(b.frames[i]?.[k]))
const first=field('images')
const firstDiff=k=>a.frames[field(k)]?.tick??null
const summary={runs:runs.map(r=>r.counts),firstJPEG:firstDiff('images'),firstControl:firstDiff('controls'),
 firstEgo:firstDiff('ego'),firstProposal:firstDiff('proposal'),differentAtFirst:[]}
if(first>=0){
 const x=a.frames[first],y=b.frames[first]
 for(const [camera,digest] of Object.entries(x.images))if(y.images[camera]!==digest)
  summary.differentAtFirst.push({camera,original:digest,repeat:y.images[camera]})
}
const stats=k=>{
 const x=pairs.map(p=>p[k]).sort((a,b)=>a-b)
 return {median:(x[47]+x[48])/2,p95:x[90]+.25*(x[91]-x[90])}
}
assert.equal(pairs.length,96)
summary.paired={sets:pairs.length,native:stats('nativeMs'),legacy:stats('legacyMs'),faster:pairs.filter(p=>p.nativeMs<p.legacyMs).length}
console.log(summary)
await writeFile('evidence/decoder-pairs-32.json',JSON.stringify({summary:summary.paired,pairs}))
await writeFile('evidence/bytes-check.json',JSON.stringify(summary,null,2))

}finally{await browser.close();server.close()}
