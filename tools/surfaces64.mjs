import {launch} from './browser.mjs'
import {display66} from './avenue-reference.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const trim=process.argv.includes('--trim')
const road=trim||process.argv.includes('--road')
const errors=[],dir=trim?'comparison66':road?'comparison65':'comparison64'
await mkdir(dir,{recursive:true})
const archive=process.argv.includes('--archive')
const {page,close}=await launch(1600,930,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
 await display66(p,archive?63:trim?66:road?65:64)
})
try{
 await page.click('#rig');await page.click('#brown');await page.click('#close')
 const info=await page.evaluate(async()=>{
  const {createSim,step,pilot}=await import('./src/sim.js'),{camera}=await import('./src/data.js')
  const {decodePair}=await import('./src/raster.js')
  const {calibrate}=await import('./src/data.js')
  const {cameraTransform}=await import('./src/projection.js')
  const {skies}=await import('./src/view.js'),{build}=await import('./src/build.js')
  const v=lab.view,s=createSim(0,{...lab.state.cfg,cycleDocks:true,walkers:0,shopWalkers:0,density:0,promenade:0,sideTraffic:0,circleCars:0,transit:0})
  s.cars=[]
  const parked=v.world.parked.map(({c,id})=>[id,c.userData.variant,c.position.x,c.position.z])
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,windscreen:true}
  const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
  let priorMaps
  window.shot64=async(key,on,stop=false,indicator=0)=>{
   let depthPixels=0,idPixels=0,unassignedDepth=0
   let c={...camera('Close',0,0,0),width:1280,height:720,fov:55,up:1.55,pitch:-9}
   const weather={...w,coachwork:on}
   let skip=false
   Object.assign(s.ego,{s:32,z:-32,x:5.12,h:0})
   s.cars=[]
   if(key==='inspection')c={...camera('Inspection',61,2.1,3.55),width:1536,height:864,fov:66,up:1.55,pitch:-14}
   else if(key==='sensor')c=lab.rig.find(c=>c.name==='CAM_R0')
   else if(key.startsWith('fleet')){
    const parts=key.split('-')
    const index=Number(parts[1])
    const id=[2,3,17,4,1,5][index]
    const direction=Number(parts[2])
    s.tick=indicator?43-(id*13)%43:0
    s.cars=[{id,kind:'car',x:3,z:-35,s:35,d:3,h:direction*Math.PI/180,brake:stop,v:0,indicator}]
    Object.assign(s.ego,{x:3,z:-35+6.03,s:28.97,h:0})
    c.fov=52;c.pitch=-7
   }else{
    const [id,name,x,z]=parked.find(([id])=>id===2074)
    Object.assign(s.ego,{x:x-1.6,z:z+5.33,s:-z-5.33,h:.39})
    c.fov=47;c.pitch=-10
    if(key==='night')Object.assign(weather,{hour:22,rain:.45,crossLight:true,lensGlare:true})
    if(key==='snow')Object.assign(weather,{snow:.84,season:'winter',clouds:.8})
    if(key==='env')Object.assign(weather,{streetReflections:false,sideLighting:false,windscreen:false})
   }
   v.resetOptics();v.update(s,weather)
   const jpeg=v.sensor(s,weather,c,false,null,.96).split(',')[1]
   const {depth,instance}=await v.raster(s,c)
   const maps=decodePair(depth,instance,c.width,c.height)
   if(!on)priorMaps=maps
   else for(let j=0;j<maps.depth.length;j++){
    if(maps.depth[j]!==priorMaps.depth[j]){
     depthPixels++
     if(!maps.instance[j]&&!priorMaps.instance[j])unassignedDepth++
    }
    if(maps.instance[j]!==priorMaps.instance[j])idPixels++
   }
   return {jpeg,depthPixels,idPixels,unassignedDepth,width:c.width,height:c.height,instance:await hash(instance),depth:await hash(depth),wagonPixels:maps.stats.get(2075)?.count}
  }
  window.moving64=(i,on,maps=false)=>{
   const w2={...w,coachwork:on}
   let c=lab.rig.find(r=>r.name==='CAM_R0')
   s.cars=[]
   if(i<144){
    const t=i/143,angle=.265+.95*t
    const dist=5.34+.31*t
    Object.assign(s.ego,{s:39-Math.cos(angle)*dist,z:-39+Math.cos(angle)*dist,x:8.74-Math.sin(angle)*dist,h:angle})
    c={...camera('Review',0,0,0),width:960,height:512,fov:43+23*t,up:1.55,pitch:-9}
   }else if(i>=288){
    c=lab.rig.find(r=>r.name==='CAM_F0')
    const station=57+(i-288)/143*13.5
    Object.assign(w2,{hour:10.45,clouds:.58})
    Object.assign(s.ego,{s:station,z:-station,x:5.12,h:0})
   }else{
    const station=27+(i-144)/143*16
    Object.assign(s.ego,{s:station,z:-station,x:5.12,h:0})
   }
   s.tick=Math.round(60*i/24);s.time=s.tick/60
   v.resetOptics();v.update(s,w2)
   const jpeg=v.sensor(s,w2,c,false,null,.96).split(',')[1]
   if(!maps)return jpeg
   const project=cameraTransform(s.ego,c),origin=project(0,0,0)
   const rot=[[1,0,0],[0,1,0],[0,0,1]].map(p=>project(...p).map((v,i)=>v-origin[i]))
   const pack=b=>{let str='';for(let i=0;i<b.length;i+=16000)str+=String.fromCharCode(...b.subarray(i,i+16000));return btoa(str)}
   return v.raster(s,c).then(({depth,instance})=>({jpeg,origin,rot,c:calibrate(c),depth:pack(depth),instance:pack(instance)}))
  }
  window.rate64=on=>{
   const times=[],gl=v.renderer.getContext(),vreme={...w,coachwork:on}
   const c=lab.rig.find(c=>c.name==='CAM_R0')
   Object.assign(s.ego,{s:32,z:-32,x:5.12,h:0});s.cars=[]
   v.resetOptics();v.update(s,vreme)
   for(let i=0;i<17;i++){
    const t=performance.now();v.sensor(s,vreme,c,false,null,.91);gl.finish()
    if(i>2)times.push(performance.now()-t)
   }
   return {times,width:c.width,height:c.height,panelBytes:v.glossStats.panelBytes}
  }
  return {build,parked:parked.filter(a=>a[0]>=2073&&a[0]<=2076),default:skies.coachwork,traffic:s.cfg.smoothTraffic}
 })
 console.log(info)
 const rows=[]
 const keys=['wagon','inspection','sensor','env','night','snow',...[0,1,2,3,4,5].flatMap(k=>[0,80,150].map(d=>'fleet-'+k+'-'+d))]
 for(const key of keys){
  for(const on of archive?[false]:[false,true]){
   const {jpeg,...meta}=await page.evaluate(({key,on})=>window.shot64(key,on),{key,on})
   assert.deepEqual(errors,[])
   const buf=Buffer.from(jpeg,'base64')
   const file=key+'-'+(archive?'ref':on?'on':'off')+'.jpg'
   await writeFile(dir+'/'+file,buf)
   if(on&&trim){
    assert.equal(meta.unassignedDepth,0,key+' background')
    assert.ok(meta.idPixels<meta.width*meta.height*.001,key+' IDs')
    assert.ok(meta.depthPixels<meta.width*meta.height*.04,key+' depth')
   }else if(on){
    assert.equal(meta.depth,rows.at(-1).depth,key+' depth')
    assert.equal(meta.instance,rows.at(-1).instance,key+' IDs')
   }
   rows.push({file,...meta,sha256:digest(buf)})
  }
 }
 if(!archive){
  if(trim){
   info.rearLamp=[]
   for(let id=0;id<6;id++){
    const label='fleet-'+id+'-0'
    const on=await page.evaluate(k=>window.shot64(k,true,true),label)
    const off=await page.evaluate(k=>window.shot64(k,true),label)
    const released=digest(Buffer.from(off.jpeg,'base64'))
    const lit=Buffer.from(on.jpeg,'base64')
    assert.notEqual(digest(lit),released)
    assert.equal(released,rows.find(r=>r.file===label+'-on.jpg').sha256)
    await writeFile(dir+'/stop-'+id+'.jpg',lit)
    const test={id,braking:digest(lit),released}
    for(const side of [-1,1]){
     const blink=await page.evaluate(([k,side])=>window.shot64(k,true,true,side),[label,side])
     const buf=Buffer.from(blink.jpeg,'base64')
     const name=side<0?'left':'right'
     test[name]=digest(buf)
     assert.notEqual(test.braking,test[name])
     await writeFile(dir+'/'+name+'-'+id+'.jpg',buf)
    }
    assert.notEqual(test.left,test.right)
    info.rearLamp.push(test)
   }
  }
  info.timings=[]
  for(const on of [false,true,true,false])info.timings.push({on,...await page.evaluate(a=>window.rate64(a),on)})
  assert.deepEqual(errors,[])
  if(process.argv.includes('--vision')){
   await mkdir(dir+'/flow',{recursive:true})
   const poses=[]
   for(let i=0;i<(road?432:288);i+=4){
    const {jpeg,depth,instance,...pose}=await page.evaluate(i=>window.moving64(i,false,true),i)
    const enhanced=await page.evaluate(([i,trim])=>window.moving64(i,true,trim),[i,trim])
    const changed=trim?enhanced.jpeg:enhanced
    if(trim)for(const [suffix,x] of [['z2.png',enhanced.depth],['id2.png',enhanced.instance]])await writeFile(dir+'/flow/'+i+'-'+suffix,Buffer.from(x,'base64'))
    for(const [suffix,x]of [['a.jpg',jpeg],['b.jpg',changed],['depth.png',depth],['id.png',instance]])await writeFile(dir+'/flow/'+i+'-'+suffix,Buffer.from(x,'base64'))
    poses.push({i,...pose})
    assert.deepEqual(errors,[])
   }
   await writeFile(dir+'/flow/poses.json',JSON.stringify(poses))
  }
  if(process.argv.includes('--film')){
   for(let i=0;i<288;i+=6)for(const on of [false,true]){
    const jpgs=await page.evaluate(([i,on])=>Array.from({length:6},(_,j)=>window.moving64(i+j,on)),[i,on])
    const file=on?'separated':'scan'
    await writeFile(dir+'/'+file+'.mjpg',Buffer.concat(jpgs.map(x=>Buffer.from(x,'base64'))),{flag:i===0?'w':'a'})
    assert.deepEqual(errors,[])
   }
  }
  await page.click('#weather')
  const state=await page.inputValue('#coachwork')
  if(road){
   assert.equal(state,'Light road dust')
   for(const [index,name] of ['Original scan','Separated materials','Light road dust','Road spray'].entries()){
    await page.selectOption('#coachwork',{index})
    assert.equal(await page.inputValue('#coachwork'),name)
   }
  }
  await page.selectOption('#coachwork',{index:0})
  await page.click('#close')
  await page.click('#traffic')
  await page.selectOption('#trafficResponse',{index:1})
  await page.click('#apply')
  console.log('Settings',state,await page.evaluate(()=>lab.state.cfg.smoothTraffic))
  info.clip=await page.evaluate(async()=>{
   lab.configure({hour:15,coachwork:true,streetReflections:true})
   lab.advance(45);lab.startRecording()
   for(let i=0;i<10;i++){lab.advance(6);lab.render()}
   const saved=await lab.stopRecording('manual')
   if(!saved||lab.lastStop.error)throw Error(lab.lastStop?.error||'Missing clip')
   await lab.openRun([saved.blob]);await lab.seek(0);lab.render()
   const r=lab.clip
   if(!r.current.weather.coachwork||!r.meta.coachwork||!r.meta.config.smoothTraffic)throw Error('Replay lost the vehicle finish or driver profile')
   return {build:r.meta.build,frames:r.rows.length,samples:r.meta.samples,roadFilm:r.current.weather.roadFilm,profile:r.current.weather.coachwork,traffic:r.meta.config.smoothTraffic}
  })
  if(road)assert.equal(info.clip.roadFilm,1)
  console.log('Recorded',info.clip)
 }
 await writeFile(dir+'/'+(archive?'ref':'check')+'.json',JSON.stringify({info,rows,errors},null,2))
 console.log(rows.length+' views checked',errors)
}finally{await close()}
