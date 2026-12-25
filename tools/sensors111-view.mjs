// Camera picture with the lidar overlay next to the live point cloud view.
// node sensors111-view.mjs zone ticks 'weather json' out.png [colourMode] [egoModel] ['extra json']
import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const [zone=0,ticks=420,weatherArg='{"hour":12.6}',out='view.png',mode='height',ego='q4',extra='{}']=process.argv.slice(2)
await mkdir(path.dirname(out),{recursive:true})
const L=await launch({width:1280,height:720});const {page}=L
await page.evaluate(POSE_JS)
await page.evaluate(([zone,ticks,weather,ego,extra])=>window.sensorPose({zone:+zone,ticks:+ticks,weather:JSON.parse(weather),egoModel:ego,...JSON.parse(extra)}),[zone,ticks,weatherArg,ego,extra])
const res=await page.evaluate(async([mode])=>{
 const {makeLidar,pointCloudView,overlayOnCamera}=await import('./src/lidar.js'),V=await import('./src/view.js')
 const v=lab.view,s=window.pose,w=window.wx
 const lid=makeLidar(v,{timing:true})
 for(const c of lid.defaults(s.ego.model||'concept'))lid.add(c)
 v.update(s,w)
 await lid.scan(s,w)
 v.update(s,w)
 const clouds=await lid.scan(s,w)
 v.update(s,w)
 const pv=pointCloudView(v.renderer)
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
 const n=Object.entries(clouds).map(([id,c])=>id+' '+c.n).join('   ')
 g.fillText(n+'   · colour '+mode,980,28)
 return {url:comp.toDataURL('image/png'),n:Object.fromEntries(Object.entries(clouds).map(([id,c])=>[id,c.n])),ms:lid.stats.ms}
},[mode])
await writeFile(out,Buffer.from(res.url.split(',')[1],'base64'))
console.log('ok',JSON.stringify(res.n),res.ms.toFixed(1))
await L.close()
