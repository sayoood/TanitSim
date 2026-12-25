// Test the first image after a shadow-casting view. A second read without
// moving anything is the reference. Never use the second read in production.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const tag=process.argv.slice(2).find(a=>!a.startsWith('--'))
assert.match(tag,/^[a-z0-9-]+$/)
const base=process.argv.includes('--base')
const {meta}=await unpack(new Blob([await readFile('evidence/stone81-rainretry-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/stone81-rainretry-review.json'))
const errors=[]
const {page,close}=await launch(1440,874,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
 if(base){
  const view=(await readFile('src/view.js','utf8')).replace(/  \/\/ Three r180 builds[^]*?renderer.info.render.frame\+\+\n/,'')
  const build=(await readFile('src/build.js','utf8')).replace('0.82.0','0.81.0')
  assert.equal(digest(view),'9bcca5093958aac112297afb2a4efca6a3e0ae6d23a53918d450981b9e2b8c54')
  assert.equal(digest(build),'103b4f2af9eaf4175878d58889b68f8f06852d06f8f9bb2e5600e032c5b3d652')
  for(const [name,body] of Object.entries({build,view}))
   await p.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
 }
})
try{
 const result=await page.evaluate(async({cfg,frames,rain})=>{
  const {build}=await import('./src/build.js')
  const {step}=await import('./src/sim.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {skies}=await import('./src/view.js')
  const {decodeMap}=await import('./src/raster.js')
  const {impressions}=await import('./src/imprints.js')
  const rig=calibratedRig(),v=lab.view,r=v.renderer,gl=r.getContext()
  const states=[],s=beginTrip(5,6,'refe',cfg)
  for(const f of frames){
   if(s.tick!==f.tick||Math.abs(s.meters-f.m)>1e-8||Math.abs(s.ego.v-f.v)>1e-8)throw Error('Pose drift')
   impressions(s,.85)
   states.push(structuredClone(s))
   for(let j=0;j<6&&s.tick<1800;j++)step(s,f)
  }
  const sky={dry:{...skies,unmarked:true},rain,snow:{...skies,unmarked:true,snow:.85,fog:.30,season:'winter',clouds:.8},night:{...rain,hour:22.3}}
  const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
  const samples=[]
  // Check vertex buffers at draw time only in this test. Never add a
  // synchronous GPU read to the normal sensor path.
  const draw=r.renderBufferDirect
  let audit=null
  r.renderBufferDirect=function(camera,scene,g,m,o,...args){
   const ret=draw.call(this,camera,scene,g,m,o,...args)
   if(audit&&o.name==='Rolling wheels'&&o.isInstancedMesh&&o.userData.rasterId){
    const loc=gl.getAttribLocation(gl.getParameter(gl.CURRENT_PROGRAM),'instanceMatrix')
    const buffer=gl.getVertexAttrib(loc,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)
    const saved=gl.getParameter(gl.COPY_READ_BUFFER_BINDING)
    const gpu=new Float32Array(64)
    try{
     gl.bindBuffer(gl.COPY_READ_BUFFER,buffer)
     gl.getBufferSubData(gl.COPY_READ_BUFFER,0,gpu)
    }finally{gl.bindBuffer(gl.COPY_READ_BUFFER,saved)}
    const values=gpu.reduce((a,x,i)=>a+(x!==o.instanceMatrix.array[i]),0)
    audit.push({code:o.userData.rasterId,values})
   }
   return ret
  }
  async function capture(state,c){
   const wheels=[]
   audit=wheels
   const raw=await v.raster(state,c)
   audit=null
   return {wheels,depth:decodeMap(raw.depth,c.width,c.height),instance:decodeMap(raw.instance,c.width,c.height),
    hashes:[await sha(raw.depth),await sha(raw.instance)]}
  }

  for(const [prior,i,weather] of [[-1,64,'dry'],[64,65,'dry'],[100,101,'rain'],[120,121,'snow'],[263,264,'night'],[270,0,'dry'],[200,180,'rain'],[300,50,'snow'],[0,-1,'dry']]){
   const src=states[prior]||lab.state,dst=states[i]||lab.state,w=sky[weather]
   for(const c of rig){
    // Leave the shadow pass as the last draw before a changed simulation pose.
    v.update(src,sky.dry);v.show(src,sky.dry,'front')
    v.update(dst,w)
    const a=await capture(dst,c),b=await capture(dst,c)
    const delta=(x,y)=>x.reduce((n,value,j)=>n+(value!==y[j]),0)
    samples.push({prior,i,weather,camera:c.name,
     first:a.hashes,repeat:b.hashes,depth:delta(a.depth,b.depth),instance:delta(a.instance,b.instance),
     firstWheels:a.wheels,repeatWheels:b.wheels})
   }
  }
  r.renderBufferDirect=draw
  if(gl.getError()!==gl.NO_ERROR)throw Error('GL error while checking wheel buffers')
  return {build,samples,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 },{cfg:meta.config,rain:meta.frames[0].weather,frames})
 assert.equal(result.build,base?'TaniWorld 0.81.0':'TaniWorld 0.82.0')
 const {samples}=result,wheels=samples.flatMap(s=>s.firstWheels)
 const total=k=>samples.reduce((n,s)=>n+s[k],0)
 result.measured={pairs:samples.length,depth:total('depth'),instance:total('instance'),
  matrixGroups:wheels.length,stale:wheels.filter(w=>w.values).length,
  affected:samples.filter(s=>s.depth||s.instance).length}
 console.log(result.build,result.measured)
 await writeFile('evidence/pose82-'+tag+'.json',JSON.stringify({...result,errors},null,1))
 assert.deepEqual(errors,[])
 assert.equal(samples.length,36)
 assert.ok(wheels.length>50)
 assert.ok(samples.every(s=>s.repeatWheels.every(w=>w.values===0)))
 if(base)assert.ok(total('depth')>0&&result.measured.stale>0)
 else for(const s of samples){
  assert.deepEqual(s.first,s.repeat)
  assert.deepEqual(s.firstWheels,s.repeatWheels)
 }
}finally{await close()}
