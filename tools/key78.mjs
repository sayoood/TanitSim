// Exercise the real key handler, in normal traffic, across both known failures.
// Compare physics with the independently archived crossing and reverse runs.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const edition=process.argv.includes('--build79')?79:78
const label=process.argv.includes('--installed')?'installed':'stage'
const errors=[],checks={}
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
})
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.'+edition+'.0')
 for(const [name,still] of [['standing72',8580],['recover73',8566]]){
  const before=JSON.parse(await readFile('evidence/'+name+'-installed.json'))
  const keys=before.actions||before.events
  if(name==='recover73')await page.locator('#reset').click()
  let prior=0
  const rows=[],frames=[],digests=[]
  for(const ref of before.rows){
   const {row,jpeg}=await page.evaluate(([n,capture])=>{
    lab.advance(n)
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    return {row:{tick:s.tick,model,x,z,v,h,throttle,steer,gear,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps,paused:lab.paused,event:s.event},
      jpeg:capture?lab.raw().split(',')[1]:null}
   },[ref.tick-prior,ref.tick>=8340])
   prior=ref.tick
   // JSON stores reverse -0 as 0. Do not tolerate nonzero error.
   for(const [k,v] of Object.entries(row))assert.equal(v===0?0:v,ref[k],name+' t '+ref.tick+' '+k)
   if(jpeg){
    const b=Buffer.from(jpeg,'base64')
    frames.push(b);digests.push(createHash('sha256').update(b).digest('hex'))
    if(ref.tick===still||ref.tick===8340)await writeFile('evidence/key'+edition+'-'+label+'-'+name+'-'+ref.tick+'.jpg',b)
   }
   rows.push(row)
   for(const key of keys[prior]||[]){
    if(key[0]==='+')await page.keyboard.down(key.slice(1))
    else await page.keyboard.up(key.slice(1))
   }
  }
  const at=t=>rows.find(r=>r.tick===t)
  const stop=at(8340),end=rows.at(-1),delta=at(still).metres-at(name==='recover73'?8506:8340).metres
  assert.ok(stop.v===0&&stop.contacts===0&&end.guard===0&&end.gear===1)
  if(name==='standing72')assert.ok(delta>30&&end.contacts===0)
  else assert.ok(delta>2&&at(8566).gear===-1&&end.contacts===1&&end.v===0)
  await writeFile('key'+edition+'-'+label+'-'+name+'.mjpg',Buffer.concat(frames))
  checks[name]={stop,after:at(still),end,delta,samples:rows.length,keys,rows,digests}
  console.log(name,rows.length,'matches',delta,'m')
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/key'+edition+'-'+label+'.json',JSON.stringify({build,checks,errors}))
}finally{await close()}