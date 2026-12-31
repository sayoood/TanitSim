// Pictures of the second world. Each shot drives the built-in pilot from a
// fixed seed, so the same command always returns the same picture.
//   node tools/lab111.mjs --only=de,cn --tag=a
// A shot is [name, site name, seconds, view, weather, options].
// options.at = [x east, y north, heading in degrees] places the ego.
import {pathToFileURL,fileURLToPath} from 'node:url'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url)),lab=path.join(here,'lab110.mjs')
import {existsSync} from 'node:fs'
const {open,project}=await import(pathToFileURL(existsSync(lab)?lab:path.resolve(here,'..','..','tools','lab110.mjs')).href)
export {open,project}
export const shots=[
 ['de-main','Little Germany',6,'front',{hour:14.2,clouds:.35}],
 ['de-drone','Little Germany',14,'drone',{hour:10.5,clouds:.3}],
 ['us-main','Little America',5,'front',{hour:16.2,clouds:.2}],
 ['us-drone','Little America',16,'drone',{hour:13,clouds:.3}],
 ['cn-main','Little China',5,'front',{hour:13.5,clouds:.5}],
 ['cn-night','Little China',12,'front',{hour:21.4,rain:.55,clouds:.9,fog:.12}],
 ['ring-day','Ring Motorway',8,'front',{hour:14,clouds:.4}],
 ['ring-drone','Ring Motorway',20,'drone',{hour:17.1,clouds:.3}],
 ['service','Service Area',12,'drone',{hour:12,clouds:.35}],
 ['ncap','NCAP City',10,'drone',{hour:11,clouds:.4}],
 ['race','Tanit Ring',14,'drone',{hour:15,clouds:.3}],
 ['de-people','Little Germany',20,'front',{hour:15,clouds:.4},{near:['person',5,14,4],cfg:{walkers:40,shopWalkers:20,robots:.3}}],
 ['cn-people','Little China',20,'front',{hour:11,clouds:.4},{near:['robot',5,16,5],cfg:{walkers:40,shopWalkers:20,robots:.3}}],
 ['offroad','Off-road Park',14,'drone',{hour:9.5,clouds:.3}]
]
export async function shoot(page,[name,site,seconds,view,weather,o={}]){
 return page.evaluate(async({name,site,seconds,view,weather,o})=>{
  const S=await import('./src/sim.js'),V=await import('./src/view.js'),v=lab.view
  const zone=S.zones.findIndex(z=>z.name===site),film=S.zones[zone].site?.startsWith('real:')
  // A filmed street: o.gate [road, end] is the passage the car comes from (src/ingo.js), else the first place of the film.
  if(film){await (await import('./src/real-world.js')).loadReal(S.zones[zone].site.slice(5));o.cfg={real:{replay:false},...o.cfg};if(o.gate){const I=await import('./src/ingo.js'),Q=await import('./src/site.js');o.cfg.start={...I.arrival(Q.siteWorld(S.zones[zone].site),{road:o.gate[0],end:o.gate[1]},9),zone}}}
  // o.day {date, clock, weather, seed}: sun, sky and lamps by the clock of the day.
  if(o.day){const d=(await import('./src/daytime.js')).dayAt({...o.day,t0:0},0);weather={...d,...weather}}
  const s=S.createSim(zone,{egoModel:o.model??'q4',seed:o.seed??42,smoothTraffic:true,density:32,...o.cfg})
  if(o.at){const net=s.world.net,B=await import('./src/body.js'),Q=await import('./src/site.js');Object.assign(s.ego,{x:net.origin.x+o.at[0],z:net.origin.z-o.at[1],h:o.at[2]*Math.PI/180,v:o.v??0});B.startBody(s.ego,(x,z,y)=>Q.groundAt(s.world,x,z,y));s.cars.length=0;s.people.length=0}
  if(s.site&&!s.site.real)s.site.weather={rain:0,snow:0,fog:0,wind:0,...weather}
  // o.place: [[what, metres ahead, lanes to the left, number, speed]], e.g. ['rig',30,0,40012,22].
  if(o.place){S.step(s,S.pilot(s));const T=await import('./src/traffic.js'),net=s.world.net;s.cars=s.cars.filter(c=>c.parked);for(const [as,d,left,id,v] of o.place){let lane=net.lanes[s.ego.site.lane],m=s.ego.site.m+d;for(let i=0;i<(left??0);i++)lane=lane.inner??lane;const path=s.site.path??[];for(let i=0;m>lane.length&&path[i]!=null;i++){m-=lane.length;lane=net.lanes[path[i]]}const c=T.addCar(s,lane,m,{as:as==='car'?undefined:as,...(as==='car'?{kind:'car'}:{}),...(id?{id}:{}),v:v??0,pinned:true});if(!c)console.warn('no place for',as,d)}}
  if(o.event){S.step(s,S.pilot(s));(await import('./src/matrix.js')).eventAhead(s,...o.event)}
  for(let i=0;i<seconds*60;i++)S.step(s,o.hold?{steer:0,throttle:0,brake:1}:{...S.pilot(s)})
  // o.near waits for road users ahead: [kind, least distance, most distance, sideways].
  if(o.near){const [kind,lo,hi,side]=o.near,e=s.ego;let i=0;const seen=()=>[...s.people,...s.cars].some(a=>{const dx=a.x-e.x,dz=a.z-e.z,f=dx*Math.sin(e.h)-dz*Math.cos(e.h),r=dx*Math.cos(e.h)+dz*Math.sin(e.h);return (a.kind===kind||a.model===kind)&&f>lo&&f<hi&&Math.abs(r)<side});while(!seen()&&i++<18000)S.step(s,{...S.pilot(s)});if(!seen())throw Error('no '+kind)}
  await v.prepareSite(s);if(film){const gone=await v.stage.whole();if(gone.length)console.warn('missing',gone.join())}
  const w={...V.skies,...weather};if(film)w.real=o.real??{follow:true,...(await import('./src/ingo.js')).ingoLook(w,w.sunTrue)}
  const draw=()=>{v.update(s,w);v.show(s,w,view,{...V.droneDefault,...o.drone})}
  const t0=performance.now();draw();const build=performance.now()-t0;await v.actors.ready();draw();if(film)for(let i=0;i<12;i++){await new Promise(r=>setTimeout(r,120));draw()}
  const url=v.renderer.domElement.toDataURL('image/jpeg',.95),i=v.renderer.info,gl=v.renderer.getContext(),px=new Uint8Array(4),times=[]
  for(let k=0;k<(o.timing??10);k++){const t=performance.now();draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);times.push(performance.now()-t)}
  if(times.length>40)times.splice(0,times.length>>1) // the clock of the GPU rises first
  times.sort((a,b)=>a-b)
  return {name,url,build,p50:times[times.length>>1],calls:i.render.calls,tris:i.render.triangles,stats:v.site?.stats,contacts:s.contacts,road:s.ego.site?.road,gl:gl.getError(),mem:i.memory}
 },{name,site,seconds,view,weather,o})
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,out=path.resolve(arg('out','.')),tag=arg('tag','s'),only=arg('only','')
 await mkdir(out,{recursive:true});const extra=arg('shot','');const many=arg('file',''),list=many?JSON.parse(await (await import('node:fs/promises')).readFile(many,'utf8')):extra?[JSON.parse(extra)]:shots.filter(s=>!only||only.split(',').some(o=>s[0].startsWith(o)))
 const session=await open({tree:arg('tree','.'),width:+arg('w',1600),height:+arg('h',900)});console.log('boot',session.bootMs)
 try{
  for(const shot of list){
   try{const {url,...row}=await shoot(session.page,shot);await writeFile(path.join(out,tag+'-'+row.name+'.jpg'),Buffer.from(url.split(',')[1],'base64'));console.log(row.name,'build',row.build.toFixed(0),'p50',row.p50.toFixed(1),'calls',row.calls,'tris',row.tris,JSON.stringify(row.stats),'road',row.road,'gl',row.gl,JSON.stringify(row.mem))}
   catch(e){console.log(shot[0],'FAILED',String(e).slice(0,900))}
  }
 }finally{await Promise.race([session.close(),new Promise(r=>setTimeout(r,20000))])}
 // A browser that does not answer to its closing must not hold the graphics card.
 process.exit(0)
}
