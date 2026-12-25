import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import assert from 'node:assert/strict'
const starts=[0,24,64,94,154,182,218,250,278,296,338,372,390,410,434]
const clips=[]
for(const [width,height,suffix] of [[1920,1080,''],[1280,720,'-720p']]){
 const file='evidence/TaniWorld-Business'+suffix+'.mp4'
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_chapters','-show_streams','-of','json',file],{windowsHide:true}))
 const [v,a]=info.streams
 assert.equal(v.width,width);assert.equal(v.height,height);assert.equal(v.codec_name,'h264')
 assert.equal(v.r_frame_rate,'30/1');assert.equal(+v.nb_frames,13680);assert.equal(+v.duration,456)
 assert.equal(a.codec_name,'aac');assert.equal(a.channels,2);assert.equal(+a.sample_rate,48000);assert.equal(+a.duration,456)
 assert.deepEqual(info.chapters.map(c=>+c.start_time),starts)
 const sha=createHash('sha256')
 for await(const buf of createReadStream(file))sha.update(buf)
 clips.push({file,size:+info.format.size,sha256:sha.digest('hex'),width,height})
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 await page.goto(pathToFileURL(resolve('docs/showcase.html')).href)
 const wait=async t=>page.waitForFunction(t=>{
  const v=document.querySelector('video')
  return v.readyState>=2&&v.currentTime>=t&&v.currentTime<t+2&&!v.seeking&&!v.error
 },t,{timeout:15000})
 await wait(0)
 await page.locator('video').evaluate(v=>v.muted=true)
 assert.equal(await page.locator('#chapters button').count(),15)
 for(const i of [1,3,6,7,9,8,2,4,5,10,11,12,13,14,15]){
  if(i===15||i<=10&&(i%2||i===10))await page.keyboard.press(i===15?'r':String(i%10))
  else await page.locator('#chapters button').nth(i-1).click()
  await wait(starts[i-1])
  assert.equal(await page.locator('#chapters button').nth(i-1).getAttribute('aria-current'),'true')
 }
 await page.locator('video').evaluate(v=>v.pause())
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:840})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 await page.locator('video').evaluate(v=>{v.src=document.querySelector('.links a').href;v.load()})
 await wait(0)
 assert.equal(await page.locator('video').evaluate(v=>v.videoWidth),1280)
 assert.deepEqual(errors,[])
 const {writeFileSync}=await import('node:fs');writeFileSync('evidence/moviecheck104.json',JSON.stringify({clips,starts},null,2));console.log(clips)
}finally{await browser.close()}
