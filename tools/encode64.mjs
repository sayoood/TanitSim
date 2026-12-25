// Compare identical camera paths, retaining original real-time playback.
import {readFile,writeFile,copyFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const trim=process.argv.includes('--trim')
const road=trim||process.argv.includes('--road')
const revision=trim?'66':road?'65':'64'
const dir='comparison'+revision,output='evidence/TaniWorld-coachwork'+revision+'.mp4'
const names=['wagon','inspection','sensor','night','snow','env']
const {info,rows,errors}=JSON.parse(await readFile(dir+'/check.json'))
const reference=JSON.parse(await readFile('comparison64/ref.json'))
assert.deepEqual(errors,[])
assert.equal(rows.length,48);assert.equal(reference.rows.length,24)
let changed=0
for(let i=0;i<rows.length;i+=2){
 const a=rows[i],b=rows[i+1],ref=reference.rows[i/2]
 assert.equal(a.sha256,ref.sha256,a.file)
 for(const key of ['depth','instance']){
  assert.equal(a[key],ref[key],a.file)
  if(!trim)assert.equal(b[key],ref[key],b.file)
 }
 if(a.sha256!==b.sha256)changed++
 for(const sample of [a,b]){
  const path=dir+'/'+sample.file
  assert.equal(digest(await readFile(path)),sample.sha256)
  if(names.some(k=>sample.file.startsWith(k+'-')))await copyFile(path,'evidence/coachwork'+revision+'-'+sample.file)
 }
}
assert.equal(changed,24)
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const filter='[0:v]pad=972:512:0:0:color=0x101920[a];[a][1:v]hstack=inputs=2,pad=1972:678:20:96:color=0x101920,ass='+dir+'/vehicle.ass[out]'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1972','PlayResY: 678','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF'
function line(x,y,msg,size=24,color=white,b=0,i='00',end='12'){
 ass+='Dialogue: 0,0:00:'+i+'.00,0:00:'+end+'.00,Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(20,13,'TaniWorld',38,mint,1)
line(219,18,'Vehicle surfaces     /     Central Boulevard',29,white,1)
line(20,62,'ORIGINAL SCAN',23,amber,1)
line(992,62,road?'PAINT, GLASS AND LIGHT ROAD DUST':'SEPARATED MATERIALS',23,mint,1)
line(1462,23,'0.'+revision+'     /     960 × 512 per view     /     24 fps',23,grey,1)
line(20,626,'01     /     Parked wagon     /     Inspection camera moving around the rear quarter',26,white,1,'00','06')
line(20,626,'02     /     Drive-by     /     Calibrated right camera   CAM_R0',26,white,1,'06','12')
line(1442,628,trim?'Same pose and lighting, fitted rear plates':'Same pose, lighting and vehicle geometry',23,grey)
await writeFile(dir+'/vehicle.ass',ass)
const args=['scan','separated'].flatMap(name=>['-f','mjpeg','-framerate','24','-i',dir+'/'+name+'.mjpg'])
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...args,'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',output])
if(road){
 // A compact before and after rendered from the same raw comparison as the film.
 run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',output,'-frames:v','1','-vf','scale=1480:-2','-q:v','2','evidence/coachwork'+revision+'-pair.jpg'])
}
const {streams}=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',output]))
assert.equal(Number(streams[0].nb_read_frames),288)
assert.equal(Number(streams[0].duration),12)
const timings=[false,true].map(on=>{
 const t=info.timings.filter(s=>s.on===on).flatMap(s=>s.times).sort((a,b)=>a-b)
 const median=.5*(t[t.length/2-1]+t[t.length/2])
 return {on,n:t.length,median,p95:t[Math.ceil(t.length*.95)-1]}
})
const details={changed,referenceBuild:reference.info.build,streams,sha256:digest(await readFile(output)),timings,info,rows,reference:reference.rows}
await writeFile('evidence/coachwork'+revision+'-review.json',JSON.stringify(details,null,2))
console.log(changed,timings,info.clip,streams)
