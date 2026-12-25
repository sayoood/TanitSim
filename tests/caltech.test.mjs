import test from 'node:test'
import assert from 'node:assert/strict'
import {calibratedRig,caltechLens,Kc1,ideal,buildGrid,isC1Calibration} from '../src/calibrated.js'
import {calibrate,observation,c1Rig,Recording,validateManifest} from '../src/data.js'
import {rigProfile,readRig,rigCost} from '../src/rig.js'
import {pixel,projectBoxes} from '../src/projection.js'
import {createSim} from '../src/sim.js'
import {eligible,roadProjection} from '../src/commands.js'

test('calibrated profile survives rig, packet and projection round trips',()=>{
 const rig=calibratedRig(),profile=JSON.parse(rigProfile(rig)),loaded=readRig(profile)
 assert.deepEqual(loaded,rig)
 assert.ok(isC1Calibration(loaded))
 assert.ok(eligible({rig}))
 const frame=observation(createSim(2),Object.fromEntries(rig.map(c=>[c.name,'test'])),rig)
 assert.equal(frame.cameras.length,4)
 for(const c of frame.cameras){
  assert.deepEqual(c.K,Kc1())
  assert.deepEqual(c.distortion,caltechLens())
  assert.equal(c.jpeg,'test')
  assert.equal(c.profile,'c1-caltech')
 }
 assert.ok(isC1Calibration(c1Rig())===false)
 for(const k of ['width','height','up','exposure','yaw','pitch','roll','cornerK','sigma','fps','vignette','veil','right','forward','noise','fov']){
  const copy=structuredClone(profile);copy.rig[2][k]+=.01
  assert.throws(()=>readRig(copy))
 }
 const wrong=rig.toReversed()
 assert.ok(!isC1Calibration(wrong));assert.ok(!eligible({rig:wrong}))
 assert.equal(rigCost(rig).width,1325);assert.equal(rigCost(rig).height,707)
})
test('Brown projection agrees with every inverse ray at a subpixel tolerance',()=>{
 const camera=calibrate(calibratedRig()[0]),grid=buildGrid()
 assert.equal(grid.length,2*960*512)
 let max=0,lo=1,hi=0
 for(let v=0;v<512;v++)for(let u=0;u<960;u++){
  const i=2*(u+(511-v)*960)
  lo=Math.min(lo,grid[i],grid[i+1]);hi=Math.max(hi,grid[i],grid[i+1])
  const ray=[(grid[i]-.5)*960*1.38/772.5,(.5-grid[i+1])*512*1.38/772.5,1]
  const [x,y]=pixel(camera,ray)
  max=Math.max(max,Math.hypot(x-u-.5,y-v-.5))
 }
 assert.ok(max<.0001)
 assert.ok(lo>.002&&hi<.998)
 assert.deepEqual(ideal(0,0),[0,0])
})
test('projected traffic box segments clip to the final distorted field',()=>{
 const sim=createSim(2),rig=calibratedRig()
 const meta={boxes:{sedan:[2.24,2.1,4.87]},variants:Object.fromEntries(sim.cars.map(a=>[a.id,'sedan']))}
 let lines=0
 for(const c of rig.map(calibrate))for(const box of projectBoxes(meta,sim,c)){
  for(const l of box.lines)for(const [x,y] of l){
   assert.ok(x>=0&&x<=c.width&&y>=0&&y<=c.height)
   lines++
  }
 }
 assert.ok(lines>40)
})

test('C1 trajectories cannot fold from outside the ideal field into the image',()=>{
 const [front,left,right]=calibratedRig().map(calibrate)
 // Measured C1 ticks 24 and 0, plus visible ground points.
 const targets=[[2.4416415691375732,.11337115615606308],[3.8194706439971924,.1303568184375763]]
 assert.equal(roadProjection(front,targets)[0],null)
 assert.equal(roadProjection(left,targets)[1],null)
 for(const [cam,sign] of [[front,0],[left,1],[right,-1]]){
  const [good,low,good2]=roadProjection(cam,[[12,sign*15],[1.9,0],[22,sign*29]])
  assert.equal(low,null)
  for(const [x,y] of [good,good2])assert.ok(x>0&&x<960&&y>250&&y<512)
 }
})


test('calibrated archives reject pose, distortion, matrix or timestamp contradictions',()=>{
 const state=createSim(2)
 state.tick=18;state.time=.3
 const rec=new Recording(state,calibratedRig(),0,[])
 rec.push(state,{},null,{})
 const files={'manifest.json':new Uint8Array(4)}
 const read=(fn=()=>{})=>{
  const meta=JSON.parse(JSON.stringify(rec.meta))
  fn(meta);validateManifest(meta,files)
 }
 read()
 for(const edit of [
  m=>m.rig[0].K[1][2]=256,
  m=>m.rig[0].distortion.p1=0,
  m=>delete m.rig[2].opticalFromRightUpForward,
  m=>m.rig[3].opticalFromRightUpForward[1][3]-=.1,
  m=>m.frames[0].t_us=1,
  m=>m.frames[0].time=.4,
  m=>m.dt=1/10
 ])assert.throws(()=>read(edit),/Contradictory|calibrated/)
})
