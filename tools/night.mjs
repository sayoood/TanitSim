import {launch} from './browser.mjs'
const {page,close}=await launch(1440,874,'?test')
const scenes=[[0,'front',{rain:.72,hour:21},66],[0,'drone',{rain:.13,clouds:.4,hour:18.44},111],[0,'front',{rain:0,hour:20},5],[0,'cabin',{rain:.58,hour:4},70],[3,'front',{rain:.76,hour:3},116],[1,'drone',{hour:17.2},420]]
try{
 for(let i=0;i<scenes.length;i++){
  await page.evaluate(([z,m,w,t])=>{lab.reset(z);lab.setMode(1);lab.chooseView(m);lab.configure(w);lab.advance(t);lab.render();document.getElementById('toast').hidden=true},scenes[i])
  await page.screenshot({path:'dark'+i+'.jpg',quality:94})
 }
}finally{await close()}
