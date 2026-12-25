import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const prior=process.argv.includes('--before'),label=prior?'before':process.argv.includes('--installed')?'installed':'stage'
const errors=[],rows=[],stream=[],name='pin79-'+label
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>p.on('pageerror',err=>errors.push(String(err))))
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,prior?'TaniWorld 0.78.0':'TaniWorld 0.79.0')
 const keys={210:['+w'],398:['-w'],511:['+d'],519:['+s'],542:['-d'],650:['-s'],8340:['+w'],8394:['+d'],8414:['-d'],8416:['-w'],8476:['+x','-x'],8490:['+z'],8532:['-z'],8550:['+w'],8610:['-w','+s'],8644:['-s','+x','-x']}
 const times=[210,398,511,519,542,650,...Array.from({length:166},(_,i)=>8340+i*2)]
 let last=0
 for(const t of times){
  const {row,jpeg}=await page.evaluate(([n,sample])=>{
   lab.advance(n)
   const jpeg=sample?lab.raw().split(',')[1]:null
   const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
   return {row:{tick:s.tick,model,x,z,h,v,gear,throttle,steer,contacts:s.contacts,metres:s.meters,
      hit:s.impacts.at(-1),guard:s.emergencyClamps,status:document.querySelector('#status').textContent},jpeg}
  },[t-last,t>=8340])
  assert.equal(row.tick,t);last=t
  if(jpeg){
   const b=Buffer.from(jpeg,'base64')
   stream.push(b);row.digest=digest(b)
   if([8478,8512,8610].includes(t))await writeFile('evidence/'+name+'-'+t+'.jpg',b)
   if(t===8478||t===8512)await page.screenshot({path:'evidence/'+name+'-hud'+t+'.jpg',quality:94})
  }
  rows.push(row)
  for(const key of keys[t]||[])if(key[0]==='+')await page.keyboard.down(key.slice(1));else await page.keyboard.up(key.slice(1))
 }
 const at=t=>rows.find(f=>f.tick===t)
 const rest=at(8340),contact=at(8478),set=at(8512),out=at(8610),end=rows.at(-1)
 const moved=out.metres-contact.metres
 console.log({build,moved,contact:contact.hit,hint:contact.status,set:set.status,steer:set.steer,end:end.contacts,guard:end.guard})
 assert.deepEqual(errors,[])
 assert.equal(rest.v,0);assert.equal(rest.contacts,0);assert.equal(rest.model,'q4')
 assert.equal(contact.hit.part,'rear right')
 assert.equal(contact.gear,-1);assert.equal(contact.v,0)
 assert.equal(set.metres,contact.metres)
 if(prior)assert.ok(moved<.1)
 else{
  const prev=JSON.parse(await readFile('evidence/pin79-before.json'))
  assert.deepEqual(keys,prev.keys)
  for(const [i,row] of rows.entries()){
   if(row.tick<=8490)for(const k of ['x','z','v','gear','h','steer','metres','contacts'])assert.equal(row[k]||0,prev.rows[i][k]||0)
  }
  assert.match(contact.status,/Hold Z/)
  assert.match(set.status,/W to back up/)
  assert.ok(moved>2&&out.v<0)
  assert.equal(end.contacts,1);assert.equal(end.gear,1);assert.equal(end.guard,0);assert.equal(end.v,0)
 }
 await writeFile(name+'.mjpg',Buffer.concat(stream))
 await writeFile('evidence/'+name+'.json',JSON.stringify({keys,build,rows,errors,moved}))
}finally{await close()}
