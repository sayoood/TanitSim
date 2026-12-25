import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const prefix=process.argv[2]||'surface'
if(!/^[a-z0-9-]+$/i.test(prefix))throw Error('Use an alphanumeric prefix')
const {page,close}=await launch(1600,964,'?test')
const shots=[[0,0],[0,38],[1,180],[2,210],[3,290],[4,183],[5,46],[7,49],[8,109],[8,361],[8,890],[6,112],[8,115,{rain:.63,hour:15.45,clouds:.73}],[7,49,{rain:.77,hour:20.71}],[3,531,{season:'winter',snow:.85}]]
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const data=[]
try{
 for(const [i,[z,t,weather={}]] of shots.entries()){
  const snap=await page.evaluate(async({z,t,weather})=>{
   const {skies}=await import('./src/view.js')
   const {calibratedRig}=await import('./src/calibrated.js')
   lab.reset(z);lab.setMode(1);lab.configure(weather);lab.advance(t)
   lab.chooseView('front')
   const url=lab.raw()
   const s=lab.state,{renderer:r}=lab.view
   const info={geometries:r.info.memory.geometries,textures:r.info.memory.textures},render={...r.info.render}
   const sample=lab.view.sensor(s,{...skies,...weather},calibratedRig()[0])
   const debug=r.getContext()
   return {url,sample,row:{zone:z,tick:t,weather,x:s.ego.x,z:s.ego.z,h:s.ego.h,s:s.ego.s,draws:render.calls,triangles:render.triangles,...info,error:debug.getError()}}
  },{z,t,weather})
  data.push(snap.row)
  assert.equal(snap.row.error,0)
  for(const key of ['url','sample'])await writeFile(prefix+'-'+key+i+'.jpg',Buffer.from(snap[key].split(',')[1],'base64'))
 }
 console.log(data[0],data[9],errors)
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.json',JSON.stringify(data,null,2))
}finally{await close()}

