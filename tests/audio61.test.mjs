import test from 'node:test'
import assert from 'node:assert/strict'
import {soundFrame,initialMix} from '../src/audio.js'
import {RoadSynth} from '../src/road-synth.js'
import {replayAudio,audioRenderer} from '../src/audio-export.js'
import {flash} from '../src/circulation.js'
const ego={x:0,z:0,s:320,h:0,v:14,braking:0,indicator:0,yaw:0,throttle:.4,acc:.7}
const state=(cars=[],e={},tick=0)=>({ego:{...ego,...e},cars,tick})
const params=(s=state(),w={},m={})=>soundFrame(s,w,'cabin',{...initialMix(),...m})
const energy=a=>a.reduce((acc,x)=>acc+x*x,0)
const car=(id,x,z,v=12,h=Math.PI)=>({id,x,z,v,h,kind:'car'})
test('Cabin isolation, indicator phase and wiper phase',()=>{
 const s=state([],{indicator:-1},20)
 s.wash={start:0,stroke:80}
 const c=params(s,{rain:.5},{station:2})
 assert.equal(c.indicator,flash(20)?1:-1)
 assert.equal(c.wipe,1)
 assert.ok(c.radio>0&&c.cab>0)
 const out=params(s,{}, {station:2,listener:2})
 assert.equal(out.cab+out.radio,0)
 s.tick=22
 assert.equal(params(s).indicator,-1)
})
test('Approaching traffic is higher in pitch and the four closest audible sources are bounded',()=>{
 const inFront=params(state([car(3,2,-13)])).vehicles[0]
 const behind=params(state([car(4,-2,13)])).vehicles[0]
 assert.ok(inFront.hz>behind.hz&&inFront.pan>0&&behind.pan<0)
 const v=params(state(Array.from({length:50},(_,i)=>car(i,1,-50+i)))).vehicles
 assert.deepEqual(v.map(a=>a.id),[49,48,47,46])
})
test('Left and right pass-bys reverse the measured stereo bias',()=>{
 const powers=x=>{
  const m={road:0,air:0,motor:0,listener:2}
  const a=audioRenderer()(params(state([car(4,x,0)]),{},m),9600)
  return [energy(a.filter((_,i)=>!(i%2))),energy(a.filter((_,i)=>i%2))]
 }
 const [l,r]=powers(-3),[p,q]=powers(3)
 assert.ok(l>0&&l===q&&r===0&&p===0)
})
test('Dry, wet and snow have separate contact spectra even with wind and rain ambience removed',()=>{
 const samples=w=>audioRenderer()({...params(state(),w,{motor:0,air:0}),rain:0},12000)
 const a=samples({}),b=samples({rain:1}),c=samples({snow:1})
 assert.ok(energy(c)>0&&energy(b)>energy(a)&&energy(a)>energy(c))
 assert.deepEqual(a,samples({}))
})
test('Renderer stays finite and drops stale or paused state to silence',()=>{
 for(const rate of [44100,48000]){
  const s=new RoadSynth(rate),a=new Float32Array(rate),b=new Float32Array(rate)
  s.set(params(state([car(1,1,-2)]),{rain:.8,wind:9},{station:2}))
  s.render(a,b)
  assert.ok(energy(a)>0&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<1)&&b.every(Number.isFinite))
  s.render(a,b);assert.equal(energy(a)+energy(b),0)
  s.set(params());s.set(null);s.render(a,b)
  assert.equal(energy(a)+energy(b),0)
 }
})
test('WAV file spans exact elapsed ticks and replay input is unchanged',async()=>{
 const rows=[state(),state([],{},3),state([],{},7)]
 const saved=JSON.stringify(rows),clip={rows,files:true,get:i=>rows[i]}
 const blob=await replayAudio(clip,'cabin',initialMix())
 assert.equal(blob.size,44+7*800*4)
 const header=new DataView(await blob.arrayBuffer())
 assert.equal(header.getUint32(24,true),48000)
 assert.equal(header.getUint32(40,true),blob.size-44)
 assert.equal(JSON.stringify(rows),saved)
 await assert.rejects(replayAudio(clip,'front',initialMix(),{cancelled:()=>true}),/cancelled/)
})
