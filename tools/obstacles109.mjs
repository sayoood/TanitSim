// Matched-pose visual challenges. Park one actor on the observed exit lane.
// No simulator actor data or pose may enter the road detector.
import {launch} from './browser.mjs'
import {zipSync,strToU8} from '../vendor/fflate.js'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const holdout=process.argv.includes('--holdout')
const file='evidence/obstacles109-'+(holdout?'extra-':'')+id,errors=[]
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.setDefaultNavigationTimeout(150000)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
},150000)
try{
 const rows=[],files={}
 const meta=await page.evaluate(async()=>{
  const {calibrate}=await import('./src/data.js'),{calibratedRig}=await import('./src/calibrated.js')
  const {build}=await import('./src/build.js'),{skies}=await import('./src/view.js')
  const {beginTrip}=await import('./src/navigator.js'),{pilot,step}=await import('./src/sim.js')
  const {dimensions,variant}=await import('./src/catalog.js'),{rigCost}=await import('./src/rig.js')
  const {lane,zc}=await import('./src/round.js')
  const cams=calibratedRig(),v=lab.view
  const s=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'})
  while(s.tick<1110)step(s,pilot(s))
  s.trip.driver='refe';s.trip.spec={...s.trip.spec,driver:'refe'}
  v.prepareRig(rigCost(cams));v.warm(s,{...skies},cams);v.resetOptics()
  let trial,w
  window.set109=({hour,history,weather})=>{
   trial=structuredClone(s)
   for(const a of history)for(let k=0;k<6;k++)step(trial,a)
   w={...skies,hour,...weather}
   const e=trial.ego
   return {x:e.x,z:e.z,h:e.h,tick:trial.tick}
  }
  window.frame109=({kind,id,gap,offset})=>{
   const e=trial.ego
   let actor=null,model=null
   if(kind){
    model=variant(kind,id)
    const length=dimensions[model][2]
    actor={kind,id,v:0,acc:0,h:-Math.PI/2,stride:1,d:0,ground:.018,brake:true,
     x:e.x-dimensions.q4[2]/2-gap-length/2,z:zc-lane-offset}
    if(id===8800)Object.assign(actor,{role:'child',walk:0,side:-1,crossing:true,moving:false})
    if(['football','roll','wheel'].includes(kind))Object.assign(actor,{object:true,spin:0,ground:0})
   }
   const people=actor&&kind==='person'?[...trial.people,actor]:trial.people
   const cars=actor&&!actor.object&&kind!=='person'?[...trial.cars,actor]:trial.cars
   const scene={...trial,cars,people,...(actor?.object?{objects:[...(trial.objects??[]),actor]}:{})}
   v.resetOptics();v.update(scene,w)
   const jpeg=v.captureRig(scene,w,[cams[0]],{},true).CAM_F0
   v.show(scene,w,'front')
   return {jpeg,actor,model}
  }
  return {build,cam:calibrate(cams[0])}
 })
 assert.equal(meta.build,'TaniWorld 0.108.0')
 for(const light of (holdout?['overcast','rain','dusk','snow']:['day','night'])){
  const name='drive108-mill-installed-'+(['night','rain'].includes(light)?'night':'day')+'-new'
  const weather=({overcast:{hour:10.4,clouds:.95,fog:.16},rain:{hour:21.1,rain:.6,clouds:.8,fog:.22},
   dusk:{hour:18.3,clouds:.44},snow:{season:'winter',hour:12,snow:.85,fog:.3,clouds:.8}})[light]??{}
  const {rows:trace,hour}=JSON.parse(await readFile('evidence/'+name+'.json','utf8'))
  for(const sample of (holdout?[trace.findIndex(r=>r.states[0].x< -33),trace.findIndex(r=>r.states[0].x< -69)]:[trace.findIndex(r=>r.answer.temporal.applied),trace.findIndex(r=>r.states[0].x< -48)])){
   assert.ok(sample>0)
   const tick=trace[sample].tick
   const history=trace.slice(0,sample).map(({answer:{throttle,brake,steer}})=>({throttle,brake,steer}))
   const pose=await page.evaluate(p=>set109(p),{hour,history,weather})
   for(const k of ['x','z','h','tick'])assert.ok(Math.abs(pose[k]-trace[sample-1].states.at(-1)[k])<1e-7)
   const tests=[{kind:null,id:null,gap:null,offset:0}]
   const cast=holdout?[['car',17004],['person',8800],['football',8820],['wheel',8872],['roll',8862]]:[['car',17003],['car',17005],['person',17012],['person',17013],['cyclist',17014]]
   for(const [kind,id] of cast)
    for(const gap of (holdout?[2.5,6,9]:[1.5,4,7,10]))for(const offset of (kind==='car'||kind==='roll'?[0]:holdout?[-.82,0,.82]:[-.68,0,.68]))tests.push({kind,id,gap,offset})
   for(const test of tests){
    const {jpeg,actor,model}=await page.evaluate(p=>frame109(p),test)
    const path=light+'-'+tick+'-'+rows.length+'.jpg',b=Buffer.from(jpeg.split(',')[1],'base64')
    assert.ok(b.length>8000)
    files[path]=b
    const sha=createHash('sha256').update(b).digest('hex')
    const row={...test,light,pose,actor,model,path,sha,source:name,...(holdout?{weather}:{})}
    if(holdout)row.different=!!test.kind&&sha!==rows.find(r=>r.light===light&&r.pose.tick===tick).sha
    else if(!test.kind)row.match=sha===trace[sample].sha.CAM_F0
    else assert.notEqual(sha,rows.find(r=>r.light===light&&r.pose.tick===tick).sha)
    rows.push(row)
   }
   console.log(light,tick,rows.length)
  }
 }
 assert.deepEqual(errors,[])
 files['manifest.json']=strToU8(JSON.stringify({...meta,rows,errors}))
 await writeFile(file+'.zip',zipSync(files,{level:0}))
 if(holdout)console.log('Changed views',rows.filter(r=>r.different).length)
 else console.log('Matched controls',rows.filter(r=>r.match).length,'/ 4')
}finally{await close()}
