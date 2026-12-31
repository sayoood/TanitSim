// Records scenes from the real page, large map and filmed streets: 1920 x 1080, 30 pictures per second, two simulation steps per picture.
// TANI_MODULES=<folder with playwright-core> [TANI_REAL=<filmed streets>] node tools/film120-record.mjs --tree=. --out=<folder> --scenes=<file.mjs> [--only=name,name] [--few=4]
// Finished scenes are left out, so an interrupted recording goes on where it stopped (delete the .json of a scene to record it again).
// A new browser starts after every few scenes: one that has seen many places holds more than 10 GB.
// scenes.mjs exports a list of {name, start, seconds, view?, cfg?, weather?, day?, drone?, at?, warm?, ui?, steps?, before?, each?}.
//  day {date, clock, speed, weather}: the clock of the day. at [x east, y north, heading in degrees, speed m/s] or on [road, direction 1 or -1, metres on its last lane, speed, true: metres from the start of the road]. hold: the car stands. warm: seconds driven before the first picture.
//  place: vehicles set around the car after the warm-up, [[what, metres ahead, lanes to the left (negative: right), number, speed]], e.g. ['rig',30,-1,40012,22]; settle: seconds driven after that. empty: all other cars leave first.
//  steps: simulation steps per picture. before(lab), each(lab, i, seconds) run in the page.
import {createRequire} from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {overlay} from './lab110.mjs'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),out=path.resolve(arg('out','.')),only=arg('only','')
const scenes=(await import(pathToFileURL(path.resolve(arg('scenes'))))).default.filter(s=>(!only||only.split(',').includes(s.name))&&!fs.existsSync(path.join(out,s.name+'.json')));fs.mkdirSync(out,{recursive:true})
const server=overlay(arg('tree','.'));await new Promise(r=>server.listening?r():server.once('listening',r))
let b,p,used=0
async function browser(){
 if(b)await Promise.race([b.close(),new Promise(r=>setTimeout(r,15000))]);used=0
 b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']});p=await b.newPage({viewport:{width:1920,height:1144}})
 p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));p.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))console.log('page:',m.text().slice(0,300))})
 await p.goto(`http://127.0.0.1:${server.address().port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready,null,{timeout:240000})
}
const calm=()=>p.waitForFunction(()=>!lab.busy&&document.getElementById('indexing').hidden,null,{timeout:240000,polling:200})
for(const s of scenes){
 try{
  if(!b||used>=+arg('few',4))await browser();used++
  await p.setViewportSize({width:1920,height:s.ui?1080:1144}) // the bar of the page is 64 pixels high
  const began=Date.now(),target=path.join(out,s.name+'.mp4')
  await p.evaluate(async s=>{
   const {zones}=await import('/src/sim.js'),n=zones.findIndex(z=>z.name===s.start),B=await import('/src/body.js'),Q=await import('/src/site.js'),M=await import('/src/matrix.js').catch(()=>null);window.tool={B,Q,M,S:await import('/src/sim.js'),T:await import('/src/traffic.js')}
   lab.setMode(1);lab.setDay?.(null);lab.configure({...s.weather},{...s.drone});await lab.reset(n,{egoModel:'q4',seed:s.seed??42,density:32,smoothTraffic:true,...s.cfg})
  },JSON.parse(JSON.stringify(s)))
  await calm()
  await p.evaluate(async([s,before])=>{
   const sim=lab.state;if(s.on){const net=sim.world.net,[name,dir]=s.on,road=net.roads.find(r=>r.name===name),L=net.lanesOfRoad[road.index].filter(l=>l.dir===dir&&l.type==='driving');let m=s.on[2],l=L.at(-1);if(s.on[4]){l=L[0];while(m>l.length&&l.next.length){m-=l.length;l=l.next[0]}}const q=net.along(l,m);s.at=[q.x-net.origin.x,net.origin.z-q.z,q.h*180/Math.PI,s.on[3]]}
   if(s.at){const net=sim.world.net;Object.assign(sim.ego,{x:net.origin.x+s.at[0],z:net.origin.z-s.at[1],h:s.at[2]*Math.PI/180,v:s.at[3]??0});tool.B.startBody(sim.ego,(x,z,y)=>tool.Q.groundAt(sim.world,x,z,y));sim.cars.length=0;sim.people.length=0;if(sim.site.path)sim.site.path.length=0}
   if(sim.site?.real&&!sim.cfg.real?.replay)tool.Q.takeWheel(sim)
   if(s.day)lab.setDay(s.day);if(sim.site?.real&&s.follow!==false)lab.follow()
   lab.setMode(1);if(before)(0,eval)('('+before+')')(lab);if(s.hold){lab.state.ego.v=0;lab.setMode(0)}lab.advance(Math.round((s.warm??0)*60)+2)
   if(s.place){const sim=lab.state,net=sim.world.net;if(s.empty!==false)sim.cars=sim.cars.filter(c=>c.parked)
    for(const [as,d,left,id,v] of s.place){let lane=net.lanes[sim.ego.site.lane],m=sim.ego.site.m+d;for(let i=0;i<Math.abs(left??0);i++)lane=(left>0?lane.inner:lane.outer)??lane;const path=sim.site.path??[];for(let i=0;m>lane.length&&path[i]!=null;i++){m-=lane.length;lane=net.lanes[path[i]]}if(m<0)console.error('place lies behind the lane',as,d);const c=tool.T.addCar(sim,lane,Math.max(0,m),{as:as==='car'?undefined:as,...(as==='car'?{kind:'car'}:{}),...(id?{id}:{}),v:v??0});if(!c)console.error('no place for',as,d)}
    lab.advance(Math.round((s.settle??2)*60))}
   lab.chooseView(s.view??'front');lab.render()
  },[JSON.parse(JSON.stringify(s)),s.before?.toString()])
  await p.waitForTimeout(1500)
  const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p',target],{stdio:['pipe','inherit','inherit']}),n=Math.round(s.seconds*30),log=[]
  await p.evaluate(f=>{window.each=f?(0,eval)('('+f+')'):null},s.each?.toString())
  for(let i=0;i<n;i++){
   const r=await p.evaluate(async([i,ui,steps])=>{
    if(i)lab.advance(steps);if(lab.busy)return ['busy'];window.each?.(lab,i,i/30);const real=!!lab.state.site?.real;if(real)lab.view.stage.exact=true
    await lab.view.actors.ready?.();lab.render();const st=lab.view.stage
    if(real){for(let k=0;k<60&&st.lacking?.(lab.state);k++){await new Promise(r=>setTimeout(r,40));lab.render()}if(st.detail){await st.detail.settle(lab.view.cam);lab.render()}}
    if(lab.view.renderer.getContext().isContextLost())throw Error('The graphics card lost the page')
    const e=lab.state.ego;return ['ok',ui?null:lab.raw(),+(e.v*3.6).toFixed(1),lab.state.contacts,e.site?.road??'',lab.weather?.clock??null]
   },[i,!!s.ui,s.steps??2])
   if(r[0]==='busy'){console.log(s.name,'passage at picture',i);await calm();await p.evaluate(()=>{lab.setMode(1);lab.advance(2)});await p.waitForTimeout(1500);i--;continue}
   log.push(r.slice(2));const buf=s.ui?await p.screenshot({type:'jpeg',quality:94}):Buffer.from(r[1].slice(r[1].indexOf(',')+1),'base64');if(!ff.stdin.write(buf))await new Promise(d=>ff.stdin.once('drain',d))
  }
  ff.stdin.end();await new Promise(d=>ff.on('close',d));fs.writeFileSync(path.join(out,s.name+'.json'),JSON.stringify(log));console.log(s.name,n,'pictures',Math.round((Date.now()-began)/1000),'s · contacts',log.at(-1)[1],'· km/h',Math.min(...log.map(l=>l[0])),'to',Math.max(...log.map(l=>l[0])),'·',[...new Set(log.map(l=>l[2]))].slice(0,6).join(' > '))
 }catch(e){console.log(s.name,'FAILED',String(e).slice(0,600))}
}
if(b)await Promise.race([b.close(),new Promise(r=>setTimeout(r,15000))]);process.exit(0)
