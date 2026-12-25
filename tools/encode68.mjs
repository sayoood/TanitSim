import {readFile,writeFile,copyFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const dir='comparison68',output='evidence/TaniWorld-headlamps68.mp4'
const report=JSON.parse(await readFile('evidence/lights68.json'))
assert.deepEqual(report.errors,[])
assert.equal(report.rows.length,60)
for(const r of report.rows)for(const which of ['new','old'])assert.equal(digest(await readFile(dir+'/'+r.mode+'-'+r.i+'-'+which+'.jpg')),r[which].rgb)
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
function line(x,y,msg,size=24,color=white,b=0,i='00',end='09'){
 ass+='Dialogue: 0,0:00:'+i+'.00,0:00:'+end+'.00,Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}

line(20,13,'TaniWorld',38,mint,1)
line(219,18,'Headlamps     /     Central Boulevard',29,white,1)
line(20,62,'BEFORE     /     0.66',23,amber,1)
line(992,62,'FITTED OPTICS     /     0.68',23,mint,1)
line(1476,23,'Angle sweep     /     960 × 512 per view     /     24 fps',23,grey,1)
line(20,626,'01     /     Station wagon     /     Daylight',26,white,1,'00','03')
line(20,626,'02     /     Black sedan     /     Right indicator on, then off',26,white,1,'03','06')
line(20,626,'03     /     Delivery van     /     Dipped beams with glare',26,white,1,'06','09')
line(1442,628,'Same pose, light and camera calibration',23,grey)
await writeFile(dir+'/vehicle.ass',ass)
const args=['old','fitted'].flatMap(name=>['-f','mjpeg','-framerate','24','-i',dir+'/'+name+'.mjpg'])
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...args,'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',output])
const {streams}=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',output]))
assert.equal(Number(streams[0].nb_read_frames),216)
assert.equal(Number(streams[0].duration),9)
for(const [t,file] of [[2.3,'pair'],[4.4,'turn'],[7,'night']]){
 run('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',String(t),'-i',output,'-frames:v','1','-vf','scale=1480:-2','-q:v','2','evidence/headlamps68-'+file+'.jpg'])
}
for(const mode of ['day','night','right'])run('ffmpeg',['-v','error','-y','-i',dir+'/'+mode+'-%d-new.jpg','-vf','crop=628:330:166:176,tile=2x3:padding=6:color=0x101920','-frames:v','1','-q:v','2','evidence/headlamps68-'+mode+'-fleet.jpg'])
await copyFile(dir+'/base.json','evidence/headlamps68-reference.json')
console.log(streams,digest(await readFile(output)))
