// Use the installed app and its normal traffic. Measure driver time after a glancing contact.
import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const tag='installed'
assert.match(tag,/^[a-z0-9-]+$/)
const url='http://127.0.0.1:4173/?test&vehicle=q4'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1280,height:784}})
const errors=[],video=[],frames=[],held=new Set()
page.on('pageerror',e=>errors.push(String(e)))
try{
 await page.goto(url)
 await page.waitForFunction(()=>window.ready,null,{timeout:85000})
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 const actions={210:['+ArrowUp'],398:['-ArrowUp'],514:['+ArrowRight'],519:['+ArrowDown'],545:['-ArrowRight'],650:['-ArrowDown'],
  8340:['+ArrowUp'],8388:['+ArrowRight'],8413:['-ArrowRight'],8426:['-ArrowUp','+ArrowDown'],8486:['-ArrowDown','+x','-x'],
  8496:['+z'],8536:['-z','+ArrowUp'],8596:['-ArrowUp','+ArrowDown'],8640:['-ArrowDown','+x','-x'],
  8660:['+ArrowUp'],8752:['+ArrowRight'],8773:['-ArrowRight'],8800:['-ArrowUp'],
  8940:['+ArrowDown'],9010:['-ArrowDown']}
 const ticks=new Set(Object.keys(actions).map(Number))
 for(let i=8340;i<=9010;i+=2)ticks.add(i)
 let last=0
 for(const t of [...ticks].sort((a,b)=>a-b)){
  const {jpeg,...f}=await page.evaluate(n=>{
   lab.advance(n)
   const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
   const jpeg=s.tick>=8340&&s.tick%2===0?lab.raw().split(',')[1]:null
   return {tick:s.tick,model,x,z,v,h,throttle,steer,gear,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps,event:s.event,status:document.querySelector('#status').textContent,jpeg}
  },t-last)
  assert.equal(f.tick,t)
  if(jpeg){
   const b=Buffer.from(jpeg,'base64')
   video.push(b)
   frames.push({...f,held:[...held],sha256:digest(b)})
  }
  for(const entry of actions[t]||[]){
   const key=entry.slice(1)
   if(entry[0]==='+'){await page.keyboard.down(key);held.add(key)}
   else{await page.keyboard.up(key);held.delete(key)}
  }
  last=t
 }
 assert.equal(held.size,0)
 const frame=t=>frames.find(x=>x.tick===t)
 const raw=Buffer.concat(video),delta=frame(8596).metres-frame(8536).metres
 const prefix='evidence/turn84-'+tag
 await writeFile('turn84-'+tag+'.mjpg',raw)
 await writeFile(prefix+'.json',JSON.stringify({build,url,actions,delta,errors,sha256:digest(raw),frames}))
 console.log(build,delta,frames.at(-1).contacts,frames.at(-1).guard)
 for(const t of [8408,8486,8496,8536,8596]){let x=frame(t);console.log(t,x.metres,x.steer,x.status)}
 assert.deepEqual(errors,[])
 assert.equal(frames.length,336)
 assert.match(frame(8496).status,/Hold Z/)
 assert.match(frame(8536).status,/↑ to back up/)
 assert.ok(frame(9010).x>40&&frame(9010).metres-frame(8660).metres>35)
 assert.ok(Math.abs(frame(9010).h-Math.PI/2)<.02)
 assert.ok(frames.every(f=>f.contacts<=1&&!f.guard&&Math.abs(f.v)*3.6<50))
 assert.ok(frames.filter(f=>f.x>14&&f.tick>8660).every(f=>f.z<-53.5&&f.z>-58.9))
 assert.equal(frame(8408).contacts,1)
 assert.equal(frame(8486).v,0)
 assert.equal(frame(8536).gear,-1)
 assert.equal(frame(8536).metres,frame(8486).metres)
 assert.equal(frames.at(-1).v,0)
 assert.equal(frames.at(-1).gear,1)
}finally{await browser.close()}
