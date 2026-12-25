import {launch} from './browser.mjs'
const {page,close}=await launch(1500,908,'?test')
const scenes=[[7,164,'front'],[7,296,'front'],[7,354,'front'],[7,404,'drone'],[6,604,'front'],[6,698,'drone']]
try{
 for(let i=0;i<scenes.length;i++){
  console.log(await page.evaluate(([z,t,view])=>{lab.reset(z);lab.setMode(1);lab.chooseView(view);lab.advance(t);lab.render();document.getElementById('toast').hidden=true
  return [lab.state.time,lab.state.ego.v,lab.state.contacts]},scenes[i]))
  await page.screenshot({path:'challenge'+i+'.jpg',quality:94})
 }
}finally{await close()}
