// A synchronized view of actual front sensor inputs. Validate every JPEG
// against the hash taken in the browser alongside the other three views.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const paint=process.argv.includes('--paint60')
const dir=paint?'comparison60/paint/':'comparison59/fork/'
await mkdir(dir,{recursive:true})
const {arms,split}=JSON.parse(await readFile(paint?'evidence/paint60.json':'evidence/fork59.json'))
const pair=paint?['dashed','solid']:['distance','heading']
const [a,b]=pair.map(key=>arms[key].rows[0])
assert.deepEqual(a.pose,b.pose)
if(paint)assert.notDeepEqual(a.hashes,b.hashes)
else assert.deepEqual(a.hashes,b.hashes)
const N=Math.max(...Object.values(arms).map(a=>a.rows.length))+35
const stamp=i=>'0:'+String(Math.floor(i/600)).padStart(2,'0')+':'+String(Math.floor(i/10)%60).padStart(2,'0')+'.'+i%10+'0'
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

title(30,18,paint?'TANIWORLD    /    60':'TANIWORLD    /    59',26,mint,1)
title(315,10,paint?'Market     /     Can markings reduce drift?':'Market     /     When to end the turn command',39,white,1)
title(30,63,paint?'Same Q4 pose at 37.2 s. REFe sees new images in each run. Both receive the same straight instruction.':'Same Q4 state and four camera inputs at 37.2 s. Each run then uses fresh REFe decisions and sensor images.',25,soft)
title(1472,20,'C1 front    /    10 Hz',26,white,1)
title(1472,63,'FP16 vision    /    FP32 planner',23,soft)
const args=['-v','error','-y'],pads=[]
for(const [k,id] of pair.entries()){
 const {summary:s,rows}=arms[id],x=30+960*k,end=rows.length
 const src=dir+id+'.mjpg',data=await readFile(src)
 let offset=0
 title(x,121,paint?(k?'Directional markings':'Original markings'):k?'Hold right until aligned':'Switch at junction boundary',30,white,1)
 title(x+464,125,paint?(k?'Solid centre and worn arrows':'Dashed centre'):k?'80° heading or two more wheelbases':'Original navigation timing',23,soft)
 for(const [i,r] of rows.entries()){
  const eoi=data.indexOf(Buffer.from([255,217]),offset)
  assert.ok(eoi>=offset)
  assert.equal(digest(data.subarray(offset,eoi+2)),r.hashes[0])
  offset=eoi+2
  assert.equal(r.tick,split+6*i)
  const {pose:p}=r
  const label=(dx,y,msg,size=24,color=white,b=0)=>line(i,i+1,x+dx,y,msg,size,color,b)
  label(0,702,(r.tick/60).toFixed(1)+' s',30,mint,1)
  label(133,702,r.nav.toUpperCase(),29,amber,1)
  label(320,703,'Heading   '+(p.h*180/Math.PI).toFixed(1)+'°',26)
  label(620,703,'Route error   '+p.error.toFixed(2)+' m',26,p.error>=1.85?warm:white,1)
  label(0,751,'Speed   '+(3.6*p.v).toFixed(1)+' km/h',23,soft)
  label(266,751,'East   '+p.x.toFixed(2)+' m',23,soft)
  label(507,751,'Steering   '+(r.applied.steer*100).toFixed(1)+'%',23,soft)
  label(775,751,Math.round(r.ms)+' ms',23,soft)
 }
 assert.equal(offset,data.length)
 line(end,N,x,701,s.pass?'PASSED':'FAILED',30,s.pass?mint:warm,1)
 line(end,N,x+166,702,'Peak error   '+s.maxError.toFixed(2)+' m      /      East   '+s.peakX.toFixed(2)+' m',27,white,1)
 line(end,N,x,750,'Last image held     /     '+(s.status==='driving'?'Time limit':s.status)+'     /     '+s.contacts+' contacts     /     '+s.clamps+' traffic clamps',24,soft)
 title(x,810,end+' fresh decisions    /    '+s.right+' right    /    '+s.median.toFixed(1)+' ms median    /    '+s.under100+' within 100 ms',23,soft)
 args.push('-framerate','10','-f','mjpeg','-i',src)
 pads.push('['+k+':v]format=yuv420p,tpad=stop_mode=clone:stop='+(N-end)+'[cam'+k+']')
}
const ass=dir+'fork.ass',path=paint?'evidence/TaniWorld-paint60.mp4':'evidence/TaniWorld-fork59.mp4'
await writeFile(ass,script)
const filter=pads.join(';')+';[cam0][cam1]hstack=inputs=2,pad=1920:864:0:172:color=0x101a22,drawbox=x=0:y=105:w=1920:h=65:color=0x1b2b36:t=fill,drawbox=x=0:y=791:w=1920:h=1:color=0x3e515f:t=fill,settb=1/1000,setpts=PTS+10,ass='+ass+',setpts=PTS-10[out]'
const enc=spawnSync('ffmpeg',[...args,'-filter_complex',filter,'-map','[out]','-an','-r','10','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',path],{windowsHide:true,stdio:'inherit'})
assert.equal(enc.status,0)
const probe=spawnSync('ffprobe',['-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=nb_read_frames','-of','json',path],{encoding:'utf8',windowsHide:true})
assert.equal(probe.status,0)
assert.equal(Number(JSON.parse(probe.stdout).streams[0].nb_read_frames),N)
console.log(path,N,digest(await readFile(path)))
