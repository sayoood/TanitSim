import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createSim,step,footHeight,wrap,pilot} from '../src/sim.js'
import {bindLegs,footPose} from '../src/footfall.js'
import {Recording,unpack,camera} from '../src/data.js'
import {extras} from '../src/catalog.js'
import {accelerate,response} from '../src/road-response.js'
import {gaitAudit,riderAudit} from '../tools/motion63.mjs'

test('both scanned shoes have rigid transforms, separate from the hem, at all phases',async()=>{
 for(const type of [0,1]){
  const buf=await readFile(new URL('../public/'+extras[type]+'.glb',import.meta.url))
  const end=20+buf.readUInt32LE(12),doc=JSON.parse(buf.subarray(20,end))
  function read(i,channels){
   const a=doc.accessors[i],b=doc.bufferViews[a.bufferView],T=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType]
   return new T(buf.buffer,buf.byteOffset+end+8+(a.byteOffset||0)+(b.byteOffset||0),a.count*channels)
  }
  const pos=read(0,3).slice(),ix=read(3,1)
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
  for(const [i,v]of pos.entries()){
   min[i%3]=Math.min(v,min[i%3]);max[i%3]=Math.max(v,max[i%3])
  }
  const k=(type?1.68:1.817)/(max[1]-min[1])
  for(const [i,v]of pos.entries())pos[i]=i%3===1?k*(v-min[1]):k*((max[i%3]+min[i%3])/2-v)
  const leg=bindLegs(pos,ix,type)
  let count=[0,0]
  for(let i=0;i<leg.length;i++){
   const h=pos[3*i+1],z=pos[3*i+2]
   if(h<.13){assert.equal(leg[i],z<0?1:-1);count[+(z>0)]++}
  }
  assert.ok(count.every(n=>n>100))
  for(let j=0;j<90;j++)for(const side of [0,1]){
   const p={id:1000+type,d:9.84,s:51,h:Math.PI/2,stride:j*Math.PI/45,walk:1}
   const a=footPose(p,side,footHeight)
   assert.ok(Math.abs(a.c*a.c+a.s*a.s-1)<1e-10)
   assert.ok([a.y,a.z,a.pitch,a.lift].every(Number.isFinite))
  }
 }
})
test('on each crossing no instantaneous reversal, repeat departures and no stance ankle slip',()=>{
 for(const row of gaitAudit()){
  assert.ok(row.arrivals>=4&&row.maxStepDeg<2.35)
  for(const k of ['street','curve','pivot','other']){
   assert.ok(row[k].n>150)
   assert.ok(row[k].max_mm_tick<.01)
  }
 }
})
test('slow turns and feet survive ZIP recording, including a pivot on the landing',async()=>{
 const s=createSim(0,{density:0,smoothTraffic:true,walkers:3,shopWalkers:0,promenade:0,transit:0,sideTraffic:0,circleCars:0})
 const r=new Recording(s,[camera()],'Manual',[])
 const poses=[]
 for(let i=0;i<2040;i++){
  const h=s.people[0].h
  step(s,{steer:0,throttle:0,brake:1})
  assert.ok(Math.abs(wrap(h-s.people[0].h))<.041)
  if(i>=1520&&i%6===0){
   r.push(s,{},null,{})
   poses.push(footPose(s.people[0],0,footHeight))
  }
 }
 const {meta}=await unpack(await r.zip('test'))
 assert.ok(meta.frames.some(f=>f.people[0].plantA!=null))
 assert.deepEqual(meta.frames.map(f=>footPose(f.people[0],0,footHeight)),poses)
})
test('all positive starts are progressive and hard braking stays available',()=>{
 const sim={cfg:{smoothTraffic:true,seed:42},tick:1}
 for(const kind of ['cyclist','car','bus','truck']){
  const a={kind,id:3,v:0,h:0}
  const v=accelerate(sim,a,2.1/60,1/60)
  assert.ok(v>0&&60*v<.15)
  a.v=8
  assert.equal(accelerate(sim,a,6,1/60),6)
  a.brake=true;response(sim,a,8.1,0,1/60)
  if(kind!=='cyclist')assert.equal(a.lamps,9)
 }
 const r=riderAudit(true)
 assert.ok(r.yieldTicks>25&&r.completed&&r.peakLean>.02&&r.minGap>4&&r.contacts+r.guards===0)
})
test('promenade and sidewalk turns remain continuous under progressive traffic',()=>{
 const s=createSim(9,{smoothTraffic:true,walkers:28,shopWalkers:18})
 for(let i=0;i<1800;i++){
  const headings=s.people.map(p=>p.h)
  step(s,pilot(s))
  for(const [j,p]of s.people.entries())assert.ok(Math.abs(wrap(p.h-headings[j]))<=3.10001/60)
 }
})
