import test from 'node:test'
import assert from 'node:assert/strict'
import {cornerEdge,cornerHeight,cornerMesh,infill} from '../src/corner.js'
import {footHeight,createSim,step,norm} from '../src/sim.js'

test('each corner has a raised footway and a lowered approach to both crossings',()=>{
 assert.ok(infill.left<7.5)
 for(let z=7.5;z<=10.44;z+=.01)assert.ok(cornerEdge(z)<infill.right)
 assert.ok(Math.abs(cornerEdge(7.5)-11.07)<.001)
 assert.ok(Math.abs(cornerEdge(9)-9.71)<.001)
 assert.equal(cornerHeight(9.71,9),.029)
 assert.equal(cornerHeight(11.74,7.50),.029)
 assert.equal(cornerHeight(11.74,9.98),.151)
 for(const dir of [-1,1])for(const side of [-1,1]){
  const m=cornerMesh(dir,side)
  assert.ok(m.pos.every(Number.isFinite)&&m.ix.every(i=>i>=0&&i<m.pos.length/3))
  assert.equal(3*m.uv.length,2*m.pos.length)
  for(let i=0;i<29*29;i++){
   const h=m.pos[i*3+1],x=Math.abs(m.pos[i*3]),z=Math.abs(m.pos[i*3+2])
   assert.ok(h>=.029&&h<=.152)
   if(x<14.2&&z<=10.5){
    const p={s:norm(186+side*z),d:dir*x}
    // Avoid the exact mathematical boundary where a wrapped station
    // can round to either side of the road.
    if(z>7.5&&x>cornerEdge(z)+.001)assert.ok(Math.abs(footHeight(p)-h)<1e-8)
   }
  }
 }
})
test('smooth low-speed resistance consumes energy and never adds traction',()=>{
 const cfg={density:0,walkers:0,promenade:0,transit:0,overhead:0,sideTraffic:0,circleCars:0}
 for(const reverse of [false,true])for(const mode of ['reference','smooth']){
  const s=createSim(0,{...cfg,rolling:mode})
  const pedal=(throttle=0,brake=0)=>step(s,{throttle,brake,reverse,steer:0})
  for(let n=0;n<100;n++)pedal()
  assert.equal(Math.abs(s.ego.v),0)
  for(let n=0;n<120;n++)pedal(.016)
  if(mode==='reference')assert.equal(Math.abs(s.ego.v),0)
  else assert.ok(s.ego.v*(reverse?-1:1)>.067)
  let last=Math.abs(s.ego.v)
  for(let n=0;n<90;n++){pedal();assert.ok(Math.abs(s.ego.v)<=last);last=Math.abs(s.ego.v)}
  pedal(0,1);assert.equal(Math.abs(s.ego.v),0)
 }
})
