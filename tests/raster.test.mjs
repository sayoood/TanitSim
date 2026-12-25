import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {createSim,step,pilot} from '../src/sim.js'
import {camera,Recording,observation,unpack,validateManifest} from '../src/data.js'
import {encodeMap,decodeMap,mapPayload,rasterPath} from '../src/raster.js'
import {rigCost,rigProfile,readRig} from '../src/rig.js'
import {openTimeline} from '../src/timeline.js'
import {readMaps} from '../src/raster-view.js'

test('Depth and instance encoding preserves big-endian uint16, orientation and saturation',()=>{
 const rgba=Uint8Array.of(0,0,0,1, 0,1,0,0, 0,255,255,0, 1,0,0,10, 255,255,255,254, 21,3,7,9)
 const depth=encodeMap(rgba,3,2,0),ids=encodeMap(rgba,3,2,2)
 const bytes=inflateSync(mapPayload(depth,3,2,true))
 assert.deepEqual([...bytes],[1,1,0,254,255,22,4,1,0,0,0,1,0,254])
 assert.deepEqual([...decodeMap(depth,3,2)],[256,65535,5379,0,1,255])
 assert.deepEqual([...decodeMap(ids,3,2)],[10,65534,1801,1,0,65280])
 for(const pos of [0,16,24,31,42,depth.length-2]){
  const altered=depth.slice()
  altered[pos]^=8
  assert.throws(()=>decodeMap(altered,3,2))
 }
 assert.throws(()=>decodeMap(depth,2,3))
 assert.throws(()=>encodeMap(rgba,3,2,1))
 assert.throws(()=>encodeMap(rgba,3,3841,2))
})
const c={...camera(),maps:true,width:128,height:96}
function pair(n){
 const bytes=new Uint8Array(4*c.width*c.height)
 bytes.set([Math.floor(n/256),n&255,6,65],4*c.width*(c.height-1))
 return {depth:encodeMap(bytes,c.width,c.height,0),instance:encodeMap(bytes,c.width,c.height,2)}
}
async function archive(){
 const sim=createSim(7),clips=[]
 for(let part=1;part<=2;part++){
  const rec=new Recording(sim,[c],'Route pilot',[])
  Object.assign(rec.meta,{part,session:101,scheduleOrigin:0})
  for(let i=0;i<9;i++){
   if(sim.tick%6===0)rec.push(sim,{hour:12},null,{front:'data:image/jpeg;base64,AQID'},{front:Promise.resolve(pair(sim.tick+400))})
   else if(sim.tick%3===0)rec.push(sim,{hour:12},null,{})
   step(sim,pilot(sim))
  }
  clips.push(await rec.zip(part===1?'continuation':'manual'))
  assert.equal(rec.queuedBytes,0)
 }
 return clips
}
test('A held label pair follows its image across a multipart recording boundary',async()=>{
 const clips=await archive()
 const run=await openTimeline(clips.reverse())
 assert.equal(run.meta.mapSamples,3)
 for(const i of [3,0,4,2,5,1]){
  const j=run.sample(i,'front')
  await run.ensure(i,j)
  const p=await readMaps(run,j,c)
  assert.equal(p.depth[0],400+Math.floor(i/2)*6)
  assert.equal(p.instance[0],1601)
  assert.equal(p.visible.length,1)
  assert.equal(p.visible[0].count,1)
  assert.equal(p.visible[0].kind,'cyclist')
 }
})
test('Import rejects unpaired, contradictory or incorrectly addressed maps',async()=>{
 const {meta,files}=await unpack((await archive())[0])
 for(const mutate of [
  m=>delete m.frames[0].rasters.front.instance,
  m=>m.frames[0].rasters.front.depth=rasterPath('depth','front',6),
  m=>m.frames[0].rasters.front.depth=rasterPath('depth','other',0),
  m=>m.frames[1].rasters=m.frames[0].rasters,
  m=>m.frames[0].people.push(m.frames[0].people[0]),
  m=>m.parked.push({...m.frames[0].people[0],kind:'car',variant:'black-car'}),
  m=>m.frames[0].people[0].id=65534,
  m=>m.frames[0].people[0].id=1.5,
  m=>m.mapSamples++,
  m=>m.rig[0].maps=false,
  m=>m.rig[0].height=100]){
  const copy=structuredClone(meta);mutate(copy)
  assert.throws(()=>validateManifest(copy,files))
 }
 assert.throws(()=>validateManifest(meta,{...files,'depth/unused/000000000.png':pair(300).depth}))
})
test('Reject a visible actor that has no surface at its pixel',async()=>{
 const run=await openTimeline([(await archive())[0]])
 const invalid=pair(0)
 run.mapBlob=(j,cam,k)=>new Blob([invalid[k]])
 await assert.rejects(readMaps(run,0,c),/without a depth/)
})
test('Label settings round trip without sending the stack any ground truth',()=>{
 assert.deepEqual(readRig(JSON.parse(rigProfile([c]))),[c])
 assert.throws(()=>rigProfile([{...c,maps:1}]))
 const sim=createSim(7),buf={front:new Uint8Array([1,2,3])}
 assert.deepEqual(observation(sim,buf,[c]),observation(sim,buf,[{...c,maps:false}]))
 assert.equal('maps' in observation(sim,buf,[c]).cameras[0],false)
 assert.equal(rigCost([c]).tickMiB,2*rigCost([{...c,maps:false}]).tickMiB)
 const rec=new Recording(sim,[c],'Route pilot',[])
 assert.throws(()=>rec.push(sim,{hour:14},null,{},{front:pair(200)}),/matching/)
 assert.throws(()=>rec.push(sim,{hour:14},null,{front:'data:image/jpeg;base64,AQID'}),/matching/)
})
