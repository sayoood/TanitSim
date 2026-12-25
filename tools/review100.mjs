import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import fs from 'node:fs'

const json=f=>JSON.parse(fs.readFileSync('evidence/'+f+'.json'))
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const views=['entry','P1','P2','P3','lift','ramp','charge','CAM_F0','CAM_L0','CAM_R0','CAM_B0']
const before=json('tanit100-before'),after=json('tanit100-installed')
assert.equal(before.build,'TaniWorld 0.99.0')
assert.equal(after.build,'TaniWorld 0.100.0')
for(const [id,run] of [['before',before],['installed',after]]){
 assert.equal(run.glError,0)
 assert.deepEqual(run.errors,[])
 assert.equal(run.times.length,32)
 const times=run.times.slice().sort((a,b)=>a-b)
 assert.equal(run.p95,times[30])
 assert.equal(run.p50,(times[15]+times[16])/2)
 assert.equal(new Set(Object.values(run.photos)).size,views.length)
 for(const key of views){
  assert.equal(sha('evidence/tanit100-'+id+'-'+key+'.jpg'),run.photos[key])
  assert.notEqual(before.photos[key],after.photos[key])
 }
}
const film=json('film100'),movie='evidence/Tanit-Garage-100.mp4'
const [v,a]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',movie],{windowsHide:true})).streams
assert.equal(film.frames,1560)
assert.equal(+v.nb_frames,film.frames)
assert.equal(v.width,1920);assert.equal(v.height,1080)
assert.equal(v.r_frame_rate,'30/1');assert.equal(v.codec_name,'h264')
assert.equal(+v.duration,52)
assert.equal(a.channels,2);assert.equal(+a.sample_rate,48000)
assert.ok(Math.abs(+a.duration-52)<.025)
assert.deepEqual(film.errors,[])
assert.deepEqual(film.trials.map(t=>t.task),[2,11,6,9])
for(const item of film.trials){
 assert.ok(item.minimumSampled>0)
 assert.equal(item.contacts,0)
 assert.equal(item.parked,1)
}
execFileSync('ffmpeg',['-v','error','-xerror','-i',movie,'-f','null','-'],{windowsHide:true})
const pcm=execFileSync('ffmpeg',['-v','error','-i',movie,'-vn','-f','f32le','-'],{windowsHide:true,maxBuffer:32*1024*1024})
const samples=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4)
let power=0,peak=0,difference=0
for(let i=0;i<samples.length;i++){
 peak=Math.max(peak,Math.abs(samples[i]));power+=samples[i]**2
 if(i%2)difference+=Math.abs(samples[i]-samples[i-1])
}
assert.ok(peak>.03&&peak<1&&difference>100)
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 await page.goto(pathToFileURL(resolve('docs/garage-compare.html')).href)
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900})
  for(const name of views){
   await page.click('button[value="'+name+'"]')
   const dims=await page.evaluate(async()=>{
    await Promise.all([...document.images].map(img=>img.decode()))
    const size=img=>[img.naturalWidth,img.naturalHeight]
    return [document.body.scrollWidth,innerWidth,size(document.querySelector('#past')),size(document.querySelector('#current'))]
   })
   assert.ok(dims[0]<=dims[1])
   assert.deepEqual(dims[2],dims[3])
   if(name.startsWith('CAM_'))assert.deepEqual(dims[2],[960,512])
  }
  for(const percent of [0,100,50]){
   await page.click('button[data-cut="'+percent+'"]')
   assert.equal(await page.inputValue('input'),String(percent))
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
const results={movie:sha(movie),duration:+v.duration,frames:+v.nb_frames,stereoPeak:peak,rms:Math.sqrt(power/samples.length),viewPairs:views.length,widths:[1440,390],errors}
fs.writeFileSync('evidence/review100.json',JSON.stringify(results,null,2))
console.log(results)
