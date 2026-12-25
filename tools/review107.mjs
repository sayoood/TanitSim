import {unzipSync} from '../vendor/fflate.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
const file='orchard107-'+(installed?'installed':'stage')
const load=name=>readFileSync('evidence/'+name)
const input=load(file+'.zip'),zip=unzipSync(input)
assert.deepEqual(Buffer.from(zip['manifest.json']),load(file+'.json'))
const archive=JSON.parse(load(file+'.json')),expected=['CAM_B0','CAM_F0','CAM_L0','CAM_R0']
assert.equal(archive.build,'TaniWorld 0.107.0')
assert.deepEqual(archive.errors,[])
assert.equal(archive.rows.length,26)
assert.equal(archive.repeated.length,13)
const conditions=new Set(),paths=new Set(),drift=[]
let changed=0,repeat=0
for(let i=0;i<26;i+=2){
 const a=archive.rows[i],b=archive.rows[i+1],c=archive.repeated[i/2]
 const key=[a.tick,a.hour].join('/')
 conditions.add(key)
 assert.equal(a.current,false);assert.equal(b.current,true)
 assert.equal(a.visible.new,0);assert.equal(b.visible.old,0)
 assert.equal(b.visible.beds,396);assert.equal(b.visible.blocks,1157)
 assert.deepEqual([a.tick,a.hour],[c.tick,c.hour])
 for(const k of ['position','ego','navigation','t_us','tick','hour'])assert.deepEqual(a[k],b[k])
 for(const row of [a,b]){
  assert.deepEqual(Object.keys(row.files).sort(),expected)
  const base=file+'-'+row.tick+'-'+(row.hour===12?'snow':row.hour>18?'night':'day')+'-'+(row.current?'new':'old')
  for(const cam of expected){
   const f=row.files[cam]
   const name=base.slice(file.length+1)+'-'+cam+'.jpg'
   assert.equal(name,f.path)
   assert.equal(hash(zip[f.path]),f.sha)
   paths.add(f.path)
   if(cam==='CAM_F0')assert.equal(hash(load(base+'.jpg')),f.sha)
   else if(row.tick===1110&&cam!=='CAM_B0'||row.tick===1170&&cam==='CAM_L0')assert.equal(hash(load(base+'-'+cam+'.jpg')),f.sha)
  }
 }
 for(const cam of expected){
  if(a.files[cam].sha!==b.files[cam].sha)changed++
  if(c.identical.includes(cam))repeat++
  else drift.push([key,cam])
 }
}
assert.equal(conditions.size,13)
assert.equal(paths.size,104)
assert.equal(Object.keys(zip).length,105)
const summary={source:file,sha256:hash(input),conditions:conditions.size,uniqueFiles:paths.size,changed,repeat,drift}
if(installed){
 const stage=JSON.parse(load('orchard107-stage.json'))
 const cross=[]
 for(const [i,row] of archive.rows.entries()){
  const other=stage.rows[i]
  for(const k of ['tick','hour','current','position','ego','navigation','t_us'])assert.deepEqual(row[k],other[k])
  for(const cam of expected)if(other.files[cam].sha!==row.files[cam].sha)cross.push(row.files[cam].path)
 }
 summary.stageDifferences=cross
}
console.log(summary)
writeFileSync('evidence/'+file+'-report.json',JSON.stringify(summary,null,2)+'\n')
