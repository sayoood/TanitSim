import {launch} from './browser.mjs'
const {page,close}=await launch(1440,874,'?test')
const scenes=[[0,'drone',{},0],[1,'front',{},180],[2,'drone',{},537],[3,'front',{},192],[4,'drone',{},193],[5,'cabin',{},130],[0,'drone',{rain:.97,clouds:.8,hour:17.65},190],[0,'front',{rain:.81,hour:20},120],[0,'drone',{snow:.92,hour:11,season:'winter'},150]]
try{
 for(let i=0;i<scenes.length;i++){
  await page.evaluate(([z,m,w,t])=>{lab.reset(z);lab.setMode(1);lab.chooseView(m);lab.configure(w);lab.advance(t);lab.render();document.getElementById('toast').hidden=true},scenes[i])
  await page.screenshot({path:'test'+i+'.jpg',quality:92})
 }
}finally{await close()}
