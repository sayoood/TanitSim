import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('cuts93',{recursive:true})
const errors=[]
const {page,close}=await launch(1600,964,'?test&vehicle=q4',p=>p.on('pageerror',err=>errors.push(String(err))))
async function shot(name,d,fps,hud,action){
 console.log(name)
 if(process.argv.includes('--menu')&&!['choose','reverse'].includes(name))return
 const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-i','-','-pix_fmt','yuv420p','-preset','fast','-crf','13','-movflags','+faststart','cuts93/'+name+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const end=once(proc,'exit')
 try{
  for(let k=0;k<d*fps;k++){
   if(action)await action(k)
   const jpeg=await page.evaluate(([n,hud])=>{if(n)lab.advance(n);if(hud)lab.render();else return lab.raw().split(',')[1]},[name==='choose'?0:60/fps,hud])
   const raw=hud?await page.screenshot({type:'jpeg',quality:95}):Buffer.from(jpeg,'base64')
   if(!proc.stdin.write(raw))await once(proc.stdin,'drain')
   if(errors.length)throw Error(errors[0])
  }
 }finally{proc.stdin.end()}
 assert.equal((await end)[0],0)
}
try{
 await page.evaluate(()=>{lab.setQuality('Ultra');lab.setMode(1);lab.reset(0);lab.advance(42);lab.render()})
 await page.click('#runGraph')
 await page.click('#gfRun')
 await shot('wiring',10,10,true,async k=>{
  if([20,42,66].includes(k))await page.click('#gf-n'+({20:2,42:3,66:4}[k]))
 })
 await page.click('#gfExit')
 await shot('telemetry',8,20,true)
 await page.click('#runGraph')
 await page.selectOption('#gfPreset','Parking')
 await page.click('#gfRun')
 await page.click('#gfExit')
 await page.click('#garageLaunch')
 assert.equal(await page.textContent('.parkTitle strong'),'Tanit Garage')
 await page.selectOption('#parkDriver','1')
 await shot('choose',6,10,true,async k=>{
  if(k%15===0)await page.click('#parkDialog [data-index="'+[2,9,12,6][k/15]+'"]')
 })
 await page.click('#parkStart')
 await shot('reverse',12,20,true)
 await page.click('#runGraph');await page.click('#gfStop');await page.click('#gfExit')
 for(const [parkingTask,frames,name,d,view] of [[11,150,'up',8,'front'],[9,0,'parallel',10,'drone'],[8,240,'pillar',6,'drone']]){
  await page.evaluate(([parkingTask,frames,view])=>{lab.reset(21,{...lab.state.cfg,parkingTask});lab.setMode(1);lab.chooseView(view);lab.advance(frames)},[parkingTask,frames,view])
  await shot(name,d,30,false)
 }
 assert.deepEqual(errors,[])
}finally{await close()}
