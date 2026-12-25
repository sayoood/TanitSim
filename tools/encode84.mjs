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


const a=(await get('spray84-rain')).samples
assert.equal(a.length,N)
const rear=i=>i>=94&&i<168||i>=228&&i<273
const streams=[]
for(const side of ['off','on']){
 const front=split(await readFile('spray84-rain-'+side+'.mjpg'),a.map(x=>x[side].sha[0]))
 const back=split(await readFile('spray84-rain-'+side+'Rear.mjpg'),a.map(x=>x[side].sha[3]))
 streams.push(Buffer.concat(a.map((x,i)=>rear(i)?back[i]:front[i])))
}
const t=sheet(),{line}=t
line(0,N,35,12,'Stone Lane    /    Rain',36,white,1)
line(0,N,35,55,'Wheel spray off',24,grey)
line(0,N,995,12,'Wheel spray on',36,mint,1)
line(0,N,995,55,'Same traffic, camera and vehicle poses',24,grey)
for(let i=0;i<N;i++){
 const f=a[i]
 assert.equal(f.tick,6*i)
 line(i,i+1,36,630,(rear(i)?'Rear camera    /    CAM_B0':'Front camera    /    CAM_F0'),31,white,1)
 line(i,i+1,995,630,(i/10).toFixed(1)+' s      /      Q4    '+(3.6*f.speed).toFixed(1)+' km/h      /      '+f.metres.toFixed(1)+' m',31,mint,1)
 line(i,i+1,36,678,rear(i)?'Watch the pavement behind the Q4 and the passing vehicles.':'Look at the low mist and small droplets beneath the vehicles ahead.',26,grey)
 line(i,i+1,995,678,f.on.counts[0]+' mist volumes     /     '+f.on.counts[1]+' droplet groups across the scene',26,grey)
}
line(0,N,35,747,'TaniWorld    /    Camera comparison    /    10 Hz    /    Recorded controls replayed in both views',23,grey)
line(0,N,1632,747,'0.84     /     RTX 4060',23,mint)
await encode('spray84',t,N,streams)
