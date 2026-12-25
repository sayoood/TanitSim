import {launch} from './browser.mjs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir='comparison70'
await mkdir(dir,{recursive:true})
const source=await readFile('evidence/roll70-installed.json')
const {build,results}=JSON.parse(source)
const sha=b=>createHash('sha256').update(b).digest('hex')
const errors=[]
const {page,close}=await launch(960,604,'?test&vehicle=q4',async p=>p.on('pageerror',e=>errors.push(String(e))))
const tracks=[]
try{
 assert.equal(await page.evaluate(async()=>(await import('./src/build.js')).build),build)
 for(const [j,{events,mid,end,still,rows}] of results.entries()){
  await page.evaluate(v=>{lab.reset(0);lab.chooseView(v)},j?'front':'drone')
  const stamps=[],bufs=[]
  const idle=Math.round(30*(still.ms-mid.ms)/1000)
  const timeline=[]
  for(let i=mid.tick-200;i<mid.tick;i+=2)timeline.push(i)
  for(let i=0;i<idle;i++)timeline.push(mid.tick)
  for(let i=mid.tick;i<end.tick;i+=2)timeline.push(i)
  timeline.push(end.tick)
  const ticks=Array.from(new Set([...timeline,...events.map(e=>e.pose.tick)])).sort((a,b)=>a-b)
  let previous=0,matched=0
  for(const tick of ticks){
   const shoot=timeline.includes(tick)
   const {row,jpeg}=await page.evaluate(([n,shoot])=>{
    lab.advance(n)
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    return {row:{tick:s.tick,model,x,z,v,h,throttle,steer,gear,contacts:s.contacts,metres:s.meters,event:s.event},
            jpeg:shoot?lab.raw().split(',')[1]:null}
   },[tick-previous,shoot])
   assert.equal(row.tick,tick)
   assert.equal(row.contacts,0)
   const sample=tick===mid.tick?mid:tick===end.tick?end:rows.findLast(r=>r.tick===tick&&r.ms>=events[0].pose.ms)
   if(sample){
    const {paused,ms,frames,...want}=sample
    assert.deepEqual(row,want)
    matched++
   }
   for(const e of events.filter(e=>e.pose.tick===tick)){
    const {ms,frames,paused,...want}=e.pose
    assert.deepEqual(row,want)
    if(e.event==='keydown')await page.keyboard.down(e.key)
    else await page.keyboard.up(e.key)
    assert.equal(await page.evaluate(()=>lab.paused),paused)
   }
   if(jpeg){
    const buf=Buffer.from(jpeg,'base64')
    bufs.push(buf)
    stamps.push({...row,sha256:sha(buf)})
   }
   previous=tick
  }
  assert.ok(matched>60)
  const file=Buffer.concat(bufs)
  await writeFile(dir+'/road'+j+'.mjpg',file)
  console.log(j,matched,stamps.length,idle)
  tracks.push({matched,stamps,mid:mid.tick,end:end.tick,idle,timeline,sha256:sha(file)})
 }
 assert.deepEqual(errors,[])
 await writeFile(dir+'/data.json',JSON.stringify({build,tracks,source:sha(source),errors}))
}finally{await close()}
