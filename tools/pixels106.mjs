// Fresh browser sessions. Hold the full input sequence fixed, including
// the previous applied controls. Read the rear framebuffer before presenting.
import {launch} from './browser.mjs'
import {readFileSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {zipSync,strToU8} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const inputs=['day','night'].map(s=>JSON.parse(readFileSync('evidence/drive106-stage-'+s+'-new-branch-continuous.json')))
const out={sessions:[],samples:[],errors:[]},assets={}
const id=process.argv.includes('--installed')?'installed':'stage'
const count=Number(process.argv[process.argv.indexOf('--sessions')+1])
const path='evidence/pixels106-'+id
const seen=new Map()
for(let n=0;n<(count||3);n++){
 const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
  p.on('pageerror',err=>out.errors.push(String(err)))
  p.on('console',m=>{if(m.type()==='error')out.errors.push(m.text())})
 },150000)
 try{
  const session=await page.evaluate(async()=>{
   const {build}=await import('./src/build.js')
   const gl=lab.view.renderer.getContext()
   return {build,ua:navigator.userAgent,dither:gl.isEnabled(gl.DITHER),
           gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
  })
  assert.equal(session.build,inputs[0].build)
  out.sessions.push(session)
  for(const d of inputs){
   const {hour,cfg,start}=d
   const rows=d.rows.slice(0,6)
   await page.evaluate(async({hour,cfg,start,rows})=>{
    const {beginTrip}=await import('./src/navigator.js')
    const {pilot,step}=await import('./src/sim.js')
    const {observation,validateControl}=await import('./src/data.js')
    const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
    const {skies}=await import('./src/view.js'),w={...skies,hour},v=lab.view,cams=calibratedRig()
    const gl=v.renderer.getContext(),buffer=new Uint8Array(960*512*4)
    if(cams.at(-1).name!=='CAM_B0')throw Error('Unexpected framebuffer order')
    const b64=a=>{
     let s=''
     for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768))
     return btoa(s)
    }
    const s=beginTrip(2,12,'pilot',cfg)
    while(s.tick<start)step(s,pilot(s))
    s.trip.driver='refe'
    s.trip.spec={...s.trip.spec,driver:'refe'}
    v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
    window.fixedCapture=index=>{
     const row=rows[index]
     if(row.tick!==s.tick)throw Error('Wrong tick')
     v.update(s,w)
     const images=v.captureRig(s,w,cams,{},true)
     gl.readPixels(0,0,960,512,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
     const obs=observation(s,images,cams)
     const err=gl.getError()
     v.show(s,w,'front')
     const ctrl=validateControl(row.answer,s.tick)
     for(let i=0;i<6;i++)step(s,ctrl)
     return {images,raw:b64(buffer),err,ego:obs.ego}
    }
   },{hour,cfg,start,rows})
   for(const [i,row] of rows.entries()){
    const data=await page.evaluate(i=>fixedCapture(i),i)
    assert.equal(data.err,0)
    assert.deepEqual(data.ego,row.ego)
    const raw=Buffer.from(data.raw,'base64'),digest=hash(raw)
    assert.equal(raw.length,960*512*4)
    assert.ok(raw[3]===255&&raw.some((x,i)=>i%4!==3&&x>60))
    const hashes={}
    for(const [c,img] of Object.entries(data.images)){
     const jpg=Buffer.from(img.split(',')[1],'base64')
     hashes[c]=hash(jpg)
     if(c==='CAM_B0')assets[hashes[c]+'.jpg']=jpg
    }
    const ref=hour+'-'+row.tick
    const base=seen.get(ref)??raw
    seen.set(ref,base)
    let diff=0,max=0
    const examples=[]
    for(let i=0;i<raw.length;i++){
     if(raw[i]===base[i])continue
     diff++;max=Math.max(max,Math.abs(raw[i]-base[i]))
     if(examples.length<12)examples.push([(i>>2)%960,511-Math.floor(i/(4*960)),i%4,base[i],raw[i]])
    }
    assets[digest+'.rgba']=raw
    out.samples.push({session:n,hour,tick:row.tick,hashes,raw:digest,changedChannels:diff,maxDelta:max,examples,
      unlikeOriginal:Object.keys(hashes).filter(c=>hashes[c]!==row.sha[c])})
   }
  }
  console.log('Session',n,'different rear framebuffers',out.samples.filter(r=>r.session===n&&r.changedChannels).length)
  assert.deepEqual(out.errors,[])
  const body=JSON.stringify(out,null,2)
  writeFileSync(path+'.json',body)
  writeFileSync(path+'.zip',zipSync({...assets,'manifest.json':strToU8(body)},{level:0}))
 }finally{await close()}
}
