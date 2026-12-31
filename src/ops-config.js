// Settings of the operation center. One table for the page, the agent tools and the engine.
// src: where the number comes from. "assumption" means: nobody publishes it, please change it and look at the effect.
const S=(key,label,group,value,o={})=>({key,label,group,value,...o})
export const settings=[
 S('taxis','Robotaxis','fleet',12,{min:0,max:60,step:1}),
 S('bots','Delivery bots','fleet',10,{min:0,max:60,step:1}),
 S('humanoids','Humanoid robots','fleet',4,{min:0,max:30,step:1}),
 S('taxiDemand','Rides for one taxi and hour','fleet',2.2,{min:.2,max:6,step:.1,src:'assumption'}),
 S('botDemand','Deliveries for one bot and hour','fleet',1.8,{min:.2,max:5,step:.1,src:'assumption'}),
 S('walkDemand','Walks for one humanoid and hour','fleet',3,{min:.2,max:8,step:.1,src:'assumption'}),
 S('operators','Operators at the desks','crew',3,{min:1,max:24,step:1}),
 S('group','Systems for one operator','crew',12,{min:1,max:80,step:1,note:'Systems above this number are not in service until somebody can watch them'}),
 S('teamwork','Who answers a request','crew','own',{options:{own:'Only the own operator',pool:'The first free operator'}}),
 S('confirm','Confirm each mission by hand','crew',true),
 S('rounds','Seconds between two looks at a system','crew',180,{min:0,max:1200,step:10,note:'0: no rounds. The law asks for no permanent watching'}),
 S('selfcheck','Systems find hidden faults alone','crew',false,{note:'On: a self-check compares the sensors all the time. Then nobody has to look for hidden faults'}),
 S('skill','Skill of the operators','crew',1,{min:.6,max:1.4,step:.05,note:'1.2 is 20 % faster'}),
 S('tired','Operators get tired','crew',true),
 S('breaks','Break every … minutes','crew',120,{min:30,max:480,step:10,src:'assumption'}),
 S('stress','Events, compared with normal','events',1,{min:0,max:30,step:.5,note:'1 is our estimate of normal operation'}),
 S('mixRandom','Share: random','events',.5,{min:0,max:1,step:.05}),
 S('mixSystematic','Share: systematic','events',.3,{min:0,max:1,step:.05}),
 S('mixHunt','Share: close to failures','events',.2,{min:0,max:1,step:.05}),
 S('weather','Weather','events','auto',{options:{auto:'Changes by itself',clear:'Clear',rain:'Rain',storm:'Storm',fog:'Fog',snow:'Snow'}}),
 S('link','Quality of the radio link','events',1,{min:0,max:1,step:.05,note:'1 is good, 0 loses the link often'}),
 S('releaseDays','Days between two software releases','release',7,{min:1,max:28,step:1}),
 S('learn','New rules after incidents','release',true,{note:'Off: the software stays as it is, for comparison'}),
 S('rollout','Rollout in steps','release',true,{note:'5 %, 25 %, 100 % of the fleet'}),
 S('area','Area of operation','world','de',{options:{de:'Little Germany',all:'Little Germany, America and China'}}),
 S('traffic','Other cars in town','world',22,{min:0,max:60,step:1}),
 S('walkers','People in town','world',36,{min:0,max:120,step:2}),
 S('seed','Seed','world',1,{min:1,max:9999,step:1})
]
export const defaults=Object.fromEntries(settings.map(s=>[s.key,s.value]))
/** big: studies in fast mode may use more systems than the yard of the hall has places for. */
export function readConfig(o={},big=false){
 const c={...defaults}
 for(const s of settings){
  let v=o[s.key];if(v==null)continue
  if(s.options){if(!(v in s.options))throw Error(`${s.key} must be one of ${Object.keys(s.options).join(', ')}`)}
  else if(typeof s.value==='boolean')v=v===true||v==='true'||v===1
  else{v=+v;if(!Number.isFinite(v))throw Error(`${s.key} must be a number`);const top=s.max*(big&&['taxis','bots','humanoids','operators','group'].includes(s.key)?20:1);if(v<s.min||v>top)throw Error(`${s.key} must be between ${s.min} and ${top}`)}
  c[s.key]=v
 }
 for(const k of Object.keys(o))if(!(k in defaults)&&!['start','mode'].includes(k))throw Error('Unknown setting '+k)
 return c
}
// Work of an operator: median seconds, spread, limit for the first action, priority (small first), class of the limit
export const tasks={
 contact:{name:'Contact or collision',median:75,sigma:.45,limit:10,rank:0,red:true,src:'assumption'},
 medical:{name:'Passenger needs help',median:90,sigma:.5,limit:10,rank:0,red:true,src:'assumption'},
 off:{name:'Switch off the driving function',median:8,sigma:.35,limit:10,rank:0,red:true,src:'assumption'},
 stop:{name:'Safe stop with passengers',median:55,sigma:.4,limit:10,rank:1,red:true,src:'assumption'},
 release:{name:'Release of a manoeuvre',median:16,sigma:.5,limit:30,rank:2,src:'Waymo: "seconds"; Cruise 2023'},
 question:{name:'Question of a system',median:9,sigma:.45,limit:30,rank:3,src:'Waymo: "seconds"'},
 help:{name:'System is stuck',median:32,sigma:.55,limit:30,rank:3,src:'assumption'},
 cause:{name:'Find the cause of a stop',median:70,sigma:.45,limit:300,rank:4,src:'assumption'},
 talk:{name:'Talk to a guest',median:35,sigma:.5,limit:60,rank:4,src:'assumption'},
 confirm:{name:'Confirm a mission',median:5,sigma:.35,limit:60,rank:5,src:'assumption'},
 note:{name:'Write down',median:18,sigma:.4,limit:1800,rank:6,src:'assumption'},
 round:{name:'Look at one system',median:2.6,sigma:.3,limit:1e9,rank:9,src:'assumption'}
}
export const study={red:{seconds:10,share:.95},amber:{seconds:30,share:.95},busy:.70,wrong:.02,silent:{seconds:120,share:.90}}
