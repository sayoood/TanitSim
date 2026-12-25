import {zipSync,strToU8} from '../vendor/fflate.js'
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const errors=[],file='evidence/orchard107-'+id
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.setDefaultNavigationTimeout(150000)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
},150000)
try{
 const files={}
 const meta=await page.evaluate(async()=>{
  const {observation,calibrate}=await import('./src/data.js')
  const {beginTrip}=await import('./src/navigator.js'),{pilot,step}=await import('./src/sim.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {build}=await import('./src/build.js'),{skies}=await import('./src/view.js'),v=lab.view
  const s=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'}),cams=calibratedRig()
  v.prepareRig(rigCost(cams));v.warm(s,{...skies},cams);v.resetOptics()
  window.estate107=(t,h,current)=>{
   while(s.tick<t&&s.trip.status==='driving')step(s,pilot(s))
   if(s.contacts||s.tick!==t||!s.orchardDetails)throw Error('Incorrect drive')
   const state={...s},w={...skies,hour:h,...(h===12?{season:'winter',snow:.85,clouds:.8,fog:.3}:{})}
   if(!current)delete state.orchardDetails
   v.resetOptics();v.update(state,w)
   const visible={new:0,old:0,blocks:0,beds:0,fittings:0,bushes:0}
   v.scene.traverseVisible(o=>{
    if(o.name.startsWith('Orchard rolled edge')){visible.new++;visible.blocks+=o.geometry.userData.blocks}
    if(o.name==='Orchard flower bed')visible.beds+=o.count
    if(o.name==='Orchard sign fittings')visible.fittings++
    if(o.name==='Orchard boundary shrubs')visible.bushes+=o.count
    if(o.name==='Orchard original edges')visible.old+=o.count
   })
   const start=performance.now(),images=v.captureRig(state,w,cams,{},true),ms=performance.now()-start
   const {ego,navigation,t_us}=observation(state,images,cams)
   v.show(state,w,'front')
   return {tick:s.tick,hour:h,current,ms,visible,position:[s.ego.x,s.ego.z,s.ego.h],ego,navigation,t_us,images}
  }
  return {build,rig:cams.map(calibrate),stats:v.world.courts.stats.orchard}
 })
 assert.equal(meta.build,'TaniWorld 0.107.0')
 console.log(meta.build,meta.stats)
 assert.equal(meta.stats.houses,24)
 const rows=[],repeated=[]
 for(const t of [850,1044,1110,1170,1440,1680])for(const h of (t===1110?[14.2,21.5,12]:[14.2,21.5]))for(const current of [false,true,false]){
  const {images,...r}=await page.evaluate(p=>estate107(...p),[t,h,current])
  r.path=file+'-'+t+'-'+(h===12?'snow':h<18?'day':'night')+'-'+(current?'new':'old')+'.jpg'
  const again=!current&&rows.at(-1)?.tick===t&&rows.at(-1)?.hour===h
  r.files={}
  for(const [name,image] of Object.entries(images)){
   const b=Buffer.from(image.split(',')[1],'base64')
   const path=r.path.slice(file.length+1,-4)+'-'+name+'.jpg'
   const sha=createHash('sha256').update(b).digest('hex')
   if(!again){
    files[path]=b
    if(t===1110&&['CAM_L0','CAM_R0'].includes(name)||t===1170&&name==='CAM_L0')await writeFile(file+'-'+path,b)
   }
   r.files[name]={path,sha}
  }
  if(again){
   repeated.push({tick:t,hour:h,identical:Object.keys(images).filter(k=>rows.at(-2).files[k].sha===r.files[k].sha)})
   continue
  }
  const bytes=files[r.files.CAM_F0.path]
  await writeFile(r.path,bytes)
  r.sha=createHash('sha256').update(bytes).digest('hex')
  assert.ok(bytes.length>8000)
  assert.equal(r.visible.new,current?3:0)
  assert.equal(r.visible.fittings,current?3:0)
  assert.equal(r.visible.bushes,current?176:0)
  assert.equal(r.visible.blocks,current?1157:0)
  assert.equal(r.visible.beds>0,current)
  assert.equal(r.visible.old===0,current)
  if(current){
   for(const k of ['position','ego','navigation','t_us'])assert.deepEqual(rows.at(-1)[k],r[k])
   assert.ok(Object.entries(r.files).some(([k,f])=>rows.at(-1).files[k].sha!==f.sha))
  }
  rows.push(r)
 }
 assert.deepEqual(errors,[])
 const json=strToU8(JSON.stringify({...meta,rows,repeated,errors},null,2))
 files['manifest.json']=json
 await writeFile(file+'.json',json)
 await writeFile(file+'.zip',zipSync(files,{level:0}))
 console.log('identical repeats',repeated.map(r=>r.identical.length))
 console.log(rows.length+' frames verified')
}finally{await close()}
