import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const {page,close}=await launch(1504,910,'?test')
const series=[
 [195,'front'],[304,'front'],[408,'front'],[553,'front'],[699,'front'],[925,'front'],
 [1113,'front'],[1286,'front'],[1509,'front'],[1910,'front'],
 [183,'drone'],[360,'drone'],[854,'drone'],[1235,'drone'],[1527,'cabin'],
 [257,'sensor',60],[332,'sensor',13],[912,'sensor',25],[1224,'sensor',94],[1527,'sensor',140]
]
try{
 const results=await page.evaluate(async list=>{
  const {camera}=await import('./src/data.js')
  const result=[]
  lab.setMode(1)
  for(const [tick,view,yaw] of list){
   if(tick<lab.state.tick||lab.state.zone!==13)lab.reset(13)
   lab.advance(tick-lab.state.tick)
   if(view==='sensor')lab.setRig([{...camera('RH'),yaw,fov:78,up:1.55,forward:.4,width:1504,height:846}])
   lab.chooseView(view);lab.configure({hour:14.1,azimuth:81},{back:11.64,height:4.617,tilt:11,side:1.8})
   const s=lab.state
   result.push([tick,view,s.ego.v.toFixed(1),s.cars.slice(0,3).map(a=>(a.s-s.ego.s).toFixed(1)).join(' '),s.contacts,lab.raw()])
  }
  return result
 },series)
 for(const [i,row] of results.entries()){
  const data=row.pop();console.log(i,...row)
  await writeFile('pass'+i+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 }
}finally{await close()}
