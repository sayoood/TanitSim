import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const dir='comparison69',output='evidence/TaniWorld-keyboard69.mp4'
const sides=['before',process.argv.includes('--installed')?'installed':'after']
const trials=await Promise.all(sides.map(async key=>JSON.parse(await readFile('evidence/keyboard69-'+key+'.json'))))
for(const [i,t] of trials.entries()){
 assert.deepEqual(t.errors,[])
 const file=await readFile(dir+'/turn-'+sides[i]+'.mjpg')
 const r=t.results[0]
 assert.equal(r.frames.length,240)
 let offset=0
 for(const hash of r.frames){
  const next=file.indexOf(Buffer.from([255,217]),offset)+2
  assert.ok(next>offset)
  assert.equal(digest(file.subarray(offset,next)),hash)
  offset=next
 }
 assert.equal(offset,file.length)
 for(const [j,test] of t.results.entries()){
  assert.deepEqual(test.events,trials[0].results[j].events)
  assert.equal(test.rows.at(-1).contacts,i===0?2:0)
 }
}
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const filter='[0:v]scale=960:540,pad=972:540:0:0:color=0x101920[a];[1:v]scale=960:540[b];[a][b]hstack=inputs=2,pad=1972:714:20:96:color=0x101920,ass='+dir+'/turn.ass[out]'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1972','PlayResY: 714','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF'
function line(x,y,msg,size=24,color=white,b=0,i=0,end=8){
 const stamp=t=>'0:00:0'+t.toFixed(2)
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(20,13,'TaniWorld',38,mint,1)
line(219,18,'Central Boulevard     /     Q4 right turn',29,white,1)
line(20,62,'BEFORE     /     0.68',23,amber,1)
line(992,62,'CORRECTED JUNCTION     /     0.69',23,mint,1)
line(1420,22,'Manual     /     Same keys and traffic     /     30 fps',24,grey,1)
for(let k=0;k<240;k++){
 const tick=420+2*k
 const a=k/30,b=(k+1)/30
 const key=tick>=541&&tick<595?'D    Turn right':tick>=610&&tick<675?'W    Accelerate':'Coast'
 line(820,16,'Keyboard      '+key,30,mint,1,a,b)
 for(let j=0;j<2;j++){
  const r=trials[j].results[0].rows.find(r=>r.tick===tick)
  const left=21+972*j
  line(left,654,(3.6*r.v).toFixed(1)+' km/h',29,white,1,a,b)
  line(left+180,657,r.metres.toFixed(1)+' m travelled',25,grey,0,a,b)
  const hint=r.hit?'Stopped by false road edge':tick<587?'Approaching the crossing':tick<650?'Turning onto the side street':'Clear of the intersection'
  line(left+490,654,hint,27,r.hit?amber:mint,1,a,b)
 }
}
await writeFile(dir+'/turn.ass',ass)
const args=sides.flatMap(name=>['-f','mjpeg','-framerate','30','-i',dir+'/turn-'+name+'.mjpg'])
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...args,'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',output])
const {streams}=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',output]))
assert.equal(Number(streams[0].nb_read_frames),240)
assert.equal(Number(streams[0].duration),8)
for(const [t,file] of [[3.71,'pair'],[6.15,'exit']]){
 run('ffmpeg',['-v','error','-y','-ss',String(t),'-i',output,'-frames:v','1','-vf','scale=1480:-2','-q:v','2','evidence/keyboard69-'+file+'.jpg'])
}
console.log(streams,digest(await readFile(output)))
