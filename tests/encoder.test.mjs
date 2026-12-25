import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {createSim} from '../src/sim.js'
import {camera,Recording} from '../src/data.js'

test('overlapping JPEG jobs retry their original image once and release every bitmap',async()=>{
 const results=new Map(),painted=[],closed=[]
 let first=true
 class OffscreenCanvas{
  constructor(width,height){this.width=width;this.height=height}
  getContext(){return {drawImage:b=>{this.current=b.id;painted.push(b.id)}}}
  async convertToBlob(){
   const captured=this.current
   const fail=captured===3||captured===1&&first
   if(captured===1)first=false
   return {async arrayBuffer(){
    if(fail)throw new DOMException('read failed','NotReadableError')
    return Uint8Array.of(captured).buffer
   }}
  }
 }
 const self={postMessage:r=>results.set(r.id,r)}
 runInNewContext(await readFile(new URL('../src/encode.js',import.meta.url),'utf8'),{self,OffscreenCanvas,setTimeout})
 await Promise.all([1,2,3].map(id=>self.onmessage({data:{id,bitmap:{id,width:128,height:72,close:()=>closed.push(id)}}})))
 assert.deepEqual(painted,[1,2,3,1,3])
 assert.deepEqual(closed.sort(),[1,2,3])
 for(const id of [1,2])assert.equal(new Uint8Array(results.get(id).buffer)[0],id)
 assert.equal(results.get(1).retried,true)
 assert.equal(results.get(2).retried,false)
 assert.match(results.get(3).error,/JPEG read · NotReadableError/)
})

test('a permanently unreadable image identifies its source and cannot produce a partial ZIP',async()=>{
 const sim=createSim(0),r=new Recording(sim,[camera('front')],'Route pilot',[])
 r.push(sim,{hour:12},null,{front:Promise.reject(Error('JPEG read · NotReadableError'))})
 await assert.rejects(r.zip('encoder error'),/front\/000000000.jpg · JPEG read · NotReadableError/)
 assert.equal(r.queuedBytes,0)
})
