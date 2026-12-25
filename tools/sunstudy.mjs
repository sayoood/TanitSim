import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const label=process.argv[2]||'light'
const {page,close}=await launch(1440,874,'?test')
const list=[
 [0,26,{hour:6.84,azimuth:-99,clouds:.09,fog:.29},{pitch:4}],
 [0,209,{hour:17.32,azimuth:128,clouds:.08,fog:.35},{yaw:7,pitch:2}],
 [9,1360,{hour:7.18,azimuth:-12,fog:.24,clouds:.04},{pitch:5}],
 [9,1470,{hour:12.52,azimuth:57,clouds:.13},{yaw:37,pitch:3}],
 [9,1392,{hour:21.65,rain:.31,clouds:.44},{yaw:44,pitch:5}],
 [4,452,{hour:6.79,azimuth:86,clouds:.13,fog:.31},{pitch:4}]
]
try{
 const notes=[]
 for(const [z,t,w,pose] of list){
  const pair=await page.evaluate(async({z,t,w,pose})=>{
   const {skies}=await import('./src/view.js')
   const {camera}=await import('./src/data.js')
   lab.setMode(1);lab.reset(z);lab.advance(t)
   const {view,state:s}=lab,c={...camera('sunray'),up:1.55,width:1440,height:810,fov:87,...pose}
   const frames=[]
   for(const a of [0,1]){
    const weather={...skies,...w,bounce:a,shafts:a}
    view.update(s,weather)
    const img=view.sensor(s,weather,c),gl=view.renderer.getContext()
    if(gl.getError()!==gl.NO_ERROR)throw Error('GL error')
    frames.push(img)
   }
   const {x,z:posZ,h}=s.ego
   return {frames,meta:{z,t,w,c,x,posZ,h},stats:view.lightStats}
  },{z,t,w,pose})
  if(notes.length===0){console.log(JSON.stringify(pair.stats));await writeFile(label+'-layout.json',JSON.stringify(await page.evaluate(()=>({walls:lab.view.world.walls,stats:lab.view.lightStats}))))}
  for(let i=0;i<2;i++)await writeFile(label+'-'+(notes.length*2+i)+'.jpg',Buffer.from(pair.frames[i].split(',')[1],'base64'))
  notes.push(pair.meta)
 }
 await writeFile(label+'.json',JSON.stringify(notes,null,2))
}finally{await close()}
