// Diagnostic for the small image discrepancy observed on a cold restart at tick 1140.
// Compare the production RGBA framebuffer, JPEG, and a separate alpha-tested depth pass.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import {strict as assert} from 'node:assert'
const previous=JSON.parse(await readFile('evidence/refe-circle-support.json','utf8')).results
const sha=v=>createHash('sha256').update(v).digest('hex')
const ref=async(name,i)=>{
 const {meta,files}=await unpack(new Blob([await readFile('evidence/REFe-circle-support'+name+'.zip')]))
 const f=meta.frames.at(i)
 return sha(files[f.paths.CAM_B0])
}
const original=await ref('',-1),resumed=await ref('-next',0)
const runs=[]
for(const path of ['direct','sequential']){
 const {page,close}=await launch(1280,784,'?test')
 try{
  const outputs=await page.evaluate(async({path,commands})=>{
   const T=await import('three')
   const {step}=await import('./src/sim.js'),{skies}=await import('./src/view.js'),{c1Rig}=await import('./src/data.js')
   lab.setMode(0);lab.reset(2)
   const v=lab.view,s=lab.state,{renderer:r,scene,cam}=v,gl=r.getContext()
   const rig=c1Rig()
   const rgba=(u,y,w,h)=>{
    const data=new Uint8Array(4*w*h)
    gl.readPixels(u,512-y-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    return data
   }
   function capture(){
    v.update(s,skies)
    let jpeg
    for(const c of rig)jpeg=v.sensor(s,skies,c)
    return jpeg
   }
   for(const cmd of commands){
    if(path==='sequential'){capture();lab.render()}
    for(let i=0;i<6;i++)step(s,cmd)
   }
   const digest=a=>crypto.subtle.digest('SHA-256',a).then(b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join(''))
   const saved=[]
   for(let repeat=0;repeat<2;repeat++){
    const jpeg=capture()
    const bytes=Uint8Array.from(atob(jpeg.split(',')[1]),ch=>ch.charCodeAt(0))
    const sample=rgba(389,211,45,46)
    const full=rgba(0,0,960,512)
    saved.push({jpeg:await digest(bytes),raw:await digest(full),region:Array.from(sample)})
    lab.render()
   }
   capture()
   const rt=new T.WebGLRenderTarget(960,512),map=new Map(),assignments=[]
   function depth(m){
    if(!map.has(m)){
     const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:m.side})
     if(m.alphaTest>0){d.alphaTest=m.alphaTest;d.map=m.map;d.alphaMap=m.alphaMap}
     d.visible=m.depthWrite&&m.visible
     map.set(m,d)
    }
    return map.get(m)
   }
   scene.traverseVisible(o=>{
    if(!o.isMesh)return
    assignments.push([o,o.material])
    o.material=Array.isArray(o.material)?o.material.map(depth):depth(o.material)
   })
   const data=new Uint8Array(45*46*4)
   try{
    r.setRenderTarget(rt);r.render(scene,cam)
    r.readRenderTargetPixels(rt,389,255,45,46,data)
   }finally{
    r.setRenderTarget(null);rt.dispose()
    for(const [o,m] of assignments)o.material=m
    for(const d of map.values())d.dispose()
   }
   return {saved,depth:Array.from(data),tick:s.tick,ego:s.ego}
  },{path,commands:previous})
  runs.push({path,...outputs})
  console.log(path,outputs.tick,outputs.saved.map(s=>[s.raw,s.jpeg]))
 }finally{await close()}
}
const [a,b]=runs
assert.deepEqual(a.ego,b.ego)
assert.equal(a.tick,1140)
function compare(x,y){
 let pixels=0,totalAbs=0,max=0
 const region=[]
 for(let j=0;j<x.length;j+=4){
  const n=Math.max(...x.slice(j,j+4).map((v,p)=>Math.abs(v-y[j+p])))
  if(!n)continue
  totalAbs+=n;max=Math.max(n,max);pixels++
  if(region.length<10)region.push({x:389+(j/4)%45,y:256-Math.floor(j/180),a:x.slice(j,j+4),b:y.slice(j,j+4)})
 }
 return {pixels,max,totalAbs,region}
}
const summary={tick:1140,original,resumed,samePose:true,diagnosticRectangle:[389,211,45,46],
  rawSame:a.saved[0].raw===b.saved[0].raw,depth:compare(a.depth,b.depth),
  raw:compare(a.saved[0].region,b.saved[0].region),matches:runs.map(r=>({path:r.path,
  depthDigest:sha(Buffer.from(r.depth)),jpegOriginal:r.saved[0].jpeg===original,jpegResumed:r.saved[0].jpeg===resumed,
  repeatedRaw:r.saved[0].raw===r.saved[1].raw,rawDigest:r.saved[0].raw,jpegDigest:r.saved[0].jpeg}))}
console.log(summary)
await writeFile('evidence/restart-camera.json',JSON.stringify(summary,null,2))

