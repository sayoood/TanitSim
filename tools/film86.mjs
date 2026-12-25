// Verify each recorded sample before composing the camera and driving evidence.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
const N=201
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

import {unzipSync} from '../vendor/fflate.js'
const name='rear86',log=await get(name+'-drive')
const z=unzipSync(await readFile('evidence/'+name+'-drive.zip'))
assert.equal(log.samples.length,N)
const streams=['off','on'].map(k=>Buffer.concat(log.samples.map((r,i)=>{
 const b=z[i+'-'+k+'-CAM_F0.jpg']
 assert.equal(digest(b),r[k].sha[0])
 return b
})))
const t=sheet(),{line}=t
line(0,N,35,11,'Original rear lamps',36,white,1)
line(0,N,35,56,'Central Boulevard     /     22:18     /     Audi Q4 e-tron',24,grey)
line(0,N,995,11,'Light guides and separate brake lamps',36,mint,1)
line(0,N,995,56,'Same traffic, camera, exposure and vehicle pose',24,grey)
for(const [i,s] of log.samples.entries()){
 const l=s.lead
 line(i,i+1,36,630,(s.t_us/1e6).toFixed(1)+' s     /     '+(s.ego.vx*3.6).toFixed(1)+' km/h     /     '+s.metres.toFixed(1)+' m travelled',30,white,1)
 line(i,i+1,36,676,'Next signal     /     '+s.signal.toUpperCase(),25,grey)
 line(i,i+1,995,630,l.stop?'Brake lamps on':'Running lights only',30,l.stop?amber:mint,1)
 line(i,i+1,995,676,'Lead wagon     /     '+(l.v*3.6).toFixed(1)+' km/h     /     '+l.range.toFixed(1)+' m centre to centre',25,grey)
}
line(0,N,35,747,'CAM_F0    /    960 × 512    /    10 Hz simulation time    /    Built-in driver',23,grey)
line(0,N,1554,747,'TaniWorld    /    0.86',23,mint)
await encode(name,t,N,streams)
for(const j of [47,135,165])await writeFile('evidence/rear86-'+j+'.jpg',z[j+'-on-CAM_F0.jpg'])
