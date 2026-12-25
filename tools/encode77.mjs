// Compare the actual front JPEGs at simulation speed. No image interpolation.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const out='evidence/TaniWorld-stone77.mp4'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1920','PlayResY: 800','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,0,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const stamp=i=>'0:00:'+(i/10).toFixed(2).padStart(5,'0')
function line(i,end,x,y,msg,size=24,color=white,b=0){
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
const N=301
const args=['-v','error','-y']
const data=[]
for(const [j,label] of ['direct','corridor'].entries()){
 const name='stone77-'+label,src=name+'.mjpg'
 const {result:r,frames,seed,frontSHA256,engine}=JSON.parse(await readFile('evidence/'+name+'-review.json'))
 assert.equal(digest(await readFile(src)),frontSHA256)
 assert.equal(frames.length,N);assert.equal(seed,42)
 data.push({name,engine,frontSHA256,result:r})
 args.push('-f','mjpeg','-framerate','10','-i',src)
 const x=j*960+34
 line(0,N,x,12,j?'02     REFe with route assistance':'01     REFe with standard feedback',36,white,1)
 line(0,N,x,56,j?'Path ranking, acceleration preview and steering correction':'Short horizon + DDC     /     No route geometry supplied',25,j?mint:grey)
 let count=0
 for(const [i,f] of frames.entries()){
  assert.equal(f.tick,i*6)
  const margin=Math.min(f.edge,f.divider),corrected=Math.abs(f.requested-f.steer)>1e-7
  if(corrected)count++
  const live=i<N-25
  const tag=live?(j?(corrected?'Steering corrected':f.index!==f.top?'Path reselected':'Path retained'):(margin<0?'Over centre line':'Inside lane')):(r.pass?'100 m test passed':'100 m test failed')
  line(i,i+1,x,628,f.m.toFixed(1)+' m',39,white,1)
  line(i,i+1,x+225,628,(f.v*3.6).toFixed(1)+' km/h',39,white,1)
  line(i,i+1,x+490,633,tag,32,(j?live?corrected:r.pass:margin>=0)?mint:amber,1)
  line(i,i+1,x,683,'Body clearance     '+(margin<0?'−':'')+Math.abs(margin).toFixed(2)+' m',26,margin<0?amber:grey)
  line(i,i+1,x+490,683,j?count+' steering corrections in '+(i+1)+' plans':'No map corrections',25,grey)
  if(j)line(i,i+1,1678,750,(i/10).toFixed(1)+' s    /    30 s',25,white,1)
 }
}
assert.deepEqual(data[0].engine,data[1].engine)
line(0,N,34,746,'TaniWorld',32,mint,1)
line(0,N,250,750,'Stone Lane    /    Q4    /    Front camera    /    10 Hz simulation playback    /    Exact localization on right',25,grey)
await writeFile('stone77.ass',ass)
function run(cmd,args){
 const r=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
run('ffmpeg',[...args,'-filter_complex','[0:v][1:v]hstack=inputs=2,pad=1920:800:0:96:color=0x101920,drawbox=x=0:y=731:w=iw:h=1:color=0x30414d:t=fill,ass=stone77.ass',
 '-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),N)
await writeFile('evidence/stone77-video.json',JSON.stringify({input:data,sha256:digest(await readFile(out)),info},null,2))
console.log(info)
