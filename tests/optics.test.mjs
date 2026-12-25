import test from 'node:test'
import assert from 'node:assert/strict'
import {camera,calibrate,cameraRig,c1Rig,lensPreset,Recording,unpack} from '../src/data.js'
import {readRig,rigProfile,rigCost} from '../src/rig.js'
import {projectBoxes} from '../src/projection.js'
import {createSim} from '../src/sim.js'
test('last radial chord is clipped in the delivered raster for both lens signs',()=>{
 const meta={boxes:{person:[.684,1.817,.818]}}
 const actor={id:1,x:19,z:-20,h:0,kind:'person'}
 const frame={cars:[],people:[actor],ego:{x:0,z:0,h:0}}
 for(const [k,x] of [[.2,19],[-.12,24],[0,21]]){
  const c=calibrate({...camera('a',0,0,0),...lensPreset,pitch:0,fov:90,cornerK:k})
  actor.x=x
  assert.deepEqual(projectBoxes(meta,frame,c),[])
  let hasPartial=false
  for(let i=0;i<100;i++){
   actor.x=i*.25
   for(const box of projectBoxes(meta,frame,c))for(const [u,v] of box.lines.flat()){
    assert.ok(u>=0&&u<=c.width&&v>=0&&v<=c.height)
    if(u===c.width)hasPartial=true
   }
  }
  assert.ok(hasPartial)
 }
})
test('untrusted rig values cannot alter projection or camera filenames',()=>{
 const rig=cameraRig()
 assert.deepEqual(readRig(JSON.parse(rigProfile(rig))),rig)
 assert.deepEqual(readRig(JSON.parse(rigProfile(c1Rig()))),c1Rig())
 const archived={schema:'taniworld/1',rig:rig.map(calibrate)}
 assert.deepEqual(readRig(archived),rig)
 for(const diff of [{name:'__proto__'},{name:'CAM_L0'},{name:'../test'},{fps:12.5},{width:960.5},{yaw:Infinity},{sigma:NaN},{cornerK:-.121},{auto:1}]){
  const doc=structuredClone(archived)
  Object.assign(doc.rig[0],diff)
  assert.throws(()=>readRig(doc))
 }
 const large=[-.12,-.047].map((cornerK,i)=>({...rig[i],cornerK,width:3840,height:2160}))
 const cost=rigCost(large)
 assert.ok(cost.scratchMiB>140&&cost.scratchMiB<142&&cost.tickMiB<64)
})
test('invalid exposure records fail before replay and pinhole archives remain valid',async()=>{
 for(const data of [null,{gain:0},{gain:'invalid'},{ev:null},{targetEV:'unknown'},{},'stray']){
  const r=new Recording(createSim(),[camera()],'Manual',[])
  r.push(createSim(),{},null,{front:'data:image/jpeg;base64,AQID'})
  const f=r.meta.frames[0]
  if(data!==null)f.imaging={[data==='stray'?'other':'front']:{ev:1,gain:2,targetEV:1,...data}}
  const archive=await r.zip('test')
  if(!data||Object.keys(data).length===0)await unpack(archive)
  else await assert.rejects(unpack(archive),/exposure/)
 }
})
test('four UHD images roll the clip before raw reserve exhaustion, retaining prior backlog',()=>{
 const g=cameraRig().slice(0,4).map(c=>({...c,width:3840,height:2160}))
 const rec=new Recording(createSim(),g,'Manual',[])
 rec.bytes=18*(1411964+1433780)*2
 rec.overhead=1048576
 assert.equal(rec.capacity(g),'rotate')
 const next=new Recording(createSim(),g,'Manual',[])
 assert.equal(next.capacity(g,[rec]),'ready')
 rec.queuedBytes=2*1048576
 assert.equal(next.capacity(g,[rec]),'backlog')
 rec.queuedBytes=0;rec.meterCount=253
 assert.equal(next.capacity(g,[rec]),'backlog')
})
