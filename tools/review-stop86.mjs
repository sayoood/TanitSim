// Recheck evidence from the live server without running Chrome or importing physics.
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const raw=f=>readFile(new URL('../evidence/'+f,import.meta.url))
const get=async f=>JSON.parse(await raw(f+'.json'))
const prior=await get('arrows86'),post=await get('stop86'),clip=await get('exit86')
const clean=({status,...pose})=>pose
assert.equal(prior.build,'TaniWorld 0.86.0')
assert.equal(post.build,'TaniWorld 0.86.1')
assert.equal(clip.build,post.build)
assert.deepEqual(post.errors,[]);assert.deepEqual(clip.errors,[])
assert.equal(post.results.length,3)
let checked=0
for(const [i,result] of post.results.entries()){
 const old=prior.results[i]
 assert.equal(result.name,old.name)
 assert.deepEqual(result.actions,old.actions)
 assert.deepEqual(result.rows.map(clean),old.rows.map(clean))
 checked+=result.rows.length
 const f=t=>result.rows.find(r=>r.tick===t)
 assert.match(f(8340).status,/Stopped in Drive.*↑ to move when clear/)
 assert.equal(f(8340).v,0);assert.equal(f(8340).throttle,0)
 if(!i){assert.equal(f(8580).contacts,0);assert.ok(result.delta>33)}
 else{
  assert.equal(f(8478).contacts,1)
  assert.match(f(8478).status,/Side street curb/)
  assert.match(f(8478).status,i===1?/↑ to back up/:/Hold Z/)
  assert.equal(result.rows.at(-1).contacts,1)
  assert.ok(result.delta>2)
 }
}
assert.equal(checked,527)
assert.match(post.prompts.braking.status,/Brake held/)
assert.match(post.prompts.steering.status,/Steering at rest/)
const {frames}=clip
assert.equal(frames.length,116)
assert.equal(Number(clip.info.nb_read_frames),frames.length)
assert.equal(clip.mp4,createHash('sha256').update(await raw('TaniWorld-exit86.mp4')).digest('hex'))
for(const [i,f] of frames.entries()){
 assert.equal(f.tick,8220+4*i)
 assert.equal(f.contacts,0);assert.equal(f.guard,0)
 if(i<=30){
  assert.match(f.status,/Stopped in Drive/)
  assert.equal(f.throttle,0);assert.equal(f.v,0);assert.equal(f.metres,frames[0].metres)
 }else assert.doesNotMatch(f.status,/Stopped in Drive/)
 assert.ok(f.v>=0&&f.v*3.6<50)
}
const last=frames.at(-1)
assert.ok(last.x>37&&Math.abs(last.h-Math.PI/2)<.05)
assert.equal(last.v,0)
console.log({checked,heading:last.h*180/Math.PI,speed:Math.max(...frames.map(f=>3.6*f.v)),travel:last.metres-frames[0].metres,frames:frames.length})