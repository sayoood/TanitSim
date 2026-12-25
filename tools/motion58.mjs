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
const cycles=+(process.argv.find(s=>s.startsWith('--cycles='))?.slice(9)||2)
const hash=v=>createHash('sha256').update(v).digest('hex')
const ref=JSON.parse(await readFile('evidence/assist57-turn.json'))
const frames=[],archive=new Map()
for(const record of ref.original.files){
 const z=await readFile(record.path)
 assert.equal(hash(z),record.sha256)
 const {meta,files}=await unpack(new Blob([z]))
 for(const f of meta.frames.filter(f=>f.tick%6===0)){
  frames.push(f)
  for(const [k,path] of Object.entries(f.paths))archive.set(f.tick+k,hash(files[path]))
 }
}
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
  const rows=[],base=new Map(),normal=['serial','prime','prime-raw','prime-paced','stable'].includes(variant),read=!normal||variant==='prime-raw'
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
     if(variant==='prime-raf'&&pass===0)await new Promise(requestAnimationFrame)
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
      if(variant==='layers'){
       if(!hdr)throw Error('Missing HDR data')
       jobs.push(sha(hdr).then(h=>row.hdr=h))
      }
      jobs.push(Promise.all([p?sha(p):null,sha(encoded)]).then(([rgb,jpeg])=>Object.assign(row,{rgb,jpeg})))
      rows.push(row)
     }
     if(variant!=='nodisplay')v.show(s,w,'front',null,variant==='prime-raf'&&pass===0?s.prediction:null)
     await Promise.all(jobs)
     if((variant==='prime-raf'||variant==='prime-paced')&&pass===0)await new Promise(r=>setTimeout(r,185))
    }
   }
   if(gl.getError()!==0)throw Error('WebGL state')
   return {rows,attributes}
  }finally{r.render=render;HTMLCanvasElement.prototype.toDataURL=orig}
 },{states,variant,cycles})
 let rgba=0,jpeg=0,encoder=0,max=0,pixel=0
 const matches={},base=archive

 for(const row of rows){
  const key=row.tick+row.cam
  const first=matches[key]??=row
  rgba+=+(row.rgb!==first.rgb)
  jpeg+=+(row.jpeg!==first.jpeg)
  encoder+=+(row.rgb===first.rgb&&row.jpeg!==first.jpeg)

  row.archive=row.jpeg===base.get(key)
 }
 const summary={variant,ms:rows.at(-1).afterMs,frames:states.length,passes:cycles+1,repeats:rows.length-states.length*4,rgba,jpeg,encoder,archive:rows.filter(r=>r.archive).length}
 if(!rows[0].rgb)Object.assign(summary,{rgba:null,encoder:null})
 const a=JSON.parse(await readFile('evidence/motion58-a.json').catch(()=>'{"rows":[]}'))
 if(a.rows.length)console.log('Mismatch vs warm by pass',Array.from({length:cycles+1},(_,pass)=>rows.filter(r=>r.pass===pass).filter((r,i)=>r.jpeg!==a.rows[i].jpeg).length))
 console.log(summary)
 for(let i=0;i<=cycles;i++){
  const p=rows.filter(r=>r.pass===i)
  const dif=p.filter(v=>!v.archive)
  console.log(i,'JPEG different from live',dif.length,dif.slice(0,6).map(r=>r.tick+r.cam),'last',dif.at(-1)?.tick)
 }
 await writeFile('evidence/motion58-'+tag+'.json',JSON.stringify({summary,attributes,errors,rows}))
 assert.deepEqual(errors,[])
}finally{await close()}
