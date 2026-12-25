// Use the browser keyboard and production input handler. No edits to
// actors, the vehicle state or the collision checks during the run.
import {launch} from './browser.mjs'
import {display68} from './avenue-reference.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const ref=process.argv.includes('--ref'),installed=process.argv.includes('--installed')
const film=process.argv.includes('--film')
const label=ref?'before':installed?'installed':'after',dir='comparison69'
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref)await display68(p)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-1100))})
})
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,ref?'TaniWorld 0.68.0':'TaniWorld 0.69.0')
 const results=[]
 let recovery
 async function run(name,events,end,shoot){
  await page.evaluate(()=>lab.reset(0))
  const rows=[],frames=[],keys=new Set()
  let previous=0
  for(let tick=0;tick<=end;tick++){
   const capture=shoot&&tick>=420&&tick<900&&tick%2===0
   if(!events[tick]&&!capture&&tick!==end&&tick%6!==0)continue
   const frame=await page.evaluate(([n,frame])=>{
    lab.advance(n)
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    return {tick:s.tick,model,x,z,v,h,throttle,steer,gear,contacts:s.contacts,metres:s.meters,
      event:s.event,hit:s.impacts.at(-1),jpeg:frame?lab.raw().split(',')[1]:null}
   },[tick-previous,capture])
   assert.equal(frame.model,'q4');assert.equal(frame.tick,tick)
   previous=tick
   if(frame.jpeg){
    const buf=Buffer.from(frame.jpeg,'base64')
    frames.push(createHash('sha256').update(buf).digest('hex'))
    await writeFile(dir+'/turn-'+label+'.mjpg',buf,{flag:frames.length===1?'w':'a'})
    if([560,590,634,720,864].includes(tick))await writeFile(dir+'/turn-'+label+'-'+tick+'.jpg',buf)
   }
   delete frame.jpeg
   rows.push(frame)
   for(const cmd of events[tick]||[]){
    const key=cmd.slice(1)
    if(cmd[0]==='+'){await page.keyboard.down(key);keys.add(key)}
    else {await page.keyboard.up(key);keys.delete(key)}
   }
  }
  for(const key of keys)await page.keyboard.up(key)
  const final=rows.at(-1)
  console.log(name,final,frames.length)
  if(ref){
   assert.equal(final.hit.event,'Road edge')
   assert.equal(final.v,0)
   assert.ok(rows.some(r=>r.throttle===1&&r.v===0&&r.event==='Road edge'))
  }else{
   assert.equal(final.contacts,0)
   assert.ok(final.x>68&&final.z< -52.5&&final.z> -60)
  }
  if(shoot)assert.equal(frames.length,240)
  results.push({name,events,rows,frames})
 }
 await run('W and D',{210:['+w'],398:['-w'],541:['+d'],595:['-d'],610:['+w'],675:['-w']},900,film)
 if(!ref){
  await page.keyboard.down('w')
  const gate=await page.evaluate(()=>{
   for(let i=0;i<240&&!lab.state.contact;i++)lab.advance(1)
   lab.render()
   return {x:lab.state.ego.x,event:lab.state.event,speed:lab.state.ego.v,text:document.getElementById('status').textContent}
  })
  await page.keyboard.up('w')
  assert.equal(gate.event,'End of side street')
  assert.match(gate.text,/X for reverse/)
  await page.keyboard.press('x');await page.keyboard.down('w')
  const back=await page.evaluate(()=>{
   lab.advance(84);lab.render()
   return {x:lab.state.ego.x,v:lab.state.ego.v,gear:lab.state.ego.gear,contacts:lab.state.contacts}
  })
  await page.keyboard.up('w')
  assert.ok(back.x<gate.x-2&&back.gear===-1&&back.v<0&&back.contacts===1)
  recovery={gate,back};console.log(recovery)
 }
 await run('Arrow keys',{210:['+ArrowUp'],484:['+ArrowRight'],540:['-ArrowRight'],615:['-ArrowUp']},675,false)
 assert.deepEqual(errors,[])
 await writeFile('evidence/keyboard69-'+label+'.json',JSON.stringify({build,errors,results,recovery},null,2))
}finally{await close()}
