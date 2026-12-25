// Camera picture with the lidar overlay next to the live point cloud view.
// node sensors111-view.mjs zone ticks 'weather json' out.png [colourMode] [egoModel] ['extra json']
import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
// Gallery: several scenarios in one browser session. node sensors111-gallery.mjs outDir [names,comma]
const outDir=process.argv[2],only=process.argv[3]?.split(',')
await mkdir(outDir,{recursive:true})
const scenarios=[
 ['boulevard-noon',0,420,{hour:12.6},'q4','intensity'],
 ['boulevard-night',0,420,{hour:22},'q4','height'],
 ['boulevard-rain',0,420,{hour:15,rain:.85,clouds:.9,fog:.25},'q4','intensity'],
 ['boulevard-fog',0,420,{hour:9,fog:.8,clouds:.4},'q4','range'],
 ['boulevard-snow',0,420,{hour:12,snow:.9,clouds:.8,fog:.3,season:'winter'},'q4','intensity'],
 ['orchard-circle',2,240,{hour:9},'q4','actor'],
 ['motorway',3,500,{hour:14.2},'q4','range'],
 ['garage',21,600,{hour:12},'q4','height']
].filter(x=>!only||only.includes(x[0]))
const L=await launch({width:1280,height:720});const {page}=L
await page.evaluate(POSE_JS)
for(const [name,zone,ticks,weather,ego,mode] of scenarios){
 await page.evaluate(([zone,ticks,weather,ego])=>window.sensorPose({zone,ticks,weather,egoModel:ego}),[zone,ticks,weather,ego])
 const res=await page.evaluate(async([mode])=>{
  const {makeLidar,pointCloudView,overlayOnCamera}=await import('./src/lidar.js'),V=await import('./src/view.js')
  const v=lab.view,s=window.pose,w=window.wx
  window.__lid??=makeLidar(v,{timing:true})
  const lid=window.__lid
  lid.set(lid.defaults(s.ego.model||'concept'))
  v.update(s,w)
  await lid.scan(s,w)
  v.update(s,w)
  const clouds=await lid.scan(s,w)
  v.update(s,w)
  window.__pv??=pointCloudView(v.renderer)
  const pv=window.__pv
  pv.setEgo(s.ego.model||'concept')
  for(const [id,c] of Object.entries(clouds))pv.setCloud(id,c)
  pv.state.mode=mode
  const cv=v.renderer.domElement
  const comp=document.createElement('canvas');comp.width=1920;comp.height=540
  const g=comp.getContext('2d')
  v.show(s,w,'front',V.droneDefault)
  g.drawImage(cv,0,0,cv.width,cv.height,0,0,960,540)
  const aspect=cv.width/cv.height
  const cam={width:960,height:540,fov:2*Math.atan(Math.tan(61*Math.PI/360)*aspect)*180/Math.PI,right:0,up:1.46,forward:1.25,yaw:0,pitch:-3,roll:0}
  overlayOnCamera(g,clouds,s.ego,cam,{rMax:70,size:2.4,alpha:.9})
  pv.draw({x:0,y:0,width:cv.width,height:cv.height})
  g.drawImage(cv,0,0,cv.width,cv.height,960,0,960,540)
  g.fillStyle='#cfe3f2';g.font='600 18px system-ui,Segoe UI,Arial'
  g.fillText(Object.entries(clouds).map(([id,c])=>id+' '+c.n).join('   ')+'   · colour '+mode,980,28)
  return {url:comp.toDataURL('image/png'),n:Object.fromEntries(Object.entries(clouds).map(([id,c])=>[id,c.n]))}
 },[mode])
 await writeFile(path.join(outDir,name+'.png'),Buffer.from(res.url.split(',')[1],'base64'))
 console.log(name,JSON.stringify(res.n))
}
await L.close()
