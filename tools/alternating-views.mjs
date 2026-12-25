// Match frames and clock across both renderer revisions within one Chrome session.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],samples=[],shapes={}
const setup=p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-400))})
}
const {page:current,browser,close}=await launch(1600,964,'?test',setup)
try{
 const before=await browser.newPage({viewport:{width:1600,height:964}})
 setup(before)
 for(const mod of ['world','pavement','plaza','lighting','view','sky','orchard','slush','expressway','daylight','furniture','verge']){
  const body=await readFile('checkpoint26/src/'+mod+'.js','utf8')
  await before.route('**/src/'+mod+'.js',r=>r.fulfill({contentType:'text/javascript',body}))
 }
 await before.goto(current.url())
 await before.waitForFunction(()=>window.ready,null,{timeout:90000})
 const frames=JSON.parse(await readFile('evidence/light-28.json','utf8')).frames
 for(const [key,zone] of Object.entries({autumn:0,clear:13,avenue:0,snow:0})){
  const {tick,weather}=frames.find(f=>f.key===key)
  shapes[key]={tick,weather,zone}
 }
 for(const p of [before,current]){
  await p.evaluate(async shapes=>{
   const {createSim,step,pilot}=await import('./src/sim.js')
   const v=lab.view,gl=v.renderer.getContext(),pixel=new Uint8Array(4)
   const states={}
   for(const [k,{zone,tick}] of Object.entries(shapes)){
    const s=states[k]=createSim(zone)
    while(s.tick<tick)step(s,pilot(s))
   }
   window.measureView=key=>{
    const s=structuredClone(states[key]),w=shapes[key].weather
    const render=n=>{
     for(let i=0;i<n;i++){step(s,pilot(s));v.update(s,w);v.show(s,w,'front')}
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    }
    render(18)
    const duration=[]
    for(let i=0;i<15;i++){
     const a=performance.now()
     render(6)
     duration.push((performance.now()-a)/6)
    }
    return {duration,frames:90,gl:gl.getError(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
     calls:v.renderer.info.render.calls,triangles:v.renderer.info.render.triangles,tick:s.tick,contacts:s.contacts}
   }
  },shapes)
 }
 for(const [index,order] of ['AB','BA','BA','AB'].entries()){
  for(const id of order){
   const p=id==='A'?before:current
   await p.bringToFront()
   const rates={}
   for(const key of (index%2?Object.keys(shapes).reverse():Object.keys(shapes))){
    const row=await p.evaluate(k=>measureView(k),key)
    assert.deepEqual([row.width,row.height,row.gl,row.contacts],[1600,900,0,0])
    assert.deepEqual(errors,[])
    samples.push({key,id,index,...row})
    rates[key]=Math.round(15000/row.duration.reduce((a,b)=>a+b,0))
   }
   console.log(id,index,rates)
  }
 }
 const summary={}
 for(const k of Object.keys(shapes)){
  const pack={}
  for(const id of ['A','B']){
   const t=samples.filter(r=>r.id===id&&r.key===k).flatMap(r=>r.duration).sort((a,b)=>a-b)
   pack[id]={frames:t.length*6,ms:(t[29]+t[30])/2,p95:t[56],fps:1000*t.length/t.reduce((a,b)=>a+b,0)}
  }
  summary[k]=pack
 }
 await writeFile('evidence/alternating-views.json',JSON.stringify({shapes,samples,summary,errors},null,2))
 console.log(summary)
}finally{await close()}
