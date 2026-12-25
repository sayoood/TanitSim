import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1504,910,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
 console.log(await page.evaluate(()=>{const {turn,scale,offset}=lab.view.driver.pane;return [scale.toArray(),offset.toArray(),turn.value.toArray()]}))
 for(const [k,[zone,tick,rain,wipers,hour,view]] of [
  [0,245,.87,'off',15],[0,245,.87,'auto',15],[0,233,.87,'auto',15],[0,201,.87,'auto',15],[0,180,.87,'auto',15],
  [0,245,.43,'low',19.1],[0,245,.43,'low',22],[0,245,.61,'off',22],[8,622,.79,'high',17.2],[13,786,.55,'low',12],
  [4,287,.2,'interval',16],[0,245,.86,'high',14,'drone']].entries()){
  const data=await page.evaluate(([zone,tick,rain,wipers,hour,view])=>{
   lab.reset(zone);lab.setMode(1);lab.chooseView(view||'cabin')
   lab.configure({hour,rain,clouds:.73,wind:6,wipers,fog:.142,azimuth:-16},{back:4.82,height:2.24,tilt:16.5})
   lab.advance(tick)
   return lab.raw()
  },[zone,tick,rain,wipers,hour,view])
  await writeFile('pane'+k+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 }
 assert.deepEqual(errors,[])
}finally{await close()}
