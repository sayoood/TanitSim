// Repeat calibrated recording from a fixed physical trajectory. Do not feed
// outputs back into the dynamics. No framebuffer reads or renderer hooks.
import {launch} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {zipSync,strToU8} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const inputs=['day','night'].map(s=>JSON.parse(readFileSync('evidence/drive106-stage-'+s+'-new-branch-continuous.json')))
const out={sessions:[],samples:[],errors:[]},images={}
const value=(arg,fallback)=>process.argv.includes(arg)?Number(process.argv[process.argv.indexOf(arg)+1]):fallback
const count=value('--sessions',4),extent=value('--length',12),passes=value('--passes',2)
const id=process.argv.includes('--installed')?'installed':process.argv.includes('--ordered')?'ordered':'stage'
const path='evidence/packets107-'+id
const seen=new Map()
for(let n=0;n<count;n++){
 const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
  p.setDefaultNavigationTimeout(150000)
  p.on('pageerror',err=>out.errors.push(String(err)))
  p.on('console',m=>{if(m.type()==='error')out.errors.push(m.text())})
 },150000)
 try{
  out.sessions.push(await page.evaluate(async()=>{
   const {build}=await import('./src/build.js')
   const gl=lab.view.renderer.getContext()
   return {build,ua:navigator.userAgent,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
  }))
  for(let pass=0;pass<passes;pass++)for(const d of inputs){
   const {hour,cfg,start}=d
   const rows=d.rows.slice(0,extent)
   await page.evaluate(async({hour,cfg,start,rows,original})=>{
    const {beginTrip}=await import('./src/navigator.js')
    const {pilot,step}=await import('./src/sim.js')
    const {observation,validateControl}=await import('./src/data.js')
    const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
    const {skies}=await import('./src/view.js'),w={...skies,hour},v=lab.view,cams=calibratedRig()
    const s=beginTrip(2,12,'pilot',cfg)
    if(original)delete s.orchardDetails
    while(s.tick<start)step(s,pilot(s))
    s.trip.driver='refe'
    s.trip.spec={...s.trip.spec,driver:'refe'}
    v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
    window.fixedCapture=index=>{
     const row=rows[index]
     if(row.tick!==s.tick)throw Error('Wrong tick')
     v.update(s,w)
     const t=performance.now()
     const images=v.captureRig(s,w,cams,{},true)
     const ms=performance.now()-t
     v.show(s,w,'front')
     const obs=observation(s,images,cams)
     const ctrl=validateControl(row.answer,s.tick)
     for(let i=0;i<6;i++)step(s,ctrl)
     return {images,ego:obs.ego,ms}
    }
   },{hour,cfg,start,rows,original:id==='ordered'})
   for(const [i,row] of rows.entries()){
    const data=await page.evaluate(i=>fixedCapture(i),i)
    assert.deepEqual(data.ego,row.ego)
    const hashes={}
    for(const [cam,buf] of Object.entries(data.images)){
     const jpg=Buffer.from(buf.split(',')[1],'base64'),jpeg=hash(jpg)
     images[jpeg+'.jpg']=jpg
     hashes[cam]=jpeg
     const key=[hour,row.tick,cam].join('/')
     if(!seen.has(key))seen.set(key,jpeg)
     if(jpeg!==seen.get(key))console.log('Change',n,pass,key,jpeg.slice(0,8))
    }
    out.samples.push({session:n,pass,hour,tick:row.tick,hashes,ms:data.ms})
   }
  }
  assert.deepEqual(out.errors,[])
  console.log('Sessions',n+1,'observations',out.samples.length,'unique JPEGs',Object.keys(images).length)
  const body=JSON.stringify(out,null,2)
  writeFileSync(path+'.json',body)
  writeFileSync(path+'.zip',zipSync({...images,'manifest.json':strToU8(body)},{level:0}))
 }finally{await close()}
}
