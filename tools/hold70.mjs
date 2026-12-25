import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {launch} from './browser.mjs'
import {display69} from './avenue-reference.mjs'
const ref=process.argv.includes('--ref'),installed=process.argv.includes('--installed')
const label=ref?'before':installed?'installed':'after'
const errors=[], measurements=[]
const {page,close}=await launch(1280,784,'?bench&vehicle=q4',async page=>{
 if(ref)await display69(page)
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
const wait=async(n=4)=>page.evaluate(async n=>{
 for(let j=0;j<n;j++)await new Promise(r=>requestAnimationFrame(r))
},n)
const pose=()=>page.evaluate(()=>({
 tick:lab.clip?.current.tick??lab.state.tick,frames:lab.displayFrames,paused:lab.clip?!lab.clip.play:lab.paused,
 label:document.querySelector('#fps').textContent,draws:window.calls70,raw:!document.querySelector('#raw').hidden,
 index:lab.clip?.index??null,now:performance.now()
}))
async function held(name,n=24){
 await wait()
 const a=await pose()
 await wait(n)
 const b=await pose()
 const row={name,n,ms:b.now-a.now,tick:a.tick,label:b.label,frames:b.frames-a.frames,draws:b.draws-a.draws,raw:b.raw,index:b.index}
 console.log(name,row.frames,row.draws,row.tick)
 assert.ok(a.paused&&b.paused)
 assert.equal(a.tick,b.tick)
 if(ref){assert.ok(row.frames>=n);if(!row.raw)assert.ok(row.draws>n)}
 else {assert.equal(row.frames,0);assert.equal(row.draws,0);assert.equal(b.label,'PAUSED')}
 measurements.push(row)
}
async function refresh(name,fn){
 const a=await pose()
 await fn()
 await wait()
 const b=await pose()
 assert.ok(b.frames>a.frames,name)
 if(!b.raw)assert.ok(b.draws>a.draws,name)
 await held(name,8)
}
async function snap(key){
 const frame=await page.locator('#world').screenshot({type:'jpeg',quality:94})
 await writeFile('evidence/hold70-'+label+'-'+key+'.jpg',frame)
 return createHash('sha256').update(frame).digest('hex')
}
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,ref?'TaniWorld 0.69.0':'TaniWorld 0.70.0')
 await page.evaluate(()=>{
  window.calls70=0
  const gl=lab.view.renderer.getContext()
  for(const name of ['drawArrays','drawArraysInstanced','drawElements','drawElementsInstanced']){
   const fn=gl[name].bind(gl)
   gl[name]=(...args)=>{window.calls70++;return fn(...args)}
  }
 })
 await page.keyboard.press('p')
 await held('Drive',60)
 const first=await snap('pause')
 await wait()
 const second=await snap('retained')
 if(!ref) assert.equal(first,second)
 await refresh('Front',()=>page.keyboard.press('2'))
 const front=await snap('front')
 assert.notEqual(front,first)
 await refresh('A6 cabin',()=>page.keyboard.press('3'))
 await refresh('Sensor',()=>page.keyboard.press('4'))
 await refresh('Resize',()=>page.setViewportSize({width:1152,height:712}))
 await refresh('Quality',()=>page.evaluate(()=>lab.setQuality('Eco')))
 await refresh('Drone',()=>page.keyboard.press('1'))
 await page.keyboard.down('w')
 await page.keyboard.press('p')
 await page.waitForFunction(()=>lab.state.ego.v>1)
 await page.keyboard.up('w')
 await page.evaluate(()=>lab.startRecording())
 await page.waitForFunction(()=>lab.rec?.meta.frames.length>=16)
 await page.keyboard.press('p')
 await held('Recording')
 const count=await page.evaluate(async()=>{
  const run=await lab.stopRecording()
  await lab.openRun(run.blob)
  document.querySelector('#play').click()
  return lab.clip.rows.length
 })
 await held('Replay')
 await refresh('Seek',()=>page.evaluate(()=>lab.seek(lab.clip.rows.length-2)))
 assert.equal((await pose()).index,count-2)
 await refresh('Recorded JPEG',()=>page.keyboard.press('4'))
 await page.waitForFunction(()=>!document.querySelector('#raw').hidden)
 await held('Decoded JPEG')
 await refresh('Replay 3D',()=>page.keyboard.press('1'))
 assert.ok(!(await pose()).raw)
 await page.keyboard.press('ArrowLeft')
 await page.waitForFunction(()=>lab.clip.index===lab.clip.rows.length-3)
 await held('Replay previous')
 await page.keyboard.press('p')
 await page.waitForFunction(()=>lab.clip.index===lab.clip.rows.length-1&&!lab.clip.play)
 await held('End of replay')
 await page.locator('#exit').click()
 await held('Back to Drive')
 const prev=await pose()
 await page.keyboard.press('p')
 await wait(12)
 const next=await pose()
 assert.ok(next.tick>prev.tick&&next.draws>prev.draws&&next.frames>prev.frames&&!next.paused&&next.label!=='PAUSED')
 assert.deepEqual(errors,[])
 await writeFile('evidence/hold70-'+label+'.json',JSON.stringify({build,errors,measurements,first,second,front,count,prev,next},null,2))
}finally{await close()}
