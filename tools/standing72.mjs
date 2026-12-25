// Same Chrome key events on each build. Advance the complete default
// traffic scene at 60 Hz. No repositioning or editing simulator state.
import {launch} from './browser.mjs'
import {display71} from './avenue-reference.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const ref=process.argv.includes('--ref'),installed=process.argv.includes('--installed')
const label=ref?'old':installed?'installed':'stage',dir='comparison72'
const hash=b=>createHash('sha256').update(b).digest('hex')
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref)await display71(p)
 p.on('pageerror',e=>errors.push(String(e)))
})
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.'+(ref?71:72)+'.0')
 const actions={210:['+w'],398:['-w'],511:['+d'],519:['+s'],542:['-d'],650:['-s'],8340:['+w'],8430:['+d'],8452:['-d'],8580:['-w']}
 const rows=[],frames=[],digests=[]
 let prior=0
 const ticks=Object.keys(actions).map(Number)
 for(let tick=8304;tick<=8580;tick+=2)ticks.push(tick)
 for(let tick=650;tick<8304;tick+=240)ticks.push(tick)
 for(const t of Array.from(new Set(ticks)).sort((a,b)=>a-b)){
  const {jpeg,...row}=await page.evaluate(async ([n,capture])=>{
   const {signal}=await import('./src/sim.js')
   lab.advance(n)
   const sim=lab.state,{model,x,z,v,h,throttle,steer,gear}=sim.ego
   const jpeg=capture?lab.raw().split(',')[1]:null
   return {tick:sim.tick,seconds:sim.time,paused:lab.paused,signal:signal(60,sim.time),model,x,z,v,h,throttle,steer,gear,contacts:sim.contacts,
     guard:sim.emergencyClamps,metres:sim.meters,event:sim.event,hit:sim.impacts.at(-1),jpeg}
  },[t-prior,t>=8304])
  prior=t
  assert.equal(row.tick,t);assert.equal(row.model,'q4');assert.ok(!row.paused)
  if(jpeg){
   const b=Buffer.from(jpeg,'base64')
   frames.push(b);digests.push(hash(b))
   if([8340,8380,8452,8580].includes(t)){
    await writeFile('evidence/standing72-'+label+'-'+t+'.jpg',b)
    console.log(t,row.x,row.z,row.v,row.contacts,row.event)
   }
  }
  rows.push(row)
  for(const key of actions[t]||[]){
   if(key[0]==='+')await page.keyboard.down(key.slice(1))
   else await page.keyboard.up(key.slice(1))
  }
 }
 const stop=rows.find(a=>a.tick===8340),end=rows.at(-1)
 assert.equal(stop.signal,'green');assert.equal(stop.gear,1)
 for(const r of rows.filter(a=>a.tick>=650&&a.tick<=8340))assert.ok(r.v===0&&r.x===stop.x&&r.z===stop.z&&!r.contacts)
 assert.equal(frames.length,139)
 assert.deepEqual(errors,[])
 await writeFile(dir+'/'+label+'.mjpg',Buffer.concat(frames))
 await writeFile('evidence/standing72-'+label+'.json',JSON.stringify({build,actions,rows,digests,errors},null,2))
 if(ref)assert.ok(rows.some(a=>a.event==='Side street curb'&&a.v===0&&a.throttle===1))
 else assert.ok(end.x>38&&end.contacts===0&&end.guard===0&&end.z< -54&&end.z> -56)
}finally{await close()}
