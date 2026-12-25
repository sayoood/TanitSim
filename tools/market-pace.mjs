// Compare the raw plan and its applied controls at every decision. The
// stop-line phase is used only for offline evaluation.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {unpack} from '../src/data.js'
import {verifyTracker} from '../src/track-check.js'
import {digest} from './cases.mjs'
import {scanDrive} from './compare-drives.mjs'
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const audit=await scanDrive(updated.files.map(r=>r.path))
assert.equal(audit.decisions.length,updated.result.count)
const rows=[]
for(const file of updated.files){
 const payload=await readFile(file.path)
 assert.equal(digest(payload),file.sha256)
 const {meta}=await unpack(new Blob([payload]))
 for(const f of meta.frames){
  const u=f.result
  if(!u)continue
  const p=u.plan,t=p.trajectory,raw=p.cameraBrake.raw,v=f.ego.v
  assert.equal(p.tracker,'arc-ddc-v2')
  verifyTracker(f,{tick:f.tick,plans:[{...u,...raw}]})
  const dx=t[2][0]-t[0][0],dy=t[2][1]-t[0][1]
  const target=Math.min(32,Math.hypot(dx,dy)/.4,2*Math.max(0,dx-.002)/.4)
  const lookahead=Math.min(12,Math.max(3.5,3.5+.5*v))
  let x=0,y=0,length=0
  for(const [a,b] of t){
   const segment=Math.hypot(a-x,b-y)
   if(length+segment>=lookahead){
    const w=(lookahead-length)/segment
    x+=w*(a-x);y+=w*(b-y);break
   }
   length+=segment;x=a;y=b
  }
  const support=Math.hypot(x,y)
  const cut=x<=0||support<=1.5
  if(cut)assert.equal(raw.steer,0)
  rows.push({tick:f.tick,nav:f.nav.command,egoX:f.ego.x,egoZ:f.ego.z,heading:f.ego.h*180/Math.PI,v,target,
   support,cut,plan4s:t.at(-1),winner:p.index,ddc:p.ddc,raw,brake:u.brake,throttle:u.throttle,
   assisted:raw.brake!==u.brake||raw.throttle!==u.throttle})
 }
}
function summary(batch){
 if(!batch.length)return null
 const median=k=>batch.map(a=>a[k]).sort((a,b)=>a-b)[Math.floor(batch.length/2)]
 return {from:batch[0].tick,to:batch.at(-1).tick,count:batch.length,medianV:median('v'),medianTarget:median('target'),
  medianSupport:median('support'),steeringCut:batch.filter(r=>r.cut).length,assisted:batch.filter(r=>r.assisted).length,
  underHalf:batch.filter(r=>r.v<.5).length,headingDegrees:[batch[0].heading,batch.at(-1).heading],
  xMetres:[batch[0].egoX,batch.at(-1).egoX]}
}
const tail=updated.result.crossTick==null?[]:rows.filter(r=>r.tick>updated.result.crossTick)
const stage={all:summary(rows),afterCrossing:summary(tail),afterStraight:summary(tail.filter(r=>r.nav==='straight')),
 last10Seconds:summary(rows.slice(-100))}
console.log(stage)
await writeFile('evidence/q4-progress59.json',JSON.stringify({stage,rows},null,2))
