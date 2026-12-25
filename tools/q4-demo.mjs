// Browser interaction, immutable recording choice, equal-pose sensor test and replay.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],verify=process.argv.includes('--verify')
const {page,close}=await launch(1500,908,'?test',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 page.setDefaultTimeout(10000)
 const before=await page.evaluate(async()=>{
  const {calibratedRig}=await import('./src/calibrated.js'),{skies}=await import('./src/view.js')
  const {build}=await import('./src/build.js')
  window.rigCheck={passes:0,egoIncluded:0}
  window.testRig=()=>{
   const v=lab.view,s=lab.state
   v.resetOptics();v.update(s,skies)
   const r=v.renderer,draw=r.render
   r.render=function(scene,cam){
    if(scene===v.scene){
     rigCheck.passes++
     if(v.driver.car.visible&&v.driver.car.parent===scene)rigCheck.egoIncluded++
    }
    return draw.apply(this,arguments)
   }
   try{return calibratedRig().map(c=>v.sensor(s,skies,c))}finally{r.render=draw}
  }
  window.baseline=testRig()
  window.repeat=testRig()
  return {build,model:lab.state.ego.model??'concept',cameraBytes:baseline.map(u=>atob(u.split(',')[1]).length),selfEqual:baseline.map((u,i)=>u===repeat[i])}
 })
 assert.equal(before.model,'concept')
 await page.evaluate(()=>lab.render())
 await page.click('#rig')
 await page.selectOption('#egoModel','Audi Q4 e-tron · A6 cabin')
 if(!verify)await page.screenshot({path:'evidence/q4-53-select.jpg',quality:94})
 await page.click('#loadEgo')
 await page.waitForFunction(()=>lab.state.ego.model==='q4')
 const cabin=await page.evaluate(async()=>{
  if(!await lab.view.driver.ready)throw Error('Missing grain')
  lab.render()
  const first=testRig(),second=testRig()
  window.bundles=[baseline,first,second,repeat]
  return {name:lab.view.driver.car.name,model:lab.state.ego.model,view:document.querySelector('[data-view].on')?.dataset.view,
   equalSensors:first.map((u,i)=>u===baseline[i]),selfEqual:first.map((u,i)=>u===second[i]),secondEqual:second.map((u,i)=>u===repeat[i])}
 })
 console.log({before,cabin})
 assert.equal(cabin.model,'q4');assert.equal(cabin.view,'cabin')
 assert.equal(cabin.name,'Audi Q4 e-tron · A6 cabin')
 await page.evaluate(()=>{
  // Sensor passes select exterior geometry, then hide the ego for each image.
  // Check visibility after the cabin pass, as in the actual frame loop.
  lab.render()
  const d=lab.view.driver
  if(!d.car.getObjectByName('A6 interior')?.visible||d.car.getObjectByName('Q4 body · supplied USDZ')?.visible!==false)throw Error('Incorrect cabin visibility')
  if(d.axle.length!==4||d.mirrors.length!==3)throw Error('Missing Q4 or A6 assembly')
 })
 // Count byte matches and decode deltas separately. WebGL and JPEG can
 // vary by small amounts even on repeats of the same model and pose.
 const delta=await page.evaluate(async()=>{
  const canvas=new OffscreenCanvas(960,512)
  const g=canvas.getContext('2d',{willReadFrequently:true})
  const channels=[]
  for(let i=0;i<4;i++){
   const frames=[]
   for(const bundle of bundles){
    const s=bundle[i]
    const b=await createImageBitmap(new Blob([Uint8Array.from(atob(s.split(',')[1]),x=>x.charCodeAt(0))],{type:'image/jpeg'}))
    g.drawImage(b,0,0);b.close()
    frames.push(g.getImageData(0,0,960,512).data)
   }
   channels.push([[0,1],[3,2],[0,3],[1,2]].map(([a,b])=>{
    let count=0,max=0,abs=0
    for(let i=0;i<frames[a].length;i+=4){
     let m=0
     for(let k=i;k<i+3;k++){const d=Math.abs(frames[a][k]-frames[b][k]);abs+=d;m=Math.max(m,d)}
     if(m>0)count++
     max=Math.max(m,max)
    }
    return {count,max,abs}
   }))
  }
  return {rigCheck,pairs:['Concept to Audi','second Concept to second Audi','repeat Concept','repeat Audi'],channels}
 })
 console.log('JPEG differences',JSON.stringify(delta))
 assert.equal(delta.rigCheck.passes,16)
 assert.equal(delta.rigCheck.egoIncluded,0)
 // A visual regression guard only. Exact identity is reported above.
 for(const channel of delta.channels)for(const d of channel)assert.ok(d.abs/(960*512*3)<.01)
 await page.evaluate(()=>lab.render())
 await page.click('#settings')
 assert.equal(await page.inputValue('#cabinAngle'),'Road')
 await page.selectOption('#cabinAngle','Passenger display')
 await page.evaluate(()=>lab.render())
 if(!verify)await page.screenshot({path:'evidence/q4-53-settings.jpg',quality:94})
 await page.click('#close')
 await page.keyboard.press('j')
 await page.evaluate(()=>lab.render())
 await page.click('#rig');assert.equal(await page.inputValue('#cabinAngle'),'Road')
 await page.click('#close')
 await page.click('#weather')
 await page.selectOption('#streetReflections','Streets + windshields')
 await page.click('#navigator')
 await page.selectOption('#tripFrom','0')
 await page.selectOption('#tripTo','7')
 await page.selectOption('#tripDriver','pilot')
 await page.selectOption('#tripCapture','1024')
 await page.click('#tripGo')
 assert.ok(await page.evaluate(()=>!!lab.rec&&lab.state.ego.model==='q4'))
 await page.click('#rig');assert.ok(await page.isDisabled('#egoModel'));await page.click('#close')
 for(let i=0;i<120&&!await page.evaluate(()=>lab.paused);i++){
  await page.evaluate(()=>{lab.advance(12);lab.render()})
 }
 console.log('Finalizing',await page.evaluate(()=>[lab.lastStop,lab.state.tick,lab.state.trip?.status]))
 await page.evaluate(async()=>{
  const {db}=await import('./src/data.js')
  for(let i=0;i<180;i++){
   const count=(await db('getAllKeys')).length
   if(count&&count===lab.lastStop?.parts)return
   await new Promise(resolve=>setTimeout(resolve,125))
  }
  throw Error('Recorder timeout '+JSON.stringify([lab.lastStop,document.getElementById('toast').textContent]))
 })
 const result=await page.evaluate(async()=>{
  const {db}=await import('./src/data.js')
  window.savedClips=await db('getAll')
  const t=lab.state.trip
  return {status:t.status,tick:lab.state.tick,meters:lab.state.meters,contacts:lab.state.contacts,remaining:lab.state.ego.route.remaining,clips:savedClips.length,bytes:savedClips[0].blob.size}
 })
 console.log(result)
 assert.equal(result.status,'arrived');assert.equal(result.contacts,0);assert.equal(result.clips,1)
 await page.click('#rig');await page.selectOption('#egoModel','Concept');await page.click('#loadEgo')
 assert.equal(await page.evaluate(()=>{lab.render();return lab.state.cfg.curbMode}),'profile')
 const playback=await page.evaluate(async()=>{
  await lab.openRun(savedClips.map(r=>r.blob))
  lab.chooseView('cabin');await lab.seek(120);lab.render()
  const {rows,meta,current}=lab.clip
  return {frames:rows.length,samples:meta.samples,poseModel:current.ego.model,variant:meta.variants.ego,box:meta.boxes.q4,display:lab.view.driver.car.name,
   all:rows.every(r=>r.model==='q4'),windscreen:meta.windscreen,tick:current.tick,nav:current.nav.text,glError:lab.view.renderer.getContext().getError()}
 })
 console.log(playback)
 assert.deepEqual(playback.box,[2.108,1.632,4.588]);assert.equal(playback.variant,'q4');assert.equal(playback.poseModel,'q4');assert.ok(playback.all)
 assert.equal(playback.display,cabin.name);assert.equal(playback.glError,0)
 assert.equal(playback.windscreen,true)
 assert.equal(playback.samples,Math.floor(result.tick/6)+1)
 assert.equal(playback.frames,Math.floor(result.tick/3)+1)
 if(!verify){
  await page.waitForFunction(()=>document.querySelector('#toast').hidden)
  const packed=await page.evaluate(()=>new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(savedClips[0].blob)}))
  await writeFile('evidence/Q4-53-Canal.zip',Buffer.from(packed,'base64'))
  await page.screenshot({path:'evidence/q4-53-playback.jpg',quality:94})
 }
 await page.click('#rig');assert.ok(await page.isDisabled('#egoModel'))
 await page.selectOption('#cabinAngle','Cockpit')
 await page.evaluate(()=>{lab.render();lab.exitReplay();lab.render()})
 assert.notEqual(await page.evaluate(()=>lab.view.driver.car.name),cabin.name)
 assert.deepEqual(errors,[])
 await writeFile('evidence/q4-53-'+(verify?'confirmed':'demo')+'.json',JSON.stringify({before,cabin,delta,result,playback,errors},null,2))
}finally{await close()}
