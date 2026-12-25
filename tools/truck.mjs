import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const {page,close}=await launch(1504,910,'?test')
try{
 for(let k=0;k<6;k++){
  const result=await page.evaluate(async k=>{
   const {at}=await import('./src/sim.js')
   lab.reset(3,{density:0});lab.chooseView('front')
   const s=lab.state
   lab.configure(k>=4?{hour:20.9}: {hour:15.6,azimuth:119})
   const [gap,d,h]=[[6.6,1.84,0],[7,4.87,0],[9,1.94,Math.PI],[9,4.74,0],[7.2,3.54,0],[8.8,1.85,Math.PI]][k]
   const station=s.ego.s+gap
   const p=at(station,d)
   s.cars.push({...p,id:k===3?5201:5200,s:station,h:p.h+h,kind:'truck',v:0,d,brake:k===4,indicator:k===4?-1:0})
   return lab.raw()
  },k)
  await writeFile('truck'+k+'.jpg',Buffer.from(result.split(',')[1],'base64'))
 }
}finally{await close()}
