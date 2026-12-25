// Fine structure of the filmed streets: the file, and the choice of the film pictures for an eye.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {choose,chooseExtra,parseDetail} from '../src/real-detail.js'
// a straight drive to the north, 1.2 m per picture, 10 pictures per second
const items=Array.from({length:60},(_,i)=>({x:0,y:1.3,z:-1.2*i,fx:0,fz:-1,t:i*.1})),sum=l=>l.filter(q=>q.w!==.012).reduce((a,q)=>a+q.w,0)
test('replay takes the film pictures before and after the moment',()=>{
 const l=choose(items,0,1.3,-1.2*10.25,0,-1,1.025);assert.deepEqual(l.slice(0,2).map(q=>q.i),[10,11]);assert.ok(Math.abs(l[0].w-.75)<1e-6&&Math.abs(l[1].w-.25)<1e-6);assert.ok(l.length>=3&&l.length<=4)
})
test('at the exact place of a film picture only this picture counts',()=>{const l=choose(items,0,1.3,-12,0,-1,1);assert.equal(l[0].i,10);assert.ok(l[0].w>.999)})
test('beside the filmed way the nearest pictures are taken, without a jump while driving',()=>{
 let last=null;for(let z=-6;z>-40;z-=.02){const w=new Map(choose(items,2.2,1.5,z,0,-1).map(q=>[q.i,q.w]));assert.ok(Math.abs(sum([...w].map(([i,w])=>({i,w})))-1)<1e-6);if(last)for(const k of new Set([...w.keys(),...last.keys()]))assert.ok(Math.abs((w.get(k)??0)-(last.get(k)??0))<.05,z+' '+k);last=w}
})
test('painted views fade in and out without a jump',()=>{
 const views=Array.from({length:12},(_,i)=>({x:3*i,y:1.3,z:0,fx:Math.sin(i),fz:-Math.cos(i)}));let last=new Map;for(let x=0;x<33;x+=.02){const w=new Map(chooseExtra(views,x,1.3,.5,Math.sin(x/3),-Math.cos(x/3)).map(q=>[q.i,q.w]));if(x>0)for(const k of new Set([...w.keys(),...last.keys()]))assert.ok(Math.abs((w.get(k)??0)-(last.get(k)??0))<.004,x+' '+k);last=w}
})
test('far from the filmed way the film has nothing to say',()=>assert.deepEqual(choose(items,30,1.3,-20,0,-1),[]))
test('a standing car does not lose its pictures',()=>{const still=[...items.slice(0,20),...Array.from({length:30},(_,i)=>({...items[19],t:2+i*.1})),...items.slice(20).map(q=>({...q,t:q.t+3}))],l=choose(still,0,1.3,-1.2*19,0,-1,3.05);assert.ok(l.some(q=>Math.abs(still[q.i].t-3.05)<.11));assert.ok(l.some(q=>still[q.i].z>-20))})
for(const id of ['village','city']){const f=new URL('../public/real/'+id+'/detail.bin',import.meta.url);if(!fs.existsSync(f))continue
 test(id+': every film picture has its fine structure and a depth map',async()=>{
  const b=fs.readFileSync(f),d=parseDetail(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),scene=JSON.parse(fs.readFileSync(new URL('../public/real/'+id+'/scene.json',import.meta.url)))
  assert.ok(d.items.length>=scene.camera.path.t.length*.9);assert.equal(d.f,scene.camera.f)
  const lost=d.items.findIndex(q=>q.t==null);assert.ok(lost<0||d.items.slice(lost).every(q=>q.t==null),'film first, then painted views')
  for(const q of [d.items[0],d.items[d.items.length>>1],d.items.at(-1)]){const a=d.part(q.img);assert.equal(new TextDecoder().decode(a.slice(8,12)),'WEBP');const m=new Uint8Array(await new Response(new Blob([d.part(q.map)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());assert.equal(m.length,d.mw*d.mh*2);assert.ok(m.filter((v,i)=>i%2===0&&v>0).length>d.mw*d.mh*.3)}
 })}
