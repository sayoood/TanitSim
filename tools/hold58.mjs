// Delay a recorded reply in a private tab. No request goes to a real engine.
import {launch} from './browser.mjs'
import {unpack} from '../src/data.js'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const fixture=JSON.parse(await readFile('evidence/assist57-turn.json')).original.files[0]
const raw=await readFile(fixture.path)
assert.equal(digest(raw),fixture.sha256)
const {meta}=await unpack(new Blob([raw]))
const errors=[]
const {page,close}=await launch(1280,790,'?bench&vehicle=a6',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
})
try{
 await page.click('[data-view="front"]')
 await page.click('#settings')
 await page.selectOption('#refeControl','Short horizon + DDC')
 await page.click('#weather')
 await page.selectOption('#mainSignals','Near + far side')
 await page.click('#rig');await page.click('#brown')
 await page.evaluate(reply=>{
  const fetch0=window.fetch
  window.calls=[]
  window.fetch=(url,args)=>{
   if(!String(url).endsWith('/step/trt-graph'))return fetch0(url,args)
   const {tick,cameras}=JSON.parse(args.body)
   calls.push([tick,cameras.length])
   return new Promise((resolve,reject)=>{
    window.release=()=>resolve(new Response(JSON.stringify(reply),{headers:{'content-type':'application/json'}}))
    args.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')))
   })
  }
  window.draws=[]
  window.stats={status:0,fps:0}
  const v=lab.view,show=v.show
  v.show=function(...args){draws.push([args[0].tick,args[2]]);return show.apply(this,args)}
  for(const key of Object.keys(stats))new MutationObserver(list=>stats[key]+=list.length).observe(document.getElementById(key),{childList:true})
  lab.startTrip(9,8,'refe',0,'trt-graph',true,6,'serial')
 },meta.frames[0].result)
 const read=()=>page.evaluate(()=>({tick:lab.state.tick,frames:lab.displayFrames,draws:draws.slice(),stats:{...stats},calls:calls.slice(),label:document.getElementById('fps').textContent,paused:lab.paused}))
 const idle=async()=>{
  const a=await read()
  await page.waitForTimeout(430)
  const b=await read()
  assert.deepEqual(b,a)
  return b
 }
 await page.waitForFunction(()=>calls.length===1&&draws.length&&document.getElementById('fps').textContent==='SYNC')
 const start=await idle()
 assert.equal(start.tick,0);assert.deepEqual(start.calls,[[0,4]])
 await page.keyboard.press('1')
 await page.waitForFunction(()=>draws.at(-1)?.[1]==='drone')
 const view=await idle()
 assert.equal(view.frames,start.frames+1);assert.equal(view.draws.length,start.draws.length+1)
 await page.setViewportSize({width:1320,height:804})
 await page.waitForFunction(n=>draws.length>n,view.draws.length)
 const resize=await idle()
 assert.equal(resize.frames-view.frames,resize.draws.length-view.draws.length)
 await page.keyboard.press('p')
 await page.waitForFunction(()=>lab.paused&&document.getElementById('status').textContent.includes('Paused'))
 await page.evaluate(()=>window.release())
 await page.waitForFunction(()=>!lab.controller.abort&&!!lab.controller.last)
 const paused=await read()
 assert.equal(paused.tick,0);assert.ok(paused.paused)
 await page.keyboard.press('p')
 await page.waitForFunction(()=>calls.length===2&&draws.at(-1)?.[0]===6)
 const next=await idle()
 assert.equal(next.tick,6);assert.deepEqual(next.calls,[[0,4],[6,4]])
 await page.keyboard.press('m')
 await page.waitForFunction(()=>!lab.controller.abort&&lab.state.tick>6&&document.getElementById('fps').textContent.includes('FPS'))
 const takeover=await read()
 assert.equal(takeover.calls.length,2)
 assert.deepEqual(errors,[])
 await writeFile('evidence/hold58.json',JSON.stringify({start,view,resize,paused,next,takeover,errors},null,2))
 console.log(start.stats,next.calls,takeover.tick,takeover.label)
}finally{await close()}
