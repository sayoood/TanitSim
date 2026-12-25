import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1700,994,'?test')
const events=[]
page.on('pageerror',err=>events.push(err.message))
const output='evidence/TaniWorld-analysis'
const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',output+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit'),timeline=[]
try{
 for(const [archive,camera,frames,label] of [['TaniWorld-session.tar','front',267,'Route pilot    /    7 clips'],['REFe-canal.zip','CAM_F0',241,'REFe C1    /    FP32']]){
  await page.setInputFiles('#upload',resolve('evidence/'+archive))
  await page.waitForFunction(()=>!!lab.clip&&!lab.clip.loading)
  await page.selectOption('#channel',camera)
  await page.waitForFunction(name=>lab.clip.channel===name,camera)
  if(!await page.locator('#truth').evaluate(el=>el.classList.contains('selected')))await page.click('#truth')
  await page.click('#inspect')
  await page.evaluate(label=>{
   document.getElementById('fps').textContent=label
   document.getElementById('toast').hidden=true
   document.querySelectorAll('button').forEach(el=>el.style.transition='none')
   window.renderReview=async time=>{
    const clip=lab.clip,rows=clip.rows
    let i=clip.index
    while(i<rows.length-1&&rows[i+1].time<=time+rows[0].time+1e-8)i++
    await lab.seek(i)
    lab.render()
    return {tick:clip.current.tick,sample:rows[clip.image].tick,part:rows[i].part||1,index:clip.index}
   }
  },label)
  await page.mouse.move(8,80)
  console.log(archive,frames)
  for(let i=0;i<frames;i++){
   const stamp=await page.evaluate(t=>window.renderReview(t),i/20)
   if(stamp.sample>stamp.tick)throw Error('Incorrect sample')
   timeline.push({archive,seconds:i/20,...stamp})
   const image=await page.screenshot({type:'jpeg',quality:94})
   if(i===192)await writeFile(output+'-'+camera+'.jpg',image)
   if(!ff.stdin.write(image))await once(ff.stdin,'drain')
  }
  await page.click('#exit')
 }
 ff.stdin.end()
 const [code]=await done
 assert.equal(code,0);assert.deepEqual(events,[])
 await writeFile('evidence/analysis-movie.json',JSON.stringify(timeline,null,2))
 console.log('Encoded',timeline.length,'browser frames')
}finally{if(!ff.stdin.writableEnded)ff.stdin.end();await close()}
