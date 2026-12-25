import {readFile,writeFile} from 'node:fs/promises'
import {cameraTransform,pixel} from '../src/projection.js'
import {calibrate} from '../src/data.js'
import {calibratedRig} from '../src/calibrated.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const read=async n=>JSON.parse(await readFile('evidence/'+n+'.json'))
const c=calibrate(calibratedRig()[0]), T=cameraTransform({x:0,z:0,h:0},c)
function project(y){
 return Array.from({length:25},(_,i)=>{
  const t=(i-12)*.25
  const p=T(y(t),0,-7.5-t)
  return pixel(c,p).map(v=>+v.toFixed(2))
 })
}
const weather=process.argv.includes('--weather81')
const study=weather?81:80
const descriptions=weather?{
 snowmid:'Snow · Aim between tracks',snow:'Snow · Earlier offset',rainretry:'Rain · Shoulder'
}:{
 edge:'Camera assist · Dry',edge841:'Camera assist · Dry 841',rain:'Camera assist · Rain',
 snowfit:'Centred tracks · Snow',ruts:'Paired ruts · Snow',snow:'Camera assist · Snow',preview:'Preview only · Dry',curve:'Arc fit · Dry'
}
const {runs}=await read('summary'+study)
const output=[]
for(const key of Object.keys(descriptions)){
 const s=runs.find(s=>s.name===key),n=s.path
 const {frames,result:r}=await read(n+'-review'),log=await readFile('evidence/'+n+'-trace.jsonl')
 const src=await readFile(n+'.mjpg'),edges=await read(n+'-edge80')
 assert.equal(digest(log),s.traceSHA256)
 assert.equal(digest(src),s.frontSHA256)
 const hashes=log.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x).jpeg[0])
 const worst=frames.reduce((w,_,i)=>{
  const err=i=>edges[i].estimated?Math.abs(edges[i].estimated.offset-edges[i].edge):-1
  return err(i)>err(w)?i:w
 },0)
 let cursor=0
 const samples=[]
 for(const [i,f] of frames.entries()){
  const end=src.indexOf(Buffer.from([255,217]),cursor)+2
  assert.ok(end>cursor)
  const jpeg=src.subarray(cursor,end)
  cursor=end
  assert.equal(digest(jpeg),hashes[i])
  if(i%5&&i!==worst&&i!==frames.length-1&&i!==Math.ceil(r.firstBreach/6))continue
  const {estimated:e,near,edge:b,far}=edges[i]
  const truth=project(t=>b+(far-near)*t/6+(far+near-2*b)*t*t/18)
  const estimate=e&&project(t=>e.offset+e.slope*t)
  const permitted=!!e&&e.votes>=.4&&e.support>=17&&e.offset>(s.gate===1?.8:1)&&e.offset<2.85&&Math.abs(e.slope)<=.22
  samples.push({i,tick:f.tick,m:f.m,v:f.v,margin:Math.min(f.edge,f.divider),request:f.requested,
   steer:f.steer,permitted,estimate,truth,error:e?e.offset-b:null,edge:e,src:jpeg.toString('base64')})
 }
 assert.equal(cursor,src.length)
 output.push({key,title:descriptions[key],seed:s.seed,assist:['edge','tracks','tracks2','tracks3'].includes(s.experiment),method:s.experiment,r,
  worst:samples.findIndex(row=>row.i===worst),samples})
}
const html=await readFile('tools/stone80.html','utf8')
await writeFile('evidence/TaniWorld-stone'+study+'.html',html.replace('/*RUNS*/',()=>JSON.stringify(output)))
console.log(output.map(o=>[o.key,o.samples.length]))
