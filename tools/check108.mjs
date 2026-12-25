import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
const read=n=>readFileSync('evidence/'+n)
const json=n=>JSON.parse(read(n+'.json'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
const dest='mill108-'+(installed?'installed':'stage')
const test=json(dest)
assert.equal(test.build,'TaniWorld 0.108.0')
assert.deepEqual(test.errors,[])
const archive=unzipSync(read(dest+'.zip'))
assert.equal(Object.keys(archive).length,89)
assert.deepEqual(JSON.parse(new TextDecoder().decode(archive['manifest.json'])),test)
assert.equal(test.rows.length,22)
assert.equal(test.repeated.length,11)
const sensors=['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
let different=0,repeat=0,posts=null
const dates=new Set(),paths=new Set()
for(let i=0;i<22;i+=2){
 const [before,after]=test.rows.slice(i,i+2)
 const again=test.repeated[i/2]
 assert.deepEqual([again.tick,again.hour],[after.tick,after.hour])
 assert.ok(again.identical.every(k=>sensors.includes(k)))
 repeat+=new Set(again.identical).size
 dates.add([after.tick,after.hour].join('/'))
 assert.equal(before.current,false)
 assert.equal(after.current,true)
 assert.equal(before.visible.posts,0)
 posts??=after.visible.posts
 assert.ok(posts>0&&posts===after.visible.posts)
 assert.equal(after.visible.meshes,5)
 assert.ok(after.visible.triangles<=14000)
 for(const k of ['tick','hour','t_us','navigation','position','ego'])assert.deepEqual(before[k],after[k])
 for(const row of [before,after]){
  assert.deepEqual(Object.keys(row.files).sort(),[...sensors].sort())
  for(const name of sensors){
   const {path,sha}=row.files[name]
   paths.add(path)
   const b=archive[path]
   assert.equal(hash(b),sha)
   assert.ok(b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217)
   if(row.tick>=2100&&name==='CAM_L0')assert.equal(hash(read(dest+'-'+path)),sha)
  }
  assert.equal(hash(readFileSync(row.path)),row.files.CAM_F0.sha)
 }
 const changed=sensors.filter(k=>before.files[k].sha!==after.files[k].sha)
 assert.ok(changed.length>0)
 different+=changed.length
}
assert.equal(dates.size,11)
assert.equal(paths.size,88)
console.log({dest,posts,different,repeat})
if(installed&&!process.argv.includes('--images')){
 for(const mode of ['paint','vision','mill']){
  const name='Orchard-'+mode[0].toUpperCase()+mode.slice(1)+'-108'
  const movie=json(name),review=json('review108-'+mode+'-installed')
  assert.equal(movie.hz,10)
  assert.equal(movie.frames,Math.max(...review.map(r=>r.count))+30)
  assert.equal(movie.chapters.length,1)
  assert.deepEqual(movie.chapters[0].files,review.map(r=>r.digest))
  assert.equal(movie.sha256,hash(read(name+'.mp4')))
  console.log(mode,movie.frames/movie.hz,'seconds')
 }
}
