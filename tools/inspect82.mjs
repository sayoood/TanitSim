// Reconstruct the camera pose that exposed the cold depth difference in study 81.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const tag=process.argv.slice(2).find(a=>!a.startsWith('--'))
assert.match(tag,/^[a-z0-9-]+$/)
const {meta}=await unpack(new Blob([await readFile('evidence/stone80-edge-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/stone80-edge-review.json'))
const errors=[]
const {page,close}=await launch(1440,874,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 await page.click('#weather')
 await page.selectOption('#roadWeather','Original')
 await page.click('#rain')
 await page.selectOption('#roadWeather','Surface detail')
 await page.click('#snow')
 await page.click('#clear')
 const result=await page.evaluate(async({cfg,w,frames,options})=>{
  const {build}=await import('./src/build.js')
  const {step}=await import('./src/sim.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {decodeMap}=await import('./src/raster.js')
  const rig=calibratedRig(),v=lab.view,r=v.renderer,c=rig[0]
  const states=[],s=beginTrip(5,6,'refe',cfg)
  for(const f of frames){
   if(s.tick!==f.tick||Math.abs(s.meters-f.m)>1e-8||Math.abs(s.ego.v-f.v)>1e-8)throw Error('Pose drift')
   states.push(structuredClone(s))
   for(let j=0;j<6&&s.tick<1800;j++)step(s,f)
  }
  const state=states[64],weather={...w,roadWeather:false}
  if(options.includes('--fixed'))weather.rollingWheels=false
  const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
  const parts={},data=[]
  const calls=[],uploads=[]
  let index=0
  if(options.includes('--trace')||options.includes('--buffers')){
   const gl=r.getContext()
   const orig=r.renderBufferDirect
   r.renderBufferDirect=function(cam,scene,g,m,o,...args){
    if(o.userData.rasterId)calls.at(-1).push([o.userData.rasterId,g.id,m.id,o.count||1])
    const result=orig.call(this,cam,scene,g,m,o,...args)
    if(options.includes('--buffers')&&o.isInstancedMesh&&o.userData.rasterId&&o.name==='Rolling wheels'){
     const program=gl.getParameter(gl.CURRENT_PROGRAM)
     const loc=gl.getAttribLocation(program,'instanceMatrix')
     const buffer=gl.getVertexAttrib(loc,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)
     const saved=gl.getParameter(gl.COPY_READ_BUFFER_BINDING)
     gl.bindBuffer(gl.COPY_READ_BUFFER,buffer)
     const gpu=new Float32Array(64)
     gl.getBufferSubData(gl.COPY_READ_BUFFER,0,gpu)
     gl.bindBuffer(gl.COPY_READ_BUFFER,saved)
     const cpu=o.instanceMatrix.array
     const count=gpu.reduce((a,x,i)=>a+(x!==cpu[i]),0)
     uploads.push({index,id:o.userData.rasterId,count,frame:r.info.render.frame,first:[cpu[5],gpu[5]]})
    }
    return result
   }
  }
  async function capture(update){
   if(update)v.update(state,weather)
   if(options.includes('--bump'))r.info.render.frame++
   calls.push([])
   const record={}
   const world=v.scene
   world.updateMatrixWorld()
   world.traverseVisible(o=>{
    if(!o.userData.rasterId||!o.isMesh)return
    if(!index&&options.includes('--parts')){
     const id=(o.userData.rasterId*100+(Object.keys(parts).length%98)+1)%65535
     parts[id]=[o.userData.rasterId,o.name,o.geometry.id]
     o.userData.rasterId=id
    }
    record[o.id]={a:o.userData.rasterId,n:o.name,g:o.geometry.id,m:o.material.id,
       t:o.matrixWorld.toArray(),u:o.instanceMatrix&&Array.from(o.instanceMatrix.array)}
   })
   index++
   const raw=await v.raster(state,c)
   const decode=arr=>decodeMap(arr,c.width,c.height)
   const d=decode(raw.depth),id=decode(raw.instance)
   data.push({record,d,id,hash:await sha(raw.depth),labels:await sha(raw.instance)})
  }
  for(const update of [true,false,true,false,true])await capture(update)
  function compare(a,b){
   let changed=0,labels=0,max=0
   const actors={},meshes=[]
   for(let j=0;j<a.d.length;j++){
    if(a.id[j]!==b.id[j])labels++
    if(a.d[j]===b.d[j])continue
    changed++
    max=Math.max(max,Math.abs(a.d[j]-b.d[j]))
    const key=a.id[j]+'-'+b.id[j]
    actors[key]=(actors[key]||0)+1
   }
   for(const k of new Set([...Object.keys(a.record),...Object.keys(b.record)])){
    const x=a.record[k],y=b.record[k]
    if(JSON.stringify(x)!==JSON.stringify(y))meshes.push({k,a:x?.a??y?.a,name:x?.n??y?.n,
      keys:Object.keys(x||y).filter(z=>JSON.stringify(x?.[z])!==JSON.stringify(y?.[z]))})
   }
   return {changed,labels,max,actors,meshes}
  }
  const diffs=data.slice(1).map((b,i)=>compare(data[i],b))
  const ids=new Set(diffs.flatMap(d=>Object.keys(d.actors)).flatMap(k=>k.split('-').map(Number)))
  const cars=state.cars.filter(a=>ids.has(a.id+1)).map(a=>({id:a.id,kind:a.kind,x:a.x,z:a.z}))
  const changed=Object.values(data[0].record).filter(o=>ids.has(o.a)).map(({a,n,g,m})=>({a,n,g,m}))
  return {build,diffs,cars,changed,calls,parts,uploads,hashes:data.map(({hash,labels})=>({hash,labels}))}
 },{cfg:meta.config,w:meta.frames[0].weather,frames:frames.slice(0,65),options:process.argv.slice(2)})
 assert.deepEqual(errors,[])
 console.log(result.build,result.diffs.map(d=>[d.changed,d.labels,d.max,d.actors,d.meshes.length]),result.cars)
 if(result.uploads.length)console.log(result.uploads.filter(d=>d.index===1||d.count))
 for(const d of result.diffs)if(d.meshes.length)console.log(d.meshes.slice(0,3))
 await writeFile('evidence/inspect82-'+tag+'.json',JSON.stringify(result,null,1))
}finally{await close()}
