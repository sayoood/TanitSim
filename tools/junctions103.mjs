// Sample the installed route pilot using the same calibrated rig as REFe.
import {launch} from './browser.mjs'
import {zipSync,strToU8} from '../vendor/fflate.js'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
const files={},metadata={samples:[],errors}
try{
 for(const [from,to] of [[9,8],[2,12]]){
  const scene=await page.evaluate(async([from,to])=>{
   const {beginTrip}=await import('./src/navigator.js'),{pilot,step}=await import('./src/sim.js')
   const {observation,calibrate}=await import('./src/data.js'),{calibratedRig}=await import('./src/calibrated.js')
   const {build}=await import('./src/build.js'),{rigCost}=await import('./src/rig.js')
   const {skies}=await import('./src/view.js'),w={...skies},v=lab.view
   const cfg={egoModel:'q4',curbMode:'profile',refeMode:'feedback'}
   const s=beginTrip(from,to,'pilot',cfg),cams=calibratedRig()
   v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
   window.snap103=tick=>{
    while(s.tick<tick&&s.trip.status==='driving')step(s,pilot(s))
    if(s.contacts)throw Error('Pilot contact')
    v.update(s,w)
    const images=v.captureRig(s,w,cams,{},true)
    const {ego,navigation,t_us}=observation(s,images,cams)
    v.show(s,w,'front')
    const e=s.ego
    return {from,to,tick:s.tick,t_us,ego,navigation,position:[e.x,e.z,e.h],status:s.trip.status,images,contacts:s.contacts}
   }
   return {rig:cams.map(calibrate),build,cfg,w}
  },[from,to])
  if(id==='installed'&&scene.build!=='TaniWorld 0.102.0')throw Error('The archived PC test uses 0.102.0. Omit --installed for a fresh stage capture.')
  Object.assign(metadata,scene)
  for(const t of [0,120,240,360,480,600,720,840,930,990,1050,1110,1170,1200,1260,1320,1440,1680,1980,2700]){
   const {images,...row}=await page.evaluate(t=>snap103(t),t)
   const {tick}=row
   row.files={}
   for(const [cam,jpeg] of Object.entries(images)){
    const bytes=Buffer.from(jpeg.split(',')[1],'base64'),path=from+'-'+tick+'-'+cam+'.jpg'
    assert.ok(bytes.length>8000)
    files[path]=bytes
    row.files[cam]={path,sha:createHash('sha256').update(bytes).digest('hex')}
   }
   if(t===1110)await writeFile('evidence/junction103-'+id+'-'+from+'.jpg',files[row.files.CAM_F0.path])
   metadata.samples.push(row)
  }
 }
 assert.deepEqual(errors,[])
 assert.equal(metadata.samples.length,40)
 assert.deepEqual(new Set(metadata.samples.map(r=>r.navigation.command)),new Set(['left','straight','right','unknown']))
 assert.equal(metadata.samples.filter(r=>r.status==='arrived').length,2)
 const bytes=strToU8(JSON.stringify(metadata,null,2))
 files['manifest.json']=bytes
 const name='evidence/junction103-'+id
 await writeFile(name+'.json',bytes)
 await writeFile(name+'.zip',zipSync(files,{level:0}))
 console.log(metadata.build,metadata.samples.reduce((a,r)=>{const k=r.navigation.command;a[k]=(a[k]??0)+1;return a},{}))
}finally{await close()}
