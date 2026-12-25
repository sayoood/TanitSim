// Capture the same evolving scene with a calibrated and a wide camera, then inspect the archived bytes.
import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const output='evidence/TaniWorld-visibility',file=resolve(output+'.zip')
const {page,close}=await launch(1504,910,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const metrics=await page.evaluate(async()=>{
  const {camera,lensPreset,download}=await import('./src/data.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  lab.setRig([{...calibratedRig()[0],maps:true},{...camera('front_wide'),...lensPreset,maps:true,width:640,height:360,fps:6,fov:112}])
  lab.setMode(1);lab.configure({hour:15.12,clouds:.17});lab.reset(7)
  lab.startRecording()
  for(let n=0;n<115;n++){
   lab.advance(6)
   if(!lab.rec)throw Error('Early stop '+document.querySelector('#toast').textContent)
   if(lab.rec.pending.size>=5)await Promise.all(lab.rec.pending)
  }
  const before=lab.view.mapBytes(),run=await lab.stopRecording()
  if(before<=0||lab.view.mapBytes()!==0)throw Error('Label buffers retained after stop')
  window.save=()=>download(run)
  return {mapScratch:before,bytes:run.blob.size,contacts:lab.state.contacts,meters:lab.state.meters}
 })
 const download=page.waitForEvent('download');await page.evaluate(()=>window.save())
 await(await download).saveAs(file)
 console.log('Saved',metrics)
 await page.setInputFiles('#upload',file)
 await page.waitForFunction(()=>!!lab.clip,null,{timeout:10000}).catch(async e=>{throw Error(await page.locator('#toast').textContent()||e.message)})
 Object.assign(metrics,await page.evaluate(async()=>{
  if(lab.clip.play)document.querySelector('#play').click()
  const run=lab.clip,tests=[]
  const {projectBoxes}=await import('./src/projection.js')
  let holds=0
  for(const cam of run.meta.rig){
   let last=null
   document.querySelector('#channel').value=cam.name
   for(let j=0;j<run.rows.length;j++){
    await lab.seek(j)
    const p=run.pixelData
    if(!p||run.index!==j||run.channel!==cam.name)throw Error('Could not inspect row '+j+' '+document.querySelector('#toast').textContent)
    if(run.image!==j){
     if(p!==last)throw Error('Mismatched hold')
     holds++;continue
    }
    last=p
    const f=run.get(j),b=p.table.get(1601)
    const boxes=projectBoxes(run.meta,f,cam),box=boxes.find(s=>s.id===(b.trackId??b.id))
    let min=65535,max=0,outside=0,count=0
    const points=box?.lines.flat()||[],xs=points.map(a=>a[0]),ys=points.map(a=>a[1])
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
    for(let i=0;i<p.instance.length;i++){
     if(p.instance[i]&&!p.depth[i])throw Error('ID with no depth')
     if(p.instance[i]!==1601)continue
     const x=i%p.width+.5,y=Math.floor(i/p.width)+.5
     if(x<x0-2||x>x1+2||y<y0-2||y>y1+2)outside++
     min=Math.min(min,p.depth[i]);max=Math.max(max,p.depth[i]);count++
    }
    if(count!==b.count)throw Error('Wrong pixel count')
    tests.push({camera:cam.name,j,tick:f.tick,mps:f.ego.v,visible:p.visible.length,cyclist:count,outside,min:count?min:null,max:count?max:null})
   }
  }
  return {tests,holds,rows:run.rows.length,maps:run.meta.mapSamples,samples:run.meta.samples}
 }))
 assert.equal(metrics.tests.length,metrics.maps)
 const main=metrics.tests.filter(t=>t.camera==='CAM_F0')
 const best=main.reduce((a,b)=>a.cyclist>b.cyclist?a:b)
 console.log('rows',metrics.rows,'maps',metrics.maps,'held',metrics.holds,'best',best,'first',main.find(t=>t.cyclist),'outside',metrics.tests.reduce((s,t)=>s+t.outside,0))
 await writeFile('evidence/visibility.json',JSON.stringify(metrics,null,2))
 const show=async(j,layer,name='CAM_F0',pin=false)=>{
  const loc=await page.evaluate(async({j,layer,name,pin})=>{
   document.querySelector('#channel').value=name
   await lab.seek(j);lab.render()
   const r=lab.clip,p=r.pixelData
   const button=document.querySelector('[data-layer="'+layer+'"]')
   if(!button.classList.contains('on'))button.click()
   if(!pin)return null
   const n=p.table.get(1601).count
   if(!n)return null
   let i=0,count=0
   for(;i<p.instance.length;i++)if(p.instance[i]===1601&&++count>=n*.42)break
   const rect=document.querySelector('#raster').getBoundingClientRect()
   const k=Math.min(rect.width/p.width,rect.height/p.height)
   return [rect.x+(rect.width-p.width*k)/2+(i%p.width+.5)*k,rect.y+(rect.height-p.height*k)/2+(Math.floor(i/p.width)+.5)*k]
  },{j,layer,name,pin})
  if(loc)await page.mouse.move(...loc)
  else await page.mouse.move(14,32)
 }
 for(const layer of ['rgb','z','overlay','ids']){
  await show(best.j,layer,'CAM_F0',true)
  await page.screenshot({path:'labels-'+layer+'.jpg',quality:94})
  assert.equal(await page.locator('#pixelProbe').isVisible(),true)
  assert.match(await page.locator('#probeActor').innerText(),/1600/)
 }
 await page.mouse.down();await page.mouse.up()
 assert.match(await page.locator('#pixelLock').innerText(),/#1600/)
 await show(0,'overlay','CAM_F0')
 assert.match(await page.locator('#pixelLock').innerText(),/Outside visible/)
 await show(main[40].j,'overlay','CAM_F0')
 await page.screenshot({path:'evidence/visibility-locked.jpg',quality:94})
 await page.locator('#pixelLock').click()
 assert.equal(await page.locator('#pixelLock').isVisible(),false)
 if(process.argv.includes('--movie')){
  const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','-','-pix_fmt','yuv420p','-preset','veryfast','-crf','16','-movflags','+faststart',output+'.mp4'],{stdio:['pipe','inherit','inherit']})
  const done=once(ff,'exit')
  let frames=0
  for(const [layer,start,end,name,probe] of [['rgb',0,38],['overlay',38,90,'CAM_F0',true],['rgb',90,116],['z',0,80,'CAM_F0',true],['ids',80,116,'CAM_F0',true],['rgb',0,32,'front_wide'],['ids',32,65,'front_wide',true],['overlay',65,96,'front_wide',true],['rgb',96,116,'front_wide']]){
   for(let i=start;i<end;i++){
    await show(main[i%main.length].j,layer,name,probe)
    const jpeg=await page.screenshot({quality:93,type:'jpeg'})
    if(!ff.stdin.write(jpeg))await once(ff.stdin,'drain')
    frames++
   }
  }
  ff.stdin.end()
  assert.equal((await done)[0],0);console.log('frames',frames)
 }
 assert.deepEqual(errors,[])
}finally{await close()}
