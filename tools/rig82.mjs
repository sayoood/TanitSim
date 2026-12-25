// Four-camera replay on fixed poses. The production recording, model and
// planner are untouched. Compare every acquisition to the archived inputs.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import {zipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const args=process.argv.slice(2),has=x=>args.includes('--'+x)
const label=args.find(a=>!a.startsWith('--'))
assert.match(label,/^[a-z0-9-]+$/)
const name='stone81-rainretry'
const {meta}=await unpack(new Blob([await readFile('evidence/'+name+'-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/'+name+'-review.json'))
const refs=(await readFile('evidence/'+name+'-trace.jsonl','utf8')).trim().split(/\r?\n/).map(x=>JSON.parse(x))
const prefix='evidence/rig82-'+label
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
  let raw=[],hdr=[],copy=[]
  if(options.includes('--inspect')){
   const orig=r.render,draw=CanvasRenderingContext2D.prototype.drawImage
   r.render=function(scene,cam){
    const value=orig.call(this,scene,cam)
    const target=this.getRenderTarget()
    if(target&&target.width>1000&&target.height>512&&target.texture.type===1016){
     const p=new Uint16Array(target.width*target.height*4)
     this.readRenderTargetPixels(target,0,0,target.width,target.height,p)
     hdr.push(hash(p))
    }
    return value
   }
   CanvasRenderingContext2D.prototype.drawImage=function(...args){
    const test=args[0]===r.domElement&&this.canvas.width===960&&this.canvas.height===512
    if(test){
     const b=new Uint8Array(960*512*4)
     gl.readPixels(0,0,960,512,gl.RGBA,gl.UNSIGNED_BYTE,b)
     raw.push(hash(b))
    }
    const result=draw.apply(this,args)
    if(test)copy.push(hash(this.getImageData(0,0,960,512).data))
    return result
   }
  }
  window.frame82=async(i,pass)=>{
   const state=states[i]
   raw=[];hdr=[];copy=[]
   const t=performance.now()
   v.update(state,w)
   const imgs=v.captureRig(state,w,rig,{},!options.includes('--serial'))
   const ms=performance.now()-t
   const layers=await Promise.all([Promise.all(hdr),Promise.all(raw),Promise.all(copy)])
   v.update(state,w);v.show(state,w,'front')
   return {i,tick:state.tick,pass,ms,imgs,layers}
  }
  return {build,report,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    names:rig.map(x=>x.name),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
 },{frames,cfg:meta.config,w:meta.frames[0].weather,options:args})
 console.log(setup)
 const limit=has('all')?301:has('short')?12:81
 for(let pass=0;pass<(has('once')?1:2);pass++){
  let same=0,repeat=0
  for(let i=0;i<limit;i++){
   const {imgs,...sample}=await page.evaluate(a=>window.frame82(...a),[i,pass])
   sample.hash=[]
   for(const [j,n] of setup.names.entries()){
    const jpeg=Buffer.from(imgs[n].split(',')[1],'base64')
    const h=digest(jpeg)
    sample.hash.push(h)
    same+=Number(h===refs[i].jpeg[j])
    if(pass)repeat+=Number(h===samples[i].hash[j])
    if(h!==refs[i].jpeg[j]||i<2||has('save'))files[h+'.jpg']=jpeg
   }
   samples.push(sample)
  }
  console.log(pass,same,'matching archive of',4*limit,repeat,'matching first pass')
 }
 assert.deepEqual(errors,[])
 const zip=zipSync(files,{level:0})
 await writeFile(prefix+'.zip',zip)
 await writeFile(prefix+'.json',JSON.stringify({setup,args,source:name,limit,sha256:digest(zip),samples,errors},null,1))
}finally{await close()}
