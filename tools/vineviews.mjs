import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const prefix=process.argv[2]||'valley'
const {page,close}=await launch(1440,874,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
 console.log(await page.evaluate(()=>lab.view.world.vineStats))
 for(const [k,[s,view,env,drone]] of [
  [2598],[2657],[2712],[2804],[2916],[3026],[3101],[3257],[3370],[3595],
  [2610,'drone',{hour:16.5,azimuth:-54},{back:12,height:6,tilt:18}],
  [2789,'drone',{hour:17,azimuth:27,season:'autumn'},{back:13,height:8,tilt:22}],
  [2901,'drone',{hour:8.2,azimuth:-44},{side:3,back:13,height:3.65,tilt:11}],
  [3059,'drone',{hour:9.2,season:'spring'},{height:14,tilt:26,back:15}],
  [3101,'drone',{hour:12.81,season:'winter',snow:.67},{height:4.7,tilt:14}],
  [3320,'drone',{hour:16,season:'autumn'},{height:6.4,tilt:20,back:9}],
  [3076,'right',{hour:13.12}],[3142,'left',{hour:15}],
  [3126,'cabin',{hour:16.5,clouds:.54,rain:.45}],[3201,'front',{hour:14,season:'winter'}]
 ].entries()){
  const data=await page.evaluate(async([s,view,env,drone])=>{
   const {at,narrow}=await import('./src/sim.js')
   lab.reset(4,{density:0});lab.setMode(1)
   const d=narrow(s)?1.52:1.85,pos=at(s,d),e=lab.state.ego
   Object.assign(e,pos,{s,d})
   lab.configure({hour:14.5,wind:7,...env},drone)
   if(view==='right'||view==='left'){
    const {camera}=await import('./src/data.js')
    lab.setRig([{...camera('side'),width:1440,height:810,yaw:view==='left'?-62:62,pitch:1,up:1.55,fov:80}])
    lab.chooseView('sensor')
   }else lab.chooseView(view||'front')
   return lab.raw()
  },[s,view,env,drone])
  await writeFile(prefix+k+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 }
 assert.deepEqual(errors,[])
}finally{await close()}
