import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compareSeries,compareRuns} from '../tools/compare-drives.mjs'

test('a change, a missing tick and a longer tail are accounted for separately',()=>{
 const row=(tick,value)=>({tick,controls:[value,0,0]})
 const a=[row(0,0),row(6,1),row(12,1),row(18,0)]
 const b=[row(0,0),row(12,.99),row(18,0),row(24,0)]
 assert.deepEqual(compareSeries(a,b,'controls'),{common:3,equal:2,first:6,onlyA:1,onlyB:1})
 assert.deepEqual(compareSeries(b,a,'controls'),{common:3,equal:2,first:6,onlyA:1,onlyB:1})
 assert.equal(compareSeries(a,a,'controls').first,null)
})
const run=()=>({config:{rig:'C1',route:[9,8]},engine:{tracker:'v2'},states:[{tick:0,state:'same',request:'received'}],
 cameras:[{tick:0,images:['a','b','c','d'],CAM_F0:'a',CAM_L0:'b',CAM_R0:'c',CAM_B0:'d'}],
 decisions:[{tick:0,trajectory:'path',winner:2,ddc:1,score:.7,raw:[0,1,0],controls:[0,1,0]}],
 stop:{reason:'Contact',end:{tick:3}}})
test('same sample count and same proposal do not imply equal controls or inputs',()=>{
 const a=run(),b=run()
 assert.equal(compareRuns(a,b).identicalSamples,true)
 b.cameras[0].CAM_F0=b.cameras[0].images[0]='x'
 b.decisions[0].controls[1]=0
 const {metrics,identicalSamples}=compareRuns(a,b)
 assert.equal(identicalSamples,false)
 for(const k of ['controls','images','CAM_F0'])assert.equal(metrics[k].first,0)
 for(const k of ['state','raw','CAM_L0','winner'])assert.equal(metrics[k].first,null)
})
test('distinct end states count and unlike configurations are rejected',()=>{
 const a=run(),b=run()
 b.stop.end.tick=4
 assert.equal(compareRuns(a,b).identicalSamples,false)
 b.config.route[0]=0
 assert.throws(()=>compareRuns(a,b),/Different drive settings/)
 a.engine.tracker='old'
 assert.throws(()=>compareRuns(a,run()),/Different drive settings/)
})

test('execution path can diverge even on samples with identical control',()=>{
 const a=run(),b=run()
 a.decisions[0].execution=['TensorRT','mixed-fp16-fp32',true,false]
 b.decisions[0].execution=['PyTorch','torch.float32',false,true]
 const {metrics,identicalSamples}=compareRuns(a,b)
 assert.equal(identicalSamples,false)
 assert.equal(metrics.execution.first,0)
 assert.equal(metrics.controls.first,null)
})
test('Q4 uses the same manoeuvre and its own body on each reference drive',async()=>{
 const {scenarios,basename,start}=await import('../tools/cases.mjs')
 for(const original of scenarios){
  const c={...original,egoModel:'q4',version:58}
  assert.equal(start(c,'refe').ego.model,'q4')
  assert.equal(start(original,'refe').ego.model,'a6')
  assert.ok(basename(c).includes('q4-'))
  assert.match(basename(original),/sportback-/)
 }
})
