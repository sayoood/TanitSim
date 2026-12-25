// Exercise the installed server with real browser arrow events and a clean profile.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const get=async key=>JSON.parse(await readFile('evidence/'+key+'.json'))
const build='TaniWorld 0.86.1',production=process.argv.includes('--installed')
const {checks}=await get('key79-installed')
const pin=await get('pin79-installed')
import {launch} from './browser.mjs'
const browser=production?await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']}):null
const setup=production?null:await launch(1440,810,'?test&vehicle=q4')
const page=production?await browser.newPage({viewport:{width:1440,height:810}}):setup.page
const errors=[],results=[]
page.on('pageerror',err=>errors.push(String(err)))
const url='http://127.0.0.1:4173/?test&vehicle=q4'
try{
 if(production)await page.goto(url)
 await page.waitForFunction(()=>window.ready,null,{timeout:60000})
 assert.equal(await page.evaluate(async()=>(await import('./src/build.js')).build),build)
 for(const [name,ref] of Object.entries({...checks,pin})){
  if(results.length)await page.click('#reset')
  const actions={},rows=[]
  let last=0
  for(const sample of ref.rows){
   const f=await page.evaluate(n=>{
    lab.advance(n)
    if([8340,8478,8512,8580].includes(lab.state.tick))lab.render()
    const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
    return {tick:s.tick,model,x,z,v,h,throttle,steer,gear,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps,status:document.querySelector('#status').textContent}
   },sample.tick-last)
   for(const [key,value] of Object.entries(f)){
    if(key!=='status')assert.equal(value===0?0:value,sample[key],name+' '+key+' at '+sample.tick)
   }
   last=sample.tick
   rows.push(f)
   if(name==='standing72'&&(last===8340||last===8580)||name==='pin'&&[8478,8512].includes(last)){
    await page.screenshot({path:(production?'evidence/stop86-':'stop86-draft-')+last+'.jpg',quality:94})
   }
   for(const event of ref.keys[last]||[]){
    const key=({w:'ArrowUp',s:'ArrowDown',a:'ArrowLeft',d:'ArrowRight'})[event[1]]||event[1]
    actions[last]??=[]
    actions[last].push(event[0]+key)
    if(event[0]==='+')await page.keyboard.down(key)
    else await page.keyboard.up(key)
   }
  }
  assert.match(rows.find(f=>f.tick===8340).status,/Stopped in Drive.*↑ to move when clear/)
  const m=t=>rows.find(f=>f.tick===t).metres
  const delta=name==='standing72'?m(8580)-m(8340):name==='pin'?m(8610)-m(8550):m(8566)-m(8506)
  assert.ok(delta>(name==='standing72'?30:2))
  if(name==='standing72')assert.doesNotMatch(rows.find(f=>f.tick===8580).status,/Stopped in Drive/)
  if(name==='pin')assert.match(rows.find(f=>f.tick===8478).status,/Hold Z/)
  console.log(name,rows.length,delta,rows.at(-1).contacts)
  results.push({name,actions,delta,rows})
 }
 await page.click('#reset')
 const prompt=()=>page.evaluate(()=>{
  lab.advance(15);lab.render()
  return {status:document.querySelector('#status').textContent,metres:lab.state.meters}
 })
 await page.keyboard.down('ArrowRight')
 const steering=await prompt()
 assert.match(steering.status,/↑ to move/)
 await page.keyboard.up('ArrowRight')
 await page.keyboard.down('ArrowDown');await page.keyboard.down('ArrowUp')
 const braking=await prompt()
 assert.match(braking.status,/Brake held/)
 assert.equal(braking.metres,0)
 await page.keyboard.up('ArrowDown')
 const released=await prompt()
 assert.ok(released.metres>.08)
 await page.keyboard.up('ArrowUp')
 const prompts={steering,braking,released}
 console.log(prompts)
 assert.deepEqual(errors,[])
 await writeFile(production?'evidence/stop86.json':'stop86-draft.json',JSON.stringify({url,build,results,errors,prompts}))
}finally{if(production)await browser.close();else await setup.close()}
