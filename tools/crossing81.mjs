// Drive the installed build with Chrome Arrow keys and record the actual drone canvas.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const {results,build}=JSON.parse(await readFile('evidence/arrows81.json'))
const url='http://127.0.0.1:4173/?test&vehicle=q4'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1440,height:874}})
const errors=[],video=[],frames=[]
page.on('pageerror',e=>errors.push(String(e)))
try{
 await page.goto(url)
 await page.waitForFunction(()=>window.ready,null,{timeout:75000})
 assert.equal(await page.evaluate(async()=>(await import('./src/build.js')).build),build)
 for(const {name,actions,rows} of results){
  if(frames.length)await page.click('#reset')
  let last=0,start=0
  const keys=new Set()
  for(const sample of rows){
   const {row,canvas,w,h}=await page.evaluate(n=>{
    lab.advance(n)
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    const canvas=s.tick>=8340?lab.raw().split(',')[1]:null
    const world=document.getElementById('world')
    return {row:{tick:s.tick,model,x,z,v,h,throttle,steer,gear,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps},canvas,w:world.width,h:world.height}
   },sample.tick-last)
   for(const [k,v] of Object.entries(row))assert.equal(v===0?0:v,sample[k],k+' at '+sample.tick)
   last=sample.tick
   if(last===8340)start=row.metres
   if(canvas){
    const data=Buffer.from(canvas,'base64')
    video.push(data)
    frames.push({name,...row,travel:row.metres-start,held:[...keys],sha256:digest(data),width:w,height:h})
   }
   for(const change of actions[last]||[]){
    const key=change.slice(1)
    if(change[0]==='+'){await page.keyboard.down(key);keys.add(key)}
    else{await page.keyboard.up(key);keys.delete(key)}
   }
  }
  assert.equal(keys.size,0)
  console.log(name,frames.length,frames.at(-1).width,frames.at(-1).height)
 }
 assert.deepEqual(errors,[])
 assert.equal(frames.length,428)
 const raw=Buffer.concat(video)
 await writeFile('crossing81.mjpg',raw)
 await writeFile('evidence/crossing81.json',JSON.stringify({url,build,sha256:digest(raw),frames,errors}))
}finally{await browser.close()}
