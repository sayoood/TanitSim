import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {template,makeNode,compileFrame,createFlow,templates} from '../src/flow.js'
test('a clock drives the same trace in single and batched runs',()=>{
 function drive(chunk){
  const sim=createSim(3,{seed:231,egoModel:'q4'}),g=template(),run=createFlow(g,sim.tick)
  g.nodes[2].hz=1
  for(let i=0;i<240;i+=chunk)for(let k=0;k<chunk;k++){
   step(sim,pilot(sim));run.sample(sim,{})
  }
  assert.equal(run.count,40)
  assert.equal(run.export().trace.at(-1).tick,240)
  assert.equal(run.latest.get('n2').tick,240)
  assert.throws(()=>run.sample(sim,{}),/discontinuity/)
  return run.export()
 }
 assert.deepEqual(drive(1),drive(12))
})
test('input rates use the latest nonfuture sample and skip missing initial messages',()=>{
 const graph=template('Road')
 graph.nodes[2].hz=2
 const sim=createSim(0),r=createFlow(graph,0)
 for(let i=0;i<42;i++){step(sim,pilot(sim));r.sample(sim,{})}
 assert.equal(r.count,3)
 assert.deepEqual(r.latest.get('n3').sourceTicks,[42,30])
})
test('rejects duplicate IDs, cycles, mistyped edges and invalid clocks before a run',()=>{
 for(const t of templates)assert.deepEqual(compileFrame(compileFrame(template(t)).config).config,compileFrame(template(t)).config)
 for(const alter of [a=>a[0].hz=1,a=>a[4].inputs[0]='n4',a=>a[1].id='n2',a=>a[3].inputs.reverse(),a=>a[2].type='constructor',a=>a[3].inputs[0]=null,a=>a[2].hz=13]){
  const g=template('Speed');alter(g.nodes);assert.throws(()=>compileFrame(g))
 }
})
test('threshold can stop on the exact sample without reusing a stale camera request',()=>{
 const g=template('Recording'),stop=makeNode('stop','n7',20,200)
 stop.hz=60;stop.field='count';stop.value=1;stop.inputs=['n1'];g.nodes.push(stop)
 const s=createSim(0),r=createFlow(g,0)
 for(let i=1;i<=13;i++){
  step(s,pilot(s))
  assert.equal(!!r.sample(s,{},i===12?['front']:[]),i===12)
 }
 assert.equal(r.latest.get('n1').data.count,0)
 assert.deepEqual(r.export().trace.at(-1).data.cameras,['front'])
})
