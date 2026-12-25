// Verify each recorded sample before composing the camera and driving evidence.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
const get=async name=>JSON.parse(await readFile('evidence/'+name+'.json'))
const stamp=i=>'0:00:'+(i/30).toFixed(2).padStart(5,'0')
function sheet(){
 let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1440','PlayResY: 960','ScaledBorderAndShadow: yes','[V4+ Styles]',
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


const {frames,sha256}=await get('crossing81')
const b=await readFile('crossing81.mjpg')
assert.equal(digest(b),sha256)
split(b,frames.map(f=>f.sha256))
const {line,save}=sheet()
const title={standing72:'01     Turning from the crossing',recover73:'02     Front tyre at the curb',pin:'03     Rear tyre at the curb'}
const key=k=>({ArrowUp:'Up',ArrowRight:'Right',ArrowDown:'Down',z:'Z'}[k]||k)
for(const [i,f] of frames.entries()){
 const {tick:t,name:n}=f
 const stage=n==='standing72'?0:n==='recover73'?1:2
 const msg=!stage?'Full throttle test    /    The car exceeds the 50 km/h limit':
   !f.contacts?'Tight turn    /    Same starting position':
   f.gear===1&&t<8478?'Stopped at curb    /    Tap X at rest for reverse':
   f.gear===1?'Back in Drive    /    No reset':
   stage===2&&t<8512?'Reverse selected    /    Hold Z to align when prompted':
   f.v===0&&t<8600?'Check behind    /    Up to reverse':
   f.held.includes('ArrowDown')?'Brake to rest    /    Tap X for Drive':'Reversing    /    Wheel angle held'
 line(i,i+1,28,14,title[n],33,white,1)
 line(i,i+1,940,20,'Central Boulevard    /    Q4    /    0.81    /    '+((t-8340)/60).toFixed(2)+' s',24,mint)
 line(i,i+1,28,884,msg,26,white,1)
 line(i,i+1,28,922,'Keyboard test    /    From 02:19 simulation time    /    '+f.contacts+' contact'+(f.contacts===1?'':'s'),22,grey)
 line(i,i+1,929,885,(f.gear===1?'D':'R')+'      '+(Math.abs(f.v)*3.6).toFixed(1)+' km/h',29,mint,1)
 line(i,i+1,1160,885,f.held.length?f.held.map(key).join(' + '):'Keys released',29,f.held.length?mint:grey,1)
}
await save('crossing81')
const out='evidence/TaniWorld-crossing81.mp4'
run('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate','30','-i','crossing81.mjpg','-vf',
 'scale=1440:810:force_original_aspect_ratio=decrease,pad=1440:960:(ow-iw)/2:60+(810-ih)/2:color=0x101920,ass=crossing81.ass','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),428)
await writeFile('evidence/crossing81-video.json',JSON.stringify({input:sha256,sha256:digest(await readFile(out)),info},null,2))
console.log(info)
