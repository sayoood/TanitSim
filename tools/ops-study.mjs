// How many systems can one operator watch? node tools/ops-study.mjs [workers] [only]
// Every size gets the same number of system hours (EXPOSURE). A scenario stops after three sizes in a row that break a limit. Results: docs/report-ops/results/capacity.json
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {shift,judge,fleetFor,capacity,shiftsFor,smooth} from '../src/ops-study.js'
const GRID=[4,8,12,16,20,24,28,32,36,40,45,50,55,60,70,80,100,120,150,200,250],T=(id,name,set={},o={})=>({id,name,set,operators:6,...o}),EXPOSURE=80000
const TEAM={teamwork:'pool',rounds:0,selfcheck:true}
export const scenarios=[
 // four ways to organise the work
 T('eyes','Own group, looks at each system every 55 s',{teamwork:'own',rounds:55,selfcheck:false}),
 T('eyes80','Own group, looks at each system every 80 s',{teamwork:'own',rounds:80,selfcheck:false}),
 T('own','Own group, systems check themselves',{teamwork:'own',rounds:0,selfcheck:true}),
 T('team','Team of six, systems check themselves',TEAM),
 T('auto','Team of six, missions start without a click',{...TEAM,confirm:false}),
 // size of the team
 T('team2','Team of two',TEAM,{operators:2}),T('team3','Team of three',TEAM,{operators:3}),T('team12','Team of twelve',TEAM,{operators:12}),
 // one kind of system
 T('taxis','Only robotaxis',TEAM,{mix:{taxis:1,bots:0,humanoids:0}}),T('bots','Only delivery bots',TEAM,{mix:{taxis:0,bots:1,humanoids:0}}),T('humanoids','Only humanoid robots',TEAM,{mix:{taxis:0,bots:0,humanoids:1}}),
 // what if our assumptions are wrong
 T('half','Half as many events',{...TEAM,stress:.5}),T('double','Twice as many events',{...TEAM,stress:2}),T('four','Four times as many events',{...TEAM,stress:4}),T('slow','Operators 20 % slower',{...TEAM,skill:.8}),T('fast','Operators 20 % faster',{...TEAM,skill:1.2}),
 T('night','Night shift',TEAM,{start:22}),T('rush','Twice as many missions',{...TEAM,taxiDemand:4.4,botDemand:3.6,walkDemand:6}),T('storm','Rain all day',{...TEAM,weather:'rain'})
]
export function level(s,n){
 const rows=[],many=shiftsFor(n*s.operators,EXPOSURE);for(let i=1;i<=many;i++)rows.push(shift({...s.set,...fleetFor(n*s.operators,s.mix),operators:s.operators,group:n,seed:i},{start:s.start??10}));return {n,systems:n*s.operators,...judge(rows)}
}
if(isMainThread&&process.argv[1]?.endsWith('ops-study.mjs')){
 const file=new URL('../docs/report-ops/results/capacity.json',import.meta.url);mkdirSync(new URL('.',file),{recursive:true})
 const only=process.argv[3]?.split(','),jobs=scenarios.filter(s=>!only||only.includes(s.id)),out=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};let next=0;const t0=Date.now()
 await Promise.all(Array.from({length:+(process.argv[2]??3)},()=>new Promise((done,fail)=>{const w=new Worker(new URL(import.meta.url)),give=()=>next<jobs.length?w.postMessage(jobs[next++]):(w.terminate(),done())
  w.on('message',({s,levels})=>{smooth(levels);for(const l of levels)delete l.pairs;out[s.id]={...s,levels,all:capacity(levels),without:capacity(levels,['L1','L2','L3','L4'])};writeFileSync(file,JSON.stringify(out,(k,v)=>typeof v==='number'?+v.toFixed(4):v));console.log(((Date.now()-t0)/1000).toFixed(0)+' s',s.id,'→',out[s.id].all.from+'–'+out[s.id].all.n,out[s.id].all.stop?.join(' ')??'',levels.map(l=>l.n+':'+Object.entries(l.ok).filter(q=>!q[1]).map(q=>q[0]).join('')).join(' '));give()});w.on('error',fail);give()})))
}else if(parentPort)parentPort.on('message',s=>{const levels=[];let bad=0,good=false;for(const n of GRID){const l=level(s,n);levels.push(l);if(Object.values(l.ok).every(Boolean)){bad=0;good=true}else bad++;if(bad>=(good?4:6))break}parentPort.postMessage({s,levels})})
