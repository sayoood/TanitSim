// Verify each recorded sample before composing the camera and driving evidence.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
const get=async name=>JSON.parse(await readFile('evidence/'+name+'.json'))
const stamp=i=>'0:00:'+(i/15).toFixed(2).padStart(5,'0')
function sheet(){
 let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1280','PlayResY: 960','ScaledBorderAndShadow: yes','[V4+ Styles]',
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



const text=sheet(),{line}=text,d=await get('turn84-installed')
const N=d.frames.length
const raw=await readFile('turn84-installed.mjpg')
assert.equal(digest(raw),d.sha256)
split(raw,d.frames.map(f=>f.sha256))
line(0,N,34,10,'Central Boulevard     /     Q4 keyboard recovery',41,white,1)
line(0,N,34,60,'0.84     /     Default traffic     /     Continuous drive at half speed',26,grey)
for(const [i,f] of d.frames.entries()){
 const t=f.tick
 const label=t<8388?'Accelerate':t<8408?'Turn early':t<8426?'Tyre touches curb':t<8486?'Brake to rest':t<8496?'Tap X at rest':t<8536?'Align wheels with Z':t<8596?'Back away':t<8640?'Brake':t<8660?'Return to Drive with X':t<8752?'Leave room for the turn':t<8774?'Turn right':t<8800?'Straighten wheels':t<8940?'Coast on side street':'Brake to rest'
 const cue=f.held.map(k=>k.replace('Arrow','').replace('z','Z')).join(' + ')||'None'
 line(i,i+1,36,842,label,34,mint,1)
 line(i,i+1,640,842,'Keys held     /     '+cue,32,white,1)
 line(i,i+1,36,894,(f.gear===1?'Drive':'Reverse')+'      /      '+(Math.abs(f.v)*3.6).toFixed(1)+' km/h      /      '+f.contacts+' contact'+(f.contacts===1?'':'s'),26,grey)
 line(i,i+1,641,894,'Steer    '+(f.steer*180/Math.PI).toFixed(1)+'°      /      '+((t-8340)/60).toFixed(2)+' s since restart',26,grey)
}
await text.save('turn84')
const out='evidence/TaniWorld-turn84.mp4'
run('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate','15','-i','turn84-installed.mjpg','-vf','pad=1280:960:0:104:color=0x101920,ass=turn84.ass',
 '-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),N)
await writeFile('evidence/turn84-video.json',JSON.stringify({input:d.sha256,sha256:digest(await readFile(out)),info},null,2))
console.log(info)
