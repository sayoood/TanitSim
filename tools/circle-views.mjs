import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
const {page,close}=await launch(1504,910,'?test')
const prefix=process.argv[2]||'check'
const shots=[
 [2,0,'front'],[2,380,'front'],[2,555,'drone',{hour:13.9},{back:12,height:5.76,tilt:13}],
 [2,769,'front'],[2,906,'drone',{}, {back:16,height:26,tilt:42}],[2,1216,'front'],
 [11,1111,'front'],[11,1590,'drone',{hour:10.1}],[11,2129,'front'],
 [11,2560,'drone',{hour:15.13},{back:27,height:32,tilt:44}],[11,2920,'cabin'],[11,3740,'front'],
 [12,1091,'front'],[12,1390,'drone'],[12,1700,'front'],[12,2205,'drone',{hour:16.5,azimuth:-90},{back:16,height:6,tilt:15}],
 [12,2660,'front'],[12,3300,'front']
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

