import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.find(a=>a.startsWith('--tag='))?.split('=')[1]||'trial'
assert.match(id,/^[a-z0-9]+$/)
const {page,close}=await launch(1440,874,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 for(const [task,tick,view] of [[0,0,'front'],[0,0,'cabin'],[0,305,'drone'],[2,740,'drone'],[6,150,'front'],[9,105,'drone'],[4,90,'front'],[11,450,'front'],[13,460,'drone']]){
  const shot=await page.evaluate(([parkingTask,n,view])=>{
   lab.reset(21,{...lab.state.cfg,parkingTask});lab.setMode(1);lab.chooseView(view);lab.advance(n)
   return lab.raw().split(',')[1]
  },[task,tick,view])
  await writeFile('evidence/park92-'+id+'-'+task+'-'+view+'.jpg',Buffer.from(shot,'base64'))
  if(errors.length)throw Error(errors[0])
 }
 assert.deepEqual(errors,[])
}finally{await close()}
