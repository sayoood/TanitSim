// Capture the original Q4 crossing through the browser's keyboard handlers.
// --ref installs the archived serial capture modules in this test tab only.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {zipSync,unzipSync,strToU8,strFromU8} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const sha=b=>createHash('sha256').update(b).digest('hex')
const ref=process.argv.includes('--ref'),installed=process.argv.includes('--installed')
const repeat=process.argv.includes('--repeat'),warm=process.argv.includes('--warm')
const tag=warm?(installed?'warm-installed':'warm'):repeat?'repeat':ref?'original':installed?'installed':'trial'
const errors=[],files={},poses=[]
const archive=JSON.parse(await readFile(new URL('./capture-74.json',import.meta.url)))
const source=JSON.parse(await readFile('evidence/key74-installed.json'))
const {keys,rows}=source.checks.standing72
const original=unzipSync(await readFile('evidence/crossing75-new.zip'))
const previous=JSON.parse(strFromU8(original['manifest.json']))
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref)for(const [name,{body,sha256}] of Object.entries(archive)){
  assert.equal(sha(body),sha256)
  await p.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
 }
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 const info=await page.evaluate(async ({ref,repeat,warm})=>{
  const {observation}=await import('./src/data.js'),{build}=await import('./src/build.js')
  const {skies}=await import('./src/view.js'),{calibratedRig}=await import('./src/calibrated.js')
  const rig=calibratedRig(),v=lab.view,w={...skies,hour:14.2}
  lab.reset(0,{...lab.state.cfg,refeMode:'feedback'})
  const preflight=[]
  let preparationMs=0
  if(warm){
   const s=lab.state,before=JSON.stringify(s),saved=v.captureRig
   const prep=async cancel=>{
    document.querySelector('#settings').click()
    const btn=document.querySelector('#prepareWeather')
    if(!btn||btn.disabled)throw Error('Preparation unavailable')
    btn.click()
    if(cancel)document.querySelector('#cancelLoad').click()
    while(!document.querySelector('#indexing').hidden)await new Promise(r=>requestAnimationFrame(r))
    const status=document.querySelector('#toast').textContent
    if(!status.includes(cancel?'cancelled':'weather prepared'))throw Error(status)
    if(lab.rec||lab.controller.sent||before!==JSON.stringify(s))throw Error('Preparation affected simulator state')
   }
   await prep(true)
   v.captureRig=function(s,sky,rig,...args){
    const start=performance.now()
    const images=saved.call(v,s,sky,rig,...args)
    preflight.push({sky,tick:s.tick,ms:performance.now()-start,chars:Object.values(images).map(j=>j.length)})
    return images
   }
   const init=performance.now()
   try{await prep(false)}finally{v.captureRig=saved}
   preparationMs=performance.now()-init
   if(preflight.length!==4)throw Error('Expected four weather passes')
  }
  let i=0
  window.readTurn76=async(n,sample)=>{
   lab.advance(n)
   const s=lab.state,{model,x,z,v:speed,h,gear,throttle,steer}=s.ego
   const row={tick:s.tick,model,x,z,v:speed,h,gear,throttle,steer,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps,paused:lab.paused,event:s.event}
   if(!sample)return {row}
   const capture=(path,weather)=>{
    v.resetOptics()
    const start=performance.now()
    v.update(s,weather)
    const images=path==='batch'?v.captureRig(s,weather,rig):
      Object.fromEntries(rig.map(c=>[c.name,v.sensor(s,weather,c,false,null,path==='high'?.96:.92)]))
    const ms=performance.now()-start
    return {ms,images}
   }
   const compare=(weather,high=false)=>{
    const seq=ref?['high','serial']:i%2?['batch','serial']:['serial','batch']
    if(high&&!ref)seq.push('high')
    const shots=Object.fromEntries(seq.map(k=>[k,capture(k,weather)]))
    const timing=Object.fromEntries(seq.map(k=>[k,shots[k].ms]))
    const same=k=>rig.map(c=>shots[k].images[c.name]===shots.serial.images[c.name])
    return {images:shots[ref?'high':'batch'].images,seq,timing,
      paired:same(ref?'high':'batch'),quality:shots.high?same('high'):null,
      high:high?shots.high.images:null}
   }
   const result=compare(w,i%10===0)
   const {images,high,...test}=result
   let stress=null
   if(!ref){
    const weather=[{rain:.84,clouds:.81,hour:15.7},{season:'winter',hour:12.3,snow:.79,fog:.29},{hour:22.3,rain:.45}][i%3]
    const sky={...w,...weather}
    if(repeat){
     const seq=i%2?['batch','serial','serial','batch']:['serial','batch','batch','serial']
     if(row.tick===8352)seq.push(...seq,...seq,...seq)
     const shots=seq.map(k=>capture(k,sky)),baseline=shots[0].images
     const differs=shots.map(({images})=>rig.filter(c=>images[c.name]!==baseline[c.name]).map(c=>c.name))
     const variants={}
     for(const c of rig){
      const samples=shots.map(r=>r.images[c.name])
      if(new Set(samples).size>1||row.tick===8352&&c.name==='CAM_R0')variants[c.name]=samples
     }
     stress={weather,seq,differs,variants,ms:shots.map(r=>r.ms)}
    }else{
     const {paired,seq,timing}=compare(sky)
     stress={weather,seq,paired,timing}
    }
   }
   i++
   return {row,test,stress,high,gl:v.renderer.getContext().getError(),observation:observation(s,images,rig)}
  }
  return {build,cfg:lab.state.cfg,w,driver:'Manual keyboard',quality:.92,ref,preflight,preparationMs}
 },{ref,repeat,warm})
 assert.equal(info.build,'TaniWorld 0.'+(ref?74:76)+'.0')
 let prior=0
 for(const recorded of rows){
  const t=recorded.tick,sample=t>=8340&&t%6===0
  const {row,test,stress,high,gl,observation}=await page.evaluate(a=>readTurn76(...a),[t-prior,sample])
  for(const [k,v] of Object.entries(row))assert.equal(v===0?0:v,recorded[k],t+' '+k)
  prior=t
  if(sample){
   assert.equal(gl,0)
   const {cameras,...packet}=observation,old=previous.poses[poses.length]
   assert.equal(JSON.stringify(old.packet),JSON.stringify(packet))
   assert.equal(JSON.stringify(cameras.map(({jpeg,...cal})=>cal)),JSON.stringify(previous.info.rig))
   info.rig=previous.info.rig
   const views={}
   for(const {name,jpeg} of cameras){
    const path=t+'/'+name+'.jpg',b=Buffer.from(jpeg.split(',')[1],'base64')
    assert.ok(b.length>8000)
    files[path]=b
    if(high)files['high/'+path]=Buffer.from(high[name].split(',')[1],'base64')
    views[name]={path,sha:sha(b),original:sha(b)===old.views[name].sha}
   }
   if(repeat)for(const [id,images] of Object.entries(stress.variants)){
    stress.variants[id]=images.map(jpeg=>{
     const data=Buffer.from(jpeg.split(',')[1],'base64'),digest=sha(data)
     files['samples/'+digest+'.jpg']=data
     return digest
    })
   }
   poses.push({row,packet,views,test,stress})
  }
  for(const key of keys[t]||[]){
   if(key[0]==='+')await page.keyboard.down(key.slice(1))
   else await page.keyboard.up(key.slice(1))
  }
 }
 assert.equal(poses.length,41)
 assert.deepEqual(errors,[])
 if(repeat){
  const report={info,rows:poses.map(p=>({tick:p.row.tick,...p.stress})),errors}
  console.log('control differences',report.rows.filter(p=>p.differs.some(a=>a.length)).map(r=>[r.tick,r.differs]))
  await writeFile('evidence/repeat76.json',JSON.stringify(report,null,2))
  for(const [name,data] of Object.entries(files))if(name.startsWith('samples/'))await writeFile('evidence/repeat76-'+name.slice(8),data)
 }else{
 const all=poses.flatMap(p=>[p.test,p.stress].filter(Boolean))
 const stats=a=>a.sort((x,y)=>x-y)&&[a.length,a[Math.floor(a.length/2)],a[Math.ceil(.95*a.length)-1]]
 const summary={tag,poses:poses.length,states:rows.length,matched:all.flatMap(r=>r.paired).filter(Boolean).length,
  previous:poses.flatMap(p=>Object.values(p.views)).filter(r=>r.original).length,
  highSame:all.flatMap(r=>r.quality||[]).filter(Boolean).length,serial:stats(all.map(r=>r.timing.serial))}
 if(!ref)Object.assign(summary,{batch:stats(all.map(r=>r.timing.batch)),faster:all.filter(r=>r.timing.batch<r.timing.serial).length})
 console.log(summary,info.preflight.map(r=>r.ms),Math.max(...all.map(r=>r.timing.batch)))
 files['manifest.json']=strToU8(JSON.stringify({info,keys,poses,errors,summary},null,2))
 await writeFile('evidence/sensors76-'+tag+'.zip',zipSync(files,{level:0}))
 }
}finally{await close()}
