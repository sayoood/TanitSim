// Diagnostic readbacks only. Reapply the same controls on every fresh renderer.
// Record hashes for the stages separately so that JPEG drift can be localized.
import {launch} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const inputs=['day','night'].map(s=>JSON.parse(readFileSync('evidence/drive106-stage-'+s+'-new-branch-continuous.json')))
const out={sessions:[],samples:[],errors:[]}
const id=process.argv.includes('--installed')?'installed':'stage'
const count=process.argv.includes('--sessions')?Number(process.argv[process.argv.indexOf('--sessions')+1]):3
const file='evidence/light107-'+id
const seen=new Map()
for(let n=0;n<count;n++){
 const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
  p.on('pageerror',err=>out.errors.push(String(err)))
  p.on('console',m=>{if(m.type()==='error')out.errors.push(m.text())})
 },150000)
 try{
  const session=await page.evaluate(async()=>{
   const {build}=await import('./src/build.js')
   const v=lab.view,r=v.renderer,gl=r.getContext()
   const render=r.render.bind(r)
   const digest=async array=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',array)),x=>x.toString(16).padStart(2,'0')).join('')
   const encode=obj=>digest(new TextEncoder().encode(JSON.stringify(obj)))
   const snap={},ground=v.world.ground
   const prev=ground.onAfterRender
   const uniformData=program=>{
    const uniforms={}
    for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
     const {name,size}=gl.getActiveUniform(program,i)
     for(let q=0;q<size;q++){
      const label=name.replace('[0]','['+q+']'),loc=gl.getUniformLocation(program,label)
      if(!loc)continue
      const val=gl.getUniform(program,loc)
      uniforms[label]=ArrayBuffer.isView(val)?Array.from(val):val
     }
    }
    return uniforms
   }
   ground.onAfterRender=function(...args){
    prev.call(this,...args)
    if(!snap.sample||!r.getRenderTarget())return
    const program=gl.getParameter(gl.CURRENT_PROGRAM)
    snap.sample.uniforms=uniformData(program)
    snap.sample.code=encode(gl.getAttachedShaders(program)?.map(s=>gl.getShaderSource(s)))
   }
   const sun=v.scene.children.find(o=>o.isDirectionalLight)
   r.render=function(scene,camera){
    render(scene,camera)
    const target=r.getRenderTarget()
    if(snap.sample&&scene===v.scene&&target?.width>=960){
     const {width:w,height:h}=target
     const hdr=new Float32Array(w*h*4)
     gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,hdr)
     if(!hdr[3])throw Error('Missing HDR readback '+gl.getError())
     snap.sample.hdr=digest(hdr)
     snap.sample.extent=[w,h]
     if(snap.sample.front){
      const tex=sun.shadow.map
      const depth=new Uint8Array(tex.width*tex.height*4)
      r.readRenderTargetPixels(tex,0,0,tex.width,tex.height,depth)
      if(!depth.some(x=>x))throw Error('Missing sun readback')
      snap.depth=digest(depth)
     }
    }
   }
   window.audit107={snap,digest,encode}
   return {build,ua:navigator.userAgent,dither:gl.isEnabled(gl.DITHER),
    gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    sky:await digest(v.scene.environment.image.data),wall:await encode(v.lightStats.colors)}
  })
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
    const {snap,digest,encode}=audit107
    const s=beginTrip(2,12,'pilot',cfg)
    while(s.tick<start)step(s,pilot(s))
    s.trip.driver='refe'
    s.trip.spec={...s.trip.spec,driver:'refe'}
    v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
    window.fixedCapture=async index=>{
     const row=rows[index]
     if(row.tick!==s.tick)throw Error('Wrong tick')
     v.update(s,w)
     const images={},samples=[]
     for(const c of cams){
      const t=snap.sample={front:c.name==='CAM_F0'}
      images[c.name]=v.sensor(s,w,c,false,null,.92)
      gl.readPixels(0,0,960,512,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
      snap.sample=null
      if(!t.uniforms||!t.hdr)throw Error('Missing intermediate '+c.name)
      samples.push({cam:c.name,raw:digest(buffer),hdr:t.hdr,shadow:snap.depth,extent:t.extent,
       field:encode(t.uniforms),code:t.code,uniforms:t.uniforms})
     }
     const obs=observation(s,images,cams)
     const err=gl.getError()
     v.show(s,w,'front')
     const ctrl=validateControl(row.answer,s.tick)
     for(let i=0;i<6;i++)step(s,ctrl)
     for(const sample of samples)for(const k of Object.keys(sample))sample[k]=await sample[k]
     return {images,samples,err,ego:obs.ego}
    }
   },{hour,cfg,start,rows})
   for(const [i,row] of rows.entries()){
    const data=await page.evaluate(i=>fixedCapture(i),i)
    assert.equal(data.err,0);assert.deepEqual(data.ego,row.ego)
    for(const entry of data.samples){
     const {cam}=entry
     const jpeg=Buffer.from(data.images[cam].split(',')[1],'base64')
     const result={session:n,hour,tick:row.tick,...entry,jpeg:hash(jpeg)}
     const key=[hour,row.tick,cam].join('-')
     const base=seen.get(key)??result
     seen.set(key,base)
     const changes=['code','field','shadow','hdr','raw','jpeg'].filter(k=>base[k]!==result[k])
     if(changes.length)console.log(n,key,changes.join(' '),Object.keys(entry.uniforms).filter(k=>JSON.stringify(entry.uniforms[k])!==JSON.stringify(base.uniforms[k])).join(',').slice(0,130))
     out.samples.push(result)
    }
   }
  }
  assert.deepEqual(out.errors,[])
  console.log('Sessions',n+1,'samples',out.samples.length)
  writeFileSync(file+'.json',JSON.stringify(out))
 }finally{await close()}
}
