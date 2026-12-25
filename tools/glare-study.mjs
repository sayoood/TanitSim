import {launch} from './browser.mjs'
import {decodePair} from '../src/raster.js'
import {inspect} from './night-audit.mjs'
import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {plans,states}=await inspect(46,6)
const controls=plans.map(([tick,,steer,throttle,brake])=>({tick,steer,throttle,brake}))
const verify=process.argv.includes('--verify')
const checks=[]
import {screenTest} from './glare-screen.mjs'
const errors=[],missing=[]
const {page,close}=await launch(1600,964,'?test',async page=>{

 page.on('pageerror',e=>errors.push(String(e).slice(0,320)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})

const hash=b=>createHash('sha256').update(b).digest('hex')
try{
 await page.click('#weather')
 assert.equal(await page.inputValue('#lensGlare'),'Original')
 await page.selectOption('#lensGlare','Lens')
 await page.click('#snow')
 assert.equal(await page.inputValue('#lensGlare'),'Lens')
 await page.evaluate(async({controls,states})=>{
  const {beginTrip}=await import('./src/navigator.js')
  const {step}=await import('./src/sim.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const {observation}=await import('./src/data.js')
  const v=lab.view,r=v.renderer,gl=r.getContext()
  const rig=calibratedRig()
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(n=>n.toString(16).padStart(2,'0')).join('')
  window.imageAt=async({tick,snow,night,lens})=>{
   const w={...skies,streetReflections:true,lensGlare:lens,season:snow?'winter':'autumn',hour:night?22.3:14.2,clouds:snow?.92:.24,fog:snow?.29:.065,snow}
   const s=beginTrip(0,7,'refe',{orbitPreview:true})
   while(s.tick<tick){step(s,controls[Math.floor(s.tick/6)]);impressions(s,w.snow)}
   const [,x,z]=states[tick/3]
   if(Math.hypot(s.ego.x-x,s.ego.z-z)>1e-7)throw Error('Pose mismatch')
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
    if(tick===486)buffers.push([base64(depth),base64(instance)])
    maps.push({name:c.name,depth:await digest(depth),instance:await digest(instance)})
   }
   return {front,side,images,maps,buffers,packet:observation(s,{},rig),weather:w,calls,triangles,contacts:s.contacts,glError:gl.getError()}
  }
  return true
 },{controls,states})
 const screen=await screenTest(page)
 await writeFile(verify?'evidence/glare-47-install-screen.json':'evidence/glare-47-screen.json',JSON.stringify(screen,null,2))
 assert.ok(screen.plain.sum===0&&screen.host[0].sum>0)
 assert.ok(screen.host.every(f=>!f.error&&(f.plane>0||f.sum===0)))
 assert.ok(screen.reset&&[...screen.visible,...screen.depth].every(v=>v.error===0))
 assert.ok(screen.visible[0].sum>0&&screen.visible.at(-1).sum===0&&screen.depth.filter(f=>f.plane<0).every(f=>f.sum===0))
 console.log('Depth screen',screen.depth.map(x=>[x.plane,x.sum]))
 const shots=[['start',0,.73,true],['lamp',486,.73,true],['after',510,.73,true],['rear',534,.73,true],['queue',720,.73,true],['cross',888,.73,true],['night',510,0,true],['sun',486,0,false]]
 const runs=[]
 for(const mode of (verify?['base','local']:['base','control','local','reset'])){
 const frames=[]
 const prefix='evidence/glare-47-'+mode
 for(const [label,tick,snow,night] of shots){
  const {front,side,images,buffers,...frame}=await page.evaluate(o=>imageAt(o),{tick,snow,night,lens:mode==='local'})
  assert.equal(frame.glError,0)
  assert.equal(frame.contacts,0)
  assert.deepEqual(errors,[])
  for(const [i,pair] of buffers.entries()){
   const [z,ids]=pair.map(x=>Buffer.from(x,'base64'))
   const planes=decodePair(z,ids,960,512)
   assert.ok(planes.stats.size)
   for(const [name,bytes] of [['depth',z],['instance',ids]]){
    assert.equal(hash(bytes),frame.maps[i][name])
    if(!verify)await writeFile(prefix+'-'+label+'-'+['f','l','r','b'][i]+'-'+name+'.png',bytes)
   }
  }
  const digests=[]
  for(const [i,url] of [front,side,...images].entries()){
   const name=prefix+'-'+label+['','-side','-f','-l','-r','-b'][i]+'.jpg'
   const b=Buffer.from(url.split(',')[1],'base64')
   if(!verify)await writeFile(name,b)
   digests.push(hash(b))
  }
  frames.push({label,tick,...frame,digests})
  console.log(label,frame.calls,frame.triangles,digests[0].slice(0,8))
 }
 const stats=await page.evaluate(()=>lab.view.glossStats)
 console.log(mode,stats)
 if(verify){
  const archive=JSON.parse(await readFile(prefix+'.json','utf8'))
  for(const [i,f] of frames.entries()){
   const old=archive.frames[i]
   assert.equal(f.label,old.label)
   assert.deepEqual(f.maps,old.maps)
   const identical=f.digests.map((d,k)=>d===old.digests[k])
   checks.push({mode,label:f.label,identical,digests:f.digests,maps:f.maps})
  }
 }else await writeFile(prefix+'.json',JSON.stringify({stats,frames,errors},null,2))
 if(runs.length){
  for(const [i,f] of frames.entries()){
   const old=runs[0][i]
   assert.deepEqual(f.packet,old.packet)
   assert.deepEqual(f.maps,old.maps)
   assert.equal(f.calls,old.calls)
   assert.equal(f.triangles,old.triangles)
   // Separate the four C1 JPEGs from the two preview renders. The
   // independent pixel audit measures every display and camera delta.
   if(mode!=='local')for(let k=2;k<6;k++)if(f.digests[k]!==old.digests[k])missing.push([mode,f.label,k])
   console.log(f.label,'RGB changed',f.digests.map((d,i)=>+(old.digests[i]!==d)))
  }
 }
 runs.push(frames)
 }
 if(verify){
  for(const mode of ['base','local']){
   const counts=checks.filter(c=>c.mode===mode).flatMap(c=>c.identical.slice(2))
   console.log(mode,counts.filter(Boolean).length,'of',counts.length,'C1 hashes repeated')
  }
  await writeFile('evidence/glare-47-check.json',JSON.stringify({checks,errors},null,2))
 }
 assert.deepEqual(missing,[],'Calibrated RGB repeats changed')
}finally{await close()}
