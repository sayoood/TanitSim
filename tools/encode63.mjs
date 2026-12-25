// Join event-aligned simulator captures. No interpolation or optical flow.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const dir='comparison63',output='evidence/TaniWorld-ped63.mp4'
const n=220,total=n*2
const stamp=i=>'0:00:'+String(Math.floor(i/20)).padStart(2,'0')+'.'+String(i%20*5).padStart(2,'0')
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1856','PlayResY: 962','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF'
function line(x,y,msg,size=24,color=white,b=0,i=0,end=total){
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(24,18,'TaniWorld',38,mint,1)
line(226,24,'Pedestrian motion   /   Crossing and curb turn',29,white,1)
line(24,71,'BEFORE    /    0.62',22,amber,1)
line(936,71,'AFTER    /    0.63',22,mint,1)
line(1370,24,'20 fps   /   60 Hz simulation   /   1× speed',23,grey)
const records=[]
for(const side of ['old','new']){
 const clips=[]
 for(const [k,id]of [1000,1001].entries()){
  const key=side+id
  const {info,rows}=JSON.parse(await readFile(dir+'/'+key+'.json'))
  const from=k*n,to=from+n
  assert.equal(rows.length,n)
  assert.ok(side==='old'?info.maxYaw===180:info.maxYaw<2.35)
  const x=side==='old'?24:936
  const masks=rows.filter(q=>q.raster)
  assert.ok(masks.length>=4&&masks.every(q=>q.raster.feet>0))
  records.push({info,masks,rows})
  line(x+241,71,'Peak rotation per tick     '+info.maxYaw.toFixed(2)+'°',22,grey,0,from,to)
  if(side==='old')line(854,25,'0'+(k+1)+'     /     Walker '+id,24,mint,1,from,to)
  for(const [i,r] of rows.entries()){
   assert.equal(r.offset,i*3-126)
   const frame=await readFile(dir+'/'+key+'-'+String(i).padStart(4,'0')+'.jpg')
   clips.push(frame)
   const t=from+i
   const velocity=r.speed.toFixed(2)+' m/s'
   const heading=((r.heading*180/Math.PI+360)%360).toFixed(1)+'°'
   line(x,904,'Speed    '+velocity,24,white,1,t,t+1)
   line(x+255,904,'Heading    '+heading,24,white,1,t,t+1)
   line(x+575,904,'Curb arrival    '+(r.offset>=0?'+':'')+(r.offset/60).toFixed(2)+' s',24,grey,0,t,t+1)
  }
 }
 await writeFile(dir+'/'+side+'.mjpg',Buffer.concat(clips))
}
await writeFile(dir+'/ped.ass',ass)
const args=['old','new'].flatMap(name=>['-f','mjpeg','-framerate','20','-i',dir+'/'+name+'.mjpg'])
const filter='[0:v]pad=912:784:0:0:color=0x101920[a];[a][1:v]hstack=inputs=2,pad=1856:962:24:104:color=0x101920,settb=1/1000,setpts=PTS+10,ass='+dir+'/ped.ass,setpts=PTS-10[out]'
function run(tool,args){
 const result=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(result.status,0,result.stderr?.slice(-500))
 return result.stdout
}
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...args,'-filter_complex',filter,'-map','[out]','-r','20','-c:v','libx264','-preset','veryfast','-threads','4','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',output])
const {streams}=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',output]))
assert.equal(Number(streams[0].nb_read_frames),total)
assert.equal(Number(streams[0].duration),22)
run('ffmpeg',['-v','error','-y','-ss','2.25','-i',output,'-frames:v','1','-q:v','2','evidence/ped63-comparison.jpg'])
const info={streams,sha256:digest(await readFile(output)),records}
await writeFile('evidence/ped63-film.json',JSON.stringify(info))
console.log(streams,info.sha256)
