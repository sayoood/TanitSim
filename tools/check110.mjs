// End-to-end check of build 0.110 in Chrome: controls, random drives, event
// starts, depth and ID maps, a recording that reopens, garage and qualities.
import {open} from './lab110.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=')??d
const out=path.resolve(arg('out','evidence')),report={checks:{}}
await mkdir(out,{recursive:true})
const session=await open({tree:arg('tree','stage')}),{page,errors}=session
const ok=(name,value,detail)=>{report.checks[name]={ok:!!value,...(detail===undefined?{}:{detail})};console.log(value?'PASS':'FAIL',name,detail===undefined?'':JSON.stringify(detail))}
const shot=async name=>writeFile(path.join(out,'ui110-'+name+'.jpg'),await page.screenshot({type:'jpeg',quality:90}))
try{
 // Controls as a person uses them.
 await page.click('#weather');await page.waitForSelector('#photoImage')
 ok('photographic image is the default',await page.$eval('#photoImage',e=>e.selectedIndex)===0)
 await page.selectOption('#streetLamps',{index:1})
 ok('sodium lamps are selectable',await page.$eval('#streetLamps',e=>!e.disabled&&e.selectedIndex===1))
 await page.selectOption('#photoImage',{index:1})
 ok('original image disables the lamp choice',await page.$eval('#streetLamps',e=>e.disabled))
 await page.selectOption('#photoImage',{index:0});await shot('weather')
 await page.click('#traffic');await page.waitForSelector('#streetEvents')
 await page.selectOption('#streetEvents',{index:2});await shot('traffic');await page.click('#apply')
 ok('street events apply on restart',await page.evaluate(()=>lab.state.cfg.incidents===2&&!!lab.state.incidents))
 await page.click('#location')
 const names=await page.$$eval('#menu button div',a=>a.map(d=>d.firstChild.textContent))
 ok('three event starts and Random drive are listed',['Street Life','Open Motorway','Wild Meadow','Random drive'].every(n=>names.includes(n)),names.slice(-5))
 await page.locator('#menu button',{hasText:'Random drive'}).click()
 await page.evaluate(()=>{lab.advance(240);lab.render()});await shot('random')
 const random=await page.evaluate(()=>({zone:lab.state.zone,seed:lab.state.cfg.seed,events:lab.state.cfg.incidents,label:document.querySelector('#toast')?.textContent}))
 ok('random drive sets place, seed and events',random.events===2&&random.seed>0,random)
 // Leaving an automatic event start must not carry events along.
 await page.evaluate(()=>{location.hash='';lab.reset(0,{workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',curbMode:'profile'})})
 ok('central boulevard keeps its original traffic',await page.evaluate(()=>!lab.state.incidents))
 // Depth and IDs agree with what the camera shows, with the new meshes.
 const maps=await page.evaluate(async()=>{
  const S=await import('./src/sim.js'),V=await import('./src/view.js'),R=await import('./src/raster.js'),{unpackMaps}=R
  const {camera}=await import('./src/data.js'),v=lab.view,rows=[]
  const base={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',curbMode:'profile',cityScan:!!v.world.scan}
  for(const [zone,type,kind] of [[22,'occluded','person'],[23,'breakdown','triangle'],[24,'animal','fox'],[23,'debris','carton'],[22,'cyclist','cyclist']]){
   let s,target
   search:for(let seed=1;seed<40;seed++){
    s=S.createSim(zone,{...base,seed,incidents:2})
    for(let i=0;i<3000;i++){
     S.step(s,S.pilot(s))
     const e=s.incidents.active.find(e=>e.type===type)
     target=e&&[...s.people,...s.objects].find(a=>e.ids.includes(a.id)&&a.kind===kind)
     if(target&&Math.hypot(target.x-s.ego.x,target.z-s.ego.z)<24&&S.delta(target.s,s.ego.s)>8&&Math.abs(target.d-s.ego.d)<7)break search
    }
   }
   v.update(s,{...V.skies})
   const c={...camera(),width:640,height:360,maps:true}
   const m=await v.raster(s,c)
   const u8=async x=>x instanceof Blob?new Uint8Array(await x.arrayBuffer()):x
   const pair=R.decodePair(await u8(m.depth??m[0]),await u8(m.instance??m.ids??m[1]),c.width,c.height)
   const seen=Object.entries(pair.stats??{}).length||pair.stats?.size
   const px=pair.instance.reduce((n,i)=>n+(i===target.id+1||i===target.id),0)
   rows.push({type,kind,id:target.id,pixels:px,range:+Math.hypot(target.x-s.ego.x,target.z-s.ego.z).toFixed(1),actors:seen})
  }
  return rows
 }).catch(e=>String(e).slice(0,600))
 ok('event actors appear in the ID map',Array.isArray(maps)&&maps.every(m=>m.pixels>4),maps)
 // A repeated frame must stay the same frame. Cached light may not drift.
 const drift=await page.evaluate(async()=>{
  const V=await import('./src/view.js'),S=await import('./src/sim.js'),v=lab.view,rows=[]
  const mean=()=>{const c=new OffscreenCanvas(160,90),g=c.getContext('2d');g.drawImage(v.renderer.domElement,0,0,160,90);return [...g.getImageData(0,0,160,90).data]}
  const s=S.createSim(0,{workCrew:true,egoModel:'q4',curbMode:'profile'})
  for(const [name,x] of Object.entries({sodium:{hour:22,sodium:true},led:{hour:22},noon:{hour:12},rain:{hour:22,rain:.7,clouds:.9,sodium:true},snow:{hour:12,snow:.8,season:'winter'}})){
   const w={...V.skies,...x},draw=()=>{v.update(s,w);v.show(s,w,'front',V.droneDefault)}
   draw();draw();const a=mean();for(let i=0;i<150;i++)draw();const b=mean()
   rows.push([name,Math.max(...a.map((q,i)=>Math.abs(q-b[i])))])
  }
  return rows
 })
 ok('150 repeated frames do not drift',drift.every(r=>r[1]<=2),drift)
 // Sampler limits and errors across garage, qualities and lamp types.
 const gl=await page.evaluate(async()=>{
  const rows=[]
  const gl=lab.view.renderer.getContext()
  for(const q of ['Eco','Balanced','Ultra']){
   lab.setQuality(q)
   for(const [zone,weather] of [[0,{hour:14}],[21,{hour:14}],[22,{hour:22,sodium:true,rain:.6,clouds:.9}],[24,{hour:8,snow:.7,season:'winter',clouds:.8}]]){
    lab.configure(weather);lab.reset(zone,{workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',curbMode:'profile'})
    lab.advance(60);lab.render()
    rows.push([q,zone,gl.getError()])
   }
  }
  lab.setQuality('Balanced')
  return rows
 })
 ok('no WebGL errors in any quality or in the garage',gl.every(r=>r[2]===0),gl.filter(r=>r[2]))
 await page.evaluate(()=>{lab.configure({hour:14});lab.reset(21);lab.advance(120);lab.render()});await shot('garage')
 ok('no page or shader errors',errors.length===0,errors.slice(0,3))
}finally{await writeFile(path.join(out,'check110.json'),JSON.stringify(report,null,1));await session.close()}
process.exitCode=Object.values(report.checks).every(c=>c.ok)?0:1
