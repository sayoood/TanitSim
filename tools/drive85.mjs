// Verify each recorded sample before composing the camera and driving evidence.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
const N=301
const get=async name=>JSON.parse(await readFile('evidence/'+name+'.json'))
const stamp=i=>'0:'+String(Math.floor(i/600)).padStart(2,'0')+':'+((i%600)/10).toFixed(2).padStart(5,'0')
function sheet(){
 let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1920','PlayResY: 800','ScaledBorderAndShadow: yes','[V4+ Styles]',
 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
 'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,0,0,0,7,0,0,0,1',
 '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
 function line(i,end,x,y,msg,size=24,color=white,b=0){
  ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
 }
 return {line,save:name=>writeFile(name+'.ass',ass)}
}
function run(cmd,args){
 const r=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
async function encode(name,text,n,streams){
 await text.save(name)
 const args=['-v','error','-y']
 for(const [i,stream] of streams.entries()){
  const file=name+'-'+i+'.mjpg'
  await writeFile(file,stream)
  args.push('-f','mjpeg','-framerate','10','-i',file)
 }
 const out='evidence/TaniWorld-'+name+'.mp4'
 const inputs='[0:v][1:v]'
 run('ffmpeg',[...args,'-filter_complex',inputs+'hstack=inputs=2,pad=1920:800:0:96:color=0x101920,drawbox=x=0:y=731:w=iw:h=1:color=0x30414d:t=fill,ass='+name+'.ass',
 '-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
 const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
 assert.equal(Number(info.nb_read_frames),n)
 await writeFile('evidence/'+name+'-video.json',JSON.stringify({input:streams.map(digest),sha256:digest(await readFile(out)),info},null,2))
 console.log(name,info)
}
function split(bytes,hashes){
 let offset=0
 const chunks=hashes.map(hash=>{
  const end=bytes.indexOf(Buffer.from([255,217]),offset)+2
  assert.ok(end>offset)
  const frame=bytes.subarray(offset,end)
  assert.equal(digest(frame),hash)
  offset=end
  return frame
 })
 assert.equal(offset,bytes.length)
 return chunks
}


import {unpack} from '../src/data.js'

const name='stone85-rain'
const d=await get(name),review=await get(name+'-review')
const log=(await readFile('evidence/'+name+'-trace.jsonl','utf8')).trim().split(/\r?\n/).map(x=>JSON.parse(x))
const streams=[[],[]],samples=[]
for(const source of d.files){
 const zip=await readFile(source.path)
 assert.equal(digest(zip),source.sha256)
 const {meta,files}=await unpack(new Blob([zip]))
 for(const row of meta.frames){
  if(!row.paths.CAM_F0)continue
  const i=streams[0].length
  assert.equal(row.tick,i*6)
  assert.equal(row.result.transport,'tani-jpeg-1')
  samples.push(row.result)
  for(const [j,key] of ['CAM_F0','CAM_B0'].entries()){
   const data=files[row.paths[key]]
   assert.equal(digest(data),log[i].jpeg[j*3])
   streams[j].push(data)
  }
 }
}
assert.equal(streams[0].length,N)
assert.equal(digest(Buffer.concat(streams[0])),review.frontSHA256)
const t=sheet(),{line}=t
line(0,N,35,12,'Stone Lane    /    REFe with steering assistance',36,white,1)
line(0,N,35,55,'Front camera    /    CAM_F0',24,grey)
line(0,N,995,12,'Rain    /    Audi Q4 e-tron',36,mint,1)
line(0,N,995,55,'Rear camera    /    CAM_B0',24,grey)
let interventions=0
for(const [i,f] of review.frames.entries()){
 const assisted=Math.abs(f.requested-f.steer)>1e-7
 if(assisted)interventions++
 const time=(i/10).toFixed(1)+' s      /      '+(f.v*3.6).toFixed(1)+' km/h      /      '+f.m.toFixed(1)+' m'
 line(i,i+1,36,630,time,31,white,1)
 line(i,i+1,995,630,(assisted?'Steering adjusted':'Steering unchanged')+'     /     '+interventions+' adjustments so far',31,assisted?amber:mint,1)
 line(i,i+1,36,678,'4 JPEGs    '+Math.round(samples[i].wireBytes/1024)+' KiB     /     Request    '+Math.round(samples[i].latencyMs)+' ms     /     Inference    '+Math.round(samples[i].plan.inference_ms)+' ms',26,grey)
 line(i,i+1,995,678,'Normalized steering       /       Requested    '+f.requested.toFixed(3)+'       /       Applied    '+f.steer.toFixed(3),26,grey)
}
assert.equal(interventions,review.result.assists)
line(0,N,35,747,'Simulation time    /    10 Hz synchronized    /    30 simulated seconds in '+review.result.wall_s.toFixed(1)+' wall seconds',23,grey)
line(0,N,1460,747,'Mixed TensorRT    /    RTX 4060    /    0.85',23,mint)
await encode('drive85',t,N,streams.map(a=>Buffer.concat(a)))
