import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {scenarios,digest} from './cases.mjs'
import assert from 'node:assert/strict'
const pace54=process.argv.includes('--pace54')
const tires=process.argv.includes('--tires59')
const q4=tires||process.argv.includes('--q4-58')
const assist=q4||process.argv.includes('--assist57')
const guard=process.argv.includes('--guard56')
const fresh=process.argv.includes('--repeat58')
const repeat=fresh||process.argv.includes('--repeat55')
assert.ok(!fresh||!process.argv.includes('--repeat55'))
let repeatNote='Same settings and initial images     /     First camera and plan differences at 0.1 s'
if(fresh){
 const {comparison:{metrics:m}}=JSON.parse(await readFile('evidence/repeat58.json'))
 const first=key=>m[key].first==null?'matched':(m[key].first/60).toFixed(2)+' s'
 repeatNote='First difference     /     Cameras    '+first('images')+'      ·      Plan    '+first('trajectory')+'      ·      Controls    '+first('controls')+'      ·      Scene    '+first('state')
}
assert.ok(+assist + +guard + +repeat + +pace54 <= 1)
if(repeat&&!fresh){
 const pair=JSON.parse(await readFile('evidence/repeat55.json')).pairs['a-b']
 assert.equal(pair.images.first,6)
 assert.equal(pair.trajectory.first,6)
}
const dir=tires?'comparison59/q4/':q4?'comparison58/q4/':fresh?'comparison58/':assist?'comparison57/':guard?'comparison56/':repeat?'comparison55/':pace54?'comparison54pace/':'comparison54/'
const drives=[...scenarios,{id:'q4',aim:'Q4 to Canal Passage'}]
const rule={
 q4:'Cross the gate within 2.25 m, in the intended direction, without contact or emergency traffic clamps',
 follow:'Match one leader for 10 s     /     gap of 1–3 s     /     speed difference ≤ 1.5 m/s',
 turn:'Approach on a right command     /     cross on green     /     exit east on Palm Promenade',
 signal:'Hold below 0.10 m/s for 1 s on red before the line     /     cross on green     /     clear the junction',
 unmarked:'Cover 100 m on the right half of the 6.6 m road without edge or centre paint',
 bends:'Take the third exit through opposing bends     /     exceed 10°/s in both directions',
 circle:'Enter Orchard Circle     /     take the first exit     /     continue east beyond 40 m'
}
function label(r,c){
 switch(c.id){
  case 'q4':return 'To gate     '+r.remaining.toFixed(1)+' m'
  case 'signal':case 'turn':return r.margin>0?r.color.toUpperCase()+'     '+r.margin.toFixed(1)+' m to line':r.color.toUpperCase()+'     Beyond line'
  case 'unmarked':return 'Side margin    '+Math.min(r.divider,r.edge).toFixed(2)+' m'
  case 'follow':return r.leadValid?'Car 02   ·   GT    '+r.gap.toFixed(1)+' m     '+Math.round(r.leadSpeed*3.6)+' km/h':'Car 02   ·   Outside tracking window'
  default:return 'Yaw    '+r.degreesPerSecond.toFixed(1)+'°/s     '+(r.arc<20.23?'Circle':'Approach / exit')
 }
}
function outcome(r,c){
 const last=assist&&r.status==='impact'&&r.event?r.event:{driving:'Time limit',impact:'Contact',offRoute:'Off route',arrived:'At rest',reached:'Gate crossed'}[r.status]||r.status
 let detail
 switch(c.id){
  case 'q4':detail=r.meters.toFixed(1)+' m driven    /    '+(r.speed*3.6).toFixed(1)+' km/h final speed';break
  case 'follow':detail=r.trackedSeconds.toFixed(1)+' s of matched following';break
  case 'signal':case 'turn':detail=r.redDwell.toFixed(1)+' s stopped on red    /    '+(r.crossColor?'line crossed on '+r.crossColor:'line not crossed');break
  case 'unmarked':detail=r.meters.toFixed(1)+' m travelled    /    '+r.minSideMargin.toFixed(2)+' m minimum side margin';break
  default:detail=r.checks.exited?'Correct exit verified':r.checks.entered?'No confirmed exit':'Did not enter the circle'
 }
 return last+'    /    '+detail
}
const stamp=i=>'0:'+String(Math.floor(i/600)).padStart(2,'0')+':'+String(Math.floor(i/10)%60).padStart(2,'0')+'.'+i%10+'0'
for(const [idx,c] of drives.entries()){
 if(assist?!['signal','turn'].includes(c.id)||(!process.argv.includes('--all')&&!process.argv.includes(c.id)):guard?c.id!=='unmarked':repeat?c.id!=='turn':!process.argv.includes('--all')&&!process.argv.includes(c.id))continue
 const t=assist?JSON.parse(await readFile((tires?'evidence/tires59-':q4?'evidence/q4-58-':'evidence/assist57-')+c.id+'.json')):guard?JSON.parse(await readFile('evidence/road56.json')):repeat?{original:JSON.parse(await readFile(dir+'turn-original.json')),updated:JSON.parse(await readFile(dir+'turn-updated.json'))}:JSON.parse(await readFile((pace54?'evidence/fit54-':'evidence/quick54-')+c.id+'.json'))
 const N=Math.max(t.original.frames.length,t.updated.frames.length)+30
 const mint='A9E665',white='F8F5F0',soft='CCB79D',amber='7DBFFF',warm='8880FF'
 let script=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 864
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
 const line=(i,j,x,y,msg,size=24,color=white,b=0)=>{
  script+='Dialogue: 0,'+stamp(i)+','+stamp(j)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
 }
 const title=(x,y,msg,size,col,b)=>line(0,N,x,y,msg,size,col,b)
 title(30,18,'TANIWORLD    /    0'+(idx+1),26,mint,1)
 title(306,10,assist?(c.id==='turn'?'Market     /     Turn right':'Market     /     Stop and restart'):guard?'Stone Lane     /     Low-speed control':repeat?'Market right turn     /     Two fresh launches':c.aim,40,white,1)
 title(30,64,tires?'Two independent Q4 runs with the camera brake. T = throttle, B = brake. Signal colour and margin are ground truth.':assist?'Signal colour and line margin are ground truth. The brake reads the C1 front image and speed. T = throttle, B = brake.':repeat?repeatNote:rule[c.id],25,soft)
 title(1420,21,(q4||c.id==='q4'?'Q4':'A6')+' e-tron    /    C1 front    /    10 Hz',26,white)
 title(1420,63,'Simulation time     ·     60 Hz dynamics',23,soft)
 const args=['-v','error','-y']
 for(const [k,id] of ['original','updated'].entries()){
  const x=k*960+28,{frames,result:r}=t[id]
  const source=dir+c.id+'-'+id+'.mjpg'
  assert.equal(digest(await readFile(source)),t[id].frontSHA256)
  if(fresh){
   const {logs}=JSON.parse(await readFile('evidence/repeat58.json'))
   assert.deepEqual(t[id],{...logs[k],version:58})
  }

  args.push('-framerate','10','-f','mjpeg','-i',source)
  title(x,121,tires?(k?'Tire profile':'Body box'):assist?(k?'REFe + brake':'REFe alone'):guard?(k?'Revised chord':'First chord'):repeat?(k?'Launch B':'Launch A'):pace54?(k?'2 s fit':'Short horizon'):(k?'Updated REFe':'Original REFe'),30,white,1)
  title(x+245,125,'C1    /    FP16 vision + FP32 planner    /    Build 0.'+t[id].version+'    /    '+r.rtf.toFixed(2)+'×',22,soft)
  const end=frames.length
  for(let i=0;i<end;i++){
   const f=frames[i];assert.equal(f.tick,6*i)
   const row=(dx,dy,v,z=24,col=white,b=0)=>line(i,i+1,x+dx,dy,v,z,col,b)
   row(0,702,(f.tick/60).toFixed(1)+' s',30,mint,1)
   row(124,702,(f.v*3.6).toFixed(Math.abs(f.v)<1?1:0)+' km/h',30,white,1)
   row(300,703,f.nav.toUpperCase(),27,amber,1)
   row(485,704,label(f,c),25,white)
   if(assist&&f.camera){
    const o=f.camera
    const pedal=u=>u.brake>0?'B '+Math.round(u.brake*100)+'%':u.throttle>0?'T '+Math.round(u.throttle*100)+'%':'Coast'
    row(0,751,'Seen   '+o.color,23,soft)
    row(207,751,o.action.toUpperCase(),23,o.action==='release'?mint:o.brake>0?amber:soft,1)
    row(401,751,'REFe    '+pedal(o.raw),23,soft)
    row(648,751,'Applied    '+pedal(o),23,white,1)
    continue
   }
   row(0,751,'Travel    '+f.m.toFixed(1)+' m',23,soft)
   row(232,751,'Route error    '+f.error.toFixed(2)+' m',23,soft)
   row(528,751,'Brake    '+Math.round(f.brake*100)+'%',23,soft)
   row(720,751,f.ms==null?'Tick    '+f.tick:Math.round(f.ms)+' ms',23,soft)
  }
  line(end,N,x,703,r.pass?'PASSED':'FAILED',28,r.pass?mint:warm,1)
  line(end,N,x+157,703,outcome(r,c),25,white,1)
  line(end,N,x,751,'Final image held    ·    '+(r.tick/60).toFixed(2)+' s    ·    '+r.contacts+(r.contacts===1?' contact':' contacts')+'    ·    '+r.clamps+' clamps    ·    peak route error '+r.maxError.toFixed(2)+' m',23,soft)
  title(x,810,r.count+' replies    /    '+r.medianMs.toFixed(1)+' ms median    /    '+r.under100+' within 100 ms'+(repeat?'':'    /    '+t[id].stats.fullBrake+' full brake'),23,soft)
 }
 const ass=dir+c.id+'.ass'
 await writeFile(ass,script)
 const filt=[t.original,t.updated].map((s,i)=>'['+i+':v]format=yuv420p,tpad=stop_mode=clone:stop='+(N-s.frames.length)+'[cam'+i+']').join(';')+
  ';[cam0][cam1]hstack=inputs=2,pad=1920:864:0:172:color=0x101a22,drawbox=x=0:y=105:w=1920:h=65:color=0x1b2b36:t=fill,drawbox=x=0:y=791:w=1920:h=1:color=0x3e515f:t=fill,settb=1/1000,setpts=PTS+10,ass='+ass+',setpts=PTS-10[out]'
 const path=tires?'evidence/TaniWorld-tires59-'+c.id+'.mp4':q4?'evidence/TaniWorld-q4-58-'+c.id+'.mp4':fresh?'evidence/TaniWorld-repeat58.mp4':assist?'evidence/TaniWorld-assist57-'+c.id+'.mp4':guard?'evidence/TaniWorld-road56.mp4':repeat?'evidence/TaniWorld-repeat55.mp4':(pace54?'evidence/TaniWorld-fit54-':'evidence/TaniWorld-quick54-')+c.id+'.mp4'
 const enc=spawnSync('ffmpeg',[...args,'-filter_complex',filt,'-map','[out]','-an','-r','10','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',path],{windowsHide:true,stdio:'inherit'})
 assert.equal(enc.status,0)
 const probe=spawnSync('ffprobe',['-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=nb_read_frames','-of','json',path],{encoding:'utf8',windowsHide:true})
 assert.equal(probe.status,0);assert.equal(Number(JSON.parse(probe.stdout).streams[0].nb_read_frames),N)
 console.log(path,N,digest(await readFile(path)))
}
