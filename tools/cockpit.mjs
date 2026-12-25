import {launch} from './browser.mjs'
const {page,close}=await launch(1400,850,'?test')
try{
 for(const [name,mode,cfg] of [['cabin','cabin',{}],['side','drone',{back:5,height:1.55,side:2,tilt:9,fov:57}]]){
  await page.evaluate(([mode,cfg])=>{lab.reset(0);lab.setMode(1);lab.chooseView(mode);lab.configure({},cfg);lab.advance(65);lab.render()},[mode,cfg])
  await page.screenshot({path:name+'.jpg',quality:94})
 }
}finally{await close()}
