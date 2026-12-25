// Make a review film directly from the four archived image channels.
// Requires ffmpeg with libass/libx264 and ffprobe on PATH.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const dir='comparison61',output='evidence/TaniWorld-labels61.mp4'
await mkdir(dir,{recursive:true})
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const labels=await readFile('evidence/labels61.jsonl')
assert.equal(digest(labels),JSON.parse(await readFile('evidence/labels61-summary.json')).sha256)
assert.equal(digest(await readFile('evidence/audio61-q4.wav')),JSON.parse(await readFile('evidence/audio61-q4.json')).sha256)
const data=labels.toString().trim().split('\n').map(l=>JSON.parse(l))
const names=['CAM_F0','CAM_L0','CAM_B0','CAM_R0']
const N=data.length-1
assert.equal(N,800)
let n=0
for(const f of updated.files){
 const payload=await readFile(f.path)
 assert.equal(digest(payload),f.sha256)
 const {meta,files}=await unpack(new Blob([payload]))
 const jpg=names.map(()=>[])
 for(const frame of meta.frames){
  if(!frame.paths.CAM_F0)continue
  const row=data[n]
  assert.equal(frame.tick,row.tick)
  assert.equal(row.sid,String(meta.session))
  assert.equal(meta.part,row.part)
  for(const [j,key] of names.entries()){
   assert.equal(frame.paths[key],row.paths[key])
   if(n<N)jpg[j].push(files[row.paths[key]])
  }
  n++
 }
 for(const [j,key] of names.entries())await writeFile(dir+'/'+key+'.mjpg',Buffer.concat(jpg[j]),{flag:meta.part===1?'w':'a'})
}
assert.equal(n,N+1)
const stamp=i=>'0:'+String(Math.floor(i/600)).padStart(2,'0')+':'+String(Math.floor(i/10)%60).padStart(2,'0')+'.'+i%10+'0'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1440','PlayResY: 810','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF',red='8A89FF'
function line(x,y,msg,size=24,color=white,b=0,i=0,end=N){
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(24,16,'TaniWorld',34,mint,1)
line(211,20,'Market junction    /    Audi Q4 e-tron    /    REFe C1 with camera brake',26,white,1)
line(1010,21,'SIMULATION CLOCK    •    10 Hz',21,grey,1)
for(const [i,t] of ['LEFT     /     CAM_L0','REAR     /     CAM_B0','RIGHT     /     CAM_R0'].entries())line(24+320*i,584,t,17,grey,1)
line(1010,88,'01     STRATEGIC     /     6–30 s',21,mint,1)
line(1010,128,'Museum Turn to Palm Promenade',25,white,1)
line(1010,163,'Clear    /    dry road    /    afternoon',22,grey)
line(1010,279,'02     TACTICAL     /     2–6 s',21,mint,1)
line(1010,470,'03     OPERATIONAL     /     0–2 s',21,mint,1)
line(1010,676,'PLANNER',21,mint,1)
line(24,782,'Recorded four-camera input     /     Synthetic cabin audio     /     Playback at simulation time',19,grey)
for(let i=0;i<N;i++){
 const r=data[i],o=r.operational,t=r.tactical,s=r.strategic,p=r.planner
 const show=(y,msg,size,color,bold)=>line(1010,y,msg,size,color,bold,i,i+1)
 line(1314,16,stamp(i).slice(2,-1),29,white,1,i,i+1)
 const rotation=s.observed.heading_change_deg
 show(198,'Remaining distance     '+s.mission.remaining_m.toFixed(1)+' m',23)
 show(232,rotation==null?'No complete future checkpoint':s.observed.span_s+' s heading change     '+Math.abs(rotation).toFixed(1)+'° '+(rotation<0?'right':'left'),22,grey)
 show(315,'Command     '+(t.command==='right'?'Turn right':'Straight'),27,white,1)
 const light=t.signal?.colour
 show(354,light?'Signal     '+light.toUpperCase()+'     /     '+t.signal.stop_line_gap_m.toFixed(1)+' m to line':'Signal     No approach in range',22,light==='red'?red:light==='green'?mint:light==='amber'?amber:grey)
 show(388,'Observed speed pattern     '+(t.observed_2_6s.lon??'End of clip'),21)
 show(422,p?.camera_brake?.active?'Camera brake active':'Camera brake inactive',22,p?.camera_brake?.active?amber:grey)
 show(508,(o.v_ms*3.6).toFixed(1)+' km/h     /     '+o.ax_ms2.toFixed(2)+' m/s²',27,white,1)
 show(548,'Steer     '+(o.steer_right_rad*180/Math.PI).toFixed(1)+'°     /     Brake     '+Math.round(o.brake*100)+'%',22,grey)
 show(583,'Route error     '+t.risk.route_error_m.toFixed(2)+' m',25,t.risk.route_error_m>1.85?red:white,1)
 show(621,'Contacts     '+o.contacts,22,grey)
 show(715,'Direction score     '+p.ddc.toFixed(3),23)
 show(750,'Response     '+Math.round(p.latency_ms)+' ms',23,amber)
 if(i>=750)line(1010,782,'Missed exit     /     Test failed',20,red,1,i,i+1)
}
await writeFile(dir+'/labels.ass',ass)
const args=names.flatMap(name=>['-f','mjpeg','-framerate','10','-i',dir+'/'+name+'.mjpg'])
const filter='[1:v]scale=320:170[l];[2:v]scale=320:170[b];[3:v]scale=320:170[r];[l][b][r]hstack=inputs=3[row];[0:v]pad=960:546:0:0:color=0x101920[front];[front][row]vstack=inputs=2,pad=1440:810:24:62:color=0x101920,drawbox=x=993:y=62:w=423:h=714:t=fill:color=0x19262f,settb=1/1000,setpts=PTS+10,ass='+dir+'/labels.ass,setpts=PTS-10[out]'
const enc=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args,'-i','evidence/audio61-q4.wav','-filter_complex',filter,'-map','[out]','-map','4:a','-r','10','-c:v','libx264','-preset','veryfast','-threads','4','-crf','16','-pix_fmt','yuv420p','-af','volume=12dB','-c:a','aac','-b:a','192k','-movflags','+faststart',output],{windowsHide:true,stdio:'inherit'})
assert.equal(enc.status,0)
const check=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,sample_rate,channels','-of','json',output],{encoding:'utf8',windowsHide:true})
assert.equal(check.status,0)
const {streams}=JSON.parse(check.stdout)
assert.equal(Number(streams[0].nb_read_frames),N)
assert.equal(Number(streams[1].duration),80)
assert.equal(Number(streams[1].channels),2)
const result={sourceFrames:n,streams,sha256:digest(await readFile(output))}
await writeFile('evidence/label-film61.json',JSON.stringify(result,null,2))
console.log(result)
