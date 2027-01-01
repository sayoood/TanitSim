// The operation center for agents, computed in a helper process: runs of days and weeks in the fast mode, commands,
// reports, and the study of the group size. A run is its settings and its actions; every process can play it again.
import {src} from './home.mjs'
const [C,G,I,P,S,K,E]=await Promise.all(['ops-center.js','ops-config.js','ops-incident.js','ops-proof.js','ops-study.js','ops-cases.js','ops-events.js'].map(f=>import(src(f))))
const {Center,HOUR}=C,{clock}=I,open=new Map(),r1=x=>x==null?null:Math.round(x*10)/10,r3=x=>x==null?null:Math.round(x*1000)/1000
// A critical moment is not always a contact: say how it ended, before the time goes on.
const ended=(c,id)=>c.cases.some(q=>q.id===id)?'contact':c.library.some(q=>q.id===id)?'near miss':'avoided'
const act=(c,a)=>{const out=a.command?c.command({...a.command,by:'agent',sign:'agent'}):null;if(out?.case)out.end=ended(c,out.case);if(a.hours)c.advance(c.t+a.hours*HOUR);return out}
/** Opens the run or plays it again, then acts. */
export function run({key,config,acts,next}){
 let w=open.get(key)
 if(!w||w.n!==acts.length){w={c:new Center(config,{start:10*HOUR}),n:0};for(const a of acts){act(w.c,a);w.n++}open.clear();open.set(key,w)}
 let did=null;if(next){did=act(w.c,next);w.n++}
 return {did,...state(w.c)}
}
const count=(l,f)=>{const o={};for(const q of l){const k=f(q);o[k]=(o[k]??0)+1}return o}
function state(c){
 const n=c.numbers(),v=c.versions[c.live]
 return {clock:clock(c.t),hours:r1(n.time/HOUR),fleet:c.systems.length,services:n.services,states:count(c.systems,s=>s.state),done:n.done,open:n.open,cancelled:n.cancelled,km:Math.round(n.km),busy:r3(n.busy.reduce((a,b)=>a+b,0)/n.busy.length),busiest:r3(Math.max(...n.busy)),red:n.red,amber:n.amber,silent:n.silent,wrong:r3(n.wrong),pickup:n.pickup,
  asked:n.asked,alone:n.alone,critical:n.critical,near:n.near,contacts:n.contacts,severity:n.severity,mrc:n.mrc,events:n.events,reports:n.reports,weather:c.weather.kind,version:v.id,versions:c.versions.length,checksum:c.checksum(),
  waiting:[...c.tasks.values()].filter(t=>t.rank<=4).sort((a,b)=>a.key-b.key).slice(0,8).map(t=>({task:t.id,sys:t.sys,kind:G.tasks[t.kind].name,seconds:Math.round(c.t-t.t0),operator:t.op})),
  news:c.feed.slice(-6).map(f=>({t:clock(f.t),text:(f.sys?f.sys+': ':'')+f.text}))}
}
export function report({key,config,acts,what,id}){
 run({key,config,acts});const c=open.get(key).c
 if(what==='incidents')return {total:c.cases.length,list:[...c.cases].sort(I.worst).slice(0,20).map(q=>({id:q.id,t:clock(q.t),sys:q.sys,scenario:q.scenario,name:K.cases[q.scenario].name,kmh:r1(q.kmh),severity:q.severity,critical:!!q.critical,state:q.state,version:c.versions[q.version]?.id??q.version}))}
 if(what==='incident'){
  const q=c.cases.find(q=>q.id===id)??(id?null:[...c.cases].sort(I.worst)[0]);if(!q){const n=c.library.find(q=>q.id===id);return {unknown:id??'any',known:c.cases.slice(-8).map(q=>q.id),near:n?{id:n.id,t:clock(n.t),sys:n.sys,name:K.cases[n.scenario].name,kmh:r1(n.kmh),gap:n.gap,ttc:n.ttc,dec:n.dec}:null}}
  const a=I.analyse(q),short=I.report30(q,a,c);return {id:q.id,t:clock(q.t),sys:q.sys,scenario:q.scenario,p:q.p,severity:q.severity,summary:a.summary,causes:a.causes.map(x=>({side:I.sides[x.side],text:x.text,law:x.law,share:r3(x.share),avoids:x.avoids})),bySide:a.bySide,human:{hit:!!a.human.hit,kmh:r1(a.human.v)},ways:a.ways,rows:a.liability.rows,open:a.liability.open,reserve:a.liability.reserve,class:a.class,measures:a.measures,report:short,disclaimer:a.disclaimer}
 }
 if(what==='law'){const l=P.prove(c);return {total:l.length,ok:l.filter(d=>d.ok===true).length,design:l.filter(d=>d.ok&&d.ok!==true).length,idle:l.filter(d=>d.ok==null).length,open:l.filter(d=>d.ok===false).length,list:l.map(d=>({id:d.id,law:d.src,clause:d.clause,duty:d.duty,ok:d.ok,text:d.text}))}}
 if(what==='releases')return {live:c.versions[c.live].id,list:c.versions.map(v=>({id:v.id,t:clock(v.t),state:v.state,share:v.share,notes:v.notes,why:v.why??null,shadow:v.shadow??null,km:Math.round(v.stats.km),contacts:v.stats.contacts,near:v.stats.near})),rules:c.versions[c.live].rules}
 if(what==='scenarios')return {total:c.library.length,list:Object.entries(count(c.library,q=>q.scenario)).map(([k,n])=>({id:k,name:K.cases[k].name,who:K.cases[k].who,n,contacts:c.library.filter(q=>q.scenario===k&&q.hit).length}))}
 if(what==='operators')return {list:c.crew.map(o=>({id:o.id,group:o.group.length,busy:r3((o.busy+(o.task?c.t-o.since:0))/(c.t-c.from)),tasks:o.tasks,rounds:o.rounds,wrong:o.wrong,waiting:o.queue.length}))}
 if(what==='systems')return {list:c.systems.map(s=>({id:s.id,state:s.state,charge:r3(s.soc),operator:s.operator,version:c.versions[s.version].id,why:s.why??null,locked:s.locked??null}))}
 throw Error('Unknown report '+what)
}
/** One group size: many shifts, judged with the limits that were fixed before the first measurement. */
export function level({config,n,operators,exposure,mix,step=()=>{}}){
 const rows=[],shifts=S.shiftsFor(n*operators,exposure);for(let i=1;i<=shifts;i++){rows.push(S.shift({...config,...S.fleetFor(n*operators,mix),operators,group:n,seed:i}));if(i%5===0)step(i)}return {n,systems:n*operators,...S.judge(rows)}
}
export const settings=G.settings,limits=G.study,events=E.events,cases=K.cases,readConfig=G.readConfig,capacity=S.capacity
