import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const json=f=>JSON.parse(readFileSync('evidence/'+f+'.json'))
const sha=f=>createHash('sha256').update(readFileSync('evidence/'+f)).digest('hex')
const installed=json('comfort102-installed'),stage=json('comfort102-stage')
assert.deepEqual(installed,stage)
assert.equal(installed.build,'TaniWorld 0.102.0')
assert.ok(installed.rejected&&installed.parked===1&&!installed.contacts&&installed.peak<=2.5&&installed.jerk<3.001)
assert.ok(installed.speed===9&&installed.replaySpeed===9&&installed.tick===1380&&installed.replayTick===1380)
assert.ok(installed.images===93&&installed.maps===93&&installed.frames===461)
const {start,mid,bay,street}=installed.plates
assert.ok(start.ego&&mid.ego&&bay.ego&&start.target&&mid.target&&bay.target)
assert.ok(mid.meanX>start.meanX+140&&street.ego===0&&street.target===0)
const photos={}
for(const v of ['menu','cabin','front']){
 const g=sha('comfort102-installed-'+v+'.jpg'),s=sha('comfort102-stage-'+v+'.jpg')
 photos[v]={sha256:g,same:g===s}
}
const film=json('film102'),movie='Tanit-Hill-Start-102.mp4'
const [v,a]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json','evidence/'+movie],{windowsHide:true})).streams
assert.equal(film.frames,1020)
assert.equal(+v.nb_frames,film.frames)
assert.equal(v.width,1920);assert.equal(v.height,1080)
assert.equal(v.r_frame_rate,'30/1');assert.equal(v.codec_name,'h264')
assert.equal(+v.duration,34)
assert.equal(a.channels,2);assert.equal(+a.sample_rate,48000)
assert.ok(Math.abs(+a.duration-34)<.025)
assert.deepEqual(film.errors,[])
assert.deepEqual(film.trials.map(t=>t.task),[11,13])
for(const t of film.trials)assert.ok(t.peak<=2.5&&t.jerk<3.001&&!t.contacts&&t.parked&&t.tick===1018&&t.minimumSampled>1.15)
execFileSync('ffmpeg',['-v','error','-xerror','-i','evidence/'+movie,'-map','0:v','-map','0:a','-f','null','-'],{windowsHide:true})
const sweep=json('hill-sweep102')
for(const [set,n] of [[sweep.evaluation_smooth,24],[sweep.sweep_smooth,432]]){
 assert.equal(set.cases,n)
 assert.equal(set.success,n)
 assert.ok(!set.contacts&&!set.overTarget&&!set.over10kph&&!set.rollback&&set.peakJerk<3.001)
}
const result={build:installed.build,photos,movie,sha256:sha(movie),duration:+v.duration,frames:+v.nb_frames,stereo:true,decoded:true}
writeFileSync('evidence/review102.json',JSON.stringify(result,null,2))
console.log(result)
