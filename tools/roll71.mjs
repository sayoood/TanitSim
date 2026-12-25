// Live browser clock, IME-independent key events. No state edits or stepping via the test interface.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
const label=process.argv.includes('--installed')?'installed':'stage'
const errors=[]
const {page,close}=await launch(1280,784,'?bench&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
})
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.71.0')
 const results=[]
 for(const [gas,right] of [['w','d'],['ArrowUp','ArrowRight']]){
  await page.evaluate(()=>{
   window.rows71=[];window.events71=[]
   window.pose71=()=>{
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    return {tick:s.tick,model,x,z,v,h,throttle,steer,gear,contacts:s.contacts,metres:s.meters,
      event:s.event,paused:lab.paused,ms:performance.now(),frames:lab.displayFrames}
   }
   if(!window.watching71){
    window.watching71=true
    for(const ev of ['keydown','keyup'])window.addEventListener(ev,e=>{
     events71.push({event:ev,key:e.key,pose:pose71()})
    })
    requestAnimationFrame(function add(){
     rows71.push(pose71())
     requestAnimationFrame(add)
    })
   }
  })
  await page.locator('#reset').click()
  const wait=async(test)=>page.waitForFunction(test,null,{timeout:16000})
  await wait(()=>lab.state.tick>=210)
  await page.keyboard.down(gas)
  await wait(()=>lab.state.ego.v>=12.63)
  await page.keyboard.up(gas)
  await wait(()=>lab.state.ego.z<=-49.92)
  await page.keyboard.down(right)
  await wait(()=>lab.state.ego.h>=.77||lab.state.contacts)
  await page.keyboard.press('p')
  await wait(()=>lab.paused&&document.querySelector('#fps').textContent==='PAUSED')
  const mid=await page.evaluate(()=>pose71())
  await page.locator('#world').screenshot({path:'evidence/roll71-'+label+'-'+gas+'-pause.jpg',quality:94})
  await page.waitForTimeout(1000)
  const still=await page.evaluate(()=>pose71())
  await page.keyboard.press('p')
  await wait(()=>lab.state.ego.h>=1.348||lab.state.contacts)
  await page.keyboard.up(right)
  await wait(()=>lab.state.ego.x>=12||lab.state.contacts)
  await page.keyboard.down(gas)
  await wait(()=>lab.state.ego.x>=26||lab.state.contacts)
  await page.keyboard.up(gas)
  await page.keyboard.press('p')
  await wait(()=>lab.paused&&document.querySelector('#fps').textContent==='PAUSED')
  const result=await page.evaluate(()=>({end:pose71(),events:events71,rows:rows71}))
  await page.locator('#world').screenshot({path:'evidence/roll71-'+label+'-'+gas+'-exit.jpg',quality:94})
  console.log(gas,mid.tick,mid.x,mid.h,result.end)
  assert.equal(mid.frames,still.frames)
  assert.equal(mid.tick,still.tick)
  assert.equal(mid.model,'q4')
  assert.ok(mid.h>.7&&mid.h<1.23&&mid.x<7&&mid.v>5)
  assert.ok(still.ms-mid.ms>990)
  assert.equal(result.end.contacts,0)
  assert.ok(result.end.x>=26&&result.end.z< -52&&result.end.z> -60&&result.end.v>10&&result.end.tick>still.tick)
  results.push({gas,right,mid,still,...result})
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/roll71-'+label+'.json',JSON.stringify({build,errors,results},null,2))
}finally{await close()}
