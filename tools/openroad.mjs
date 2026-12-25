import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
const {page,close}=await launch(1504,910,'?test')
const prefix=process.argv[2]||'check'
const shots=[
 [4,193,'drone'],[4,411,'front'],[4,959,'front',{hour:13.6}],
 [4,1697,'drone',{hour:16.69},{back:12,height:5.7,tilt:13}],
 [5,281,'front',{hour:11.86,azimuth:76}],[5,629,'cabin'],
 [3,0,'drone'],[3,178,'front'],[3,391,'front'],
 [3,812,'drone',{hour:16.35,azimuth:55},{height:5,back:13.7,tilt:12}],
 [3,2097,'front',{hour:18.05,clouds:.43,rain:.45}],
 [3,2986,'front',{hour:13.4,clouds:.15}],
 [2,0,'front'],[2,470,'drone'],[2,705,'front'],
 [0,65,'drone'],[7,151,'front'],[1,320,'front']
]
try{
 const stats=[]
 for(const [i,shot] of shots.entries()){
  const out=await page.evaluate(([z,t,view,w,d])=>{
   lab.reset(z);lab.setMode(1);lab.chooseView(view);lab.configure(w||{},d||{});lab.advance(t)
   const image=lab.raw()
   const {calls,triangles}=lab.view.renderer.info.render
   return {image,z,t,calls,triangles,station:lab.state.ego.s,contacts:lab.state.contacts}
  },shot)
  const {image,...data}=out
  stats.push(data)
  await writeFile(prefix+i+'.jpg',Buffer.from(image.split(',')[1],'base64'))
 }
 console.table(stats)
 await writeFile(prefix+'-stats.json',JSON.stringify(stats,null,2))
 for(let i=0;i<3;i++)execFileSync('ffmpeg',['-v','error','-start_number',String(i*6),'-i',prefix+'%d.jpg','-vf','scale=570:-1,tile=2x3','-frames:v','1','-y',prefix+'-sheet'+i+'.jpg'],{windowsHide:true})
}finally{await close()}
