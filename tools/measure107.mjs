import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const filename=process.argv[2]||'light107-stage'
assert.match(filename,/^[a-z0-9-]+$/)
const source=readFileSync('evidence/'+filename+'.json')
const d=JSON.parse(source)
assert.deepEqual(d.errors,[])
const sessions=d.sessions.length
assert.ok(sessions>=2)
const fields=['code','field','shadow','hdr','raw','jpeg']
const groups=new Map()
const input=[14.2,21.5],cameras=['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
const ticks=[1110,1116,1122,1128,1134,1140]
for(const sample of d.samples){
 const {hour,tick,cam,session,uniforms}=sample
 assert.ok(input.includes(hour)&&cameras.includes(cam)&&ticks.includes(tick)&&session>=0&&session<sessions)
 for(const key of fields)assert.match(sample[key],/^[a-f0-9]{64}$/)
 assert.deepEqual(sample.extent,[1325,707])
 assert.ok(Object.keys(uniforms).length>45)
 assert.equal(hash(JSON.stringify(uniforms)),sample.field)
 const key=[hour,tick,cam].join('/')
 if(!groups.has(key))groups.set(key,[])
 groups.get(key).push(sample)
}
assert.equal(groups.size,48)
const variants=(a,k)=>new Set(a.map(x=>JSON.stringify(x[k]))).size
const report={source:filename,sha256:hash(source),sessions,groups:groups.size,views:d.samples.length,
 constants:Object.fromEntries(['gpu','ua','sky','wall'].map(k=>[k,variants(d.sessions,k)])),variable:{},details:[]}
for(const k of fields)report.variable[k]=0
for(const [id,rows] of groups){
 assert.equal(rows.length,sessions);assert.equal(variants(rows,'session'),sessions)
 const changes=fields.filter(k=>variants(rows,k)>1)
 for(const k of changes)report.variable[k]++
 if(changes.length){
  const u=rows.map(r=>r.uniforms)
  const uniforms=Object.keys(u[0]).filter(k=>variants(u,k)>1)
  report.details.push({id,changes,uniforms})
 }
}
console.log(report.variable,report.constants,report.details.slice(0,4))
writeFileSync('evidence/'+filename+'-report.json',JSON.stringify(report,null,2)+'\n')
