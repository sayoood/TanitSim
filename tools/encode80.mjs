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
async function drives(snow){
 const text=sheet(),{line}=text
 const streams=[]
 for(const [j,label] of (snow?['snow','snowfit']:['preview','edge']).entries()){ 
  const name='stone80-'+label,x=960*j+32
  const {result:r,frames,frontSHA256,traceSHA256}=await get(name+'-review')
  const src=await readFile(name+'.mjpg'),log=await readFile('evidence/'+name+'-trace.jsonl')
  assert.equal(digest(src),frontSHA256);assert.equal(digest(log),traceSHA256)
  const hashes=log.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x).jpeg[0])
  const chunks=split(src,hashes)
  if(r.terminal){
   const image=await readFile('evidence/'+name+'-impact.jpg')
   assert.equal(digest(image),r.terminal.jpeg.CAM_F0)
   assert.equal(chunks.length*6,r.tick)
   while(chunks.length<N)chunks.push(image)
  }
  if(r.status==='impact')while(chunks.length<N)chunks.push(chunks.at(-1))
  assert.equal(chunks.length,N)
  streams.push(Buffer.concat(chunks))
  const headers=snow?['01     Shoulder detection','02     Paired tyre tracks']:['01     REFe with acceleration preview','02     REFe with camera steering']
  const notes=snow?['REFe with camera steering     /     Snow preset','Same four cameras and preview     /     No map geometry']:['C1 steering     /     No map geometry in either run','Same preview plus CAM_F0 shoulder detection']
  line(0,N,x,12,headers[j],36,white,1)
  line(0,N,x,56,notes[j],25,j?mint:grey)
  let count=0
  for(let i=0;i<N;i++){
   const f=frames[i],hit=!f
   if(f&&Math.abs(f.requested-f.steer)>1e-7)count++
   const margin=hit?null:Math.min(f.edge,f.divider)
   const tag=hit?'Contact at '+(r.tick/60).toFixed(1)+' s':margin<0?'Over centre line':'Inside lane'
   line(i,i+1,x,628,(f?.m??r.meters).toFixed(1)+' m',39,white,1)
   line(i,i+1,x+225,628,((f?.v??r.speed)*3.6).toFixed(1)+' km/h',39,white,1)
   line(i,i+1,x+490,633,tag,32,hit||margin<0?amber:mint,1)
   line(i,i+1,x,683,hit?(r.terminal?'Impact frame held':'Last frame before contact held'):'Body clearance     '+(margin<0?'−':'')+Math.abs(margin).toFixed(2)+' m',26,hit||margin<0?amber:grey)
   line(i,i+1,x+490,683,(snow||j)?count+' steering corrections in '+Math.min(frames.length,i+1)+' plans':hit?'Test ended':'No steering corrections',25,grey)
   if(j)line(i,i+1,1678,750,(i/10).toFixed(1)+' s    /    30 s',25,white,1)
  }
 }
 line(0,N,34,746,'TaniWorld',32,mint,1)
 line(0,N,250,750,'0.79    /    Unmarked Stone Lane    /    Q4    /    Closed loop    /    10 Hz simulation playback    /    Mixed FP16 and FP32',25,grey)
 await encode(snow?'snow80':'stone80',text,N,streams)
}
await drives(false)
await drives(true)
