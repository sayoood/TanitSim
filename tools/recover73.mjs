// Compare Chrome keyboard control at a true tire contact, with default traffic.
import {launch} from './browser.mjs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const ref=process.argv.includes('--ref'),installed=process.argv.includes('--installed')
const label=ref?'old':installed?'installed':'stage',dir='comparison73'
const hash=b=>createHash('sha256').update(b).digest('hex')
const events={210:['+w'],398:['-w'],511:['+d'],519:['+s'],542:['-d'],650:['-s'],
 8340:['+w'],8394:['+d'],8416:['-w','-d'],8476:['+x','-x'],8506:['+w'],8566:['-w','+s'],8600:['-s','+x','-x']}
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref){
  const modules=JSON.parse(await readFile(new URL('./display-72.json',import.meta.url)))
  for(const name of ['main','build']){
   const {body,sha256}=modules[name]
   assert.equal(hash(body),sha256)
   await p.route('**/src/'+name+'.js',route=>route.fulfill({contentType:'text/javascript',body}))
  }
 }
 p.on('pageerror',e=>errors.push(String(e)))
})
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.'+(ref?72:73)+'.0')
 const ticks=new Set(Object.keys(events).map(Number))
 for(let t=650;t<8340;t+=240)ticks.add(t)
 for(let t=8340;t<=8620;t+=2)ticks.add(t)
 const rows=[],frames=[],digests=[]
 let prior=0
 for(const t of Array.from(ticks).sort((a,b)=>a-b)){
  const {jpeg,...row}=await page.evaluate(([n,capture])=>{
   lab.advance(n)
   const sim=lab.state,{model,x,z,v,h,throttle,steer,gear}=sim.ego
   const jpeg=capture?lab.raw().split(',')[1]:null
   return {tick:sim.tick,seconds:sim.time,paused:lab.paused,model,x,z,v,h,throttle,steer,gear,contacts:sim.contacts,
     guard:sim.emergencyClamps,metres:sim.meters,event:sim.event,hit:sim.impacts.at(-1),hint:document.getElementById('status').textContent,jpeg}
  },[t-prior,t>=8340])
  prior=t
  assert.equal(row.tick,t);assert.equal(row.model,'q4');assert.ok(!row.paused)
  if(jpeg){
   const b=Buffer.from(jpeg,'base64')
   frames.push(b);digests.push(hash(b))
   if([8416,8506,8566,8620].includes(t)){
    await writeFile('evidence/recover73-'+label+'-'+t+'.jpg',b)
    console.log(t,row.x,row.z,row.v,row.contacts,row.gear,row.event,row.hint)
   }
  }
  rows.push(row)
  for(const key of events[t]||[]){
   if(key[0]==='+')await page.keyboard.down(key.slice(1))
   else await page.keyboard.up(key.slice(1))
  }
 }
 const at=t=>rows.find(a=>a.tick===t)
 const origin=at(8340),contact=at(8416),back=at(8506),release=at(8566),end=rows.at(-1)
 assert.equal(origin.contacts,0)
 assert.equal(contact.hit.part,'front right')
 assert.equal(back.gear,-1)
 assert.equal(release.throttle,1)
 assert.equal(end.gear,1)
 assert.equal(end.v,0)
 assert.equal(frames.length,141)
 assert.deepEqual(errors,[])
 await writeFile(dir+'/'+label+'.mjpg',Buffer.concat(frames))
 await writeFile('evidence/recover73-'+label+'.json',JSON.stringify({build,events,rows,digests,errors},null,2))
 if(ref)assert.equal(release.metres,contact.metres)
 else {
  assert.ok(release.metres-contact.metres>2&&end.contacts===1&&end.guard===0&&release.v< -4)
  assert.match(contact.hint,/front right tire.*Check behind.*X for reverse/)
  assert.match(release.hint,/Steering held/)
  assert.doesNotMatch(end.hint,/curb|Steering held/)
 }
}finally{await close()}
