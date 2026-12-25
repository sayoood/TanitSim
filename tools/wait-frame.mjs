// Exercise a deliberately delayed local response in an isolated tab.
// No model is used. Measure only display work while the controller is held.
import {launch} from './browser.mjs'
import {display44} from './avenue-reference.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],requests=[]
const before=process.argv.includes('--before')
const {page,close}=await launch(886,490,'?bench',async p=>{
 if(before)await display44(p)
 p.on('pageerror',err=>errors.push(String(err)))
 await p.route('http://127.0.0.1:8787/**',async route=>{
  const req=route.request()
  if(req.method()!=='POST'||!req.url().endsWith('/step'))return route.abort()
  const pkt=req.postDataJSON()
  requests.push({tick:pkt.tick,cameras:pkt.cameras.map(x=>[x.name,x.width,x.height,x.jpeg.length])})
  // Keep the first request outstanding until the test has inspected the display.
  await p.waitForFunction(()=>window.releaseObservation,null,{timeout:8500}).catch(()=>{})
  await route.fulfill({status:200,json:{tick:pkt.tick,steer:0,throttle:.25,brake:0},headers:{'Access-Control-Allow-Origin':new URL(p.url()).origin}}).catch(()=>{})
 })
})
try{
 await page.click('#rig');await page.click('#brown')
 await page.evaluate(()=>{
  const gl=lab.view.renderer.getContext(),pixel=new Uint8Array(4)
  // Complete shader compilation and GPU work before the injected delay.
  lab.setMode(4)
  for(const q of ['Eco','Balanced']){
   lab.setQuality(q)
   for(const name of ['sensor','front','drone']){
    lab.chooseView(name)
    for(const weather of [{snow:.85,season:'winter',clouds:.8,fog:.3},{}]){
     lab.configure(weather);lab.render()
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    }
   }
  }
  const v=lab.view,draw=v.show
  window.draws=[]
  v.show=(...args)=>{
   draw(...args)
   const canvas=document.querySelector('#world')
   draws.push({tick:args[0].tick,mode:args[2],snow:args[1].snow,preview:args[5]?.name,w:canvas.width,h:canvas.height,t:performance.now()})
  }
  lab.startTrip(0,7,'refe',1024,'auto',true,6,'workers')
 })
 await page.waitForFunction(()=>window.draws.some(x=>x.tick===0)&&lab.controller.abort)
 const snapshot=()=>page.evaluate(()=>({tick:lab.state.tick,t:performance.now(),count:draws.length,pending:!!lab.controller.abort,images:lab.rec?.meta.samples}))
 const start=await snapshot()
 await page.waitForTimeout(1100)
 const end=await snapshot()
 assert.ok(start.pending&&end.pending&&start.tick===0&&end.tick===0&&end.images===4)
 const idle=end.count-start.count
 if(before)assert.ok(idle>=3)
 else assert.equal(idle,0)
 const action=async (fn,pred)=>{
  const n=await page.evaluate(()=>draws.length)
  await fn()
  for(let i=0;i<60;i++){
   const r=await page.evaluate(n=>draws.length>n?draws.at(-1):null,n)
   if(r&&pred(r)){console.log(r.mode,r.preview,r.snow,Math.round(r.t-start.t));return}
   await page.waitForTimeout(22)
  }
  throw Error('Display did not react '+pred+' '+JSON.stringify(await page.evaluate(()=>draws.slice(-3))))
 }
 await action(()=>page.keyboard.press('2'),r=>r.mode==='front')
 await action(()=>page.setViewportSize({width:1152,height:748}),r=>r.w===1152)
 await action(()=>page.evaluate(()=>lab.setQuality('Eco')),r=>r.w===Math.floor(1152*.68))
 await action(()=>page.evaluate(()=>document.querySelector('[data-view="sensor"]').click()),r=>r.mode==='sensor'&&r.preview==='CAM_F0')
 await action(()=>page.evaluate(()=>document.querySelector('#nextSensor').click()),r=>r.preview==='CAM_L0')
 await page.evaluate(()=>document.querySelector('#weather').click())
 await action(()=>page.evaluate(()=>document.querySelector('#snow').click()),r=>r.snow>.7)
 await page.evaluate(()=>document.querySelector('#close').click())
 const probe=await page.evaluate(()=>{
  const btn=document.querySelector('#pause')
  const seq=[lab.paused]
  btn.click();seq.push(lab.paused)
  btn.click();seq.push(lab.paused)
  return {seq,elapsed:performance.now()-draws[0].t,pending:!!lab.controller.abort,tick:lab.state.tick,status:lab.state.trip?.status}
 })
 console.log('Toggle',probe,'idle',idle)
 assert.deepEqual(probe.seq,[false,true,false])
 const held=await snapshot()
 assert.equal(held.tick,0);assert.equal(held.images,4);assert.ok(held.pending)
 assert.equal(requests.length,1)
 assert.equal(await page.evaluate(()=>draws[0].w),886)
 assert.equal(await page.evaluate(()=>draws[0].mode),'drone')
 await page.evaluate(()=>window.releaseObservation=true)
 await page.waitForFunction(()=>lab.state.tick>=6,null,{timeout:3000})
 await page.evaluate(()=>document.querySelector('#pause').click())
 const result=await page.evaluate(async()=>{
  const past={replies:lab.controller.replies,tick:lab.state.tick,gl:lab.view.renderer.getContext().getError(),draws}
  await lab.stopRecording('manual')
  return {...past,recording:lab.lastStop,build:(await import('./src/build.js')).build}
 })
 assert.equal(result.gl,0);assert.ok(result.replies>=1);assert.deepEqual(errors,[])
 assert.equal(result.recording.error,'')
 console.log(result.build,{idle,ticks:result.tick,replies:result.replies,errors})
 await writeFile('evidence/wait-frame-'+(before?'44':'45')+'.json',JSON.stringify({idle,start,end,held,result,requests,errors},null,2))
}finally{await close()}
