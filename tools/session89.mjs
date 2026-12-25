import {readFileSync as file,writeFileSync as save,readdirSync as ls,existsSync as exists} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createSim,step,pilot} from '../src/sim.js'
import {wipe} from '../src/wipers.js'
import {soundFrame,initialMix} from '../src/audio.js'
import {audioRenderer,wavHeader} from '../src/audio-export.js'
import {unpack} from '../src/data.js'
import {decodePair} from '../src/raster.js'
import assert from 'node:assert/strict'
for(const f of ls('cuts89').filter(x=>x.endsWith('.json'))){
 const {spec,config,w,trace}=JSON.parse(file('cuts89/'+f))
 if(!spec||exists('cuts89/'+spec[0]+'.wav'))continue
 const [name,zone,start,sec,view]=spec,s=createSim(zone,config),render=audioRenderer(),mix=initialMix()
 const pcm=[Buffer.from(wavHeader(sec*48000))]
 for(const [tick,x,z] of trace){
  while(s.tick<tick){step(s,pilot(s));wipe(s,w)}
  assert.ok(Math.hypot(s.ego.x-x,s.ego.z-z)<1e-6)
  pcm.push(Buffer.from(render(soundFrame(s,w,view,mix),1600).buffer))
 }
 save('cuts89/'+name+'.wav',Buffer.concat(pcm))
 console.log(name,trace.length,s.contacts)
}
if(exists('cuts89/maps.mp4'))process.exit(0)
const {meta,files}=await unpack(new Blob([file('evidence/campus88.zip')]))
const frames=meta.frames.filter(a=>a.rasters?.front)
const render=(input,name,type)=>{
 const args=type==='raw'?['-f','rawvideo','-pix_fmt','rgb24','-s','640x360']:['-f','mjpeg']
 const p=spawnSync('ffmpeg',['-v','error','-y',...args,'-r','5','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','13','cuts89/'+name+'.mp4'],{input:Buffer.concat(input),windowsHide:true})
 assert.equal(p.status,0,String(p.stderr))
}
render(frames.map(f=>files[f.paths.front]),'rgb','jpeg')
const z=[],id=[]
for(const f of frames){
 const paths=f.rasters.front,{depth,instance}=decodePair(files[paths.depth],files[paths.instance],640,360)
 const a=Buffer.alloc(depth.length*3),b=Buffer.alloc(a.length)
 for(let i=0,k=0;i<depth.length;i++,k+=3){
  const n=instance[i]
  if(n){
   b[k]=74+(n*79)%181;b[k+1]=85+(n*37)%170;b[k+2]=92+(n*17)%163
  }else{b[k]=11;b[k+1]=23;b[k+2]=34}
  if(!depth[i])continue
  const t=Math.min(1,Math.log(1+depth[i]/200)/4.3)
  a[k]=Math.round(229*(1-t)**3+19);a[k+1]=Math.round(199*(1-t**1.5)+22);a[k+2]=Math.round(76+127*Math.sin(Math.PI*t))
 }
 z.push(a);id.push(b)
}
render(z,'maps','raw');render(id,'objects','raw')
