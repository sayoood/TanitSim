// Render a measured intervention and freeze on the *rejected* mesh pose.
// Use the original logged controls under two contact rules. No live planner.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
const data=async name=>JSON.parse(await readFile('evidence/'+name+'.json'))
const study=await data('curb-study'),proof=await data('curb-triangles')
const movie=process.argv.includes('--movie')
const {page,close}=await launch(1504,964,'?test')
const segments=[]
try{
 let ff,done
 if(movie){
  ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-contact.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  done=once(ff,'exit')
 }
 await page.evaluate(async()=>{
  const {createSim,step}=await import('./src/sim.js')
  const {planView}=await import('./src/contact-view.js')
  const {skies}=await import('./src/view.js')
  const {cam,renderer,scene}=lab.view
  const w={...skies,hour:11.42,azimuth:135,clouds:.49}
  const out=document.createElement('canvas'),g=out.getContext('2d')
  out.width=1600;out.height=900
  lab.reset(2);lab.chooseView('drone');lab.render()
  let s,cmd,piece
  window.start=({hit,commands,mode,seconds,number,intersecting})=>{
   s=createSim(2,{curbMode:mode})
   cmd=commands
   piece={hit,mode,seconds,number,intersecting}
  }
  window.frame=tick=>{
   const {hit,mode,number,intersecting}=piece
   while(s.tick<tick)step(s,cmd[Math.floor(s.tick/6)])
   const before=tick<hit.tick,profile=mode==='profile'
   const p=before?{...s.ego,event:hit.event}:hit
   if(!before){
    if(s.impacts[0]?.tick!==hit.tick)throw Error('Intervention did not reproduce')
    Object.assign(s.ego,hit)
   }
   const island=hit.event==='Island'
   const {sin,cos}=Math,c=cos(p.h),u=sin(p.h)
   const pos=(x,y,z)=>[p.x+x*c-z*u,y,p.z+x*u+z*c]
   lab.view.update(s,w)
   const ratio=1020/627
   const progress=Math.min(1,Math.max(0,1-(hit.tick-tick)/72))
   const k=progress*progress*(3-2*progress)
   cam.position.set(...pos(-4.324+1.76*k,2.1-.98*k,-4.55+1.9*k))
   cam.lookAt(...pos(-.357-.52*k,.462-.177*k,-.916-.578*k))
   cam.aspect=ratio;cam.fov=49.5-9*k;cam.updateProjectionMatrix()
   renderer.setRenderTarget(null);renderer.setSize(1504,925,false)
   renderer.toneMappingExposure=w.exposure
   renderer.render(scene,cam)
   const label=(str,x,y,size,color='#e8f0f3',weight=500)=>{
    g.font=weight+' '+size+'px Segoe UI';g.fillStyle=color;g.fillText(str,x,y)
   }
   const mint='#63e6cb',muted='#a3b4be',gold='#ffc27e'
   g.fillStyle='#0c161e';g.fillRect(0,0,1600,900)
   label('TaniWorld',38,55,33,mint,650)
   label('ORCHARD CIRCLE     /     CONTACT STUDY',236,52,19,muted,650)
   label(('0'+number)+'   /   04',1444,52,21,muted,600)
   label((island?'Central island':'Splitter island')+'    /    '+(profile?'Low body and steered tires':'Original bounding box'),37,121,40,'#f6fbfb',650)
   label(before?'¼ speed    ·    Tick '+tick:'Rejected pose    ·    Tick '+tick,1242,119,23,before?mint:'#ff9988',600)
   g.drawImage(renderer.domElement,38,151,1020,627)
   g.save();g.translate(1080,151)
   const section=planView(g,p,482,627,{highlight:!before&&profile,scale:111})
   g.restore()
   g.fillStyle='#08111bdb';g.fillRect(55,713,511,48)
   label(before?((p.v*3.6).toFixed(1)+' km/h     ·     '+(tick/60).toFixed(3)+' s'):intersecting+' tire triangles intersect at this pose',74,745,22,before?'#fff':intersecting?'#ff9988':mint,600)
   label('Rectangle',1080,816,22,gold,600)
   label('Section    '+section,1262,816,22,mint,600)
   label('Archived REFe C1 controls    /    '+(island?'Calibrated rig':'Pinhole rig')+'    /    Open-loop reconstruction',38,821,23,'#d7e4ea',600)
   label('The scene is re-rendered at an inspection angle. Each sequence stops at the first rejected step.',38,864,22,muted)
   label((profile?'Profile':'Box')+' stop at '+(hit.tick/60).toFixed(3)+' s',1080,862,23,profile?mint:gold,600)
   return out.toDataURL('image/jpeg',.965)
  }
 })
 for(const [index,run] of study.entries()){
  const commands=(await Promise.all(run.names.map(name=>data('refe-'+name)))).flatMap(r=>r.results.map(({steer,throttle,brake})=>({steer,throttle,brake})))
  for(const mode of ['rectangle','profile']){
   const hit=run[mode][0],number=segments.length+1,seconds=segments.length*7
   const {tick,intersecting}=proof.trials[index][mode][0]
   assert.equal(tick,hit.tick)
   await page.evaluate(x=>window.start(x),{hit,commands,mode,seconds,number,intersecting})
   const image=async t=>Buffer.from((await page.evaluate(t=>window.frame(t),t)).split(',')[1],'base64')
   for(let j=movie?0:72;j<=72;j++){
    const frame=await image(tick-72+j)
    if(j===72)await writeFile('evidence/contact-'+number+'.jpg',frame)
    if(movie)for(let k=0;k<(j===72?66:2);k++)if(!ff.stdin.write(frame))await once(ff.stdin,'drain')
   }
   segments.push({number,seconds,mode,tick,intersecting})
   console.log(segments.at(-1))
  }
 }
 if(movie){
  ff.stdin.end()
  assert.equal((await done)[0],0)
  await writeFile('evidence/contact-timeline.json',JSON.stringify(segments,null,2))
 }
}finally{await close()}

