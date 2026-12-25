import {createSim,step,pilot,overlaps,DT} from '../src/sim.js'
import {pass,hold} from '../src/circulation.js'
import {hub,zc,bounds} from '../src/round.js'
import {dimensions,variant} from '../src/catalog.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {abs,hypot,max,min}=Math
const reports=[],preview=process.argv.includes('--preview')
const count=Number(process.argv.slice(2).find(v=>!v.startsWith('--'))??9)
assert.ok(Number.isInteger(count)&&count>=1&&count<=9)
for(let n=0;n<count;n++){
 const config=[{}, {circleCars:0,density:0,walkers:0,promenade:0,sideTraffic:0,transit:0},
  {circleCars:12,seed:1,pace:1.35,gap:.75,density:66,yieldGap:3.3},
  {circleCars:18,seed:400,pace:1.13,gap:1.61,density:75,yieldGap:5.8},
  {circleCars:5,seed:201,pace:.65,gap:2.31,density:19},
  {circleCars:14,seed:73,pace:.9,gap:1.1,density:37,yieldGap:4.7}, {density:9,circleCars:8},
  {density:8,circleCars:18,seed:4,pace:1.25,yieldGap:6.6,gap:.75,promenade:0,walkers:0,transit:0,sideTraffic:0},
  {density:0,circleCars:8,seed:36,promenade:0,walkers:0,transit:0,sideTraffic:0}][n]
 for(const zone of [2,11,12]){
  const sim=createSim(zone,{...config,...(preview?{orbitPreview:true}:{})}),e=sim.ego
  const report={n,zone,config:sim.cfg,crossTraffic:sim.cars.filter(c=>c.orbit!=null).length,passes:0,wait:0,braking:0,stationary:0,
   yields:0,entries:0,held:0,worstHold:null,close:0,shortestGap:null,impact:0,road:0,peakDecel:0,snaps:0,strideError:0,examples:[]}
  const note=(type,...info)=>{if(report.examples.length<4)report.examples.push([type,sim.tick,...info])}
  let local=[]
  const seconds=zone===2?125:230
  for(let i=0;i<seconds*60;i++){
   const cruise=pilot(sim)
   const prev=[e,...sim.cars.filter(c=>!c.flow&&!c.cross&&abs(c.z-zc)<82)].map(a=>[a,pass(a),a.x,a.z,a.v,a.h])
   step(sim,cruise)
   if(e.yieldTo!=null){report.wait++;if(e.braking>.085)report.braking++;if(e.v<.35)report.stationary++}
   if(sim.contact){note(sim.event,e.x,e.z,e.s,e.spur);break}
   local=[e,...sim.cars.filter(c=>!c.flow&&!c.cross&&abs(c.z-zc)<65)]
   for(const [a,prevPass,x,z,v,h] of prev){
    const p=pass(a)
    if(!p||!prevPass)continue
    if(a.yieldTo!=null&&a!==e)report.yields++
    if(a.yieldTo!=null&&a.v<.05&&p.q>hold-4&&p.q<hold){
     const [width,,length]=dimensions[variant(a.kind||'ego',a.id)]
     const {sin,cos}=Math
     const x=a.x,z=a.z-zc
     const gap=hypot(max(0,abs(x*cos(a.h)+z*sin(a.h))-width/2),max(0,abs(x*sin(a.h)-z*cos(a.h))-length/2))-hub.outer-.53-.471/2
     report.held++
     report.worstHold=min(report.worstHold??Infinity,gap)
    }
    if(a.orbit!=null)report.strideError=max(report.strideError,abs(hypot(a.x-x,a.z-z)/DT-a.v))
    if(a!==e)report.peakDecel=max(report.peakDecel,(v-a.v)/DT)
    if(a!==e&&(v-a.v)/DT>7.21){report.snaps++;note('snap',a.id,a.x,a.z,v,a.v,p,local.filter(c=>c!==a&&hypot(c.x-a.x,c.z-a.z)<14).map(b=>[b.id,b.x,b.z,b.v,pass(b)]))}
    if(p.q>=hold&&prevPass.q<hold){
     report.entries++
     for(const b of local){
      if(a===b)continue
      const u=pass(b)
      if(!u||u.q<=hold)continue
      const k=(4+p.arm-u.arm)%4
      if(k===0||k>=u.n)continue
      const range=hub.approach+k*hub.R*Math.PI/2-u.q
      if(range< -8.5)continue
      const gap=(range-1.6)/max(2,b.v)
      report.shortestGap=min(report.shortestGap??Infinity,gap)
      if(gap<sim.cfg.yieldGap-.12){
       report.close++;note('priority',a.id,p,b.id,u,gap,b.v)
      }
     }
    }
    if(a.orbit!=null&&p.q>=hub.approach&&prevPass.q<hub.approach)report.passes++
    if(a!==e&&i%7===0&&abs(a.z-zc)<48){
     const boundary=bounds(a,dimensions[variant(a.kind,a.id)])
     if(boundary){report.road++;note(boundary,a.id,a.x,a.z,a.h,p)}
    }
   }
   for(let j=0;j<local.length;j++)for(let k=0;k<j;k++){
    if(overlaps(local[j],local[k])){report.impact++;note('impact',local[j].id,local[k].id)}
   }
   if(e.s>632&&!e.spur)break
  }
  Object.assign(report,{contacts:sim.contacts,seconds:sim.time,meters:sim.meters,station:e.s,completed:e.s>=632&&!e.spur,clamps:sim.emergencyClamps})
  console.log(n,zone,Math.round(sim.time),Math.round(sim.meters),Math.round(e.s),report.passes,report.entries,report.road,report.close,report.impact,report.snaps,report.contacts,report.stationary,report.examples[0]||'')
  reports.push(report)
  await writeFile(preview?'evidence/circle-preview-39.json':'evidence/circle-flow.json',JSON.stringify(reports,null,2))
 }
}
assert.equal(reports.length,3*count)
for(const r of reports){
 assert.equal(r.crossTraffic,r.config.circleCars)
 assert.equal(r.contacts+r.impact+r.road+r.snaps+r.close,0)
 assert.ok(r.worstHold==null||r.worstHold>=0)
 assert.ok(r.strideError<.005)
 assert.ok(r.completed)
}
