import test from 'node:test'
import assert from 'node:assert/strict'
import {audit} from '../tools/crossing-audit.mjs'
for(const opts of [{mode:'keys',seed:42},{seed:132,dest:177.6},{seed:42,dest:194.4},{seed:983,dest:177.6}]){
 test('Central junction stays clear and resumes '+JSON.stringify(opts),()=>{
  const r=audit({...opts,hold:100,end:160})
  assert.deepEqual(r.events,[])
  assert.deepEqual(r.sideRed,[])
  assert.deepEqual(r.sideEntered,[])
  assert.equal(r.enteredRed+r.overlaps+r.contacts+r.clamps,0)
  assert.ok(r.exited>5&&r.completed>=(opts.dest===177.6?1:4)&&r.travelAfterRelease>250)
  if(opts.mode==='keys')assert.ok(Math.abs(r.sample.find(a=>a.tick===4500).ego-189.95077)<.01)
 })
}
