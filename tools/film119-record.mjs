// Records scenes of the filmed streets from the real page: 1920 x 1080, 30 pictures per second, two simulation steps per picture.
// TANI_MODULES=<folder with playwright-core> node tools/film119-record.mjs <port> <out folder> <scenes.mjs> [name,name]
// scenes.mjs exports a list of {name, clip, seconds, start?, view?, real?, edits?, ui?, before?, each?}; before and each run in the page: (lab, i, time) => ...
import {createRequire} from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),[,,port,out,file,only]=process.argv
const scenes=(await import(pathToFileURL(path.resolve(file)))).default.filter(s=>!only||only.split(',').includes(s.name));fs.mkdirSync(out,{recursive:true})
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']}),p=await b.newPage({viewport:{width:1920,height:1144}})
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,400)))
await p.goto(`http://127.0.0.1:${port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready,null,{timeout:240000})
for(const s of scenes){
 await p.setViewportSize({width:1920,height:s.ui?1080:1144}) // the bar of the page is 64 pixels high
 const began=Date.now(),target=path.join(out,s.name+'.mp4')
 await p.evaluate(async s=>{
  const {zones}=await import('/src/sim.js'),n=zones.findIndex(z=>z.site==='real:'+s.clip);window.rw=await import('/src/real-world.js');window.site=await import('/src/site.js');window.simulation=await import('/src/sim.js')
  lab.setMode(0);lab.configure({real:{look:'filmed',mix:1,...(s.real??{})}});await lab.reset(n,{egoModel:'q4',real:{replay:true,start:s.start??0,...(s.edits??{})}})
 },{clip:s.clip,start:s.start,real:s.real,edits:s.edits})
 await p.waitForFunction(()=>document.getElementById('indexing').hidden&&lab.view.stage.ready&&lab.view.stage.modelsReady,null,{timeout:240000});{const m=await p.evaluate(()=>lab.view.stage.whole());if(m.length)throw Error('The street is not complete, missing: '+m)}
 await p.evaluate(([v,f])=>{const st=lab.view.stage;Object.assign(st,{exact:true,bodies:true,models:true,leave:null,ground:undefined});st.splat.everything=false;if(st.eye0)st.eye=st.eye0;lab.chooseView(v);lab.advance(2);if(f)(0,eval)('('+f+')')(lab);lab.render()},[s.view??'film',s.before?.toString()]);await p.waitForTimeout(1200)
 const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','13','-pix_fmt','yuv420p',target],{stdio:['pipe','inherit','inherit']}),times=[],n=Math.round(s.seconds*30)
 await p.evaluate(f=>{window.each=f?(0,eval)('('+f+')'):null},s.each?.toString())
 for(let i=0;i<n;i++){
  const r=await p.evaluate(async([i,ui])=>{if(i)lab.advance(2);window.each?.(lab,i,i/30);lab.render();const st=lab.view.stage;for(let k=0;k<60&&st.lacking?.(lab.state);k++){await new Promise(r=>setTimeout(r,40));lab.render()}const D=lab.view.stage.detail;if(D){await D.settle(lab.view.cam);lab.render()}if(lab.view.renderer.getContext().isContextLost())throw Error('The graphics card lost the page: too many programs on it. Pictures would be black');return [lab.state.site.real.t,ui?null:lab.raw()]},[i,!!s.ui]);times.push(+r[0].toFixed(4))
  const buf=s.ui?await p.screenshot({type:'jpeg',quality:94}):Buffer.from(r[1].slice(r[1].indexOf(',')+1),'base64');if(!ff.stdin.write(buf))await new Promise(d=>ff.stdin.once('drain',d))
 }
 ff.stdin.end();await new Promise(d=>ff.on('close',d));fs.writeFileSync(path.join(out,s.name+'.json'),JSON.stringify({t:times,clip:s.clip}));console.log(s.name,n,'pictures',Math.round((Date.now()-began)/1000),'s')
}
await b.close()
