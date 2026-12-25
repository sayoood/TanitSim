import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],tag=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1504,910,'?test&vehicle=q4',p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.evaluate(async()=>{
  const {createSim,at,pilot,step}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {boulevard,laneCentre}=await import('./src/promenade.js')
  const v=lab.view,s=createSim(3,{egoModel:'q4',suspension:1})
  window.ride88=([index,lift,u])=>{
   if(index===3){
    s.cfg.cityScan=!!lift
    Object.assign(s.ego,at(u,1.85),{s:u,d:1.85})
    delete s.ego.u
    v.update(s,skies);v.show(s,skies,'front',droneDefault)
    return v.renderer.domElement.toDataURL('image/jpeg',.962).split(',')[1]
   }
   const e=s.ego
   if(u){const d=laneCentre(u,1);Object.assign(e,boulevard(u,d),{u,lateral:d})}
   else Object.assign(e,at(777,1.85),{s:777,d:1.85})
   v.update(s,skies);v.show(s,skies,u?'drone':'cabin',{...droneDefault,cabinIndex:index,lift,...(u?{side:1.45,back:5,height:2.4,tilt:9,fov:43}:{})})
   return v.renderer.domElement.toDataURL('image/jpeg',.942).split(',')[1]
  }
 })
 for(const [key,index,lift,u] of [['road',0,9],['low',0,-4],['high',0,16],['cockpit',1,0],['curb',0,0,124],['bend',0,0,493],['before',3,0,440],['scan',3,1,440],['inside',3,1,454],['exit',3,1,469]]){
  const shot=await page.evaluate(a=>window.ride88(a),[index,lift,u])
  await writeFile('evidence/cabin88-'+tag+'-'+key+'.jpg',Buffer.from(shot,'base64'))
 }
 await page.click('#rig')
 await page.selectOption('#suspension',{index:1})
 await page.fill('#seatLift','12')
 await page.evaluate(()=>document.activeElement.blur())
 await page.keyboard.press('Escape')
 await page.evaluate(()=>{lab.startTrip(9,8,'pilot',0);lab.render()})
 await page.click('#openMap')
 await page.click('#atlasFit')
 await page.screenshot({path:'evidence/cabin88-'+tag+'-map.png'})
 await page.click('#atlasPlus')
 await page.click('#atlasFollow')
 await page.mouse.move(1192,470)
 await page.mouse.down()
 await page.mouse.move(1100,514,{steps:5})
 await page.mouse.up()
 await page.mouse.wheel(0,-148)
 await page.screenshot({path:'evidence/cabin88-'+tag+'-zoom.png'})
 await page.keyboard.press('g')
 assert.ok(await page.locator('#atlas').isHidden())
 assert.equal(await page.locator('#lanes span').textContent(),'Right lane')
 await page.evaluate(()=>{lab.advance(20);lab.render()})
 const pose=await page.evaluate(()=>lab.state.ego.ride)
 console.log(tag,pose);assert.ok(Number.isFinite(pose.heave))
 assert.deepEqual(errors,[])
}finally{await close()}
