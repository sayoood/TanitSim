import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {scenarios,digest} from './cases.mjs'
import assert from 'node:assert/strict'
const dir='comparison52/'
const rule={
 follow:'Match one leader for 10 s     /     gap of 1–3 s     /     speed difference ≤ 1.5 m/s',
 turn:'Approach on a right command     /     cross on green     /     exit east on Palm Promenade',
 signal:'Hold below 0.10 m/s for 1 s on red before the line     /     cross on green     /     clear the junction',
 unmarked:'Cover 100 m on the right half of the 6.6 m road without edge or centre paint',
 bends:'Take the third exit through opposing bends     /     exceed 10°/s in both directions',
 circle:'Enter Orchard Circle     /     take the first exit     /     continue east beyond 40 m'
}
function label(r,c){
 switch(c.id){
  case 'signal':case 'turn':return r.margin>0?r.color.toUpperCase()+'     '+r.margin.toFixed(1)+' m to line':r.color.toUpperCase()+'     Beyond line'
  case 'unmarked':return 'Side margin    '+Math.min(r.divider,r.edge).toFixed(2)+' m'
  case 'follow':return r.leadValid?'Car 02   ·   GT    '+r.gap.toFixed(1)+' m     '+Math.round(r.leadSpeed*3.6)+' km/h':'Car 02   ·   Outside tracking window'
  default:return 'Yaw    '+r.degreesPerSecond.toFixed(1)+'°/s     '+(r.arc<20.23?'Circle':'Approach / exit')
 }
}
function outcome(r,c){
 const last={driving:'Time limit',impact:'Contact',offRoute:'Off route',arrived:'At rest',reached:'Gate crossed'}[r.status]||r.status
 let detail
 switch(c.id){
  case 'follow':detail=r.trackedSeconds.toFixed(1)+' s of matched following';break
  case 'signal':case 'turn':detail=r.redDwell.toFixed(1)+' s stopped on red    /    '+(r.crossColor?'line crossed on '+r.crossColor:'line not crossed');break
  case 'unmarked':detail=r.meters.toFixed(1)+' m travelled    /    '+r.minSideMargin.toFixed(2)+' m minimum side margin';break
  default:detail=r.checks.exited?'Correct exit verified':r.checks.entered?'No confirmed exit':'Did not enter the circle'
 }
 return last+'    /    '+detail
}
const stamp=i=>'0:'+String(Math.floor(i/600)).padStart(2,'0')+':'+String(Math.floor(i/10)%60).padStart(2,'0')+'.'+i%10+'0'
for(const [idx,c] of scenarios.entries()){
 if(!process.argv.includes('--all')&&!process.argv.includes(c.id))continue
 const t=JSON.parse(await readFile('evidence/case-'+c.id+'.json'))
 const p=JSON.parse(await readFile('evidence/capture-'+c.id+'.json'))
 const N=Math.max(t.refe.frames.length,t.pilot.frames.length)+30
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
 title(306,10,c.aim,40,white,1)
 title(30,64,rule[c.id],25,soft)
 title(1420,21,'A6 e-tron    /    C1 front    /    10 Hz',26,white)
 title(1420,63,'Simulation time     ·     60 Hz dynamics',23,soft)
 const args=['-v','error','-y']
 for(const [k,id] of ['refe','pilot'].entries()){
  const x=k*960+28,{frames,result:r}=t[id]
  const source=dir+c.id+'-'+id+'.mjpg'
  assert.equal(digest(await readFile(source)),k?p.sha256:t.refe.frontSHA256)
  if(k)assert.equal(p.frames,frames.length)
  args.push('-framerate','10','-f','mjpeg','-i',source)
  title(x,121,k?'Route pilot':'REFe   /   FP16 vision + FP32 planner',30,white,1)
  title(x+(k?213:497),125,k?'Simulator controller    ·    Separate run':'Recorded   ·   '+r.rtf.toFixed(2)+'× real time',22,soft)
  const end=frames.length
  for(let i=0;i<end;i++){
   const f=frames[i];assert.equal(f.tick,6*i)
   const row=(dx,dy,v,z=24,col=white,b=0)=>line(i,i+1,x+dx,dy,v,z,col,b)
   row(0,702,(f.tick/60).toFixed(1)+' s',30,mint,1)
   row(124,702,(f.v*3.6).toFixed(Math.abs(f.v)<1?1:0)+' km/h',30,white,1)
   row(300,703,f.nav.toUpperCase(),27,amber,1)
   row(485,704,label(f,c),25,white)
   row(0,751,'Travel    '+f.m.toFixed(1)+' m',23,soft)
   row(232,751,'Route error    '+f.error.toFixed(2)+' m',23,soft)
   row(528,751,'Brake    '+Math.round(f.brake*100)+'%',23,soft)
   row(720,751,f.ms==null?'Tick    '+f.tick:Math.round(f.ms)+' ms',23,soft)
  }
  line(end,N,x,703,r.pass?'PASSED':'FAILED',28,r.pass?mint:warm,1)
  line(end,N,x+157,703,outcome(r,c),25,white,1)
  line(end,N,x,751,'Final image held    ·    '+(r.tick/60).toFixed(2)+' s    ·    '+r.contacts+' contacts    ·    '+r.clamps+' clamps    ·    peak route error '+r.maxError.toFixed(2)+' m',23,soft)
  title(x,810,k?'Simulation baseline    /    Seed 42    /    Same start and destination':r.count+' replies    /    '+r.medianMs.toFixed(1)+' ms median    /    '+r.under100+' below 100 ms',23,soft)
 }
 const ass=dir+c.id+'.ass'
 await writeFile(ass,script)
 const filt=[t.refe,t.pilot].map((s,i)=>'['+i+':v]format=yuv420p,tpad=stop_mode=clone:stop='+(N-s.frames.length)+'[cam'+i+']').join(';')+
  ';[cam0][cam1]hstack=inputs=2,pad=1920:864:0:172:color=0x101a22,drawbox=x=0:y=105:w=1920:h=65:color=0x1b2b36:t=fill,drawbox=x=0:y=791:w=1920:h=1:color=0x3e515f:t=fill,settb=1/1000,setpts=PTS+10,ass='+ass+',setpts=PTS-10[out]'
 const path='evidence/TaniWorld-case52-'+c.id+'.mp4'
 const enc=spawnSync('ffmpeg',[...args,'-filter_complex',filt,'-map','[out]','-an','-r','10','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',path],{windowsHide:true,stdio:'inherit'})
 assert.equal(enc.status,0)
 const probe=spawnSync('ffprobe',['-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=nb_read_frames','-of','json',path],{encoding:'utf8',windowsHide:true})
 assert.equal(probe.status,0);assert.equal(Number(JSON.parse(probe.stdout).streams[0].nb_read_frames),N)
 console.log(path,N,digest(await readFile(path)))
}

