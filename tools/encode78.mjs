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
 const fit='scale=910:512,pad=960:512:25:0:color=0x101920,setsar=1'
 const inputs=name==='pin79'?'[0:v]'+fit+'[a];[1:v]'+fit+'[b];[a][b]':'[0:v][1:v]'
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
async function drives(){
 const text=sheet(),{line}=text
 const streams=[]
 for(const [j,label] of ['direct','corridor'].entries()){
  const name='stone78-'+label,x=960*j+32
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
  assert.equal(chunks.length,N)
  streams.push(Buffer.concat(chunks))
  line(0,N,x,12,j?'02     REFe with route assistance':'01     Unassisted REFe',36,white,1)
  line(0,N,x,56,j?'Path ranking, acceleration preview and steering correction':'Short horizon + DDC     /     No route geometry supplied',25,j?mint:grey)
  let count=0
  for(let i=0;i<N;i++){
   const f=frames[i],hit=!f
   if(f&&Math.abs(f.requested-f.steer)>1e-7)count++
   const margin=hit?null:Math.min(f.edge,f.divider)
   const tag=hit?'Contact at '+(r.tick/60).toFixed(1)+' s':margin<0?'Over centre line':'Inside lane'
   line(i,i+1,x,628,(f?.m??r.meters).toFixed(1)+' m',39,white,1)
   line(i,i+1,x+225,628,((f?.v??r.speed)*3.6).toFixed(1)+' km/h',39,white,1)
   line(i,i+1,x+490,633,tag,32,hit||margin<0?amber:mint,1)
   line(i,i+1,x,683,hit?'Final impact frame held':'Body clearance     '+(margin<0?'−':'')+Math.abs(margin).toFixed(2)+' m',26,hit||margin<0?amber:grey)
   line(i,i+1,x+490,683,j?count+' steering corrections in '+(i+1)+' plans':hit?'Test ended':'No steering corrections',25,grey)
   if(j)line(i,i+1,1678,750,(i/10).toFixed(1)+' s    /    30 s',25,white,1)
  }
 }
 line(0,N,34,746,'TaniWorld',32,mint,1)
 line(0,N,250,750,'0.78    /    Stone Lane    /    Q4    /    Closed loop    /    10 Hz simulation playback    /    Mixed FP16 and FP32',25,grey)
 await encode('stone78',text,N,streams)
}
const pin=process.argv.includes('--pin')
if(!pin&&!process.argv.includes('--visuals'))await drives()

async function visuals(){
 const text=sheet(),{line}=text
 const streams=[],report=await get('review78'),{frames}=await get('stone77-corridor-review')
 for(const [j,label] of ['original','installed'].entries()){
  const x=j*960+34,base='courts78-'+label
  const {snapshots}=await get(base)
  const camera=async (id,view)=>split(await readFile(base+'-'+view+'.mjpg'),snapshots.map(f=>f.hash[id]))
  const front=await camera('CAM_F0','front'),right=await camera('CAM_R0','right')
  const track=[]
  line(0,N,x,12,j?'02     Courtyards     /     0.78':'01     Original village     /     0.76',36,white,1)
  line(0,N,x,56,j?'Modelled gates, plaster houses and inset windows':'Field walls, hedges and farmhouses',25,j?mint:grey)
  for(const [i,f] of snapshots.entries()){
   const ahead=i<74||i>=174&&i<218
   track.push(ahead?front[i]:right[i])
   line(i,i+1,x,628,ahead?'CAM_F0     Front':'CAM_R0     Right',35,white,1)
   line(i,i+1,x+575,628,frames[i].m.toFixed(1)+' m',35,mint,1)
  }
  const stat=j?report.current:report.baseline
  line(0,N,x,683,'Four cameras     /     Median     '+stat.ms.p50.toFixed(1)+' ms     /     '+(stat.triangles.p50/1e6).toFixed(2)+' M triangles     /     '+stat.calls.p50+' draws',25,grey)
  streams.push(Buffer.concat(track))
 }
 line(0,N,34,746,'TaniWorld',32,mint,1)
 line(0,N,250,750,'Stone Lane    /    Same Q4 poses on both builds    /    10 Hz simulation playback    /    Recorded controls',25,grey)
 await encode('courts78',text,N,streams)
}
if(!pin&&!process.argv.includes('--drives'))await visuals()

if(pin){
 const text=sheet(),{line}=text
 const streams=[],n=166
 const data=await get('review79')
 for(const [j,label] of ['before','installed'].entries()){
  const x=j*960+34,file='pin79-'+label
  const {rows,build,keys,moved}=await get(file)
  const src=await readFile(file+'.mjpg')
  const visible=rows.filter(r=>r.tick>=8340)
  assert.equal(visible.length,n)
  assert.equal(moved,j?data.recovered:data.prior)
  split(src,visible.map(r=>r.digest))
  streams.push(src)
  line(0,n,x,12,j?'02     Intermediate steering angle':'01     Held steering angle',36,white,1)
  line(0,n,x,55,build+'     /     Q4     /     Central Boulevard',25,j?mint:grey)
  const held=new Set()
  let tap=-Infinity
  const stop=visible.find(r=>r.tick===8478).metres
  for(const [i,r] of visible.entries()){
   assert.equal(r.tick,8340+i*2)
   for(const a of keys[r.tick]||[]){
    if(a==='+x')tap=i
    if(a[0]==='+')held.add(a[1]);else held.delete(a[1])
   }
   const t=r.tick
   const info=t<8394?'Restart from rest':t<8414?'Steer right':t<8422?'Release steering':
    t<8476?'Rear tire at curb':t<8490?'Select reverse':t<8532?(j?'Set angle at rest':'No alignment available'):
    t<8550?'Check behind':t<8610?(r.contacts>1?'Front tire at curb':'Reverse'):t<8644?'Brake to rest':'Return to Drive'
   line(i,i+1,x,625,info,33,j||r.contacts<=1?white:amber,1)
   line(i,i+1,x+435,625,(r.gear<0?'R':'D')+'     '+Math.abs(r.v*3.6).toFixed(1)+' km/h',33,white,1)
   if(t>=8478)line(i,i+1,x+683,625,(r.metres-stop).toFixed(2)+' m back',30,j?mint:amber,1)
   for(const [idx,k] of ['w','d','x','z','s'].entries()){
    const on=held.has(k)||k==='x'&&i-tap<7
    line(i,i+1,x+55*idx,681,'[ '+k.toUpperCase()+' ]',26,on?mint:grey,+on)
   }
   line(i,i+1,x+435,681,'Steering    '+(r.steer*180/Math.PI).toFixed(1)+'°',25,grey)
   line(i,i+1,x+683,681,r.contacts+' contact'+(r.contacts===1?'':'s'),25,r.contacts>1?amber:grey)
  }
 }
 line(0,n,34,746,'TaniWorld',32,mint,1)
 line(0,n,250,750,'Keyboard comparison     /     Identical key events and traffic     /     One-third simulation speed     /     Reverse distance includes braking',25,grey)
 await encode('pin79',text,n,streams)
}
