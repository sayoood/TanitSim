// Surround view gallery: top view, 3D bowl and the four fisheye frames per scenario.
// node sensors111-sgallery.mjs outDir [names]
import {launch,POSE_JS} from './sensors111-lab.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const outDir=process.argv[2],only=process.argv[3]?.split(',')
await mkdir(outDir,{recursive:true})
const scenarios=[
 ['boulevard-noon',0,420,{hour:12.6},{}],
 ['boulevard-night',0,420,{hour:22},{}],
 ['boulevard-rain',0,420,{hour:15,rain:.85,clouds:.9,fog:.25},{}],
 ['garage-1500',21,1500,{hour:12},{}],
 ['garage-2400',21,2400,{hour:12},{}],
 ['orchard-circle',2,240,{hour:9},{}],
 ['market-parked',6,300,{hour:13},{}]
].filter(x=>!only||only.includes(x[0]))
const L=await launch({width:1280,height:720});const {page}=L
await page.evaluate(POSE_JS)
for(const [name,zone,ticks,weather,cfg] of scenarios){
 await page.evaluate(([zone,ticks,weather])=>window.sensorPose({zone,ticks,weather,egoModel:'q4'}),[zone,ticks,weather])
 const res=await page.evaluate(async()=>{
  const {makeSurround}=await import('./src/surround.js')
  const v=lab.view,s=window.pose,w=window.wx
  window.__sv??=makeSurround(v,{model:'q4'})
  const sv=window.__sv
  sv.setModel(s.ego.model||'concept')
  const comp=document.createElement('canvas');comp.width=1920;comp.height=720
  const g=comp.getContext('2d'),tmp=document.createElement('canvas')
  g.fillStyle='#0b0f14';g.fillRect(0,0,1920,720)
  const t0=performance.now()
  sv.setConfig({view:{mode:'top',width:540,height:720}})
  v.update(s,w);sv.render(s,w);sv.toCanvas(tmp);g.drawImage(tmp,0,0)
  sv.setConfig({view:{mode:'bowl',width:540,height:720}})
  v.update(s,w);sv.render(s,w);sv.toCanvas(tmp);g.drawImage(tmp,540,0)
  sv.setConfig({raw:true})
  const raw=sv.frames()
  let k=0
  for(const [n,im] of Object.entries(raw)){
   tmp.width=im.width;tmp.height=im.height
   tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.data.buffer),im.width,im.height),0,0)
   g.drawImage(tmp,1080+(k%2)*420,(k>>1)*360,420,315);g.fillStyle='#cfe3f2';g.font='600 16px system-ui,Segoe UI,Arial';g.fillText(n,1090+(k%2)*420,(k>>1)*360+22);k++
  }
  sv.setConfig({raw:false})
  return {url:comp.toDataURL('image/png'),ms:(performance.now()-t0)/2,ego:[s.ego.x,s.ego.z,s.ego.v]}
 })
 await writeFile(path.join(outDir,name+'.png'),Buffer.from(res.url.split(',')[1],'base64'))
 console.log(name,res.ms.toFixed(0)+' ms',res.ego.map(x=>+x.toFixed(1)))
}
await L.close()
