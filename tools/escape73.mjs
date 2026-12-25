// The opposite end of the Q4 can also reach the inside curb on a tight turn.
// Recreate it using arrow keys and the visible prompt on the 4173 installation.
import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1440,height:840}})
const errors=[],rows=[]
page.on('pageerror',e=>errors.push(String(e)))
try{
 await page.goto('http://127.0.0.1:4173/?test&vehicle=q4')
 await page.waitForFunction(()=>window.ready,null,{timeout:90000})
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.73.0')
 let prev=0
 async function go(tick,...events){
  for(const key of events){
   if(key.startsWith('+'))await page.keyboard.down(key.slice(1))
   else if(key.startsWith('-'))await page.keyboard.up(key.slice(1))
   else await page.keyboard.press(key)
  }
  const q=await page.evaluate(n=>{
   lab.advance(n)
   if(lab.state.tick>=8421)lab.render()
   const {ego:e,tick,contacts,event,impacts,emergencyClamps,meters}=lab.state
   const status=document.getElementById('status')
   return {tick,contacts,event,hit:impacts.at(-1),guard:emergencyClamps,meters,
    x:e.x,z:e.z,v:e.v,h:e.h,steer:e.steer,gear:e.gear,hint:status.hidden?'':status.textContent}
  },tick-prev)
  assert.equal(q.tick,tick)
  rows.push({...q,events})
  prev=tick
  return q
 }
 await go(210)
 await go(398,'+ArrowUp')
 await go(511,'-ArrowUp')
 await go(519,'+ArrowRight')
 await go(542,'+ArrowDown')
 await go(650,'-ArrowRight')
 await go(890,'-ArrowDown')
 for(let i=1130;i<8340;i+=240)await go(i)
 await go(8340)
 await go(8394,'+ArrowUp')
 await go(8406,'+ArrowRight')
 const start=await go(8421,'-ArrowRight')
 assert.equal(start.hit?.part,'rear right')
 const prompt=await go(8685,'-ArrowUp')
 console.log(prompt)
 assert.match(prompt.hint,/rear right tire.*X for reverse.*Hold D/)
 await page.screenshot({path:'evidence/escape73-key.jpg',quality:94})
 const lock=await go(8720,'x','+ArrowRight')
 assert.equal(lock.gear,-1)
 assert.equal(lock.steer,.57)
 const back=await go(8780,'+ArrowUp')
 assert.ok(back.meters-start.meters>2&&back.v< -4)
 const end=await go(8815,'-ArrowUp','-ArrowRight','+ArrowDown')
 assert.equal(end.v,0)
 const drive=await go(8820,'-ArrowDown','x')
 assert.equal(drive.gear,1)
 assert.equal(drive.contacts,1)
 assert.equal(drive.guard,0)
 assert.doesNotMatch(drive.hint,/curb/)
 await page.screenshot({path:'evidence/escape73-clear.jpg',quality:94})
 assert.deepEqual(errors,[])
 const travel=drive.meters-start.meters
 console.log('Reversed',travel,'m and reselected Drive')
 await writeFile('evidence/escape73.json',JSON.stringify({build,travel,rows},null,2))
}finally{await browser.close()}
