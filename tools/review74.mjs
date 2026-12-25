// Independently check the two captures, physical camera paths and raw depths.
// This runs outside the renderer. The MP4 uses only verified camera JPEGs.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const dir='comparison74',out='evidence/TaniWorld-windows74.mp4'
const sha=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
const label=installed?'installed':'stage'
const load=async (id,kind='shop')=>JSON.parse(await readFile('evidence/'+kind+'74-'+id+'.json'))
const stage=await load('stage'),old=await load('old'),live=await load(label),full=await load('full')
assert.equal(old.meta.build,'TaniWorld 0.73.0')
assert.equal(live.meta.build,'TaniWorld 0.74.0')
assert.deepEqual(stage.meta.store,live.meta.store)
assert.equal(live.meta.store.shops,211)
assert.deepEqual(live.meta.shops,old.meta.shops)
assert.ok(live.meta.store.meshBytes<12*1024*1024)
const frameStreams=new Map()
if(installed)frameStreams.set('stage',await readFile(dir+'/stage.mjpg'))
const {motion}=live
const path=({hash,...r})=>r
assert.deepEqual(old.motion.map(path),motion.map(path))
assert.deepEqual(stage.motion.map(path),motion.map(path))
for(const [id,r] of [['old',old],[label,live]]){
 assert.deepEqual(r.errors,[])
 assert.equal(r.motion.length,420)
 const stream=await readFile(dir+'/'+id+'.mjpg')
 if(installed&&id===label)frameStreams.set(id,stream)
 let k=0
 for(const [i,row] of r.motion.entries()){
  const next=stream.indexOf(Buffer.from([255,217]),k)+2
  assert.ok(next>k);assert.equal(sha(stream.subarray(k,next)),row.hash)
  k=next
  if(i<180){
   assert.equal(row.tick,60+i*2);assert.equal(row.model,'q4');assert.equal(row.contacts,0)
   assert.ok(row.speed>4&&(!i||row.meters>r.motion[i-1].meters))
  }else{
   assert.equal(row.kind,i<300?5:3)
   if(i!==180&&i!==300)assert.ok(Math.abs(r.motion[i-1].z-row.z-4.8/119)<1e-8)
  }
 }
 assert.equal(k,stream.length)
}
const depth={},range=a=>[Math.min(...a),Math.max(...a)]
const views={}
for(const [key,r] of Object.entries(live.shots)){
 const baseline=old.shots[key]
 for(const k of ['x','z','yaw','pitch','fov'])assert.equal(r[k],baseline[k])
 if(!r.depth)continue
 assert.equal(r.depth.length,37)
 assert.deepEqual(new Set(r.ids),new Set(baseline.ids))
 assert.deepEqual(r.depth,stage.shots[key].depth)
 views[key]={instanceIds:r.ids.length,changed:r.depth.filter((d,i)=>d!==baseline.depth[i]).length}
 if(!key.startsWith('display'))continue
 assert.ok(baseline.depth.every(d=>d===282))
 assert.ok(r.depth.every(d=>d>244&&d<410))
 assert.ok(new Set(r.depth).size>=4)
 assert.ok(Math.max(...r.depth)-Math.min(...r.depth)>45)
 depth[key]={oldCm:range(baseline.depth),cm:range(r.depth),distinct:new Set(r.depth).size}
}
assert.equal(Object.keys(depth).length,8)
const render={}
for(const key of ['front0','turn0','cross0']){
 const a=old.shots[key],b=full.shots[key],c=live.shots[key]
 const saved=(b.triangles-c.triangles)/(b.triangles-a.triangles)
 assert.ok(saved>.65)
 render[key]={triangles:[a.triangles,b.triangles,c.triangles],draws:[a.calls,b.calls,c.calls],fractionOfIncrementRemoved:saved}
}
const keyboard=await load(label,'key')
assert.deepEqual(keyboard.errors,[])
assert.deepEqual(keyboard.checks,(await load('stage','key')).checks)
const costs={}
if(!process.argv.includes('--preview')){
 const base=await load('old','cost'),current=await load(label,'cost')
 assert.equal(base.adapter,current.adapter)
 assert.deepEqual(base.sizes,current.sizes)
 for(const name of ['drone','jpeg']){
  const ref=base.samples[name],now=current.samples[name]
  assert.deepEqual(ref.map(r=>r.slice(0,5)),now.map(r=>r.slice(0,5)))
  costs[name]=[ref,now].map(r=>{
   assert.equal(r.length,360)
   const t=r.slice(120).map(x=>x[7]).sort((a,b)=>a-b)
   return {size:base.sizes[name],p50:t[119],p95:t[227],rate:240000/t.reduce((a,b)=>a+b)}
  })
 }
}
const same=motion.filter((r,i)=>r.hash===stage.motion[i].hash).length
const delta=motion[179].meters-motion[0].meters
const keyDistances=Object.fromEntries(Object.entries(keyboard.checks).map(([k,c])=>[k,c.delta]))
console.log(keyDistances,depth,render,costs,same)

const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1972','PlayResY: 728','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
function line(x,y,msg,size=24,color=white,b=0,i=0,end=14){
 const stamp=t=>'0:00:'+t.toFixed(2).padStart(5,'0')
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(20,12,'TaniWorld',38,mint,1)
line(219,18,'Central Boulevard     /     Shop windows',29,white,1)
line(20,61,'0.73     /     PREVIOUS SCENE',23,amber,1)
line(992,61,'0.74     /     RECESSED DISPLAYS',23,mint,1)
line(1550,17,'01     Q4 side camera',30,white,1,0,6)
line(1550,17,'02     Gallery',30,white,1,6,10)
line(1550,17,'03     Bookshop',30,white,1,10,14)
line(20,660,'Simulator driver     /     67° right     /     1280 × 720',28,grey,1,0,6)
line(20,660,'Daylight     /     4.8 m camera slide     /     83° horizontal field of view',27,grey,1,6,10)
line(20,660,'Rain at night     /     4.8 m camera slide     /     83° horizontal field of view',27,grey,1,10,14)
for(let i=0;i<420;i++){
 const r=motion[i]
 const note=i<180? (r.speed*3.6).toFixed(1)+' km/h      '+(r.meters-motion[0].meters).toFixed(1)+' m travelled     /     Tick '+r.tick
   :'Camera travel     '+(4.8*((i-180)%120)/119).toFixed(2)+' m     /     Static scene'
 line(992,660,note,28,white,1,i/30,(i+1)/30)
}
await writeFile(dir+'/text.ass',ass)
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const filter='[0:v]scale=960:540,setsar=1,pad=972:540:0:0:color=0x101920[a];[1:v]scale=960:540,setsar=1[b];[a][b]hstack=inputs=2,pad=1972:728:20:96:color=0x101920,ass='+dir+'/text.ass[out]'
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...['old',label].flatMap(k=>['-f','mjpeg','-framerate','30','-i',dir+'/'+k+'.mjpg']),'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
run('ffmpeg',['-v','error','-y','-ss','8.15','-i',out,'-frames:v','1','-vf','scale=1480:-2','-q:v','2','evidence/windows74.jpg'])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),420)

assert.equal(Number(info.duration),14)
// Raw, same-camera encoded lightness is an exposure diagnostic only.
const lightness={}
for(const [id,subject] of [['old',old],['dim',await load('dim')],[label,live]]){
 const jpg='evidence/shop74-'+id+'-lit3.jpg'
 assert.equal(sha(await readFile(jpg)),subject.shots.lit3.hash)
 const image=spawnSync('ffmpeg',['-v','error','-i',jpg,'-vf','crop=1100:480:110:40,format=gray','-frames:v','1','-f','rawvideo','-'],{windowsHide:true})
 assert.equal(image.status,0);assert.equal(image.stdout.length,1100*480)
 const pixels=image.stdout.sort()
 lightness[id]={median:pixels[Math.floor(pixels.length/2)],p95:pixels[Math.floor(pixels.length*.95)],nearWhite:pixels.filter(v=>v>=250).length/pixels.length}
}
assert.ok(lightness[label].median>lightness.dim.median&&lightness[label].nearWhite<.03)
console.log(lightness)
let repeatability
if(installed){
 run('ffmpeg',['-hide_banner','-loglevel','error',...['stage','installed'].flatMap(k=>['-f','mjpeg','-i',dir+'/'+k+'.mjpg']),'-lavfi','ssim=stats_file='+dir+'/similarity.log','-f','null','-'])
 const values=(await readFile(dir+'/similarity.log','utf8')).trim().split(/\r?\n/).map(x=>Number(x.split('All:')[1].split(' ')[0]))
 assert.ok(values.length===420&&values.every(x=>Number.isFinite(x)))
 const changed=motion.flatMap((r,i)=>r.hash===stage.motion[i].hash?[]:[{index:i,ssim:values[i]}])
 // SSIM is rounded to six places. Check the actual decoded pixel bytes too.
 function extract(id){
  const frames=[],stream=frameStreams.get(id)
  let k=0
  for(let i=0;i<420;i++){
   const next=stream.indexOf(Buffer.from([255,217]),k)+2
   if(motion[i].hash!==stage.motion[i].hash)frames.push(stream.subarray(k,next))
   k=next
  }
  if(!frames.length)return Buffer.alloc(0)
  const result=spawnSync('ffmpeg',['-v','error','-f','mjpeg','-i','pipe:0','-pix_fmt','rgb24','-f','rawvideo','-'],{input:Buffer.concat(frames),windowsHide:true,maxBuffer:frames.length*1280*720*3+1000})
  assert.equal(result.status,0)
  assert.equal(result.stdout.length,frames.length*1280*720*3)
  return result.stdout
 }
 const a=extract('stage'),b=extract('installed')
 for(const [j,row] of changed.entries()){
  let different=0,peak=0,total=0
  for(let k=j*1280*720*3;k<(j+1)*1280*720*3;k+=3){
   const d0=Math.abs(a[k]-b[k]),d1=Math.abs(a[k+1]-b[k+1]),d2=Math.abs(a[k+2]-b[k+2])
   if(d0+d1+d2)different++
   peak=Math.max(peak,d0,d1,d2);total+=d0+d1+d2
  }
  Object.assign(row,{pixels:different,maxChannelDelta:peak,absChannelSum:total})
 }
 repeatability={method:'FFmpeg SSIM All on decoded JPEG pairs',min:Math.min(...values),mean:values.reduce((a,b)=>a+b)/values.length,changed}
 console.log(repeatability)
}
const report={installed,info,same,delta,keyDistances,depth,views,render,costs,lightness,repeatability,sha256:sha(await readFile(out))}
await writeFile('evidence/review74.json',JSON.stringify(report,null,2))
console.log(info,report.sha256)
