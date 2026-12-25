import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1600,964,'?test')
const report=[]
const prefix=process.argv[2]||'street'
const shots=[
 [9,1220,{}],[9,1360,{}],[9,1440,{yaw:44,pitch:9,fov:88}],
 [9,1600,{yaw:-34,pitch:10}],[9,1685,{}],
 [8,5520,{}],[8,5760,{}],[8,5880,{yaw:46,pitch:9,fov:88}],
 [0,305,{yaw:26,pitch:7}],[0,373,{yaw:-90}],[0,386,{yaw:90}],
 [9,1370,{yaw:28,pitch:4},{hour:20.1,rain:.45,clouds:.54}],
 [9,1440,{yaw:44,pitch:9,fov:88},{hour:22,rain:.25,clouds:.52}],
 [9,1350,{yaw:-38,pitch:9,fov:88}],[0,0,{}]
]
try{
 for(const [i,[z,t,pose,weather={}]] of shots.entries()){
  const sample=await page.evaluate(async({z,t,pose,weather})=>{
   const {skies}=await import('./src/view.js')
   const {camera,calibrate}=await import('./src/data.js')
   if(lab.street==null||lab.street!==z||lab.state.tick>t){lab.setMode(1);lab.reset(z);lab.street=z};lab.configure({...skies,...weather});lab.advance(t-lab.state.tick)
   const w={...skies,...weather},s=lab.state
   lab.view.update(s,w)
   const c={...camera('detail'),width:1600,height:900,yaw:0,up:1.55,forward:1.68,fov:83,...pose}
   const data=lab.view.sensor(s,w,c)
   return {data,row:{tick:s.tick,zone:z,pose:{x:s.ego.x,z:s.ego.z,h:s.ego.h},camera:calibrate(c),weather:w,nearby:s.people.filter(a=>Math.hypot(s.ego.x-a.x,s.ego.z-a.z)<27).map(({id,ground,x,z,h,v})=>({id,ground,x,z,h,v})),error:lab.view.renderer.getContext().getError()}}
  },{z,t,pose,weather})
  report.push(sample.row)
  assert.equal(sample.row.error,0)
  await writeFile(prefix+'-'+i+'.jpg',Buffer.from(sample.data.split(',')[1],'base64'))
 }
 await writeFile(prefix+'.json',JSON.stringify(report,null,2))
}finally{await close()}


