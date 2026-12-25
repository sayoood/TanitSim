import {launch} from './browser.mjs'
const {page,close}=await launch(1504,910,'?test')
const scenes=[[8,'front',{},0],[8,'drone',{},120],[8,'front',{hour:10.12},419],[8,'front',{hour:16.76},1033],[8,'cabin',{hour:15},1804],[8,'drone',{hour:18.5},2720],[8,'front',{hour:17.44,rain:.91},3404],[8,'front',{hour:20,rain:.43},362],[9,'drone',{hour:15,rain:0},1114],[9,'front',{hour:15.13},1752]]
try{
 for(let i=0;i<scenes.length;i++){
  const result=await page.evaluate(([z,m,w,t])=>{
   lab.reset(z);lab.setMode(1);lab.chooseView(m);lab.configure(w);lab.advance(t);lab.render();document.getElementById('toast').hidden=true
   return [lab.state.meters,lab.state.contacts,lab.view.renderer.info.render.triangles,lab.view.renderer.info.render.calls]
  },scenes[i])
  console.log(i,result)
  await page.screenshot({path:'palm'+i+'.jpg',quality:94})
  if(process.argv.includes('--one'))break
 }
}finally{await close()}
