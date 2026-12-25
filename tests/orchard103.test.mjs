import test from 'node:test'
import assert from 'node:assert/strict'
import {orchardPlot} from '../src/orchard-homes.js'
import {zc} from '../src/round.js'
import {Recording,validateManifest,camera} from '../src/data.js'
import {createSim} from '../src/sim.js'

test('all four Orchard doorways face the arm and their approaches pass through the centre of the stone gates',()=>{
 const styles=new Set()
 for(const f of [-1,1])for(const x of [49,-52])for(const site of [0,1,2,3])
 for(const scale of [1.14,1.46])for(const offset of [-.093,.093]){
  const h={x,z:zc+f*22.62,f,path:Math.sign(x)*49,site,scale,angle:(f>0?0:Math.PI)+offset}
  const {style,door,step,aprons:[entry,path],a,width,depth}=orchardPlot(h)
  styles.add(style)
  assert.ok(f*(step.z-door.z)<-.57)
  assert.ok(f*(door.z-zc)>17)
  assert.ok(Math.cos(a)*f<-.99)
  assert.ok(width<14&&depth<9)
  assert.equal(entry.x,h.path)
  assert.ok(entry.width<4.06-.653)
  assert.ok(Math.abs(entry.z-zc-f*9.34)<entry.length/2)
  const half=(path.length-.11)/2
  assert.ok(Math.abs(path.x+Math.sin(path.angle)*half-step.x)<1e-8)
  assert.ok(Math.abs(path.z+Math.cos(path.angle)*half-step.z)<1e-8)
  assert.equal(orchardPlot({...h,path:178}).aprons.length,0)
 }
 assert.equal(styles.size,4)
})
test('Orchard frontage is revisioned in recordings and an older take can omit it',()=>{
 const s=createSim(2),r=new Recording(s,[camera()],0,[])
 r.push(s,{},null,{})
 const m=JSON.parse(JSON.stringify(r.meta))
 const files={'manifest.json':new Uint8Array(4)}
 assert.equal(m.frames[0].orchardFronts,true)
 validateManifest(m,files)
 delete m.frames[0].orchardFronts
 validateManifest(m,files)
 m.frames[0].orchardFronts=1
 assert.throws(()=>validateManifest(m,files),/Orchard Circle/)
})
