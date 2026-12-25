import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const optical=process.argv.includes("--lens")
const {page,close}=await launch(1504,910,'?test')
const checks=[
 ['bridge',0,'front',{hour:11.83,azimuth:-120},null,71],
 ['wide',0,'front',{hour:14.2},null,92],
 ['museum',1133,'drone',{hour:14.2},{back:10,height:6,tilt:18}],
 ['bus',461,'front',{hour:12.67,azimuth:187},null,65],
 ['city',1460,'drone',{hour:11.3,azimuth:-82},{back:12,height:8,tilt:22}],
 ['corner',2004,'front',{hour:14.2},null,71],
 ['night',416,'drone',{hour:19,rain:.45},{height:3.64,back:9.55}],
 ['dawn',3274,'front',{hour:6.37,azimuth:235},null,71],
 ['return',6320,'front',{hour:11.6},null,71],
 ['rejoin',7180,'drone',{hour:12.4},{height:6,back:11,tilt:17}]
]
try{
 for(const [name,skip,view,w,d,fov] of checks){
  const payload=await page.evaluate(async([z,t,v,w,d,fov,optical])=>{
   const {camera,lensPreset}=await import('./src/data.js')
   lab.reset(z);lab.setMode(1);lab.chooseView(v);lab.configure(w,d||{});lab.advance(t)
   const image=lab.raw()
   const sensor=fov?lab.view.sensor(lab.state,{...(await import("./src/view.js")).skies,...w},{...camera(),width:1248,height:592,fov,pitch:0,...(optical?lensPreset:{})}):null
   return {image,sensor,x:lab.state.ego.x,z:lab.state.ego.z,events:lab.state.contacts}
  },[name==='museum'?9:8,skip,view,w,d,fov,optical])
  if(!optical)await writeFile('city-'+name+'.jpg',Buffer.from(payload.image.split(',')[1],'base64'))
  if(fov)await writeFile((optical?'optical-':'pinhole-')+name+'.jpg',Buffer.from(payload.sensor.split(',')[1],'base64'))
  console.log(name,payload.x,payload.z,payload.events);if(optical&&name==='bus')break
 }
}finally{await close()}
