import {launch} from './browser.mjs'
import {display68} from './avenue-reference.mjs'
import {writeFile,mkdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const installed=process.argv.includes('--installed')
const dir='comparison69',ref=process.argv.includes('--ref'),film=process.argv.includes('--film'),quick=process.argv.includes('--quick')
const hash=b=>createHash('sha256').update(b).digest('hex')
const errors=[]
const pictures=installed?dir+'/installed':dir
await mkdir(pictures,{recursive:true})
const {page,close}=await launch(1600,930,'?test&vehicle=q4',async p=>{
 if(ref)await display68(p)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 await page.click('#rig');await page.click('#brown');await page.click('#close')
 const info=await page.evaluate(async()=>{
  const {createSim}=await import('./src/sim.js'),{camera}=await import('./src/data.js')
  const {decodePair}=await import('./src/raster.js')
  const {skies}=await import('./src/view.js'),{build}=await import('./src/build.js')
  const {axles,advanceRoll,restRoll}=await import('./src/axles.js')
  const {variant}=await import('./src/catalog.js')
  const v=lab.view,s=createSim(0,{...lab.state.cfg,cycleDocks:true,walkers:0,shopWalkers:0,density:0,promenade:0,sideTraffic:0,circleCars:0,transit:0})
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,windscreen:true}
  const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
  window.wheels69=async(i,mode,on,t=null)=>{
   const id=[2,3,17,4,1,5][i],g=axles[variant('car',id)],sign=mode==='left'?-1:1
   const weather={...w,rollingWheels:on}
   s.streetEnds=on
   if(mode==='night')Object.assign(weather,{hour:22,rain:.18,crossLight:true})
   if(mode==='stock')Object.assign(weather,{coachwork:false,roadFilm:0})
   const a={id,kind:'car',x:2,z:-35,s:35,d:2,h:0,brake:false,v:0,indicator:0,roll:restRoll()}
   const close=mode==='detail'||mode==='left'||mode==='steer'||mode==='macro'
   let angle=sign*(mode==='corner'?.97:mode==='rear'?2.31:Math.PI/2),range=close?2.36:5.54
   if(mode==='steer')a.roll[4]=.31
   if(mode==='macro')range=1.88
   if(t!=null){
    a.v=2.16
    for(let n=0;n<Math.round(t*2.5);n++){
     const {x,z,h}=a
     a.z-=a.v/60
     advanceRoll(a,x,z,h,1/60,n+1)
    }
    a.s=-a.z
   }
   s.tick=t==null?0:Math.round(t*2.5);s.time=s.tick/60
   s.cars=[a]
   Object.assign(s.ego,{x:a.x+range*Math.sin(angle),z:a.z+range*Math.cos(angle)+(close?g.front:0),s:a.s-range*Math.cos(angle),h:-angle})
   const c=mode==='sensor'?lab.rig[0]:{...camera('Front',0,0,0),width:960,height:512,fov:close?54:58,up:close?.67:1.04,pitch:close?-9:-3.8}
   v.resetOptics();v.update(s,weather)
   const start=performance.now()
   const jpeg=v.sensor(s,weather,c,false,null,.96).split(',')[1]
   const ms=performance.now()-start
   if(t!=null)return {jpeg,ms}
   const {depth,instance}=await v.raster(s,c)
   const maps=decodePair(depth,instance,c.width,c.height)
   let covered=0,unlabelled=0
   if(close)for(let y=214;y<306;y++)for(let x=428;x<532;x++){
    const k=x+y*c.width
    if(maps.instance[k]!==id+1||!maps.depth[k])unlabelled++
    else covered++
   }
   return {jpeg,ms,depth:await hash(depth),instance:await hash(instance),covered,unlabelled}
  }
  return {build}
 })
 console.log(info.build)
 const rows=[],timing=[],samples=quick?['detail','side','corner','steer']:['detail','side','left','corner','steer','rear','night','sensor','stock']
 for(let i=0;i<6;i++)for(const mode of samples){
  const row={i,mode}
  for(const on of ref?[false]:quick?[true]:[false,true]){
   const {jpeg,...rest}=await page.evaluate(args=>window.wheels69(...args),[i,mode,on])
   assert.deepEqual(errors,[])
   const buf=Buffer.from(jpeg,'base64')
   const key=ref?'ref':on?'new':'old'
   row[key]={...rest,rgb:hash(buf)}
   await writeFile(pictures+'/'+mode+'-'+i+'-'+key+'.jpg',buf)
   if(rest.unlabelled)console.log(i,mode,key,'unlabelled',rest.unlabelled)
  }
  rows.push(row)
 }
 if(!quick&&!ref){
  const old=JSON.parse(await readFile(dir+'/base.json'))
  for(const [i,row] of rows.entries()){
   const prev=old.rows[i]
   assert.equal(row.mode,prev.mode)
   for(const k of ['rgb','depth','instance']){
    if(row.old[k]!==prev.ref[k])console.log('Reference changed',row.i,row.mode,k)
   }
   assert.equal(row.new.unlabelled,0)
   if(row.mode==='detail')for(const k of ['depth','rgb'])assert.notEqual(row.new[k],row.old[k])
  }
  for(let i=0;i<34;i++)for(const on of i%2?[true,false]:[false,true]){
   const ms=await page.evaluate(async args=>(await window.wheels69(...args)).ms,[2,'sensor',on,0])
   if(i>=6)timing.push({on,ms})
  }
  if(film)for(let i=0;i<216;i+=6)for(const on of [false,true]){
   const batch=await page.evaluate(async ([i,on])=>{
    const data=[]
    for(let j=0;j<6;j++){
     const n=i+j,k=Math.floor(n/72)
     data.push((await window.wheels69([2,1,5][k],k===1?'side':'detail',on,n%72)).jpeg)
    }
    return data
   },[i,on])
   await writeFile(pictures+'/'+(on?'fitted':'old')+'.mjpg',Buffer.concat(batch.map(x=>Buffer.from(x,'base64'))),{flag:i===0?'w':'a'})
  }
  info.clip=await page.evaluate(async()=>{
   lab.configure({hour:15,coachwork:true,streetReflections:true})
   lab.advance(45);lab.startRecording()
   for(let i=0;i<10;i++){lab.advance(6);lab.render()}
   const saved=await lab.stopRecording('manual')
   if(!saved||lab.lastStop.error)throw Error(lab.lastStop?.error||'Missing clip')
   await lab.openRun([saved.blob])
   const r=lab.clip
   if(!r.meta.rollingWheels)throw Error('Replay lost the wheel profile')
   const snapshots=[]
   for(const index of [0,r.rows.length-1,0]){
    await lab.seek(index);lab.render()
    if(!r.current.weather.rollingWheels||!r.current.streetEnds)throw Error('Missing world state')
    const wheels=[]
    lab.view.scene.traverseVisible(o=>{if(o.name==='Rolling wheels')wheels.push(...o.instanceMatrix.array)})
    snapshots.push(wheels)
   }
   if(!snapshots[0].length||JSON.stringify(snapshots[0])!==JSON.stringify(snapshots[2])||JSON.stringify(snapshots[0])===JSON.stringify(snapshots[1]))throw Error('Wheel seek mismatch')
   return {build:r.meta.build,frames:r.rows.length,samples:r.meta.samples,instances:snapshots[0].length/16,seek:true}
  })
  console.log(info.clip)
 }
 assert.deepEqual(errors,[])
 await writeFile(ref?dir+'/base.json':quick?dir+'/quick.json':installed?'evidence/wheels69-installed.json':'evidence/wheels69.json',JSON.stringify({info,rows,timing,errors},null,2))
 console.log(rows.length+' views, errors',errors)
}finally{await close()}
