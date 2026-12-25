// Verify each recorded sample before composing the camera and driving evidence.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
const get=async name=>JSON.parse(await readFile('evidence/'+name+'.json'))
const stamp=i=>'0:00:'+(i/15).toFixed(2).padStart(5,'0')
function sheet(){
 let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 2560','PlayResY: 960','ScaledBorderAndShadow: yes','[V4+ Styles]',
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


const text=sheet(),{line}=text
const args=['-v','error','-y']
const N=306
const takes=[]
for(const [j,key] of ['before','verified'].entries()){
 const name='retry85-'+key
 const d=await get(name)
 const buf=await readFile(name+'.mjpg')
 assert.equal(d.sha256,digest(buf))
 split(buf,d.frames.map(x=>x.sha256))
 assert.equal(d.frames.length,N)
 takes.push(d)
 args.push('-f','mjpeg','-framerate','15','-i',name+'.mjpg')
 const x=j*1280+40
 line(0,N,x,11,j?'0.85.1      /      Retry after contact':'0.85.0      /      Missed alignment',44,white,1)
 line(0,N,x,62,'Q4       /       Central Boulevard       /       Same keys and traffic',28,grey)
 const origin=d.frames.find(f=>f.tick===8826).metres
 for(const [i,f] of d.frames.entries()){
  const t=f.tick
  const label=t<8408?'Accelerate and turn':t<8426?'Tyre touches curb':t<8486?'Brake to rest':t<8506?'Tap X at rest':t<8566?'Reverse before aligning':t<8786?'Brake and wait':t<8826?j?'Hold Z to align':'Z has no effect':t<8886?'Reverse again':t<8930?'Brake':'Drive selected'
  const shift=f.gear===1?'D':'R'
  const cue=t>=8826?'Reverse travel     '+(f.metres-origin).toFixed(2)+' m':
   t>=8566&&t<8786?f.status.includes('Release accelerator')?'Release accelerator':f.status.includes('Hold Z')?'Hold Z to align wheels':f.status.includes('X for Drive')?'X for Drive':'No recovery prompt':
   'Steering     '+(f.steer*180/Math.PI).toFixed(1)+'°'
  line(i,i+1,x,844,label,36,white,1)
  line(i,i+1,x+604,844,cue,35,j?mint:amber,1)
  line(i,i+1,x,895,shift+'      /      '+(Math.abs(f.v)*3.6).toFixed(1)+' km/h      /      '+f.contacts+' contact'+(f.contacts===1?'':'s'),29,grey)
  line(i,i+1,x+605,895,'Half speed     /     '+((t-8340)/60).toFixed(2)+' s since restart',29,grey)
 }
}
assert.deepEqual(takes[0].actions,takes[1].actions)
for(let i=0;i<N;i++){
 const a=takes[0].frames[i],b=takes[1].frames[i]
 assert.equal(a.tick,b.tick)
 assert.deepEqual(a.held,b.held)
 if(a.tick<=8786)for(const k of ['x','z','v','h','steer','gear','throttle','metres','contacts'])assert.equal(a[k],b[k])
}
await text.save('retry85')
const out='evidence/TaniWorld-retry85.mp4'
run('ffmpeg',[...args,'-filter_complex','[0:v][1:v]hstack=inputs=2,pad=2560:960:0:104:color=0x101920,ass=retry85.ass',
 '-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),N)
await writeFile('evidence/retry85-video.json',JSON.stringify({input:takes.map(d=>d.sha256),sha256:digest(await readFile(out)),info},null,2))
console.log(info)
