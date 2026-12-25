// Capture the actual vehicle at 20 fps using exactly three integrations per frame.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const name='evidence/Tanit-Garage',errors=[]
const {page,close}=await launch(1600,964,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const scenes=[[4,17],[11,17],[6,12],[9,12],[8,12]]
 const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-i','-','-pix_fmt','yuv420p','-preset','fast','-crf','15','-movflags','+faststart',name+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const end=once(proc,'exit')
 try{
  await page.evaluate(()=>{
   const c=document.createElement('canvas'),d=c.getContext('2d')
   c.width=1600;c.height=900
   lab.setQuality('Ultra')
   window.take92=(task,idx,k,frames)=>{
    if(!k){
     lab.reset(21,{...lab.state.cfg,parkingTask:task,cityScan:false})
     lab.setMode(1)
    }else lab.advance(3)
    const s=lab.state,e=s.ego,p=e.parking,trip=s.garage.job
    const view=task===11?(k<100?'cabin':k<235?'front':'drone'):'drone'
    if(!k||window.lastView92!==view)lab.chooseView(view)
    window.lastView92=view
    lab.render()
    d.drawImage(document.getElementById('world'),0,0,1600,900)
    const fill=(x,y,w,h,r,color)=>{d.fillStyle=color;d.beginPath();d.roundRect(x,y,w,h,r);d.fill()}
    const label=(t,x,y,size,color='#f2f8fe',weight=500)=>{
     d.font=weight+' '+size+'px Segoe UI';d.fillStyle=color;d.fillText(t,x,y)
    }
    const a='#62f3d2',tint='#afc4ce',ink='rgba(8,19,25,.92)'
    fill(40,38,443,104,14,ink)
    label('TANIT GARAGE      /      0'+(idx+1)+'    –    05',65,72,17,a,650)
    label(trip.name,64,117,32,'#fff',650)
    fill(1160,38,400,61,13,ink)
    label('TaniWorld    /    Parking pilot    •    '+(view==='drone'?'Overhead':view==='cabin'?'Cabin':'Front'),1184,77,19,'#fff',600)
    fill(40,755,1520,106,14,ink)
    const row=(x,t,v,col)=>{label(t,x,792,16,tint,600);label(v,x,835,27,col,630)}
    row(67,'LEVEL     /     GEAR','P'+p.level+'   /   '+(e.gear<0?'R':'D'),a)
    row(260,'SPEED',(Math.abs(e.v)*3.6).toFixed(1)+' km/h')
    row(486,'TARGET',p.bay)
    row(712,'DISTANCE',p.distance.toFixed(2)+' m')
    row(911,'CLEARANCE',p.clearance.toFixed(2)+' m')
    row(1123,'CONTACTS',s.contacts)
    row(1303,'STATUS',p.parked?'Reached':task===4&&s.meters===0?'Yielding':trip.ramp?'On route':'Positioning',a)
    fill(52,859,1496*(k+1)/frames,3,1,a)
    if(s.contacts||k===frames-1&&!p.parked)throw Error('Failed task '+task)
    return c.toDataURL('image/jpeg',.955).split(',')[1]
   }
  })
  for(const [idx,[task,seconds]] of scenes.entries()){
   console.log('Recording',task)
   for(let k=0;k<seconds*20;k++){
    const jpeg=await page.evaluate(a=>take92(...a),[task,idx,k,seconds*20])
    const raw=Buffer.from(jpeg,'base64')
    if(!proc.stdin.write(raw))await once(proc.stdin,'drain')
    if(k===118)await writeFile('evidence/garage92-still-'+task+'.jpg',raw)
    if(errors.length)throw Error(errors[0])
   }
  }
 }finally{proc.stdin.end()}
 assert.equal((await end)[0],0)
 assert.deepEqual(errors,[])
}finally{await close()}
