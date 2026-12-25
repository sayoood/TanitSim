// Cross-check the separate movie, repeatability report and downstream labels.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {restartController} from './restart106.mjs'
const digest=b=>createHash('sha256').update(b).digest('hex')
const file=n=>readFileSync('evidence/'+n,'utf8')
const json=n=>JSON.parse(file(n+'.json'))
const rows=file('labels106.jsonl'),labels=rows.trim().split('\n').map(l=>JSON.parse(l))
const index=json('episodes106'),review=json('review106-continuous'),comparison=json('compare106')
const [movie]=json('Orchard-Assisted-106')
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json','evidence/Orchard-Assisted-106.mp4'],{windowsHide:true}))
assert.equal(probe.streams.length,1)
const video=probe.streams[0]
assert.deepEqual([video.width,video.height,video.codec_name,video.r_frame_rate],[1920,1080,'h264','10/1'])
assert.equal(Number(video.nb_frames),movie.frames)
assert.equal(movie.frames,Math.max(...review.map(e=>e.count))+25)
assert.equal(index.sha256,digest(rows))
assert.equal(index.rows,labels.length)
assert.equal(labels.length,review.reduce((n,x)=>n+x.count,0))
for(const [i,t] of review.entries()){
 const sample='drive106-stage-'+t.name+'-continuous'
 const d=json(sample),records=labels.filter(l=>l.archive===sample+'.zip')
 const entry=index.episodes[i]
 assert.equal(t.digest,entry.sha256)
 assert.equal(t.count,records.length)
 assert.deepEqual(d.end,movie.ends[i])
 assert.deepEqual(entry.terminal,d.end)
 assert.equal(t.adjustments,movie.adjustments[i])
 assert.equal(t.adjustments,records.filter(l=>l.operational.throttle_source==='preview').length)
 assert.equal(comparison[i].end_ticks[1],d.end.tick)
 for(const [j,l] of records.entries()){
  const {tick,answer:a,sha}=d.rows[j]
  assert.equal(l.episode,entry.name)
  assert.equal(l.tick,tick)
  assert.equal(l.t_us,a.plan.t_us)
  for(const cam in sha)assert.equal(l.cameras[cam].sha256,sha[cam])
  const o=l.operational
  assert.deepEqual(o.raw_controls,{steer:a.arcSteer,throttle:a.originalThrottle,brake:a.brake})
  assert.deepEqual(o.controls,{steer:a.steer,throttle:a.throttle,brake:a.brake})
  assert.equal(o.extra_throttle,a.throttle-a.originalThrottle)
  assert.equal(o.extra_throttle>0,a.temporal.applied)
  assert.equal(l.tactical.steering_source,'route')
  assert.equal(l.labels.observed_ticks,Math.min(240,d.end.tick-tick))
  assert.equal(l.labels.valid.filter(Boolean).length,Math.floor(l.labels.observed_ticks/12))
 }
 const baseline=json('drive105-stage-'+t.name)
 const pulse=restartController()
 const active=baseline.rows.filter(r=>pulse(r.answer,r.ego,r.tick).applied).map(r=>r.tick)
 console.log(t.name,records.length,'labels verified, proposed diagnostic pulse ticks on historical branch',active)
}
const h=json('history106')
for(const k of Object.keys(h.totals))assert.equal(h.totals[k],h.results.reduce((n,r)=>n+r[k],0))
const changes=h.results.flatMap(r=>r.changes).filter(c=>c.red&&c.v<.1&&c.rawPreview>c.throttleRaw)
assert.equal(changes.length,h.totals.redPreview)
assert.ok(changes.every(c=>c.throttleRaw>0&&c.throttleRecorded===0&&c.recordedPreview===0))
assert.equal(h.totals.closeLead,0)
console.log(movie.frames,'movie frames,',labels.length,'labels,',h.totals.decisions,'historical decisions')
