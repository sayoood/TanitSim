// Measure four complete synchronized JPEGs. Use an isolated copy of the
// view in a test tab until the alternative has passed paired comparisons.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1504,914,'?test',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-400))})
 const code=await readFile('src/view.js','utf8')
 if(!code.includes('deferredSlots')&&!code.includes('function captureRig(')){
  const trial=code.replace(' let cc\n',' let cc\n const deferredSlots=[]\n')
    .replace('qualityJPEG=.91){','qualityJPEG=.91,slot=-1){\n  const prior=cc;if(slot>=0)cc=deferredSlots[slot]')
    .replace("  return cc.canvas.toDataURL('image/jpeg',.92)","  if(slot>=0){const view=deferredSlots[slot]=cc;cc=prior;return ()=>view.canvas.toDataURL('image/jpeg',.92)}\n  return cc.canvas.toDataURL('image/jpeg',.92)")
  assert.ok(trial.includes('const deferredSlots=[]')&&trial.includes('const prior=cc;'))
  await p.route('**/src/view.js',r=>r.fulfill({contentType:'text/javascript',body:trial}))
 }
})
const {rows}=JSON.parse(await readFile('evidence/turn-2-11-24-native37.json'))
try{
 const sample=await page.evaluate(async rows=>{
  const {step}=await import('./src/sim.js'),{beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const v=lab.view,s=beginTrip(2,11,'refe',{orbitPreview:false}),rig=calibratedRig(),log=[]
  const gl=v.renderer.getContext()
  async function shot(w,mode){
   v.resetOptics()
   const t=performance.now()
   v.update(s,w)
   const staged=mode===1&&v.captureRig
   let imgs=staged?Object.values(v.captureRig(s,w,rig)):rig.map((c,i)=>v.sensor(s,w,c,mode===2,null,.92,mode===1?i:-1))
   const queue=performance.now()-t
   if(mode===1&&!staged)imgs=imgs.map(fn=>fn())
   if(mode===2)imgs=(await Promise.all(imgs)).map(x=>'data:image/jpeg;base64,'+x.toBase64())
   const total=performance.now()-t
   return {total,queue,imgs}
  }
  for(const mode of [0,1,2,2,1,0])await shot(skies,mode)
  const variants=['standard','deferred','workers']
  const order=[[0,1,2],[0,2,1],[1,2,0],[1,0,2],[2,0,1],[2,1,0]]
  for(let i=0;i<60;i++){
   const tick=288+i*24
   while(s.tick<tick){step(s,rows[Math.floor(s.tick/24)]);impressions(s,1)}
   const weather=[{},{rain:.84,clouds:.81,hour:15.7},{season:'winter',hour:12.3,snow:.79,fog:.29},{hour:22.3,rain:.45}][Math.floor(i/6)%4]
   const w={...skies,...weather},sequence=order[i%6],results=[]
   for(const k of sequence)results[k]=await shot(w,k)
   const record={tick,weather,sequence}
   for(const [k,{queue,total,imgs}] of results.entries()){
    if(!imgs.every(x=>x.startsWith('data:image/jpeg;base64,')&&x.length>10000))throw Error('Missing capture')
    record[variants[k]]={queue,total,identical:imgs.map((x,j)=>x===results[0].imgs[j]),bytes:imgs.map(x=>x.length)}
   }
   log.push(record)
  }
  return {log,glError:gl.getError(),textures:v.renderer.info.memory.textures}
 },rows)
 assert.deepEqual(errors,[])
 assert.equal(sample.glError,0)
 const stats={}
 const pct=(a,r)=>a.slice().sort((x,y)=>x-y)[Math.ceil(r*a.length)-1]
 for(const key of ['standard','deferred','workers']){
  const times=sample.log.map(r=>r[key].total),diff=sample.log.map(r=>r.standard.total-r[key].total)
  stats[key]={median:pct(times,.5),p95:pct(times,.95),mean:times.reduce((a,b)=>a+b)/times.length,
   faster:diff.filter(x=>x>0).length,pairedSaving:pct(diff,.5),matched:sample.log.flatMap(r=>r[key].identical).filter(Boolean).length}
 }
 console.log(stats)
 await writeFile('evidence/batch-'+(process.argv.includes('--76')?'76':'42')+'.json',JSON.stringify({stats,...sample},null,2))
}finally{await close()}
