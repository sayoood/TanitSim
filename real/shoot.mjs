// Pictures of the real page at given moments of a drive, seen with the eye of the filming phone (1920 x 1080), for real/measure.py and for films.
// TANI_MODULES=<folder with playwright-core> node real/shoot.mjs <clip> <out folder> <port> <list.json>   list: [{name, t, look?, mix?, edits?, view?, glass?, detail?, js?}]
import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[,,clip,out,port,file]=process.argv,list=JSON.parse(fs.readFileSync(file))
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']}),p=await b.newPage({viewport:{width:1920,height:1144}})
p.setDefaultNavigationTimeout(240000);p.on('console',m=>{if(m.text().startsWith('PROBE'))console.log(m.text())});p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)))
await p.goto(`http://127.0.0.1:${port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready,null,{timeout:240000})
await p.evaluate(async c=>{const {zones}=await import('/src/sim.js');await lab.reset(zones.findIndex(z=>z.site==='real:'+c));window.rw=await import('/src/real-world.js')},clip)
await p.waitForFunction(()=>document.getElementById('indexing').hidden&&lab.view.stage.ready&&lab.view.stage.modelsReady,null,{timeout:240000});{const m=await p.evaluate(()=>lab.view.stage.whole());if(m.length)throw Error('The street is not complete, missing: '+m)}await p.waitForTimeout(2500)
fs.mkdirSync(out,{recursive:true});let n=0
for(const q of list){
 const url=await p.evaluate(async q=>{
  const s=lab.state,R=s.site.real;lab.view.stage.exact=true;R.t=q.t;R.replay=true;R.apart=false;for(const k of Object.keys(R.edits))delete R.edits[k];Object.assign(R.edits,q.edits??{});for(const c of s.cars)delete c.late
  rw.realTraffic(s,0);rw.replayEgo(s,0);for(const c of [...s.cars,...s.people])if(c.realId!=null){const a=s.world.real.scene.actors.find(a=>a.id===c.realId),r=rw.recorded(a,q.t);if(r&&!a.still)Object.assign(c,{x:r.x,z:r.z,h:r.h,ground:r.y,way:r.s,v:r.v})}
  lab.configure({real:{look:q.look??'filmed',mix:q.mix??1,glass:q.glass??true,detail:q.detail??true}});if(q.js)await (new Function('lab','return (async()=>{'+q.js+'})()'))(lab);lab.chooseView(q.view??'film');lab.render();await new Promise(r=>setTimeout(r,40));lab.render();if(q.detail!==false&&lab.view.stage.detail){await lab.view.stage.detail.settle(lab.view.cam);lab.render()}if(lab.view.renderer.getContext().isContextLost())throw Error('The graphics card lost the page: too many programs on it. Pictures would be black');return lab.raw()
 },q)
 fs.writeFileSync(path.join(out,q.name+'.jpg'),Buffer.from(url.slice(url.indexOf(',')+1),'base64'));n++
}
console.log(n,'pictures');await b.close()
