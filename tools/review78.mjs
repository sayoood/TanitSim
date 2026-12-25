// Independent review of the fixed-pose captures, keyboard results and two actual drives.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
const read=async n=>JSON.parse(await readFile('evidence/'+n+'.json'))
const cameras=['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
const [before,stage,after]=await Promise.all(['original','stage','installed'].map(n=>read('courts78-'+n)))
const oldLog=await readFile('evidence/stone77-corridor-trace.jsonl')
const trace=oldLog.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
const drive=await read('stone77-corridor-review')
assert.equal(digest(oldLog),drive.traceSHA256)
assert.equal(trace.length,301)
assert.equal(before.settings.build,'TaniWorld 0.76.0')
assert.equal(after.settings.build,'TaniWorld 0.78.0')
assert.deepEqual(after.settings,stage.settings)
const different={},N=trace.length
for(const [what,a,b] of [['recorded',before,trace],['legacy',after,before.snapshots],['installation',after,stage.snapshots],['changed',after,before.snapshots]]){
 assert.equal(a.quick,false);assert.equal(a.snapshots.length,N)
 assert.equal(a.legacy.length,9);assert.deepEqual(a.errors,[])
 const miss=[]
 for(const f of what==='legacy'?a.legacy:a.snapshots){
  const i=f.i
  if(what!=='legacy'){
   assert.equal(i,a.snapshots.indexOf(f))
   assert.equal(f.tick,6*i)
   assert.equal(trace[i].t_us,100000*i)
   for(const k of ['x','z','h'])assert.equal(f[k],before.snapshots[i][k])
  }
  for(const [j,key] of cameras.entries()){
   assert.match(f.hash[key],/^[0-9a-f]{64}$/)
   if(f.hash[key]!==(what==='recorded'?b[i].jpeg[j]:b[i].hash[key]))miss.push(i+'-'+key)
  }
 }
 different[what]=what==='changed'?miss.length:miss
}
assert.equal(different.legacy.length,0)
assert.ok(different.changed>=3*N)
const stats=a=>Object.fromEntries(['ms','calls','triangles','geometry','textures'].map(k=>{
 const arr=a.snapshots.map(f=>f[k]).sort((a,b)=>a-b)
 assert.ok(arr.every(f=>Number.isFinite(f)&&f>0))
 return [k,{p50:arr[150],p95:arr[285],max:arr[300]}]
}))
const baseline=stats(before),current=stats(after)
const keyboard=await read('key78-installed')
assert.equal(keyboard.build,after.settings.build)
assert.deepEqual(keyboard.errors,[])
const turns={}
for(const [name,q] of Object.entries(keyboard.checks)){
 const src=await read(name+'-installed')
 assert.equal(q.rows.length,src.rows.length)
 for(const [i,row] of q.rows.entries())for(const k in row)assert.equal(row[k],src.rows[i][k])
 assert.equal(q.stop.tick,8340);assert.equal(q.stop.v,0);assert.equal(q.end.guard,0)
 turns[name]={samples:q.samples,delta:q.delta,contacts:q.end.contacts}
}
assert.ok(turns.standing72.delta>30&&turns.standing72.contacts===0)
assert.ok(turns.recover73.delta>2&&turns.recover73.contacts===1)
let drives={}
for(const mode of ['direct','corridor']){
 const [a,b]=await Promise.all([77,78].map(n=>read('stone'+n+'-'+mode+'-review')))
 assert.equal(b.seed,a.seed);assert.equal(b.experiment,mode)
 assert.deepEqual(a.engine,b.engine);assert.equal(a.build,before.settings.build);assert.equal(b.build,after.settings.build)
 for(const r of [a.result,b.result]){
  assert.equal(r.images,r.decisions*4)
  if(r.status==='impact'){
   assert.equal(r.tick,r.decisions*6);assert.equal(r.terminal.impact.tick,r.tick)
   assert.equal(Object.keys(r.terminal.jpeg).length,4)
  }else assert.equal(r.decisions,N)
  if(mode==='direct'){assert.equal(r.assists,0);assert.equal(r.changed,0)}
 }
 drives[mode]={seed:b.seed,engine:b.engine,previous:a.result,current:b.result}
}
const report={rig:cameras,poses:N,metres:drive.result.meters,settings:after.settings,baseline,stage:stats(stage),current,different,turns,drives}
await writeFile('evidence/review78.json',JSON.stringify(report,null,2))
console.log(JSON.stringify({baseline,current,turns,differences:{...different,installation:different.installation.length}},null,1))
