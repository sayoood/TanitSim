import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='cuts89/'
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1600,900,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
async function scene(name,seconds,act,hz=10){
 const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(hz),'-i','-','-pix_fmt','yuv420p','-c:v','h264_nvenc','-preset','p4','-rc','constqp','-qp','13',dir+name+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const end=once(p,'close')
 try{
  for(let i=0;i<hz*seconds;i++){
   await act(i)
   const frame=await page.screenshot({type:'jpeg',quality:96})
   if(!p.stdin.write(frame))await once(p.stdin,'drain')
  }
 }finally{p.stdin.end()}
 assert.equal((await end)[0],0);console.log(name)
}
const tick=async()=>page.evaluate(()=>{lab.advance(6);lab.render()})
try{
 if(!process.argv.includes('--replay')){
  await page.evaluate(()=>{lab.reset(8,{...lab.state.cfg,suspension:1});lab.chooseView('drone');lab.render()})
  await page.keyboard.down('w')
  await scene('hands',8,async i=>{
   if(i===41)await page.keyboard.up('w')
   if(i===47)await page.keyboard.down('s')
   if(i===60)await page.keyboard.up('s')
   await tick()
  })
  await page.evaluate(()=>{lab.startTrip(9,8,'pilot',0);lab.render()})
  await page.click('#openMap');await page.click('#atlasFit')
  await scene('map',8,async i=>{
   if(i===37)await page.click('#atlasPlus')
   if(i===47)await page.click('#atlasFollow')
   if(i===66)await page.click('#atlasMinus')
   await tick()
  })
  await page.keyboard.press('g')
  await page.evaluate(()=>{lab.reset(3);lab.setMode(1);lab.chooseView('front');lab.render()})
  for(const key of ['weather','traffic','rig','navigator']){
   await page.click('#'+key);await page.evaluate(()=>lab.render())
   await page.screenshot({path:dir+key+'.png'})
   await page.keyboard.press('Escape')
  }
  await page.evaluate(async()=>{
   const {camera}=await import('./src/data.js')
   lab.setRig([{...camera(),fps:10,width:800,height:450,maps:true}])
   lab.reset(20);lab.setMode(1);lab.chooseView('drone');lab.startRecording()
   if(!lab.rec)throw Error('Missing recorder')
  })
  await scene('capture',8,tick)
  console.log(await page.evaluate(async()=>{await lab.stopRecording();return lab.lastStop}))
 }
 await page.setInputFiles('#upload',resolve('evidence/campus88.zip'))
 await page.waitForFunction(()=>window.lab.clip?.current,null,{timeout:16000})
 console.log(await page.evaluate(()=>Array.from(document.querySelector('#channel').options).map(o=>o.value)))
 await page.evaluate(()=>{lab.chooseView('drone');lab.render()})
 await scene('seek',8,async i=>{
  if(i===25)await page.keyboard.press('i')
  await page.evaluate(async i=>{await lab.seek(i<45?42+i*3:177-(i-45)*3);lab.render()},i)
 })
 await page.selectOption('#channel','front')
 await page.waitForFunction(()=>!document.querySelector('#truth').hidden)
 await page.click('#truth')
 await scene('boxes',10,async i=>{
  await page.evaluate(async i=>{await lab.seek(40+i*4);lab.render()},i)
 },5)
 assert.deepEqual(errors,[])
}finally{await close()}
