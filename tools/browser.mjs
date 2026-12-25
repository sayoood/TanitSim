import {chromium} from 'playwright-core'
import {serve} from '../server.mjs'
import {once} from 'node:events'
export async function launch(width=1440,height=850,query='',setup=null,bootTimeoutMs=60000){
 const boot=Date.now()
 const server=serve(0);await once(server,'listening')
 const options={channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding']}
 const disk=process.argv.includes('--disk')
 const contextOptions={viewport:{width,height},acceptDownloads:true}
 const browser=disk?await chromium.launchPersistentContext('',{...options,...contextOptions}):await chromium.launch(options)
 const page=disk?browser.pages()[0]||await browser.newPage():await browser.newPage(contextOptions)
 page.on('pageerror',err=>console.error(err))
 page.on('console',msg=>{if(msg.type()!=='debug')console.log(msg.text().slice(0,2000))})
 page.on('requestfailed',req=>console.error('Load error',req.url().slice(0,200),req.failure()?.errorText))
 try{
  if(setup)await setup(page)
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+query)
  await page.waitForFunction(()=>window.ready,null,{timeout:bootTimeoutMs})
 }catch(err){
  console.error('Loading',await page.locator('#loading').textContent({timeout:1500}).catch(()=>null))
  await browser.close();server.close();throw err
 }
 console.log('Boot',Date.now()-boot,'ms',await page.evaluate(()=>{let gl=document.querySelector('#world').getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}))
 return {page,browser,close:async()=>{await browser.close();server.close()}}
}

