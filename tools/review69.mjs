import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const load=async file=>JSON.parse(await readFile('evidence/'+file+'.json'))
const scores=[],pass=(label,ok,value)=>{scores.push({label,pass:!!ok,value});assert.ok(ok,label)}
const [old,stage,live]=await Promise.all(['before','after','installed'].map(n=>load('keyboard69-'+n)))
for(let i=0;i<2;i++){
 const a=old.results[i],b=stage.results[i],c=live.results[i]
 const first=a.rows.find(r=>r.hit).hit
 assert.deepEqual(a.events,c.events)
 assert.deepEqual(c.rows,b.rows)
 assert.equal(a.rows.length,c.rows.length)
 let common=0
 for(let j=0;j<c.rows.length;j++){
  const r=c.rows[j]
  assert.equal(r.contacts,0)
  if(r.tick<first.tick){assert.deepEqual(a.rows[j],r);common++}
 }
 pass(c.name+' reproduced the former stop',first.event==='Road edge'&&a.rows.at(-1).v===0&&first.actor===null,{tick:first.tick,prior_mps:first.v,common})
 const final=c.rows.at(-1)
 pass(c.name+' cleared the junction',final.x>68&&final.v>0&&Math.abs(final.h-Math.PI/2)<.03&&final.z< -52.5&&final.z> -60,final)
}
const {gate,back}=live.recovery
pass('Keyboard reverse recovered from physical barrier',gate.event==='End of side street'&&gate.x-back.x>4&&back.contacts===1&&back.v<0,gate.x-back.x)
const [reference,built,installed]=await Promise.all(['wheels69-reference','wheels69','wheels69-installed'].map(load))
const hashes=(a,b)=>Object.fromEntries(['depth','instance','rgb'].map(k=>[k,a.filter((v,j)=>v[k]===b[j][k]).length]))
const off=hashes(reference.rows.map(r=>r.ref),installed.rows.map(r=>r.old))
const stages=hashes(built.rows.flatMap(r=>[r.new,r.old]),installed.rows.flatMap(r=>[r.new,r.old]))
pass('Legacy geometry and ownership',off.depth===54&&off.instance===54,off)
pass('Installed geometry and ownership',stages.depth===108&&stages.instance===108,stages)
const samples=installed.rows.reduce((a,r)=>a+r.new.covered,0)
pass('Wheel centres belong to their car',samples===172224&&installed.rows.every(r=>!r.new.unlabelled),samples)
pass('Reordered playback',installed.info.clip.seek&&installed.info.clip.instances>0,installed.info.clip)
pass('Browser errors',[old,stage,live,built,reference,installed].every(x=>x.errors.length===0),0)
const timing=[built,installed].map(t=>[false,true].map(on=>{
 const a=t.timing.filter(r=>r.on===on).map(r=>r.ms).sort((a,b)=>a-b)
 assert.equal(a.length,28)
 return {on,n:a.length,median:(a[13]+a[14])/2,p95:a[26]}
}))
const videos={}
for(const v of ['keyboard','wheels']){
 const file='evidence/TaniWorld-'+v+'69.mp4'
 const r=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=nb_read_frames,duration,width,height','-of','json',file],{encoding:'utf8',windowsHide:true})
 assert.equal(r.status,0)
 const stream=JSON.parse(r.stdout).streams[0]
 videos[v]={...stream,sha256:digest(await readFile(file))}
 pass(v+' video frame count',+stream.nb_read_frames===(v==='keyboard'?240:216),stream.nb_read_frames)
}
const frames=live.results[0].frames
const rgbMatches=frames.filter((h,i)=>h===stage.results[0].frames[i]).length
const d=spawnSync('ffmpeg',['-v','error',...['after','installed'].flatMap(n=>['-f','mjpeg','-framerate','30','-i','comparison69/turn-'+n+'.mjpg']),'-lavfi','psnr=stats_file=comparison69/psnr.csv','-an','-f','null','-'],{windowsHide:true})
assert.equal(d.status,0)
const psnr=Array.from((await readFile('comparison69/psnr.csv','utf8')).matchAll(/psnr_avg:(\S+)/g),m=>m[1]==='inf'?Infinity:+m[1]).sort((a,b)=>a-b)
assert.equal(psnr.length,240)
const qa={checks:scores.length,passed:scores.filter(s=>s.pass).length,scores,timing,keyboardRGB:{rgbMatches,n:frames.length,minPSNR:psnr[0],medianPSNR:psnr[120]},videos}
console.log(qa)
await writeFile('evidence/review69.json',JSON.stringify(qa,null,2))
