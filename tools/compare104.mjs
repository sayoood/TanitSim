import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('cuts104',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1480,height:850}})
 page.on('pageerror',err=>errors.push(String(err)))
 await page.goto(new URL('../docs/orchard-compare.html',import.meta.url).href)
 await page.addStyleTag({content:'header,footer{display:none} h1{margin-top:0} body{width:98%}'})
 const proc=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-i','-','-pix_fmt','yuv420p','-preset','veryfast','-crf','12','-movflags','+faststart','cuts104/review.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const end=once(proc,'exit')
 try{
  for(const [index,lighting] of [[1,0],[2,1]]){
   await page.locator('nav button').nth(index).click()
   await page.locator('[data-hour]').nth(lighting).click()
   await page.evaluate(async()=>{window.scrollTo(0,0);await Promise.all(Array.from(document.images,img=>img.decode()))})
   const bottom=await page.locator('aside').evaluate(e=>e.getBoundingClientRect().bottom)
   assert.ok(bottom<850,'Panel clipped at '+bottom)
   let last=-1,buffer
   for(let frame=0;frame<360;frame++){
    const ease=k=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(k,0)))
    const v=Math.round(100-100*ease((frame-55)/120)+50*ease((frame-225)/70))
    if(v!==last){
     await page.locator('input').evaluate((el,val)=>{el.value=val;el.dispatchEvent(new Event('input'))},v)
     buffer=await page.screenshot({type:'jpeg',quality:98})
     last=v
    }
    if(!proc.stdin.write(buffer))await once(proc.stdin,'drain')
   }
   console.log('Recorded comparison',index,lighting)
  }
 }finally{proc.stdin.end()}
 assert.equal((await end)[0],0)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
