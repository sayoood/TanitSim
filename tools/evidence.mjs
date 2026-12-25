// Deterministic capture. The separate benchmark uses the actual wall clock.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
const {page,close}=await launch(1600,964,'?test')
const challenge=process.argv.includes('--challenges')
const link=process.argv.includes('--promenade')
const open=process.argv.includes('--openroad')
const rotary=process.argv.includes('--circle')
const paving=process.argv.includes('--pavement')
const shops=process.argv.includes('--frontage')
const sunlight=process.argv.includes('--daylight')
const freight=process.argv.includes('--freight')
const windshield=process.argv.includes('--windshield')
const valley=process.argv.includes('--valley')
const segments=valley?[
 [14,'front',131,7,{hour:14.42,azimuth:-6,clouds:.142}],
 [14,'drone',268,6,{hour:15.65,azimuth:-57},{side:1.55,back:13,height:6.42,tilt:18}],
 [14,'sensor',271,4,{hour:14.7,wind:7},{fov:66,yaw:53,up:1.56,forward:.4,pitch:1}],
 [4,'drone',23,6,{hour:16.84,season:'autumn',clouds:.12,azimuth:-48},{back:12.11,height:8,tilt:21}],
 [4,'cabin',938,7,{hour:16.1,season:'spring',rain:.49,clouds:.7,wind:5}],
 [4,'sensor',1194,6,{hour:12.72,season:'summer'},{fov:74,yaw:2,up:1.54,pitch:-2}],
 [14,'drone',179,6,{hour:11.86,season:'winter',snow:.63,clouds:.42},{height:4.7,tilt:14.4,back:10.4}],
 [14,'front',1081,5,{hour:9.75,season:'autumn',clouds:.04,fog:.16,azimuth:23}],
 [14,'drone',2590,5,{hour:13.12,wind:3},{height:3.72,tilt:12,back:8.7}]
]:windshield?[
 [0,'cabin',88,5,{hour:15,wind:6,rain:.91,wipers:'off',clouds:.69,fog:.135}],
 [0,'cabin',88,5,{hour:15,wind:6,rain:.91,wipers:'auto',clouds:.69,fog:.135}],
 [0,'drone',273,5,{hour:15,wind:6,rain:.91,clouds:.69,fog:.135},{back:4.89,height:2.8,tilt:18}],
 [8,'cabin',390,5,{hour:17.2,wind:8,rain:.69,wipers:'low',clouds:.71,fog:.14}],
 [13,'cabin',620,5,{hour:12.61,rain:.34,wind:6,wipers:'interval',clouds:.63}],
 [5,'cabin',137,5,{hour:12.21,rain:.51,clouds:.63,wind:3}],
 [0,'cabin',116,5,{hour:21.3,rain:.71,wind:4,clouds:.73}],
 [0,'drone',134,5,{hour:21.3,rain:.71,wind:4,clouds:.73},{back:7.6,height:3.71,tilt:14.5}]
]:freight?[
 [13,'drone',22,7,{hour:14.1,azimuth:81},{back:12.3,height:4.08,side:1.55,tilt:10.73}],
 [13,'sensor',199,7,{hour:16.5,azimuth:54},{pitch:1,yaw:6,fov:57,up:1.45}],
 [13,'cabin',607,6,{hour:15.36,azimuth:2}],
 [13,'front',925,6,{hour:10.6,azimuth:132}],
 [13,'drone',1095,6,{hour:15.2,azimuth:78},{height:3.623,side:1.426,back:8.73,tilt:9.19}],
 [13,'sensor',1184,3,{hour:12.3,azimuth:-54},{pitch:3,yaw:81,fov:104,up:1.526,right:.87,forward:.4}],
 [13,'sensor',1267,4,{hour:12.3,azimuth:-54},{pitch:1,yaw:160,fov:76,up:1.511,right:.88,forward:-1.6}],
 [13,'drone',176,6,{hour:18.99,azimuth:115,clouds:.54,rain:.354,wind:4},{height:4.58,side:1.12,back:10.2,tilt:14.54}],
 [13,'front',834,6,{hour:19.98,azimuth:110,rain:.24,clouds:.28,wind:3}]
]:sunlight?[
 [0,'sensor',0,6,{hour:6.84,azimuth:-99,clouds:.09,fog:.29},{pitch:4,fov:87}],
 [9,'sensor',1142,8,{hour:7.18,azimuth:-12,fog:.24,clouds:.04},{pitch:4,fov:87}],
 [9,'sensor',1266,5,{hour:12.52,azimuth:57,clouds:.13},{yaw:37,pitch:3,fov:87}],
 [4,'sensor',208,6,{hour:6.79,azimuth:86,clouds:.13,fog:.31},{pitch:4,fov:87}],
 [0,'cabin',23,6,{hour:17.32,azimuth:128,clouds:.08,fog:.18}],
 [9,'sensor',1206,5,{hour:21.65,rain:.31,clouds:.44},{yaw:44,pitch:5,fov:87}]
]:shops?[
 [9,'front',1022,9,{hour:12.32,azimuth:-62}],
 [9,'sensor',1236,6,{hour:12.18,azimuth:35},{yaw:46,pitch:6,fov:87}],
 [9,'drone',1192,6,{hour:11.5,azimuth:73,season:'autumn'},{height:4.08,back:9.33,tilt:9.9,side:1.04,fov:71}],
 [8,'cabin',5387,7,{hour:14.19,azimuth:-14}],
 [8,'sensor',5587,6,{hour:13.33,azimuth:99},{yaw:38,pitch:6,fov:81}],
 [0,'sensor',280,4,{hour:12.71},{yaw:-58,pitch:1,fov:88}],
 [9,'sensor',1195,6,{hour:20.67,rain:.45,clouds:.73},{yaw:32,pitch:3.4,fov:88}],
 [8,'drone',5614,7,{hour:17.61,rain:.35,clouds:.51,azimuth:-25},{height:5.15,back:9.4,tilt:12.65,fov:73}]
]:paving?[
 [0,'front',25,5,{hour:12.41}],
 [1,'drone',46,5,{hour:13.12},{back:7.7,height:3.58,tilt:12.65}],
 [8,'front',137,6,{hour:12.51,azimuth:-119}],
 [8,'cabin',281,6,{hour:16.5,azimuth:-35}],
 [3,'front',213,5,{hour:14.19}],
 [5,'front',155,5,{hour:11.82,azimuth:-15}],
 [9,'drone',926,8,{hour:12.43,clouds:.73,wind:2,season:'winter',snow:.93},{height:9.6,back:13.6,tilt:31,side:.46,fov:57}],
 [8,'front',125,6,{hour:12.38,rain:.61,clouds:.806}],
 [7,'drone',42,6,{hour:18.97,rain:.68,clouds:.79},{back:9.11,height:4.61,tilt:12.1}]
]:rotary?[
 [2,'drone',225,7,{hour:12.48,azimuth:-33},{back:12.61,height:5.8,tilt:13.1}],
 [11,'front',401,8,{hour:14.07,azimuth:13}],
 [11,'cabin',1244,5,{hour:12.13}],
 [11,'drone',2143,8,{hour:14.51},{back:19,height:25,tilt:43}],
 [12,'drone',897,7,{hour:13.1,azimuth:35},{back:12.71,height:6,tilt:14}],
 [12,'front',1553,7,{hour:13.21,wind:6}],
 [12,'front',4785,8,{hour:11.87,azimuth:-30}],
 [12,'drone',5267,7,{hour:18.19,clouds:.49,rain:.358},{back:10.73,height:5.67,tilt:14.7}]
]:open?[
 [3,'drone',88,6,{hour:14.2},{back:10.85,height:4.135,tilt:9.33}],
 [3,'front',1704,6,{hour:12.71,azimuth:-20}],
 [3,'cabin',3221,6,{hour:15.72,azimuth:-21}],
 [4,'drone',103,6,{hour:13.9}],
 [4,'front',515,6,{hour:13.2,azimuth:-61}],
 [5,'front',124,5,{hour:12.1,azimuth:76}],
 [5,'cabin',524,5,{hour:13.32,azimuth:16}],
 [3,'drone',3052,7,{hour:18.15,rain:.45,clouds:.49},{back:12.25,height:4.83,tilt:11.2}]
]:link?[
 [9,'front',957,7,{hour:12.48,azimuth:-119}],
 [8,'front',83,8,{hour:11.83,azimuth:-120}],
 [8,'cabin',435,5,{hour:15.2,azimuth:-58}],
 [8,'drone',1485,7,{hour:15.38,azimuth:-37},{height:7.8,back:13.9,side:1.35,tilt:19.1}],
 [10,'front',1553,6,{hour:7.21,rain:.57,clouds:.49,azimuth:135}],
 [8,'front',6920,8,{hour:14.41}],
 [8,'drone',192,6,{hour:19.46,rain:.405,wind:4,clouds:.31},{height:4.19,back:10.31,tilt:11}]
]:challenge?[
 [7,'front',72,7,{}],
 [6,'drone',464,8,{}, {height:4.54,back:11,tilt:12}],
 [1,'front',307,5,{hour:15.8}],
 [5,'cabin',143,6,{hour:12.45}],
 [2,'drone',136,6,{hour:17.65,azimuth:107}],
 [0,'front',7,6,{hour:18.1,rain:.45,azimuth:96}],
 [0,'drone',7,6,{hour:21,rain:.69,wind:4,clouds:.73}],
 [0,'drone',159,4,{hour:7.1,snow:.85,season:'winter'}]
]:[
 [0,'drone',24,5,{}],[0,'front',177,4,{}],[6,'front',226,4,{}],
 [1,'drone',200,4,{}],[2,'drone',514,5,{}, {height:7,back:13,tilt:21}],
 [3,'front',221,4,{}],[4,'drone',290,4,{}],[5,'cabin',204,4,{}],
 [0,'drone',106,4,{rain:.8,clouds:.73,hour:17.65,wind:6}],
 [0,'front',139,3,{hour:20,rain:.75}],[0,'drone',164,3,{snow:.78,clouds:.72,season:'winter'}]
]
function encoder(file,fps){
 const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const done=once(proc,'exit')
 return {push:async b=>{if(!proc.stdin.write(b))await once(proc.stdin,'drain')},stop:async()=>{proc.stdin.end();const [code]=await done;if(code)throw Error('ffmpeg '+code)}}
}
const title=valley?'valley':windshield?'windshield':freight?'freight':sunlight?'daylight':shops?'frontage':paving?'pavement':rotary?'circle':open?'openroad':link?'promenade':challenge?'challenges':'drive'
const video=encoder('evidence/TaniWorld-'+title+'.mp4',30),timeline=[]
let seconds=0
try{
 for(let [zone,mode,skip,duration,w,d] of segments){
  const state=await page.evaluate(async([zone,mode,skip,w,d])=>{
   if(mode==='sensor'){
    const {camera}=await import('./src/data.js')
    lab.setRig([{...camera('frontage'),width:1600,height:900,up:1.55,forward:1.68,...d}])
   }
   lab.reset(zone);lab.setMode(1);lab.chooseView(mode);lab.configure(w,d);lab.advance(skip);lab.render()
   document.querySelector('#toast').hidden=true
   return {tick:lab.state.tick,start:lab.state.ego}
  },[zone,mode,skip,w,d])
  timeline.push({seconds,zone,mode,duration,w,d,...state})
  console.log(seconds,mode,zone)
  for(let i=0;i<30*duration;i++){
   const url=await page.evaluate(()=>{const url=lab.raw();lab.advance(2);return url})
   const buffer=Buffer.from(url.split(',')[1],'base64')
   await video.push(buffer)
   if(i===28)await writeFile('evidence/'+(valley?'valley-':windshield?'glass-':freight?'freight-':sunlight?'sun-':shops?'street-':paving?'surface-':rotary?'o-':open?'a6-':link?'p-':challenge?'c-':'')+String(seconds).padStart(2,'0')+'-'+mode+'.jpg',buffer)
  }
  seconds+=duration
 }
 await video.stop()
 await writeFile('evidence/'+title+'-timeline.json',JSON.stringify(timeline,null,2))
}finally{await close()}

