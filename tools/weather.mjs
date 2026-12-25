import {launch} from './browser.mjs'
const {page,close}=await launch(1400,850,'?test')
const scenes=[[0,'drone',{},0],[2,'drone',{hour:17.65,azimuth:107},193],[3,'front',{hour:6.42,azimuth:-100},264],[4,'drone',{rain:.56,hour:15},213],[0,'front',{hour:18.1,rain:.45,azimuth:96},10],[0,'drone',{hour:7.1,snow:.85},175],[1,'front',{hour:13},444],[5,'cabin',{hour:15},121],[3,'front',{hour:11,clouds:.12},380]]
try{
 for(let i=0;i<scenes.length;i++){
  await page.evaluate(([z,m,w,t])=>{lab.reset(z);lab.setMode(1);lab.chooseView(m);lab.configure(w);lab.advance(t);lab.render();document.getElementById('toast').hidden=true},scenes[i])
  await page.screenshot({path:'w'+i+'.jpg',quality:94})
 }
}finally{await close()}
