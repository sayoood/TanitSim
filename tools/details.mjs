import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1600,964,'?test')
const report=[]
const shots=[
 [0,0,{right:.61,forward:11.83,up:.89,pitch:-38,fov:66}],
 [0,0,{right:.54,forward:11.8,up:.89,pitch:-38,fov:66},{hour:17.2,azimuth:-22,clouds:.54,rain:.45}],
 [0,0,{right:.14,forward:1.55,up:.78,pitch:-13,fov:77}],
 [1,205,{right:-.76,forward:1.32,up:.89,pitch:-11,fov:72}],
 [8,371,{right:1.85,forward:1.81,up:1.6,pitch:2,yaw:12,fov:93}],
 [8,301,{right:1.85,forward:1.81,up:1.6,pitch:2,yaw:6,fov:89}]
]
try{
 for(const [i,[z,t,pose,weather={}]] of shots.entries()){
  const sample=await page.evaluate(async({z,t,pose,weather})=>{
   const {skies}=await import('./src/view.js')
   const {camera,calibrate}=await import('./src/data.js')
   lab.setMode(1);lab.reset(z);lab.configure(weather);lab.advance(t)
   const w={...skies,...weather},s=lab.state
   lab.view.update(s,w)
   const c={...camera('detail'),width:1600,height:900,yaw:0,...pose}
   const data=lab.view.sensor(s,w,c)
   return {data,row:{tick:s.tick,zone:z,pose:{x:s.ego.x,z:s.ego.z,h:s.ego.h},camera:calibrate(c),weather:w,error:lab.view.renderer.getContext().getError()}}
  },{z,t,pose,weather})
  report.push(sample.row)
  assert.equal(sample.row.error,0)
  await writeFile('evidence/detail-'+i+'.jpg',Buffer.from(sample.data.split(',')[1],'base64'))
 }
 await writeFile('evidence/pavement-details.json',JSON.stringify(report,null,2))
}finally{await close()}

