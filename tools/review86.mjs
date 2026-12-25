// Independent archive checks. No simulator or network.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import {decodePair} from '../src/raster.js'
import assert from 'node:assert/strict'
const digest=b=>createHash('sha256').update(b).digest('hex')
const raw=f=>readFile(new URL('../evidence/'+f,import.meta.url))
const get=async f=>JSON.parse(await raw(f+'.json'))
const version='TaniWorld 0.86.0'
function median(a){
 const z=a.slice().sort((x,y)=>x-y),k=Math.floor(z.length/2)
 return z.length%2?z[k]:(z[k-1]+z[k])/2
}
const summary={}
const b=await raw('rear86-full.zip'),files=unzipSync(b)
const measured=await get('rear86-measures-full'),full=await get('rear86-full')
assert.equal(full.build,version)
assert.equal(measured.sha256,digest(b))
assert.deepEqual(full.errors,[])
assert.equal(measured.rows.length,30)
const ratios={}
for(const [i,t] of full.rows.entries()){
 const m=measured.rows[i],p=t.id+'-'+t.d+'-'
 assert.equal(t.id,Math.floor(i/5))
 assert.equal(t.d,[6,12,24,40,60][i%5])
 assert.equal(m.id,t.id);assert.equal(m.d,t.d)
 const {stats}=decodePair(files[p+'z.png'],files[p+'ids.png'],960,512)
 assert.equal(stats.get(t.id+1).count,t.pixels)
 const same=mode=>digest(files[p+mode+'-new.jpg'])===digest(files[p+mode+'-old.jpg'])
 assert.ok(!same('brake')&&!same('run'))
 assert.ok(m.new.stop_gain>m.old.stop_gain&&m.old.stop_gain>0)
 if(t.d===6||t.d===24){
  assert.ok(same('day')&&same('front'))
  assert.ok(m.new.amber_change>0&&m.new.day_change>0)
 }
 for(const k of ['red_excess','stop_gain','stop_pixels'])(ratios[k]??=[]).push(m.new[k]/m.old[k])
}
assert.equal(full.rows.length,30)
summary.targets=Object.fromEntries(Object.entries(ratios).map(([k,a])=>[k,{
 improved:a.filter(x=>x>1).length,min:Math.min(...a),median:median(a),
 byRange:[6,12,24,40,60].map(d=>median(a.filter((_,i)=>full.rows[i].d===d)))
}]))
const installed=await get('rear86-installed'),copy=unzipSync(await raw('rear86-installed.zip'))
assert.equal(installed.build,version);assert.deepEqual(installed.errors,[])
assert.equal(installed.rows.length,12)
let n=0
for(const [name,b] of Object.entries(copy)){
 assert.equal(digest(b),digest(files[name]),name)
 n++
}
summary.installedFiles=n
const drive=await get('rear86-drive'),inference=await get('rear86-inference')
const data=unzipSync(await raw('rear86-drive.zip'))
const clip=await get('rear86-video')
const {samples,rig}=drive
assert.equal(drive.build,version);assert.equal(samples.length,201);assert.deepEqual(drive.errors,[])
assert.deepEqual(rig.map(c=>c.name),['CAM_F0','CAM_L0','CAM_R0','CAM_B0'])
const streams=[[],[]]
for(const [i,s] of samples.entries()){
 assert.equal(s.i,i);assert.equal(s.tick,480+6*i);assert.equal(s.t_us,8000000+100000*i)
 assert.equal(s.contacts,0);assert.equal(s.guard,0)
 assert.equal(s.lead.id,0);assert.equal(s.lead.stop,s.lead.brake||s.lead.hold>0)
 assert.equal(s.on.maps.length,i%10?0:4)
 assert.deepEqual(s.off.maps,s.on.maps)
 for(const [j,k] of ['off','on'].entries()){
  for(const [idx,c] of rig.entries()){
   if(idx>0&&i%10)continue
   const frame=data[i+'-'+k+'-'+c.name+'.jpg']
   assert.equal(digest(frame),s[k].sha[idx])
   if(!idx)streams[j].push(frame)
  }
 }
}
assert.deepEqual(streams.map(arr=>digest(Buffer.concat(arr))),clip.input)
assert.equal(clip.sha256,digest(await raw('TaniWorld-rear86.mp4')))
assert.equal(Number(clip.info.nb_read_frames),samples.length)
for(const j of [47,135,165])assert.equal(digest(await raw('rear86-'+j+'.jpg')),samples[j].on.sha[0])
const edges=samples.filter((s,i)=>i===0||s.lead.stop!==samples[i-1].lead.stop).map(s=>[s.i,s.lead.stop])
assert.ok(edges.length>=3&&samples[135].lead.stop&&!samples[165].lead.stop)
summary.drive={edges,held:samples.filter(s=>s.lead.hold&&!s.lead.brake).length,
 metres:samples.at(-1).metres-samples[0].metres,
 range:Math.min(...samples.map(s=>s.lead.range)),fourCameraMs:['off','on'].map(k=>median(samples.slice(5).map(s=>s[k].ms)))}

for(const file of ['rear86-drive.json','rear86-drive.zip'])assert.equal(digest(await raw(file)),inference.sources[file])
const rows=inference.rows
assert.equal(rows.length,21)
function compare(pair){
 const action=x=>x.controls[1]>0?1:x.controls[2]>0?-1:0
 const diffs=pair.map(([a,b])=>{
  const delta=a.controls.map((x,j)=>Math.abs(x-b.controls[j]))
  assert.ok(delta.every(Number.isFinite))
  return {max:Math.max(...delta),raw:a.sha256===b.sha256,index:a.index===b.index,action:action(a)===action(b)}
 })
 return {raw:diffs.filter(x=>x.raw).length,changed:diffs.filter(x=>!x.index).length,actions:diffs.filter(x=>!x.action).length,
  median:median(diffs.map(x=>x.max)),max:Math.max(...diffs.map(x=>x.max))}
}
for(const [i,t] of rows.entries()){
 const s=samples[i*10]
 assert.equal(t.i,i*10);assert.equal(t.tick,s.tick)
 assert.deepEqual(t.changed,rig.filter((c,k)=>s.on.sha[k]!==s.off.sha[k]).map(c=>c.name))
}
summary.shadow={}
for(const k of ['native','graph']){
 const times=rows.map(t=>t[k].on.ms)
 summary.shadow[k]={ms:median(times),under100:times.filter(x=>x<100).length,effect:compare(rows.map(t=>[t[k].off,t[k].on]))}
}
for(const k of ['off','on'])summary.shadow[k]=compare(rows.map(t=>[t.native[k],t.graph[k]]))
const turn=await get('arrows86')
assert.equal(turn.build,version)
assert.deepEqual(turn.errors,[])
assert.deepEqual(turn.results.map(r=>r.name),['standing72','recover73','pin'])
summary.keyboard=turn.results.map(({name,rows,delta},i)=>{
 const initial=rows.find(f=>f.tick===8340),last=rows.at(-1)
 assert.equal(initial.v,0);assert.equal(initial.contacts,0)
 assert.equal(last.contacts,+!!i);assert.ok(rows.every(x=>x.guard===0))
 if(i===0){assert.ok(delta>30);assert.ok(Math.abs(last.h-Math.PI/2)<.05)}
 else assert.ok(delta>2)
 return {name,delta,contacts:last.contacts}
})
if(process.argv.includes('--write'))await writeFile(new URL('../evidence/summary86.json',import.meta.url),JSON.stringify(summary,null,2))
else assert.deepEqual(summary,await get('summary86'))
console.log(JSON.stringify(summary))
