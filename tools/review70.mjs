// Recompute the review from recorded numeric outputs and browser traces without CUDA.
import {readFile, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const hash=b=>createHash('sha256').update(b).digest('hex')
const file=(name)=>readFile('evidence/'+name)
const load=async n=>JSON.parse(await file(n+'.json'))
const scores=[]
function pass(label,ok,value){assert.ok(ok,label);scores.push({label,pass:true,value})}
const close=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8)
function pct(ts,q=.5){
 const x=[...ts].sort((a,b)=>a-b),k=q*(x.length-1)
 return x[Math.floor(k)]+(k%1)*(x[Math.ceil(k)]-x[Math.floor(k)])
}
function action([,t,b]){return t>0?'power':b>0?'brake':'coast'}
function compare(ref,out,metrics=out.vs_fp32){
 assert.equal(out.path.length,20)
 assert.equal(out.controls.length,3)
 for(const x of [...out.path.flat(),...out.controls,out.value])assert.ok(Number.isFinite(x))
 const delta=out.path.map(([x,y],i)=>Math.hypot(x-ref.path[i][0],y-ref.path[i][1]))
 close(Math.max(...delta),metrics.max_xy_m)
 close(Math.max(...out.controls.map((v,i)=>Math.abs(v-ref.controls[i]))),metrics.max_control)
 close(Math.abs(out.value-ref.value),metrics.score_delta)
 assert.equal(metrics.index_same,ref.index===out.index)
 assert.equal(metrics.action_same,action(ref.controls)===action(out.controls))
 assert.equal(metrics.controls_same,out.controls.every((v,i)=>v===ref.controls[i]))
 assert.equal(metrics.raw_same,ref.sha256===out.sha256)
}
const [prior,stage,live]=await Promise.all(['before','after','installed'].map(n=>load('hold70-'+n)))
for(const [i,s] of [prior,stage,live].entries()){
 assert.deepEqual(s.errors,[])
 assert.equal(s.build,'TaniWorld 0.'+(i===0?69:70)+'.0')
 const id=['before','after','installed'][i]
 for(const [name,sha] of [['pause',s.first],['retained',s.second],['front',s.front]])
  assert.equal(hash(await file('hold70-'+id+'-'+name+'.jpg')),sha)
 assert.equal(s.measurements.length,16)
 assert.ok(s.next.tick>s.prev.tick&&s.next.frames>s.prev.frames&&!s.next.paused)
 if(i)assert.ok(s.first===s.second&&s.front!==s.first)
}
const first=prior.measurements[0]
pass('Archived redraws',first.n===60&&first.draws>0,first)
for(const [label,s] of [['Stage',stage],['Installed',live]]){
 assert.deepEqual(s.measurements.map(x=>[x.name,x.n]),prior.measurements.map(x=>[x.name,x.n]))
 pass(label+' idle redraws',s.measurements.every(x=>x.frames===0&&x.draws===0&&x.label==='PAUSED'),s.measurements.length)
 pass(label+' decoded replay',s.measurements.find(x=>x.name==='Decoded JPEG').raw&&
  s.measurements.find(x=>x.name==='Replay previous').index===s.count-3,s.count)
}
for(const location of ['stage','installed']){
 const run=await load('roll70-'+location)
 assert.equal(run.build,'TaniWorld 0.70.0')
 assert.deepEqual(run.errors,[])
 assert.deepEqual(run.results.map(r=>[r.gas,r.right]),[['w','d'],['ArrowUp','ArrowRight']])
 for(const {gas,right,mid,still,end,events,rows} of run.results){
  const down=events.filter(e=>e.event==='keydown').map(e=>e.key)
  assert.deepEqual(down,[gas,right,'p','p',gas,'p'])
  assert.ok(mid.paused&&still.paused&&still.ms-mid.ms>990)
  assert.deepEqual({...mid,ms:0},{...still,ms:0})
  assert.ok(mid.model==='q4'&&mid.x<7&&mid.h>.7&&mid.h<1.23)
  assert.ok(rows.some(t=>t.x>7.6&&t.x<11&&t.v>0&&!t.paused&&t.contacts===0))
  pass(location+' resumed '+gas+' and '+right,end.tick>mid.tick&&end.contacts===0&&end.v>10&&end.x>=26&&
   end.z> -60&&end.z< -52,{startX:mid.x,endX:end.x,z:end.z,heldMs:still.ms-mid.ms})
 }
}
const video=await load('resume70')
assert.equal(video.source,hash(await file('roll70-installed.json')))
assert.equal(video.sha256,hash(await file('TaniWorld-resume70.mp4')))
pass('Keyboard video and capture',video.frames.every(f=>f.matched>60)&&+video.info.nb_read_frames>150,video.frames)
const a=await load('pair70')
assert.ok(!a.network&&a.tracker==='arc-ddc-v2')
for(const [n,key] of Object.entries(a.reference))assert.equal(hash(await file(n)),key)
const old=(await load('guard56')).rows
const archive=[...old.map(x=>[x.scenario,x.tick,x.native,x.source])]
for(const [n,src] of [[67,'day'],[68,'night']]){
 const s=await load('surface-inference'+n)
 archive.push(...s.rows.map(x=>[src,x.tick,x.native.revised,s.fixture]))
}
pass('90 observations linked to native results',archive.length===90&&a.rows.length===90,a.reference)
const tags=['lossless','score16','score8']
for(const [i,r] of a.rows.entries()){
 assert.deepEqual([r.scenario,r.tick,r.reference,r.source],archive[i])
 assert.equal(r.check,i%6===0)
 for(const k of [...tags,'deployed'])compare(r.reference,r[k])
 for(const k of tags.slice(1))compare(r.lossless,r[k],r[k+'_vs_lossless'])
}
pass('Sampled CUDA graph comparisons',a.checks===15,a.checks)

const samples=Object.fromEntries([...tags,'deployed'].map(k=>{
 const vs=a.rows.map(r=>r[k].vs_fp32)
 const ms=a.rows.map(r=>k==='deployed'?r[k].ms:r.ms.front_left+r.ms.right_rear+r[k].stage_ms+r[k].decode_ms)
 const ref=a.summary[k],times=k==='deployed'?ref.ms:ref.serial
 close(pct(ms),times.median);close(pct(ms,.95),times.p95)
 const overview={median_ms:pct(ms),p95_ms:pct(ms,.95),within:ms.filter(t=>t<100).length,
  choice:vs.filter(v=>v.index_same).length,pedal:vs.filter(v=>v.action_same).length,raw:vs.filter(v=>v.raw_same).length,
  controls:vs.filter(v=>v.controls_same).length,worst_m:Math.max(...vs.map(v=>v.max_xy_m)),maxControl:Math.max(...vs.map(v=>v.max_control))}
 if(k!=='deployed'){
  const bytes=({lossless:4198400,score16:2232320,score8:1310720})[k]
  assert.ok(a.rows.every(r=>r[k].bytes===bytes))
  const lower=a.rows.map(r=>r.ms.front_left+r[k].decode_ms)
  close(pct(lower),ref.pc_only_floor.median)
  close(pct(lower,.95),ref.pc_only_floor.p95)
  // Hypothetical available time for a remote worker. Only ideal transmission time is subtracted.
  const budget=a.rows.map(r=>100-r[k].decode_ms-8*(r.jpeg_up+bytes)/2.5e6)
  Object.assign(overview,{bytes,pcFloor:pct(lower),pcP95:pct(lower,.95),budgetP05:pct(budget,.05),budgetMedian:pct(budget),
    samePaths:a.rows.filter(r=>r[k].path.every((xy,i)=>xy.every((x,j)=>x===r.lossless.path[i][j]))).length,
    sameControl:a.rows.filter(r=>r[k].controls.every((x,i)=>x===r.lossless.controls[i])).length,
    maxScore:Math.max(...a.rows.map(r=>Math.abs(r[k].value-r.lossless.value)))})
 }
 pass(k+' predictions and timing',ms.every(x=>Number.isFinite(x)&&x>0),overview)
 return [k,overview]
}))
const variants=await load('patches70-screen'),base=await load('pc24a-metrics')
const screen={}
for(const [id,v] of Object.entries(variants)){
 assert.equal(v.rows.length,24)
 const slots=new Set()
 for(const r of v.rows){
  const pair=base.rows.find(t=>t.source===r.source&&t.tick===r.tick&&t.command===r.command)
  assert.ok(pair)
  compare(pair.fp32,r[id])
  slots.add(r.frame+'-'+r.command)
 }
 assert.equal(slots.size,24)
 const matched=v.rows.filter(r=>r[id].vs_fp32.index_same).length
 const worst=Math.max(...v.rows.map(r=>r[id].vs_fp32.max_xy_m))
 close(worst,v.summary.max_xy_m.maximum)
 assert.equal(matched,v.summary.index_same)
 screen[id]={matched,worst}
}
pass('Patch screen comparisons',Object.keys(screen).length===12,screen)
const review={scores,samples,screen,verified:scores.length,under100:samples.deployed.within,exact:samples.deployed.raw,
    twoDeviceTiming:false,estimatedLinkGbps:2.5,model:a.model,device:a.device}
console.log('Verified',review.verified,JSON.stringify(samples))
if(!process.argv.includes('--verify'))await writeFile('evidence/review70.json',JSON.stringify(review,null,2))
else assert.deepEqual(await load('review70'),review)
