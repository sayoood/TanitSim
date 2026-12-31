// Time for one picture at several places: node tools/speed120.mjs --tree=. --places="A;B" --out=<file.json>   (TANI_MODULES, TANI_REAL as in film120-record.mjs)
// 1600 x 900, 90 pictures while driving after a warm-up of 40. The graphics card has finished each picture before the clock stops (one pixel is read back).
import {createRequire} from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import {overlay} from './lab110.mjs'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
const {chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core'),server=overlay(arg('tree','.'));await new Promise(r=>server.listening?r():server.once('listening',r))
const out={};for(const place of arg('places').split(';')){
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']})
 try{
  const p=await b.newPage({viewport:{width:1600,height:964}});await p.goto(`http://127.0.0.1:${server.address().port}/?test&vehicle=q4`);await p.waitForFunction(()=>window.ready,null,{timeout:240000})
  await p.evaluate(async place=>{const {zones}=await import('/src/sim.js');lab.setMode(1);lab.configure({clouds:.35,hour:15},{});await lab.reset(zones.findIndex(z=>z.name===place),{egoModel:'q4',seed:42,density:32,smoothTraffic:true,roadEvents:'none'})},place)
  await p.waitForFunction(()=>!lab.busy&&document.getElementById('indexing').hidden,null,{timeout:240000,polling:200});await p.evaluate(()=>{lab.advance(480);lab.chooseView('front');lab.render()});await p.waitForTimeout(4000)
  out[place]=await p.evaluate(async()=>{await lab.view.actors.ready?.();const gl=lab.view.renderer.getContext(),px=new Uint8Array(4),A=[],S=[];for(let i=0;i<130;i++){const s0=performance.now();lab.advance(1);const s1=performance.now();lab.render();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const e=performance.now();if(i>=40){A.push(e-s1);S.push(s1-s0)}if(i%20===0)await new Promise(r=>setTimeout(r,30))}
   const q=(L,f)=>+[...L].sort((a,b)=>a-b)[Math.floor(L.length*f)].toFixed(2),ext=gl.getExtension('WEBGL_debug_renderer_info');return {picture:q(A,.5),slow:q(A,.95),step:q(S,.5),calls:lab.view.renderer.info.render.calls,cars:lab.state.cars.length,card:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):''}})
  console.log(place,JSON.stringify(out[place]))
 }catch(e){console.log(place,'FAILED',String(e).slice(0,300))}
 await Promise.race([b.close(),new Promise(r=>setTimeout(r,15000))])
}
fs.writeFileSync(arg('out'),JSON.stringify(out));process.exit(0)
