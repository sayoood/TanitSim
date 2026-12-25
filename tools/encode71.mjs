import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir='comparison71',out='evidence/TaniWorld-portal71.mp4'
const sha=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const mint='BDE65F',grey='BEADA6',white='FBF6F0',amber='7DC0FF'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1280','PlayResY: 864','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const frames=[],segments=[]
function line(x,y,msg,size,color,b,start,end){
 const stamp=t=>'0:00:'+t.toFixed(2).padStart(5,'0')
 ass+='Dialogue: 0,'+stamp(start)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
for(const [id,first,last] of [['old',255,468],[installed?'installed':'new',255,1020]]){
 const now=id!=='old',data=JSON.parse(await readFile('evidence/portal71-'+id+'.json'))
 const start=frames.length/20
 assert.equal(data.frames.length,341)
 for(let tick=first;tick<=last;tick+=3){
  const n=tick/3,f=data.frames[n],file=await readFile(dir+'/'+id+'/'+String(n).padStart(4,'0')+'.jpg')
  assert.equal(sha(file),f.sha256)
  assert.equal(f.tick,tick)
  let t=frames.length/20
  frames.push(file)
  line(24,812,'Track   '+f.trackId,25,now?mint:amber,1,t,t+.05)
  line(253,812,(tick/60).toFixed(2)+' s',25,white,0,t,t+.05)
  line(415,812,'East   '+f.x.toFixed(1)+' m',25,white,0,t,t+.05)
  line(679,812,(f.v*3.6).toFixed(1)+' km/h',25,white,0,t,t+.05)
  line(922,812,now?(f.indicator===-1?'Turning left':f.h<0?'Returning':'Approaching gate'):f.trackId===310?'Approaching gate':'Jumped 232 m',25,now?mint:amber,1,t,t+.05)
 }
 const end=frames.length/20
 line(24,15,'TaniWorld',34,mint,1,start,end)
 line(214,19,now?'0.71    /    Continuous turnaround':'0.70    /    Vehicle relocation',28,white,1,start,end)
 line(926,20,'Central Boulevard    /    East',24,grey,0,start,end)
 segments.push({id,start,end,first,last})
 if(now)for(const k of ['624wide','624wideNight']){
  const file=await readFile('evidence/portal71-'+id+'-'+k+'.jpg')
  assert.equal(sha(file),data.stills[k].sha256)
  const t=frames.length/20
  for(let n=0;n<45;n++)frames.push(file)
  line(24,15,'TaniWorld',34,mint,1,t,t+2.25)
  line(214,19,'0.71    /    Railway underpass',28,white,1,t,t+2.25)
  line(960,20,'Wide view    /    Still frame',24,grey,0,t,t+2.25)
  line(24,811,k.endsWith('Night')?'Wet night':'Autumn afternoon',26,mint,1,t,t+2.25)
  line(345,811,'Track 310     /     10.40 s     /     66° horizontal field of view',25,white,0,t,t+2.25)
 }
}
await writeFile(dir+'/portal.ass',ass)
await writeFile(dir+'/portal.mjpg',Buffer.concat(frames))
run('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','mjpeg','-framerate','20','-i',dir+'/portal.mjpg','-vf','setsar=1,pad=1280:864:0:72:color=0x101920,ass='+dir+'/portal.ass','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
run('ffmpeg',['-v','error','-y','-ss','9.75','-i',out,'-frames:v','1','-q:v','2','evidence/portal71.jpg'])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),frames.length)
const result={segments,info,sha256:sha(await readFile(out))}
await writeFile('evidence/portal71.json',JSON.stringify(result,null,2))
console.log(result)
