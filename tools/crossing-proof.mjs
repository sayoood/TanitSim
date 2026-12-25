// Verify each recorded sample before composing the camera and driving evidence.
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const mint='CAED72',grey='CABAAC',white='FBF6F0',amber='80C0FF'
const get=async name=>JSON.parse(await readFile('evidence/'+name+'.json'))
const stamp=i=>'0:00:'+(i/30).toFixed(2).padStart(5,'0')
function sheet(){
 let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1440','PlayResY: 960','ScaledBorderAndShadow: yes','[V4+ Styles]',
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


import {chromium} from "playwright-core"
const revision=process.argv[2]
assert.match(revision,/^[1-9][0-9]{1,3}$/)
const stem="crossing"+revision
if(!process.argv.includes("--film")){
const {results,build}=JSON.parse(await readFile('evidence/arrows'+revision+'.json'))
assert.equal(build,'TaniWorld 0.'+revision+'.0')
const url='http://127.0.0.1:4173/?test&vehicle=q4'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1440,height:874}})
const errors=[],video=[],frames=[]
page.on('pageerror',e=>errors.push(String(e)))
try{
 await page.goto(url)
 await page.waitForFunction(()=>window.ready,null,{timeout:75000})
 assert.equal(await page.evaluate(async()=>(await import('./src/build.js')).build),build)
 for(const {name,actions,rows} of results){
  if(frames.length)await page.click('#reset')
  let last=0,start=0
  const keys=new Set()
  for(const sample of rows){
   const {row,canvas,w,h}=await page.evaluate(n=>{
    lab.advance(n)
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    const canvas=s.tick>=8340?lab.raw().split(',')[1]:null
    const world=document.getElementById('world')
    return {row:{tick:s.tick,model,x,z,v,h,throttle,steer,gear,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps},canvas,w:world.width,h:world.height}
   },sample.tick-last)
   for(const [k,v] of Object.entries(row))assert.equal(v===0?0:v,sample[k],k+' at '+sample.tick)
   last=sample.tick
   if(last===8340)start=row.metres
   if(canvas){
    const data=Buffer.from(canvas,'base64')
    video.push(data)
    frames.push({name,...row,travel:row.metres-start,held:[...keys],sha256:digest(data),width:w,height:h})
   }
   for(const change of actions[last]||[]){
    const key=change.slice(1)
    if(change[0]==='+'){await page.keyboard.down(key);keys.add(key)}
    else{await page.keyboard.up(key);keys.delete(key)}
   }
  }
  assert.equal(keys.size,0)
  console.log(name,frames.length,frames.at(-1).width,frames.at(-1).height)
 }
 assert.deepEqual(errors,[])
 assert.equal(frames.length,428)
 const raw=Buffer.concat(video)
 await writeFile(stem+'.mjpg',raw)
 await writeFile('evidence/'+stem+'.json',JSON.stringify({url,build,sha256:digest(raw),frames,errors}))
}finally{await browser.close()}
}
const {frames,sha256}=await get(stem)
const b=await readFile(stem+'.mjpg')
assert.equal(digest(b),sha256)
split(b,frames.map(f=>f.sha256))
const {line,save}=sheet()
const title={standing72:'01     Turning from the crossing',recover73:'02     Front tyre at the curb',pin:'03     Rear tyre at the curb'}
const key=k=>({ArrowUp:'Up',ArrowRight:'Right',ArrowDown:'Down',z:'Z'}[k]||k)
for(const [i,f] of frames.entries()){
 const {tick:t,name:n}=f
 const stage=n==='standing72'?0:n==='recover73'?1:2
 const msg=!stage?'Full throttle test    /    The car exceeds the 50 km/h limit':
   !f.contacts?'Tight turn    /    Same starting position':
   f.gear===1&&t<8478?'Stopped at curb    /    Tap X at rest for reverse':
   f.gear===1?'Back in Drive    /    No reset':
   stage===2&&t<8512?'Reverse selected    /    Hold Z to align when prompted':
   f.v===0&&t<8600?'Check behind    /    Up to reverse':
   f.held.includes('ArrowDown')?'Brake to rest    /    Tap X for Drive':'Reversing    /    Wheel angle held'
 line(i,i+1,28,14,title[n],33,white,1)
 line(i,i+1,940,20,'Central Boulevard    /    Q4    /    0.'+revision+'    /    '+((t-8340)/60).toFixed(2)+' s',24,mint)
 line(i,i+1,28,884,msg,26,white,1)
 line(i,i+1,28,922,'Keyboard test    /    From 02:19 simulation time    /    '+f.contacts+' contact'+(f.contacts===1?'':'s'),22,grey)
 line(i,i+1,929,885,(f.gear===1?'D':'R')+'      '+(Math.abs(f.v)*3.6).toFixed(1)+' km/h',29,mint,1)
 line(i,i+1,1160,885,f.held.length?f.held.map(key).join(' + '):'Keys released',29,f.held.length?mint:grey,1)
}
await save(stem)
const out='evidence/TaniWorld-'+stem+'.mp4'
run('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate','30','-i',stem+'.mjpg','-vf',
 'scale=1440:810:force_original_aspect_ratio=decrease,pad=1440:960:(ow-iw)/2:60+(810-ih)/2:color=0x101920,ass='+stem+'.ass','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),428)
await writeFile('evidence/'+stem+'-video.json',JSON.stringify({input:sha256,sha256:digest(await readFile(out)),info},null,2))
console.log(info)
