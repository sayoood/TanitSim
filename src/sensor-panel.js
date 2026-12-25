// One configuration panel for the lidar sensors and the surround view, in the style of main.js panels.
// main.js passes a context made of its own helpers, so this file needs no DOM knowledge of the page:
//   ctx = {panel,add,fields,select,on,toast,
//          lidar,surround,egoModel:()=>string,
//          state:{lidar:[cfg...] (live list), cloud:{mode,size,rMax}, surround:{enabled}},
//          changed:()=>void   called after any edit so main.js can persist / resize the recording cost,
//          preview:(what)=>void   'lidar:<id>' or 'surround' selects what the sensor view shows}
// Every field edits the object it is given in place, like the camera panel does.
import {lidars,lidarIds,defaultMounts,scanPattern,rangeAt,extinction,bodyOf} from './lidar-models.js'
import {colorModes} from './lidar.js'
const modes={strongest:'Strongest',last:'Last',first:'First',dual:'Dual (strongest + last)'}

export function lidarCost(list){
 let points=0,rate=0
 for(const c of list){
  if(!c.enabled)continue
  const m=lidars[c.model],per=m.points/m.rate*(c.mode==='dual'?2:1)
  points+=per;rate+=per*c.hz
 }
 return {pointsPerTick:points,pointsPerSecond:rate,mibPerSecond:rate*25/1048576}
}
export function sensorPanel(ctx){
 const {panel,add,fields,select,on,lidar,surround,state}=ctx
 panel('Lidar & surround view')
 add('<h3>Lidar</h3>')
 const list=state.lidar
 if(!list.length)add('<p>No lidar configured.</p>')
 let idx=Math.min(state.index??0,Math.max(0,list.length-1))
 const c=list[idx]
 add('<div class="split"><button id="lidarDefault">Ego defaults</button><button id="lidarAdd">Add</button><button id="lidarRemove">Remove</button></div>')
 on('lidarDefault',()=>{state.lidar.splice(0,state.lidar.length,...defaultMounts(ctx.egoModel()).map(x=>({...x,mount:{...x.mount}})));state.index=0;ctx.changed();sensorPanel(ctx)})
 on('lidarAdd',()=>{
  let i=1;while(list.some(s=>s.id==='lidar_'+i))i++
  const b=bodyOf(ctx.egoModel())
  list.push({id:'lidar_'+i,model:'vlp16',mount:{x:b.rear+b.roofX,y:0,z:b.h+.05,yaw:0,pitch:0,roll:0},hz:10,enabled:true,mode:'strongest'})
  state.index=list.length-1;ctx.changed();sensorPanel(ctx)
 })
 on('lidarRemove',()=>{if(!list.length)return;list.splice(idx,1);state.index=0;ctx.changed();sensorPanel(ctx)})
 if(c){
  select('Sensor',list.map(s=>s.id+' · '+lidars[s.model]?.name),idx,i=>{state.index=i;sensorPanel(ctx)})
  select('Power',['Off','On'],c.enabled?1:0,i=>{c.enabled=!!i;ctx.changed();summary()})
  select('Model',lidarIds.map(id=>lidars[id].name),lidarIds.indexOf(c.model),i=>{
   c.model=lidarIds[i];const m=lidars[c.model];if(!m.rates.includes(c.hz))c.hz=m.rate;if(!m.returns.includes(c.mode))c.mode=m.returns[0]
   ctx.changed();sensorPanel(ctx)
  })
  const m=lidars[c.model]
  select('Frame rate',m.rates.map(r=>r+' Hz'),m.rates.indexOf(c.hz),i=>{c.hz=m.rates[i];ctx.changed();summary()})
  select('Returns',m.returns.map(r=>modes[r]),m.returns.indexOf(c.mode),i=>{c.mode=m.returns[i];ctx.changed();summary()})
  add('<h3>Mounting · vehicle frame</h3><p>Origin on the road under the rear axle. x forward, y left, z up.</p>')
  fields(c.mount,[['x','Forward',-3,5,.01,' m'],['y','Left',-1.5,1.5,.01,' m'],['z','Height',.1,3,.005,' m'],['yaw','Yaw',-180,180,.5,'°'],['pitch','Pitch',-45,45,.25,'°'],['roll','Roll',-45,45,.25,'°']],()=>{ctx.changed();summary()})
  if(m.kind==='rotating'){
   add('<p>Scan seam, azimuth where each revolution starts.</p>')
   c.startAz??=180
   fields(c,[['startAz','Scan start',-180,180,5,'°']],()=>ctx.changed())
  }
  add('<h3>Simulation quality</h3>')
  c.faceScale??=1
  fields(c,[['faceScale','Render resolution',.4,1.6,.05,'×']],()=>ctx.changed())
  select('See own body',['No','Yes'],c.seeEgo?1:0,i=>{c.seeEgo=!!i;ctx.changed()})
  add('<p id="lidarSummary"></p>')
  const summary=()=>{
   const clear=m.range10,fog=rangeAt(m,.1,extinction({fog:.6})),rain=rangeAt(m,.1,extinction({rain:.7})),dark=rangeAt(m,.05,0),bright=rangeAt(m,.9,0)
   const cost=lidarCost(list)
   document.getElementById('lidarSummary').innerHTML=
    m.name+' · '+m.channels+' channels · '+(m.az[1]-m.az[0])+'° × '+(m.el[1]-m.el[0]).toFixed(1)+'° · '+m.wavelength+' nm<br>'+
    'Range · '+dark.toFixed(0)+' m at 5 % · '+clear+' m at 10 % · '+bright.toFixed(0)+' m at 90 %<br>'+
    'Precision 1σ '+(m.sigma*100).toFixed(1)+' cm · Divergence '+m.divergence[0]+'° × '+m.divergence[1]+'°<br>'+
    'Dense fog '+fog.toFixed(0)+' m · heavy rain '+rain.toFixed(0)+' m at 10 %<br>'+
    'All enabled sensors · '+(cost.pointsPerSecond/1e6).toFixed(2)+' M points/s · '+cost.mibPerSecond.toFixed(1)+' MiB/s recorded'
  }
  summary()
  add('<h3>Point cloud view</h3>')
  select('Colour',colorModes.map(x=>x[0].toUpperCase()+x.slice(1)),Math.max(0,colorModes.indexOf(state.cloud.mode)),i=>{state.cloud.mode=colorModes[i];ctx.changed()})
  fields(state.cloud,[['size','Point size',.4,3,.1,'×'],['rMax','Colour range',20,250,5,' m']],()=>ctx.changed())
  add('<div class="split"><button id="lidarView">Show in sensor view</button></div>')
  on('lidarView',()=>ctx.preview('lidar:'+c.id))
 }
 add('<h3>Surround view</h3>')
 const sc=surround.config,sv=state.surround
 select('Surround view',['Off','On'],sv.enabled?1:0,i=>{sv.enabled=!!i;ctx.changed()})
 select('Projection',['Top view','3D bowl'],sc.view.mode==='bowl'?1:0,i=>{sc.view.mode=i?'bowl':'top';ctx.changed();sensorPanel(ctx)})
 if(sc.view.mode==='top')fields(sc.view,[['range','Covered area',3,20,.5,' m'],['centerShift','Shift',-3,3,.1,' m']],()=>ctx.changed())
 else fields(sc.view,[['yaw3d','Viewpoint yaw',0,360,5,'°'],['tilt3d','Tilt',15,85,1,'°'],['height3d','Height',2,14,.1,' m'],['distance3d','Distance',3,18,.1,' m'],['fov3d','Field of view',30,100,1,'°'],['bowlFlat','Flat floor radius',2,12,.5,' m'],['bowlRadius','Bowl radius',6,30,.5,' m']],()=>ctx.changed())
 add('<h3>Output</h3>')
 select('Picture size',['480 × 640','720 × 960','1080 × 1440'],[480,720,1080].indexOf(sc.view.width)<0?1:[480,720,1080].indexOf(sc.view.width),i=>{
  const w=[480,720,1080][i];sc.view.width=w;sc.view.height=w*4/3;ctx.changed()
 })
 add('<h3>Cameras</h3>')
 select('Fisheye resolution',['640 × 480','960 × 720','1280 × 960'],[640,960,1280].indexOf(sc.camera.width)<0?1:[640,960,1280].indexOf(sc.camera.width),i=>{
  const w=[640,960,1280][i];sc.camera.width=w;sc.camera.height=w*3/4;sc.camera.face=[384,512,704][i];ctx.changed()
 })
 fields(sc.camera,[['fov','Fisheye field of view',150,200,1,'°'],['vignette','Vignetting',0,1,.05],['noise','Sensor noise',0,2,.05],['far','Draw distance',40,400,10,' m']],()=>ctx.changed())
 add('<h3>Stitching</h3>')
 fields(sc.stitch,[['seam','Seam angle',25,60,1,'°'],['blend','Blend width',0,40,1,'°'],['balance','Exposure balance',0,1,.05],['fade','Edge fade',0,.4,.01]],()=>ctx.changed())
 select('Raw fisheye frames',['Not recorded','Recorded'],sc.raw?1:0,i=>{sc.raw=!!i;ctx.changed()})
 add('<h3>Guide lines</h3>')
 select('Trajectory from steering',['Off','On'],sc.guides.trajectory?1:0,i=>{sc.guides.trajectory=!!i;ctx.changed()})
 select('Distance lines',['Off','On'],sc.guides.distance?1:0,i=>{sc.guides.distance=!!i;ctx.changed()})
 select('Ultrasonic arcs',['Off','On'],sc.guides.ultrasonic?1:0,i=>{sc.guides.ultrasonic=!!i;ctx.changed()})
 add('<div class="split"><button id="surroundView">Show in sensor view</button></div>')
 on('surroundView',()=>ctx.preview('surround'))
 add('<p>The surround picture is stitched from four equidistant fisheye cameras at the grille, the tailgate and both mirrors. Tall objects stretch away from the camera, as in a real car.</p>')
 // IMU + GPS and semantic pictures (0.113) add their own sections.
 for(const f of ctx.sections??[])f()
}
