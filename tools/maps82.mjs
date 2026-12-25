// Export numerical map images on replay. Keep the recorded inputs immutable.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import {zipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const args=process.argv.slice(2),has=x=>args.includes('--'+x)
const label=args.find(a=>!a.startsWith('--'))
assert.match(label,/^[a-z0-9-]+$/)
const name='stone82-'+label
const {meta}=await unpack(new Blob([await readFile('evidence/'+name+'-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/'+name+'-review.json'))
const refs=(await readFile('evidence/'+name+'-trace.jsonl','utf8')).trim().split(/\r?\n/).map(x=>JSON.parse(x))
const prefix='evidence/maps82-'+label
const errors=[],samples=[],files={}
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 await page.click('#settings')
 await page.selectOption('#refeControl','Short horizon + DDC')
 await page.selectOption('#cameraReads','Batch four')
 await page.click('#weather')
 await page.click('#rain')
 await page.selectOption('#mainSignals','Near + far side')
 await page.selectOption('#stonePaint','Unmarked')
 await page.click('#rig');await page.click('#brown')
 await page.click('[data-view="front"]')
 await page.click('#settings')
 if(!has('cold')){
  await page.click('#prepareWeather')
  await page.waitForSelector('#indexing',{state:'hidden',timeout:45000})
  assert.match(await page.locator('#toast').textContent(),/weather prepared/)
 }
 const setup=await page.evaluate(async({frames,cfg,w,options})=>{
  const {build}=await import('./src/build.js')
  const {decodePair}=await import('./src/raster.js')
  const {depthRamp}=await import('./src/raster-view.js')
  const {step}=await import('./src/sim.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {rigCost}=await import('./src/rig.js')
  const v=lab.view,r=v.renderer,rig=calibratedRig(),gl=r.getContext()
  const s=beginTrip(5,6,'refe',cfg),states=[]
  for(const f of frames){
   if(s.tick!==f.tick||Math.abs(s.meters-f.m)>1e-8||Math.abs(s.ego.v-f.v)>1e-8)throw Error('Pose drift')
   states.push(structuredClone(s))
   for(let j=0;j<6&&s.tick<1800;j++)step(s,f)
  }
  v.resetOptics();v.prepareRig(rigCost(rig));v.warm(states[0],w,rig)
  let report
  if(options.includes('--checked')){
   const {checkCameras}=await import('./src/camera-check.js')
   const proof=await checkCameras(()=>{
    v.resetOptics();v.update(states[0],w)
    const images=v.captureRig(states[0],w,rig)
    v.show(states[0],w,'front')
    return images
   },new AbortController().signal,()=>{})
   report={masks:proof.masks,elapsedMs:proof.elapsedMs}
   v.resetOptics()
  }
  const hash=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)).toHex()
  const c=rig[0],ramp=depthRamp(),layer=document.createElement('canvas')
  layer.width=c.width;layer.height=c.height
  const context=layer.getContext('2d',{alpha:false}),img=context.createImageData(c.width,c.height)
  const dst=new Uint32Array(img.data.buffer)
  const encode=data=>{
   let text=''
   for(let j=0;j<data.length;j+=8192)text+=String.fromCharCode(...data.subarray(j,j+8192))
   return btoa(text)
  }
  window.frame82=async i=>{
   const state=states[i]
   v.update(state,w)
   const imgs=v.captureRig(state,w,rig)
   const raw=await v.raster(state,c)
   const {depth,stats}=decodePair(raw.depth,raw.instance,c.width,c.height)
   for(let j=0;j<depth.length;j++)dst[j]=ramp[depth[j]]
   context.putImageData(img,0,0)
   const jpeg=layer.toDataURL('image/jpeg',.97).split(',')[1]
   v.show(state,w,'front')
   return {i,tick:state.tick,jpeg,depth:encode(raw.depth),instance:encode(raw.instance),
    stats:[...stats],hash:await Promise.all(rig.map(k=>hash(Uint8Array.fromBase64(imgs[k.name].split(',')[1]))))}
  }
  return {build,report,camera:c,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 },{frames,cfg:meta.config,w:meta.frames[0].weather,options:args})
 assert.equal(setup.build,meta.build)
 assert.equal(setup.camera.name,'CAM_F0')
 assert.equal(frames.length,refs.length)
 const stream=[]
 for(let i=0;i<frames.length;i++){
  const {jpeg,depth,instance,...s}=await page.evaluate(i=>window.frame82(i),i)
  const key=String(s.tick).padStart(9,'0')+'.png'
  assert.equal(s.tick,frames[i].tick)
  assert.equal(s.i,i)
  const tile=Buffer.from(jpeg,'base64')
  stream.push(tile)
  s.visualization=digest(tile)
  s.matched=s.hash.map((h,n)=>h===refs[i].jpeg[n])
  for(const [k,v] of Object.entries({depth,instance})){
   const raw=Buffer.from(v,'base64')
   s[k]=digest(raw)
   files[k+'/CAM_F0/'+key]=raw
  }
  samples.push(s)
 }
 assert.deepEqual(errors,[])
 const zip=zipSync(files,{level:0})
 const count=samples.filter(s=>s.matched[0]).length
 const all=samples.reduce((n,s)=>n+s.matched.filter(Boolean).length,0)
 console.log({count,all,frames:samples.length,bytes:zip.length})
 await writeFile('maps82-'+label+'.mjpg',Buffer.concat(stream))
 await writeFile(prefix+'.zip',zip)
 await writeFile(prefix+'.json',JSON.stringify({setup,args,source:name,count,all,sha256:digest(zip),samples,errors},null,1))
}finally{await close()}
