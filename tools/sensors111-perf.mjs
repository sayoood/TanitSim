// GPU cost of the lidar scans (EXT_disjoint_timer_query) with the simulator's own frames in between, like a running session.
import {launch,POSE_JS} from './sensors111-lab.mjs'
const L=await launch();const {page}=L
await page.evaluate(POSE_JS)
const out={}
for(const [name,zone,ticks,weather] of [['boulevard',0,420,{hour:12.6}],['motorway',3,500,{hour:14}]]){
 await page.evaluate(([zone,ticks,weather])=>window.sensorPose({zone,ticks,weather}),[zone,ticks,weather])
 out[name]=await page.evaluate(async()=>{
  const {makeLidar}=await import('./src/lidar.js'),V=await import('./src/view.js')
  const v=lab.view,s=window.pose,w=window.wx;v.update(s,w)
  const gl=v.renderer.getContext(),px=new Uint8Array(4),res={}
  const med=a=>{a=[...a].sort((x,y)=>x-y);return +a[a.length>>1].toFixed(2)}
  for(const [label,scale,which,cap] of [['AT128P+FT120',1,[0,1]],['AT128P',1,[0]],['FT120',1,[1]],['AT128P+FT120 render 0.6x',.6,[0,1]],['AT128P+FT120 range cap 120 m',1,[0,1],120],['VLP-16 360',1,'vlp'],['VLS-128 360',1,'vls']]){
   const lid=makeLidar(v,{timing:true})
   let cfgs=lid.defaults(s.ego.model||'concept')
   if(which==='vlp')cfgs=[{id:'a',model:'vlp16',mount:{x:2,y:0,z:1.7,yaw:0,pitch:0,roll:0},hz:10,mode:'strongest'}]
   else if(which==='vls')cfgs=[{id:'a',model:'vls128',mount:{x:2,y:0,z:1.75,yaw:0,pitch:0,roll:0},hz:10,mode:'strongest'}]
   else cfgs=which.map(i=>cfgs[i])
   for(const c of cfgs)lid.add({...c,faceScale:scale,rangeCap:cap})
   const sol=[],gla=[],gat=[],cpu=[]
   for(let i=0;i<12;i++){
    for(let k=0;k<8;k++){v.update(s,w);v.show(s,w,'front',V.droneDefault)}
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
    v.update(s,w)
    await lid.scan(s,w)
    cpu.push(lid.stats.ms)
    await new Promise(r=>setTimeout(r,40))
    const q=lid.poll();if(i>=4){sol.push(q.solid||0);gla.push(q.glass||0);gat.push(q.gather||0)}
   }
   res[label]={solid:med(sol),glass:med(gla),gather:med(gat),gpuTotal:+(med(sol)+med(gla)+med(gat)).toFixed(2),cpuWithSync:med(cpu)}
   lid.dispose()
  }
  res.mainFrameDrawCalls=v.renderer.info.render.calls
  return res
 })
}
console.log(JSON.stringify(out,null,1))
await L.close()
