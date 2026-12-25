// Endurance test of the street events. The route pilot drives without a
// picture. Counts contacts, long stops, events and invalid numbers.
//
//   node tools/soak110.mjs .
//   ZONES=22,23,24 SEEDS=1,2,3 SECS=130 node tools/soak110.mjs .
//
// Each start and seed runs twice, without events and with frequent events.
import {pathToFileURL} from 'url'
import {fork} from 'child_process'
import os from 'os'
const [,self,tree,job]=process.argv,root=pathToFileURL(tree+'/').href
const base={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4'}
const zonesRun=(process.env.ZONES??'0,3,4,5,6,14,22,23,24').split(',').map(Number),seeds=(process.env.SEEDS??'1,2,3,42').split(',').map(Number),secs=+(process.env.SECS??120)
if(job){
 const {createSim,step,pilot,zones}=await import(root+'src/sim.js')
 const [zone,seed,incidents]=JSON.parse(job)
 const s=createSim(zone,{...base,seed,incidents}),seen=new Set(),count={},imp=[],stops=[]
 let stuck=0,minTTC=99
 for(let i=0;i<60*secs;i++){
  const c0=s.contacts;step(s,pilot(s))
  if(s.contacts>c0)imp.push([s.event,s.lastActor,'s'+s.ego.s.toFixed(0),(i/60).toFixed(0)+'s',s.incidents?.active.map(e=>e.type+':'+e.phase).join()].join('|'))
  if(Math.abs(s.ego.v)<.05)stuck++;else{if(stuck>60*22)stops.push((stuck/60).toFixed(0)+'s@'+s.ego.s.toFixed(0));stuck=0}
  for(const e of s.incidents?.active??[])if(!seen.has(e.serial)){seen.add(e.serial);count[e.type]=(count[e.type]??0)+1}
  const bad=[...s.cars,...s.people,...(s.objects??[])].find(a=>![a.x,a.z,a.h,a.v,a.s,a.d].every(Number.isFinite));if(bad)throw Error('nan '+JSON.stringify(bad))
 }
 if(stuck>60*22)stops.push((stuck/60).toFixed(0)+'s@'+s.ego.s.toFixed(0)+' END '+(s.incidents?.active.map(e=>e.type+':'+e.phase+':'+e.s.toFixed(0)).join()??''))
 process.send({zone:zones[zone].name,seed,incidents,m:Math.round(s.meters),contacts:s.contacts,stops,guards:s.interventions?.length??0,count,imp})
 process.exit(0)
}
const jobs=[];for(const z of zonesRun)for(const seed of seeds)for(const i of [0,2])jobs.push([z,seed,i])
const out=[],total=jobs.length
await Promise.all(Array.from({length:Math.min(12,os.cpus().length-2)},async()=>{while(jobs.length){const j=jobs.shift();await new Promise(r=>{const p=fork(self,[tree,JSON.stringify(j)],{execArgv:process.execArgv});p.on('message',m=>{out.push(m);console.log(m.zone.padEnd(18),'seed',m.seed,'ev',m.incidents,m.m+'m','contacts',m.contacts,m.stops.join(' '),JSON.stringify(m.count),m.imp.slice(0,3).join(' ; '))});p.on('exit',c=>{if(c)console.log('CRASH',j);r()})})}}))
const sum=f=>out.filter(f).reduce((a,b)=>a+b.contacts,0),all={};for(const o of out)for(const k in o.count)all[k]=(all[k]??0)+o.count[k]
console.log('runs',out.length,'/',total,all,'contacts with events',sum(o=>o.incidents),'without',sum(o=>!o.incidents))
