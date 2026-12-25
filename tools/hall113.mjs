// Pictures of TanitRLGym in TaniWorld, exact frames with the robots at a chosen time.
//   TANI_MODULES=F:/tmp/tanitsim/node/node_modules node tools/hall113.mjs --out=docs/notes-113/hall --only=gate,aisle
// A shot is [name, ego [x east, y north, heading deg, speed], view, weather, options]. Heading 0 looks north, towards the big wall.
// options: seconds (robot time before the picture), drone {side,height,back,tilt,yaw,fov}, cabin (index), quality, w, h
import {pathToFileURL,fileURLToPath} from 'node:url'
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
const here=path.dirname(fileURLToPath(import.meta.url))
const {open}=await import(pathToFileURL(path.join(here,'lab111.mjs')).href)
export const places={
 road:[150,872,0],court:[150,915,0],gate:[150,952,0],aisle:[150,990,0],wall:[150,1030,0],loop:[173.15,1000,180],exit:[173.15,955,180]
}
export const shots=[
 ['far',[150,640,0],'drone',{hour:13.5,clouds:.25},{seconds:-1,truth:true,drone:{side:5,height:3,back:30,tilt:6,fov:58}}],
 ['outside-day',[150,920,0],'drone',{hour:13.5,clouds:.25},{seconds:0,drone:{side:5,height:3,back:30,tilt:6,fov:58},truth:true}],
 ['outside-night',[150,920,0],'drone',{hour:22,clouds:.2},{seconds:0,drone:{side:6,height:3.2,back:30,tilt:6,fov:58}}],
 ['outside-dusk',[150,920,0],'drone',{hour:18.1,clouds:.1},{seconds:0,drone:{side:5,height:3,back:30,tilt:6,fov:58}}],
 ['gate',[150,946,0],'drone',{hour:13.5,clouds:.25},{seconds:0,drone:{side:-1.2,height:2.0,back:8,tilt:2,fov:60}}],
 ['aisle',[150,990,0],'front',{hour:13.5,clouds:.25},{seconds:6,truth:true}],
 ['above-rows',[150,1000,0],'drone',{hour:13.5,clouds:.25},{seconds:6,drone:{side:0,height:7.4,back:14,tilt:30,fov:70}}],
 ['cabin',[150,1012,0],'cabin',{hour:13.5,clouds:.25},{seconds:6}]
]
export async function shoot(page,[name,ego,view,weather,o={}]){
 return page.evaluate(async({name,ego,view,weather,o})=>{
  const S=await import('./src/sim.js'),V=await import('./src/view.js'),B=await import('./src/body.js'),Q=await import('./src/site.js'),v=lab.view
  const zone=S.zones.findIndex(z=>z.name==='TanitRLGym'),s=S.createSim(zone,{egoModel:'q4',seed:5,smoothTraffic:true,density:0,walkers:0,...o.cfg})
  const net=s.world.net;Object.assign(s.ego,{x:net.origin.x+ego[0],z:net.origin.z-ego[1],h:ego[2]*Math.PI/180,v:ego[3]??0});B.startBody(s.ego,(x,z,y)=>Q.groundAt(s.world,x,z,y))
  for(let i=0;i<30;i++)S.step(s,{steer:0,throttle:0,brake:1})
  await v.prepareSite(s)
  const w={...V.skies,photo:true,...weather},draw=()=>{v.update(s,w);v.show(s,w,view,{...V.droneDefault,...o.drone,cabinIndex:o.cabin??0})}
  draw();await v.actors.ready();draw()
  const hall=v.gymHall;let robots=null
  if(o.seconds!=null&&o.seconds>=0&&o.robots!==false&&view!=='none'){
   try{
    hall.setQuality(o.quality??'Balanced');await hall.prepare()
    for(let t=0;t<(o.seconds||0);t+=.5)await hall.advance(.5)
    await hall.advance(.02);robots=hall.stats
   }catch(e){robots='no robots: '+e.message}
  }
  for(let i=0;i<4;i++)draw()
  const gl=v.renderer.getContext(),px=new Uint8Array(4),times=[]
  for(let k=0;k<6;k++){const t=performance.now();draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);times.push(performance.now()-t)}
  times.sort((a,b)=>a-b)
  let truth=null
  if(o.truth){try{const D=await import('./src/data.js'),Ra=await import('./src/raster.js'),cw=480,ch=270,c={...D.camera(),width:cw,height:ch,fov:80,right:0,up:1.46,forward:1.25,yaw:0,pitch:-3,roll:0,maps:true}
   const b=async x=>x instanceof Blob?new Uint8Array(await x.arrayBuffer()):x,m=await v.raster(s,c),pr=Ra.decodePair(await b(m.depth),await b(m.instance),cw,ch);let ids=new Set(),n=0;for(const q of pr.instance){if(q){ids.add(q);n++}}truth={labelled:n/pr.instance.length,ids:ids.size}}catch(e){truth='failed: '+String(e.message??e).slice(0,160)}}
  draw()// the browser clears the canvas while the truth is awaited
  const url=v.renderer.domElement.toDataURL('image/jpeg',.93),i=v.renderer.info
  return {name,url,p50:times[times.length>>1],calls:i.render.calls,tris:i.render.triangles,robots,truth,contacts:s.contacts,gl:gl.getError()}
 },{name,ego,view,weather,o})
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,out=path.resolve(arg('out','.')),only=arg('only',''),file=arg('file','')
 await mkdir(out,{recursive:true})
 const list=file?JSON.parse(await (await import('node:fs/promises')).readFile(file,'utf8')):shots.filter(s=>!only||only.split(',').includes(s[0]))
 const session=await open({tree:arg('tree','.'),width:+arg('w',1600),height:+arg('h',900)});console.log('boot',session.bootMs)
 try{
  for(const shot of list){
   for(let a=0;a<2;a++){
    try{const {url,...row}=await shoot(session.page,shot);await writeFile(path.join(out,shot[0]+'.jpg'),Buffer.from(url.split(',')[1],'base64'));console.log(JSON.stringify(row));break}
    catch(e){console.log(shot[0],'FAILED',String(e).slice(0,600))}
   }
  }
 }finally{await session.close()}
}
