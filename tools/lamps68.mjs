import {launch} from './browser.mjs'
import {display66} from './avenue-reference.mjs'
import {writeFile,mkdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const installed=process.argv.includes('--installed')
const dir='comparison68',ref=process.argv.includes('--ref'),film=process.argv.includes('--film')
const hash=b=>createHash('sha256').update(b).digest('hex')
const errors=[]
const pictures=installed?dir+'/installed':dir
await mkdir(pictures,{recursive:true})
const {page,close}=await launch(1600,930,'?test&vehicle=q4',async p=>{
 if(ref)await display66(p)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 await page.click('#rig');await page.click('#brown');await page.click('#close')
 const info=await page.evaluate(async()=>{
  const {createSim}=await import('./src/sim.js'),{camera}=await import('./src/data.js')
  const {decodePair}=await import('./src/raster.js')
  let baseline
  const {skies}=await import('./src/view.js'),{build}=await import('./src/build.js')
  const v=lab.view,s=createSim(0,{...lab.state.cfg,cycleDocks:true,walkers:0,shopWalkers:0,density:0,promenade:0,sideTraffic:0,circleCars:0,transit:0})
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,windscreen:true}
  const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
  window.lamps68=async(i,mode,on,t=null)=>{
   const id=[2,3,17,4,1,5][i],signal=mode==='left'?-1:mode==='right'||mode==='nightturn'?1:0
   const night=mode.startsWith('night')
   const angle=t==null?(mode==='corner'?.50:mode==='edge'?1.01:0):t
   const weather={...w,frontOptics:on,lensGlare:mode==='nightglare'}
   if(night)Object.assign(weather,{hour:22,rain:.18,crossLight:true})
   if(mode==='stock')Object.assign(weather,{coachwork:false,roadFilm:0})
   s.tick=signal?43-(id*13)%43:0
   s.cars=[{id,kind:'car',x:3,z:-35,s:35,d:3,h:Math.PI-angle,brake:false,v:0,indicator:signal}]
   Object.assign(s.ego,{x:3,z:-35+6.03,s:28.97,h:0})
   const c=mode==='sensor'?lab.rig[0]:{...camera('Front',0,0,0),width:960,height:512,fov:43,up:1.52,pitch:-7.9}
   v.resetOptics();v.update(s,weather)
   const start=performance.now()
   const jpeg=v.sensor(s,weather,c,false,null,.96).split(',')[1]
   const ms=performance.now()-start
   if(t!=null)return {jpeg,ms}
   const {depth,instance}=await v.raster(s,c)
   const maps=decodePair(depth,instance,c.width,c.height)
   let changed=0,unlabelled=0,changedOwner=0
   if(on){
    for(let k=0;k<maps.depth.length;k++)if(maps.depth[k]!==baseline.depth[k]){
     changed++
     if(!maps.instance[k])unlabelled++
     if(maps.instance[k]!==baseline.instance[k])changedOwner++
    }
   }else baseline=maps
   return {jpeg,ms,depth:await hash(depth),instance:await hash(instance),changed,unlabelled,changedOwner}
  }
  return {build}
 })
 console.log(info.build)
 const rows=[],timing=[],samples=['day','left','right','corner','edge','night','nightturn','nightglare','sensor','stock']
 const old=ref?null:JSON.parse(await readFile(dir+'/base.json'))
 for(let i=0;i<6;i++)for(const mode of samples){
  const row={i,mode}
  for(const on of ref?[false]:[false,true]){
   const {jpeg,...rest}=await page.evaluate(args=>window.lamps68(...args),[i,mode,on])
   assert.deepEqual(errors,[])
   const buf=Buffer.from(jpeg,'base64')
   const key=ref?'ref':on?'new':'old'
   row[key]={...rest,rgb:hash(buf)}
   await writeFile(pictures+'/'+mode+'-'+i+'-'+key+'.jpg',buf)
   if(!ref){
    const from=old.rows[rows.length].ref
    if(on&&mode!=='stock')assert.notEqual(row[key].rgb,from.rgb)
    else for(const field of ['depth','instance','rgb'])if(row[key][field]!==from[field])console.log('Mismatch',i,mode,key,field)
   }
  }
  rows.push(row)
 }
 if(!ref){
  for(let i=0;i<34;i++)for(const on of i%2?[true,false]:[false,true]){
   const ms=await page.evaluate(async args=>(await window.lamps68(...args)).ms,[2,'sensor',on,0])
   if(i>=6)timing.push({on,ms})
  }
  info.clip=await page.evaluate(async()=>{
   lab.configure({hour:15,coachwork:true,streetReflections:true})
   lab.advance(45);lab.startRecording()
   for(let i=0;i<10;i++){lab.advance(6);lab.render()}
   const saved=await lab.stopRecording('manual')
   if(!saved||lab.lastStop.error)throw Error(lab.lastStop?.error||'Missing clip')
   await lab.openRun([saved.blob]);await lab.seek(0);lab.render()
   const r=lab.clip
   if(!r.current.weather.frontOptics||!r.meta.frontOptics)throw Error('Replay lost the vehicle finish')
   return {build:r.meta.build,frames:r.rows.length,samples:r.meta.samples,frontOptics:r.current.weather.frontOptics}
  })
  console.log(info.clip)
  if(film)for(let i=0;i<216;i+=6)for(const on of [false,true]){
   const batch=await page.evaluate(async ([i,on])=>{
    const data=[]
    for(let j=0;j<6;j++){
     const n=i+j,k=Math.floor(n/72)
     const mode=k===2?'nightglare':k===1&&n<114?'right':'day'
     data.push((await window.lamps68([2,1,5][k],mode,on,-.39+1.12*(n%72)/71)).jpeg)
    }
    return data
   },[i,on])
   await writeFile(pictures+'/'+(on?'fitted':'old')+'.mjpg',Buffer.concat(batch.map(x=>Buffer.from(x,'base64'))),{flag:i===0?'w':'a'})
  }
 }
 assert.deepEqual(errors,[])
 await writeFile(ref?dir+'/base.json':installed?'evidence/headlamps68-installed.json':'evidence/lights68.json',JSON.stringify({info,rows,timing,errors},null,2))
 console.log(rows.length+' views, errors',errors)
}finally{await close()}
