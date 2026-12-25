// Append a measurement strip outside the original 1280 × 720 browser view.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const edition=process.argv.includes('--build79')?79:process.argv.includes('--build78')?78:76
const out='evidence/TaniWorld-keys'+edition+'.mp4',sha=b=>createHash('sha256').update(b).digest('hex')
const label=process.argv.includes('--installed')?'installed':'stage'
const {checks,build}=JSON.parse(await readFile('evidence/key'+edition+'-'+label+'.json'))
const ref=JSON.parse(await readFile('evidence/key74-installed.json'))
const mint='D3E657',grey='C7B6A8',white='FBF6F0',amber='7DC0FF'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1280','PlayResY: 864','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,0,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
const fps=20,stamp=i=>'0:00:'+((i/fps).toFixed(2)).padStart(5,'0')
function line(i,end,x,y,msg,size=24,color=white,b=0){
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
let at=0
const blocks=[]
for(const [name,test] of Object.entries(checks)){
 const reverse=name==='recover73'
 const source=await readFile('key'+edition+'-'+label+'-'+name+'.mjpg')
 const rows=test.rows.filter(r=>r.tick>=8340)
 assert.deepEqual(test.rows,ref.checks[name].rows)
 assert.equal(rows.length,test.digests.length)
 let k=0
 for(const [j,h] of test.digests.entries()){
  const next=source.indexOf(Buffer.from([255,217]),k)+2
  assert.ok(next>k);assert.equal(sha(source.subarray(k,next)),h)
  assert.equal(rows[j].tick,8340+2*j)
  k=next
 }
 assert.equal(k,source.length)
 blocks.push(source)
 const end=at+rows.length
 line(at,end,26,10,'TaniWorld',32,mint,1)
 line(at,end,205,13,reverse?'02    Real tire contact    /    Reverse and stop':'01    Clear tires    /    Complete the right turn',26,white,1)
 line(at,end,1015,16,'Q4    /    0.'+edition+'    /    2⁄3 speed',21,grey)
 const held=new Set()
 let tap=-Infinity
 for(const [j,r] of rows.entries()){
  const i=at+j
  for(const a of test.keys[r.tick]||[]){
   if(a==='+x')tap=i
   if(a[0]==='+')held.add(a[1]);else held.delete(a[1])
  }
  const action=!reverse?r.tick<8430?'Accelerate':r.tick<8452?'Steer right':'Release steering':
   r.tick<8394?'Accelerate':r.tick<8416?'Steer into curb':r.tick<8476?'Release throttle':r.tick<8506?'Select reverse':
   r.tick<8566?'Back away':r.tick<8600?'Brake to rest':'Select drive'
  line(i,i+1,26,798,action,27,white,1)
  for(const [idx,key] of ['w','d','s','x'].entries()){
   const active=held.has(key)||key==='x'&&i-tap<7
   line(i,i+1,277+55*idx,797,'[ '+key.toUpperCase()+' ]',26,active?mint:grey,+active)
  }
  line(i,i+1,525,797,(r.gear<0?'R':'D')+'     '+Math.abs(r.v*3.6).toFixed(1)+' km/h',26,white,1)
  line(i,i+1,782,797,r.contacts+' contact'+(r.contacts===1?'':'s'),26,r.contacts?amber:mint,1)
  line(i,i+1,1035,797,'Trip    '+r.metres.toFixed(2)+' m',26,white,1)
 }
 at=end
}
await writeFile('key'+edition+'.ass',ass)
await writeFile('key'+edition+'-both.mjpg',Buffer.concat(blocks))
function run(cmd,args){
 const r=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
run('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate',String(fps),'-i','key'+edition+'-both.mjpg',
 '-vf','pad=1280:864:0:56:color=0x101920,ass=key'+edition+'.ass','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),at)
await writeFile('evidence/keys'+edition+'-video.json',JSON.stringify({build,label,sha256:sha(await readFile(out)),info,simulationFrameRate:30},null,2))
console.log(info)
