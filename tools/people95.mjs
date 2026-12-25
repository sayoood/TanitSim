import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1500,908,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const shots=await page.evaluate(async()=>{
  const {createSim,at}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')

  const {wardrobe}=await import('./src/pedestrians.js')
  const v=lab.view,s=createSim(0,{egoModel:'q4',density:0,walkers:0,shopWalkers:0,cityScan:false})
  s.cars=[];s.elevated=[]
  const shots={},w={...skies,hour:14}
  Object.assign(s.ego,at(2,1.85),{s:2,d:1.85})
  for(const [name,yaw,cycle] of [['front',Math.PI,0],['step',Math.PI,.28],['side',Math.PI/2,.01],['push',-Math.PI/2,.73],['behind',0,.52]]){
   s.people=wardrobe.map(([appearance],i)=>{
    const d=1.85+1.1*(i-2),p=at(10,d)
    return {...p,s:10,d,id:1000+i,appearance,kind:'person',h:yaw,v:1.36,walk:1,stride:(cycle+i*.037)*2*Math.PI}
   })
   v.update(s,w);v.show(s,w,'drone',{...droneDefault,back:-2.2,height:1.33,tilt:4,fov:33})
   shots[name]=v.renderer.domElement.toDataURL('image/jpeg',.965).split(',')[1]
  }
  return shots
 })
 for(const [k,v] of Object.entries(shots))await writeFile('evidence/people95-'+id+'-'+k+'.jpg',Buffer.from(v,'base64'))
 if(process.argv.includes('--film')){
  const {spawn}=await import('node:child_process')
  const {once}=await import('node:events')
  const video=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-i','-','-vf','crop=1500:840:0:34','-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-People95.mp4'],{stdio:['pipe','inherit','inherit']})
  const done=once(video,'close')
  try{
   for(let seed=5;seed<=9;seed++){
    await page.evaluate(async seed=>{
     const {createSim,step,at}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
     const s=createSim(0,{wardrobe:1,seed,density:0,walkers:1,shopWalkers:0,sideTraffic:0,promenade:0,egoModel:'q4',transit:0})
     const w={...skies,hour:14},v=lab.view
     Object.assign(s.ego,at(42,1.85),{s:42,d:1.85})
     const tick=()=>step(s,{steer:0,brake:1,throttle:0})
     for(let i=0;i<1110;i++)tick()
     window.cross95=()=>{
      for(let j=0;j<3;j++)tick()
      const a=s.people[0]
      v.update(s,w);v.show(s,w,'drone',{...droneDefault,back:-3,side:a.d-1.85,height:1.36,tilt:4,fov:26})
      return v.renderer.domElement.toDataURL('image/jpeg',.965).split(',')[1]
     }
    },seed)
    for(let i=0;i<80;i++){
     if(!video.stdin.write(Buffer.from(await page.evaluate(()=>window.cross95()),'base64')))await once(video.stdin,'drain')
    }
   }
  }finally{video.stdin.end()}
  assert.equal((await done)[0],0)
 }
 assert.deepEqual(errors,[])
 console.log('Rendered',Object.keys(shots).length,'pedestrian poses')
}finally{await close()}
