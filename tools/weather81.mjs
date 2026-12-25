// Matched poses, regenerated from a fixed closed-loop drive. No inference.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const pass=process.argv.find(a=>a.startsWith('--pass='))?.split('=')[1]||'trial'
assert.match(pass,/^[a-z0-9-]+$/)
const quick=process.argv.includes('--quick')
const prefix='evidence/weather81-'+pass
const {meta}=await unpack(new Blob([await readFile('evidence/stone80-edge-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/stone80-edge-review.json'))
const snapshots=[],errors=[]
const {page,close}=await launch(1440,874,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 const settings=await page.evaluate(async({cfg,w,frames})=>{
  const {build}=await import('./src/build.js')
  const {step}=await import('./src/sim.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {impressions}=await import('./src/imprints.js')
  const rig=calibratedRig(),v=lab.view,r=v.renderer,info=r.info
  const states=[],s=beginTrip(5,6,'refe',cfg)
  for(const f of frames){
   if(s.tick!==f.tick||Math.abs(s.meters-f.m)>1e-8||Math.abs(s.ego.v-f.v)>1e-8)throw Error('Pose drift')
   impressions(s,.85)
   states.push(structuredClone(s))
   for(let j=0;j<6&&s.tick<1800;j++)step(s,f)
  }
  const weather={dry:w,rain:{...w,clouds:.89,rain:.84,wind:6,fog:.25,hour:16},snow:{...w,fog:.30,season:'winter',snow:.85,clouds:.8}}
  window.depth81=async(i,sky)=>{
   const {decodeMap}=await import('./src/raster.js')
   const state=states[i],c=rig[0]
   async function render(roadWeather){
    v.update(state,{...weather[sky],roadWeather})
    const raw=await v.raster(state,c)
    return decodeMap(raw.depth,c.width,c.height)
   }
   const warm=await render(false),a=await render(false),base=await render(false)
   const b=await render(true),repeat=await render(true)
   const delta=(x,y)=>x.reduce((n,value,i)=>n+(value!==y[i]),0)
   const control={warm:delta(warm,a),old:delta(a,base),new:delta(b,repeat)}
   if(control.warm){
    const points=[]
    for(let j=0;j<a.length;j++)if(warm[j]!==a[j])
     points.push([j%c.width,Math.floor(j/c.width),warm[j],a[j]])
    control.coldExamples=points.filter((_,k)=>k%Math.ceil(points.length/14)===0)
   }
   let changed=0,nearer=0,farther=0,over5cm=0
   for(let j=0;j<a.length;j++){
    if(a[j]===b[j])continue
    changed++
    if(b[j]&&(!a[j]||a[j]>b[j])){
     nearer++
     if(a[j]-b[j]>5)over5cm++
    }else farther++
   }
   return {i,sky,control,pixels:a.length,changed,nearer,farther,over5cm}
  }
  window.capture81=(i,roadWeather,sky,full)=>{
   const state=states[i],env={...weather[sky],roadWeather}
   // A newer recorded imprint normally invalidates the rolling canvas once
   // per decision. Never give the second member of a pair a free cache hit.
   if(sky==='snow'&&state.snowTracks?.length){
    const history=state.snowTracks
    history[history.length-1]={...history.at(-1)}
   }
   const {ego:{x,z,h},tick}=state
   const prior=info.autoReset;info.autoReset=false;info.reset()
   const t=performance.now()
   v.resetOptics();v.update(state,env)
   const imgs=full?v.captureRig(state,env,rig):{CAM_F0:v.sensor(state,env,rig[0])}
   const ms=performance.now()-t
   const {calls,triangles}=info.render
   info.autoReset=prior
   return {i,tick,x,z,h,sky,roadWeather,full,imgs,ms,calls,triangles,geometry:info.memory.geometries,textures:info.memory.textures}
  }
  return {build,gpu:r.getContext().getParameter(r.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 },{cfg:meta.config,w:meta.frames[0].weather,frames})
 await page.click('#weather')
 assert.equal(await page.inputValue('#roadWeather'),'Surface detail')
 await page.selectOption('#roadWeather','Original')
 await page.click('#rain')
 assert.equal(await page.inputValue('#roadWeather'),'Original')
 await page.selectOption('#roadWeather','Surface detail')
 await page.click('#snow')
 assert.equal(await page.inputValue('#roadWeather'),'Surface detail')
 await page.click('#clear')
 settings.depth=[]
 for(const sky of ['dry','rain','snow'])for(const i of [64,126]){
  const depth=await page.evaluate(([i,sky])=>window.depth81(i,sky),[i,sky])
  settings.depth.push(depth)
  console.log(sky,i,depth.changed,depth.over5cm,depth.farther,depth.control)
  assert.equal(depth.control.old+depth.control.new,0)
  if(sky==='snow')assert.ok(depth.over5cm>1000&&depth.farther===0)
  else assert.equal(depth.changed,0)
 }
 console.log(settings.build,settings.gpu)
 assert.equal(settings.build,'TaniWorld 0.81.0')
 const bytes=s=>Buffer.from(s.split(',')[1],'base64')
 const sample=(i,on,sky,full)=>page.evaluate(args=>window.capture81(...args),[i,on,sky,full])
 for(const sky of ['dry','rain','snow'])for(const on of [false,true])await sample(0,on,sky,true)
 const still=[0,64,126,185,237,300],streams={}
 for(const sky of ['dry','snow','rain']){
  const times=sky==='dry'||quick?still:frames.keys()
  for(const i of times){
   const full=quick||i%10===0||still.includes(i)
   const pair=[]
   for(const on of ((full?Math.floor(i/10):i)%2?[true,false]:[false,true])){
    const {imgs,...record}=await sample(i,on,sky,full)
    const key=sky+(on?'-new':'-old')
    record.hash={}
    for(const [name,url] of Object.entries(imgs)){
     const img=bytes(url)
     record.hash[name]=digest(img)
     if(name==='CAM_F0')(streams[key]??=[]).push(img)
     if(still.includes(i)&&(name==='CAM_F0'||name==='CAM_R0'&&i===64))
      await writeFile(prefix+'-'+key+'-'+i+'-'+name+'.jpg',img)
    }
    snapshots.push(record)
    pair.push(record)
   }
   if(sky==='dry')assert.deepEqual(pair[0].hash,pair[1].hash)
   if(i%100===0)console.log(sky,i)
  }
 }
 if(!quick)for(const [key,data] of Object.entries(streams))await writeFile('weather81-'+pass+'-'+key+'.mjpg',Buffer.concat(data))
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.json',JSON.stringify({settings,quick,snapshots,errors},null,1))
 console.log('Samples',snapshots.length)
}finally{await close()}
