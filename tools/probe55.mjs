// Re-render fixed states with four fresh calibrated cameras per state.
// Compare the lossless RGBA encoder input and encoded JPEG independently.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const tag=process.argv.find(s=>s.startsWith('--tag='))?.slice(6)||'study'
assert.match(tag,/^[a-z0-9-]+$/)
const variant=process.argv.find(s=>s.startsWith('--variant='))?.slice(10)||'stock'
const cycles=+(process.argv.find(s=>s.startsWith('--cycles='))?.slice(9)||5)
const hash=v=>createHash('sha256').update(v).digest('hex')
const ref=JSON.parse(await readFile('evidence/quick54-turn.json'))
const first=ref.updated.files[0],z=await readFile(first.path)
assert.equal(hash(z),first.sha256)
const {meta,files}=await unpack(new Blob([z]))
const frames=meta.frames.filter(f=>f.tick%6===0&&f.tick<=90)
const states=(variant==='layers'?frames.slice(0,2):frames).map(({result,paths,...s})=>s)
const errors=[]
const {page,close}=await launch(1280,790,'?test&vehicle=a6',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 const {rows,attributes}=await page.evaluate(async({states,cycles,variant})=>{
  const {calibratedRig}=await import('./src/calibrated.js')
  const {decodeURL}=await import('./src/data.js')
  const v=lab.view,r=v.renderer,gl=r.getContext(),rig=calibratedRig()
  const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
  const rows=[],base=new Map(),normal=['serial','prime','prime-raw','stable'].includes(variant),read=!normal||variant==='prime-raw'
  const orig=HTMLCanvasElement.prototype.toDataURL
  let pixels,linear
  const render=r.render
  if(variant==='layers')r.render=function(...args){
   const t=this.getRenderTarget()
   const ret=render.apply(this,args)
   if(t&&t.width>=1320&&t.height>=700){
    linear=new Float32Array(t.width*t.height*4)
    gl.readPixels(0,0,t.width,t.height,gl.RGBA,gl.FLOAT,linear)
    if(gl.getError()!==0)throw Error('HDR probe could not read float framebuffer')
   }
   return ret
  }
  HTMLCanvasElement.prototype.toDataURL=function(...args){
   const url=orig.apply(this,args)
   if(read&&this.width===960&&this.height===512&&args[0]==='image/jpeg'){
    pixels=this.getContext('2d').getImageData(0,0,this.width,this.height).data
   }
   return url
  }
  try{
   v.update(states[0],states[0].weather)
   const aniso=gl.getExtension('EXT_texture_filter_anisotropic')
   if(variant==='dither')gl.disable(gl.DITHER)
   if(variant==='eco')v.resize('Eco')
   if(variant==='iso'){
    const original=gl.texParameterf.bind(gl)
    gl.texParameterf=(t,p,x)=>original(t,p,p===aniso.TEXTURE_MAX_ANISOTROPY_EXT?1:x)
    v.scene.traverse(n=>{
     if(!n.material)return
     for(const m of [n.material].flat())for(const item of Object.values(m))if(item?.isTexture&&item.anisotropy>1){
      item.anisotropy=1;item.needsUpdate=true
     }
    })
   }
   const attributes={dither:gl.isEnabled(gl.DITHER),multisamples:gl.getParameter(gl.SAMPLES),optics:v.opticsStats()}
   attributes.warm=[]
   const started=performance.now()
   if(variant.startsWith('prime')){
    const s=states[0]
    for(let i=0;i<10;i++){
     v.update(s,s.weather)
     const urls=rig.map(c=>decodeURL(v.sensor(s,s.weather,c,false,null,.92)))
     attributes.warm.push({afterMs:performance.now()-started,signals:await Promise.all(urls.map(sha))})
    }
   }
   for(let pass=0;pass<=cycles;pass++){
    v.resetOptics()
    if(variant==='layers')await new Promise(r=>setTimeout(r,150))
    for(const s of states){
     const w=s.weather
     v.update(s,w)
     const jobs=[]
     for(const c of rig){
      pixels=linear=null
      const encoded=decodeURL(v.sensor(s,w,c,false,null,.92))
      const p=pixels,hdr=linear
      if(read&&!p)throw Error('Missing lossless input')
      const row={pass,tick:s.tick,cam:c.name,afterMs:performance.now()-started}
      const key=s.tick+c.name
      if(!pass)base.set(key,p)
      const ref=base.get(key)
      let count=0,max=0
      const changes=[]
      if(pass&&read)for(let k=0;k<p.length;k+=4){
       const d=Math.max(Math.abs(p[k]-ref[k]),Math.abs(p[k+1]-ref[k+1]),Math.abs(p[k+2]-ref[k+2]))
       if(d){count++;max=Math.max(max,d);if(changes.length<20)changes.push([k/4%960,Math.floor(k/3840),...ref.slice(k,k+3),...p.slice(k,k+3)])}
      }
      Object.assign(row,{count,max,changes})
      if(variant==='layers'){
       if(!hdr)throw Error('Missing HDR data')
       jobs.push(sha(hdr).then(h=>row.hdr=h))
      }
      jobs.push(Promise.all([p?sha(p):null,sha(encoded)]).then(([rgb,jpeg])=>Object.assign(row,{rgb,jpeg})))
      rows.push(row)
     }
     if(variant!=='nodisplay')v.show(s,w,'front')
     await Promise.all(jobs)
    }
   }
   if(gl.getError()!==0)throw Error('WebGL state')
   return {rows,attributes}
  }finally{r.render=render;HTMLCanvasElement.prototype.toDataURL=orig}
 },{states,variant,cycles})
 let rgba=0,jpeg=0,encoder=0,max=0,pixel=0
 const matches={},base=new Map()
 for(const f of frames)for(const [k,path] of Object.entries(f.paths))base.set(f.tick+k,hash(files[path]))
 for(const row of rows){
  const key=row.tick+row.cam
  const first=matches[key]??=row
  rgba+=+(row.rgb!==first.rgb)
  jpeg+=+(row.jpeg!==first.jpeg)
  encoder+=+(row.rgb===first.rgb&&row.jpeg!==first.jpeg)
  max=Math.max(max,row.max);pixel+=row.count
  row.archive=row.jpeg===base.get(key)
 }
 const summary={variant,frames:states.length,passes:cycles+1,repeats:rows.length-states.length*4,rgba,jpeg,encoder,max,pixel,archive:rows.filter(r=>r.archive).length}
 if(!rows[0].rgb)Object.assign(summary,{rgba:null,encoder:null,max:null,pixel:null})
 console.log(summary,rows.filter(r=>r.count).slice(0,6).map(r=>[r.tick,r.cam,r.changes[0]]))
 await writeFile('evidence/probe55-'+tag+'.json',JSON.stringify({summary,attributes,errors,rows}))
 assert.deepEqual(errors,[])
}finally{await close()}
