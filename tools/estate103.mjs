import {zipSync,strToU8} from '../vendor/fflate.js'
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const errors=[],file='evidence/orchard103-'+id
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const files={}
 const meta=await page.evaluate(async()=>{
  const {observation,calibrate}=await import('./src/data.js')
  const {beginTrip}=await import('./src/navigator.js'),{pilot,step}=await import('./src/sim.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {build}=await import('./src/build.js'),{skies}=await import('./src/view.js'),v=lab.view
  const s=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'}),cams=calibratedRig()
  v.prepareRig(rigCost(cams));v.warm(s,{...skies},cams);v.resetOptics()
  window.estate103=(t,h,current)=>{
   while(s.tick<t&&s.trip.status==='driving')step(s,pilot(s))
   if(s.contacts||s.tick!==t||!s.orchardFronts)throw Error('Incorrect drive')
   const state={...s},w={...skies,hour:h}
   if(!current)delete state.orchardFronts
   v.resetOptics();v.update(state,w)
   const visible={new:0,old:0}
   v.scene.traverseVisible(o=>{
    if(o.name.startsWith('Orchard estate'))visible.new+=o.count
    if(o.name.startsWith('Old orchard '))visible.old+=o.count
   })
   const images=v.captureRig(state,w,cams,{},true)
   const {ego,navigation,t_us}=observation(state,images,cams)
   v.show(state,w,'front')
   return {tick:s.tick,hour:h,current,visible,position:[s.ego.x,s.ego.z,s.ego.h],ego,navigation,t_us,images}
  }
  return {build,rig:cams.map(calibrate),stats:v.world.courts.stats.orchard}
 })
 if(id==='installed')assert.equal(meta.build,'TaniWorld 0.103.0')
 console.log(meta.build,meta.stats)
 assert.equal(meta.stats.houses,24)
 const rows=[],repeated=[]
 for(const t of [1110,1260,1440,1680])for(const h of [14.2,21.5])for(const current of [false,true,false]){
  const {images,...r}=await page.evaluate(p=>estate103(...p),[t,h,current])
  r.path=file+'-'+t+'-'+(h<18?'day':'night')+'-'+(current?'new':'old')+'.jpg'
  const again=!current&&rows.at(-1)?.tick===t&&rows.at(-1)?.hour===h
  r.files={}
  for(const [name,image] of Object.entries(images)){
   const b=Buffer.from(image.split(',')[1],'base64')
   const path=r.path.slice(file.length+1,-4)+'-'+name+'.jpg'
   const sha=createHash('sha256').update(b).digest('hex')
   if(!again)files[path]=b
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
  assert.equal(r.visible.new,current?24:0)
  assert.equal(r.visible.old===0,current)
  if(current){
   for(const k of ['position','ego','navigation','t_us'])assert.deepEqual(rows.at(-1)[k],r[k])
   assert.notEqual(rows.at(-1).sha,r.sha)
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
