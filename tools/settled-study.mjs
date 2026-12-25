import {launch} from './browser.mjs'
import {decodePair} from '../src/raster.js'
import {avenueReference} from './avenue-reference.mjs'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const legacy=process.argv.includes('--before'),version=legacy?43:44
const prefix='evidence/curb-'+version
const errors=[]
const {page,close}=await launch(1600,964,'?test',async page=>{
 if(legacy)await avenueReference(page,43)
 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
const frames=[]
const hash=b=>createHash('sha256').update(b).digest('hex')
try{
 const stats=await page.evaluate(async()=>{
  const {step,createSim,pilot}=await import('./src/sim.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const {observation}=await import('./src/data.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  const rig=calibratedRig()
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(n=>n.toString(16).padStart(2,'0')).join('')
  window.imageAt=async({tick,snow,night})=>{
   const w={...skies,season:'winter',hour:night?22.3:11.4,clouds:.92,fog:.29,snow}
   const s=createSim(0)
   while(s.tick<tick){step(s,pilot(s));impressions(s,w.snow)}
   v.resetOptics();v.update(s,w)
   v.show(s,w,'front')
   const front=r.domElement.toDataURL('image/jpeg',.965)
   const {calls,triangles}=r.info.render
   const side=v.sensor(s,w,{name:'Detail',width:1440,height:810,right:0,up:2.35,forward:.36,yaw:49,pitch:-11,roll:0,exposure:1,fov:66})
   const images=[],maps=[],buffers=[]
   function base64(bytes){
    let binary=''
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return btoa(binary)
   }
   for(const c of rig){
    images.push(v.sensor(s,w,c,false,null,.92))
    const {depth,instance}=await v.raster(s,c)
    if(tick===264)buffers.push([base64(depth),base64(instance)])
    maps.push({name:c.name,depth:await digest(depth),instance:await digest(instance)})
   }
   return {front,side,images,maps,buffers,packet:observation(s,{},rig),weather:w,calls,triangles,contacts:s.contacts,glError:gl.getError()}
  }
  return v.world.snowStats||null
 })
 console.log('Snow at startup',stats)
 for(const [label,tick,snow,night] of [['bare',96,0,false],['dust',96,.32,false],['heavy',96,.85,false],['city',264,.85,false],['lamp',510,.73,true],['cross',890,.93,false],['reset',96,0,false],['repeat',96,.85,false]]){
  const {front,side,images,buffers,...frame}=await page.evaluate(o=>imageAt(o),{tick,snow,night})
  assert.equal(frame.glError,0)
  assert.equal(frame.contacts,0)
  assert.deepEqual(errors,[])
  for(const [i,pair] of buffers.entries()){
   const [z,ids]=pair.map(x=>Buffer.from(x,'base64'))
   const planes=decodePair(z,ids,960,512)
   assert.ok(planes.stats.size)
   for(const [name,bytes] of [['depth',z],['instance',ids]]){
    assert.equal(hash(bytes),frame.maps[i][name])
    await writeFile(prefix+'-city-'+['f','l','r','b'][i]+'-'+name+'.png',bytes)
   }
  }
  const digests=[]
  for(const [i,url] of [front,side,...images].entries()){
   const name=prefix+'-'+label+['','-side','-f','-l','-r','-b'][i]+'.jpg'
   const b=Buffer.from(url.split(',')[1],'base64')
   await writeFile(name,b);digests.push(hash(b))
  }
  frames.push({label,tick,...frame,digests})
  console.log(label,frame.calls,frame.triangles,digests[0].slice(0,8))
 }
 if(stats){
  Object.assign(stats,await page.evaluate(()=>lab.view.world.snowStats))
  stats.transition=await page.evaluate(async()=>{
   const {step,createSim,pilot}=await import('./src/sim.js'),{skies}=await import('./src/view.js')
   const s=createSim(0),v=lab.view,r=v.renderer,gl=r.getContext()
   while(s.tick<510)step(s,pilot(s))
   const w={...skies,hour:22.3,fog:.29,season:'winter',clouds:.92}
   const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
   function read(level){
    w.snow=level;v.update(s,w);v.show(s,w,'front')
    const data=new Uint8Array(4*width*height)
    gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data)
    return data
   }
   const reference=read(0)
   return [1e-6,.73,0].map(level=>{
    const pix=read(level)
    let count=0,max=0,error=0
    for(let i=0;i<pix.length;i+=4){
     const peak=Math.max(...[0,1,2].map(j=>Math.abs(pix[i+j]-reference[i+j])))
     count+=Number(peak>12);max=Math.max(max,peak);error+=peak
    }
    return {level,count,max,meanPeak:error/(width*height),pixels:width*height,gl:gl.getError()}
   })
  })
  console.log(stats.transition)
  assert.ok(stats.transition.every(f=>!f.gl))
  assert.ok(stats.transition[0].meanPeak<.1)
  assert.equal(stats.transition[2].max,0)
 }
 await writeFile(prefix+'.json',JSON.stringify({version,stats,frames,errors},null,2))
 for(const [a,b] of [[0,6],[2,7]]){
  assert.deepEqual(frames[a].maps,frames[b].maps)
  console.log('RGB repeat',frames[a].digests.filter((d,i)=>d===frames[b].digests[i]).length)
 }
 if(!legacy){
  const ref=JSON.parse(await readFile('evidence/curb-43.json','utf8'))
  for(const [k,f] of frames.entries()){
   const old=ref.frames[k]
   assert.deepEqual(JSON.parse(JSON.stringify(f.packet)),old.packet)
   assert.deepEqual(f.maps,old.maps)
   assert.equal(f.calls,old.calls)
   if(f.weather.snow===0)assert.deepEqual(f.digests,old.digests)
   else assert.ok(f.digests.some((value,j)=>value!==old.digests[j]))
   assert.equal(f.triangles,old.triangles)
   console.log(f.label,'RGB changed',f.digests.map((d,i)=>+(old.digests[i]!==d)))
  }
 }
}finally{await close()}
