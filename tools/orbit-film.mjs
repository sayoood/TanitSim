// Drive the browser physics from the fixed native 37 requests, varying traffic only.
import {launch} from './browser.mjs'
import {writeFile,readFile,mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const dir='film39'
await mkdir(dir,{recursive:true})
const {page,close}=await launch(960,600,'?test')
const {rows}=JSON.parse(await readFile('evidence/turn-2-11-24-native37.json','utf8'))
const proof=[]
try{
 assert.equal(await page.evaluate(()=>lab.state.cfg.orbitPreview),true)
 for(const [k,label] of ['Route only','Curve preview'].entries()){
  await page.click('#traffic')
  await page.getByLabel('Orchard following').selectOption({label})
  await page.click('#apply')
  const enabled=await page.evaluate(async rows=>{
   lab.startTrip(2,11,'refe',0,'reference',true,24)
   lab.configure({hour:14.2},{back:12,height:15,tilt:55,fov:57})
   const {step}=await import('./src/sim.js')
   window.follow=t=>{
    const s=lab.state
    while(s.tick<t)step(s,rows[Math.floor(s.tick/24)])
    const image=lab.raw()
    return {image,tick:s.tick,contacts:s.contacts,clamps:s.emergencyClamps,x:s.ego.x,z:s.ego.z}
   }
   return lab.state.cfg.orbitPreview
  },rows)
  assert.equal(enabled,!!k)
  const frames=[]
  for(let i=0;i<240;i++){
   const tick=1740+i*4
   const {image,...stats}=await page.evaluate(t=>follow(t),tick)
   const jpeg=Buffer.from(image.split(',')[1],'base64')
   if(tick===2340)await writeFile('evidence/orbit-39-'+k+'.jpg',jpeg)
   frames.push(jpeg)
   if(i%30===0||i===239)proof.push({label,...stats})
  }
  assert.equal(proof.at(-1).clamps,k?0:2)
  await writeFile(dir+'/drive'+k+'.mjpeg',Buffer.concat(frames))
  await page.evaluate(()=>lab.setMode(0))
 }
}finally{await close()}
for(let i=0;i<proof.length/2;i++)for(const p of ['tick','x','z'])assert.equal(proof[i][p],proof[i+proof.length/2][p])
await writeFile('evidence/orbit-film-39.json',JSON.stringify(proof,null,2))
const ff=(...args)=>execFileSync('ffmpeg',['-v','error','-y',...args],{windowsHide:true})
const label=(s,x,y,color,size)=>"drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':text='"+s+"':fontcolor="+color+":fontsize="+size+":x="+x+":y="+y
const filter=['[0:v][1:v]hstack=inputs=2,format=yuv420p,pad=1920:756:0:96:color=0x0b141a',
 label('TaniWorld    /    Orchard Circle',24,12,'0x63efd0',31),label('Same recorded FP32 commands    •    Simulation time 29–45 s',970,14,'0xb4c4d2',26),
 label('Route only',24,56,'white',25),label('Curve preview',984,56,'white',25),
 label('The black sedan reaches the overlap guard near 34 s',24,711,'0xffbd78',24),
 label('The queue brakes before it reaches the stopped car',984,711,'0x63efd0',24)].join(',')
const src=i=>['-framerate','15','-f','mjpeg','-i',dir+'/drive'+i+'.mjpeg']
ff(...src(0),...src(1),'-filter_complex',filter,'-c:v','libx264','-preset','fast','-crf','16','-movflags','+faststart','evidence/TaniWorld-Orchard-following.mp4')
