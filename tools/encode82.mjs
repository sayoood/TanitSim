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

const label=process.argv[2]||'rainc'
assert.match(label,/^rain[a-z]+$/)
const name='stone82-'+label
const d=await get('maps82-'+label),r=await get(name+'-review')
const trace=(await readFile('evidence/'+name+'-trace.jsonl','utf8')).trim().split(/\r?\n/).map(x=>JSON.parse(x))
const rgb=await readFile(name+'.mjpg'),viz=await readFile('maps82-'+label+'.mjpg')
assert.equal(d.source,name)
assert.equal(digest(rgb),r.frontSHA256)
assert.equal(digest(await readFile('evidence/maps82-'+label+'.zip')),d.sha256)
assert.equal(d.samples.length,N)
assert.equal(trace.length,N)
assert.equal(r.frames.length,N)
split(rgb,trace.map(x=>x.jpeg[0]))
split(viz,d.samples.map(x=>x.visualization))
const text=sheet(),{line}=text
line(0,N,36,12,'Stone Lane     /     Rain on unmarked asphalt',36,white,1)
line(0,N,36,56,'CAM_F0      /      Recorded RGB      /      960 × 512',25,mint)
line(0,N,998,12,'Depth along the camera axis',36,white,1)
line(0,N,998,56,'From 16-bit replay maps      /      1 cm depth increments',25,mint)
let count=0
for(let i=0;i<N;i++){
 const s=d.samples[i],f=r.frames[i]
 assert.equal(s.tick,i*6)
 assert.equal(f.tick,s.tick)
 assert.equal(trace[i].t_us,i*100000)
 if(Math.abs(f.requested-f.steer)>1e-7)count++
 const margin=Math.min(f.edge,f.divider)
 line(i,i+1,36,628,f.m.toFixed(1)+' m',38,white,1)
 line(i,i+1,254,628,(f.v*3.6).toFixed(1)+' km/h',38,white,1)
 line(i,i+1,520,633,margin.toFixed(2)+' m lane clearance',30,margin<0?amber:mint,1)
 line(i,i+1,36,682,'REFe C1 with shoulder assistance     /     '+count+' steering corrections in '+(i+1)+' plans',26,grey)
 line(i,i+1,998,682,'Tick '+s.tick+'      /      '+(s.matched[0]?'Replay front JPEG matches the recording':'Front JPEG differs on replay'),26,s.matched[0]?grey:amber)
 line(i,i+1,1678,750,(i/10).toFixed(1)+' s    /    30 s',25,white,1)
}
for(const [i,[msg,color]] of [['2 m','4EACF9'],['5 m','4F5EF0'],['10 m','843EBD'],['20 m','8F306B'],['40 m','7B3038'],['80 m','5A2C1D']].entries()){
 const x=998+i*149
 line(0,N,x,625,'■',45,color,1)
 line(0,N,x+47,635,msg,27,white)
}
line(0,N,36,746,'TaniWorld',32,mint,1)
line(0,N,254,750,'0.82    /    Q4    /    Closed loop    /    Mixed FP16 and FP32    /    10 Hz simulation playback    /    Depth regenerated at each pose',25,grey)
await encode('repeat82',text,N,[rgb,viz])
