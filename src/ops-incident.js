// The incident room: what happened, who caused how much of it, who pays in a first legal view, what follows.
// Method: repair each breach of a duty alone and together with the others, run the same moment again and share the damage fairly
// (Shapley value: the mean effect of a repair over all orders). The motion model is the one that made the case.
import {cases,play,ruleTable} from './ops-cases.js'
import {rulesOf,share} from './ops-release.js'
import {reportable,liability,disclaimer} from './ops-law.js'
const {max,min,round}=Math
export const sides={system:'Software of the system',holder:'Holder',operator:'Technical supervision',other:'Other person',third:'Somebody else',rest:'Risk of operation'}
// Costs of the damage for a first reserve in € (assumption, order of magnitude only)
const costs={taxi:{light:[800,6000],injury:[15000,120000],serious:[150000,1500000],damage:[1500,14000]},bot:{light:[300,3000],injury:[4000,40000],serious:[40000,300000],damage:[400,4500]},humanoid:{light:[300,3000],injury:[4000,40000],serious:[40000,300000],damage:[1000,15000]}}
export function shapley(items,value){
 const n=items.length,v=new Map(),of=m=>{if(!v.has(m))v.set(m,value(items.filter((_,i)=>m>>i&1)));return v.get(m)},f=[1];for(let i=1;i<=n;i++)f[i]=f[i-1]*i
 const out=items.map((_,i)=>{let s=0;for(let m=0;m<1<<n;m++)if(!(m>>i&1)){let k=0;for(let j=0;j<n;j++)k+=m>>j&1;s+=f[k]*f[n-1-k]/f[n]*(of(m)-of(m|1<<i))}return s})
 return {shares:out,none:of(0),all:of((1<<n)-1),runs:v.size,of}
}
export function analyse(c,o={}){
 const sc=cases[c.scenario],id=c.scenario,rules=c.rules,replay=play(id,c.p,rules,{series:true}),human=play(id,c.p,rules,{who:'driver',series:true})
 const list=sc.causes.filter(q=>q.present(c.p,rules))
 const S=shapley(list,set=>{let p=c.p,r=rules;for(const q of set)[p,r]=q.fix(p,r);return play(id,p,r).harm})
 // A repair that makes it worse gets no share; what no repair takes away is the risk of operation.
 const pos=S.shares.map(v=>max(0,v)),left=max(0,S.all),sum=pos.reduce((a,b)=>a+b,0)+left||1
 const causes=list.map((q,i)=>({id:q.id,side:q.side,text:q.text,law:q.law,share:pos[i]/sum,alone:S.of(1<<i),avoids:!playHit(id,...q.fix(c.p,rules))})).sort((a,b)=>b.share-a.share)
 if(left>1e-6)causes.push({id:'rest',side:'rest',text:'Not avoidable with the known repairs',law:'§ 7 (1) StVG',share:left/sum,alone:S.none,avoids:false})
 const bySide={};for(const q of causes)bySide[q.side]=(bySide[q.side]??0)+q.share
 // The mildest change of one rule that avoids this contact.
 const ways=[]
 for(const k of rulesOf(id)){const q=ruleTable[k],vals=[];for(let v=q.min;v<=q.max+1e-9;v+=q.step)vals.push(+v.toFixed(3));vals.sort((a,b)=>share(k,a)-share(k,b));const v=vals.find(v=>share(k,v)>share(k,rules[k])&&!playHit(id,c.p,{...rules,[k]:v}));if(v!=null)ways.push({key:k,text:q.text,from:rules[k],to:v,unit:q.unit})}
 return {id:c.id,replay,human,causes,bySide,ways,none:S.none,runs:S.runs+2,liability:legal(c,sc,bySide,human),class:c.critical?'critical':'emergency',report:reportable[c.critical?'critical':'emergency'],measures:measures(c,sc,causes,ways),disclaimer,summary:summary(c,sc,causes,human,replay),...(o.extra??{})}
}
const playHit=(id,p,r)=>!!play(id,p,r).hit
export function legal(c,sc,by,human){
 const own=(by.system??0)+(by.holder??0)+(by.operator??0)+(by.rest??0),other=by.other??0,[lo,hi]=costs[c.kind][c.severity]??[0,0],rows=[],open=[]
 const child=sc.victim==='child',car=sc.victim==='car'||sc.id==='yard'||sc.id==='zebra'
 let pays=1
 if(c.kind==='humanoid'){
  rows.push(['Operator of the robot','§ 823 (1) BGB','A walking robot is not a motor vehicle. The operator pays when a duty of care was broken',by.system||by.holder?'likely':'open'])
  open.push('For humanoid robots in public there are no special rules at the end of 2026')
  if(by.system)rows.push(['Manufacturer','Product liability, new law since 9 December 2026','Software is a product. The speed rule did not fit the place','likely'])
  pays=min(1,own+.0)
 }else if(car){
  // Two holders share by causes; the operating risk of both counts, so nobody goes below 20 % unless the own part is nearly zero.
  pays=own<.08?0:max(.2,min(.8,own));if(other<.08)pays=1
  rows.push(['Holder of the '+(c.kind==='taxi'?'taxi':'bot'),'§§ 7, 17 StVG','Shares follow the causes of both sides',`about ${round(pays*100)} %`],['Holder and driver of the other vehicle','§§ 7, 17, 18 StVG','The driver is responsible only with fault',`about ${round((1-pays)*100)} %`])
 }else{
  // Injured people outside a vehicle: the holder pays without fault; own fault of adults reduces it.
  const cut=child?0:other>.9?.75:other>.6?.5:other>.3?.25:0;pays=1-cut
  rows.push(['Holder','§ 7 (1) StVG','Pays also without fault. Force majeure would free the holder; a person on the road is no force majeure',cut?`about ${round(pays*100)} %`:'100 %'])
  rows.push([child?'Child':'Injured person',child?'§ 828 (2) BGB':'§ 9 StVG, § 254 BGB',child?'Under ten years a child is not responsible for an accident with a motor vehicle':'Own part of the cause reduces the claim',child?'no reduction':cut?`about ${round(cut*100)} % less`:'no reduction'])
 }
 if(c.kind==='bot')rows.push(['Holder of the bot','§ 8 no. 1 StVG','Slow vehicles are normally free from § 7, but not in autonomous operation','§ 7 applies when the bot counts as a motor vehicle']),open.push('Bots on pavements run with a single permit. Whether a bot is a motor vehicle in the sense of the law is not finally clear')
 if(by.system>.15&&c.kind!=='humanoid')rows.push(['Manufacturer','§ 1f (3) StVG, product liability','A rule of the software was part of the cause. The insurance of the holder can ask for the money back',by.system>.5?'likely':'possible'])
 if(by.holder>.05)rows.push(['Holder, own fault','AFGBV § 13 (1), § 823 BGB','A limited sensor should have been found in the daily check','likely'])
 rows.push(['Technical supervision',"§ 1f (2) StVG, § 823 BGB",by.operator>.01?'A duty of the supervision was part of the cause':'No breach of a duty found. They are not the driver and do not have to watch all the time',by.operator>.01?'possible':'no'])
 if(c.passengers)rows.push(['Guests in the taxi','§§ 7, 8a StVG','Claims of paying guests cannot be excluded for injuries','100 %'])
 open.push('Injuries and costs are estimates from the speed of the contact',human.hit?'A careful human driver would not have avoided the contact; courts still ask what the system could have done better':'A careful human driver would have avoided the contact. This speaks against the software')
 return {rows,open,pays,reserve:[round(lo*pays/100)*100,round(hi*pays/100)*100],limits:{people:liability.people,things:liability.things},insurance:'§ 115 VVG: injured people can claim directly from the insurance'}
}
function measures(c,sc,causes,ways){
 const m=[{what:'System stays locked until the check in the workshop is signed',law:'AFGBV § 14 (3)',who:'Holder',done:true},{what:'Record of the 13 kinds of data and the 14 seconds around the contact is safe',law:'§ 1g StVG; UN R185 Annex 8',who:'Holder',done:true}]
 if(c.critical)m.push({what:'First notice to the authority, then the report within 30 days',law:'UN R185 7.4.7, 7.4.8',who:'Manufacturer',done:true})
 else m.push({what:'Goes into the yearly summary',law:'UN R185 7.4.9',who:'Manufacturer',done:true})
 if(ways.length)m.push({what:'Proposal for the next release: '+low(ways[0].text)+` ${ways[0].from} → ${ways[0].to} ${ways[0].unit}`,law:'UN R185 7.1.8',who:'Safety team'})
 else m.push({what:'No rule of today avoids this case: look for a better sensor view or another route',law:'UN R185 7.1.8',who:'Safety team'})
 if(causes.some(q=>q.id==='view'))m.push({what:'Clean and measure the sensors of all systems of this type today',law:'AFGBV § 13',who:'Holder'})
 if(causes.some(q=>q.side==='other'&&q.share>.4))m.push({what:'Tell the city about this place',law:'UN R185 7.1.8.6',who:'Safety team'})
 m.push({what:'Case goes to the scenario room and is tested before every release',law:'UN R185 7.1.8.2',who:'Scenario team',done:true})
 return m
}
function summary(c,sc,causes,human,q){
 const top=causes[0],kind={taxi:'taxi',bot:'delivery bot',humanoid:'humanoid'}[c.kind]
 const speed=q.speed!=null?` The ${kind} drove ${round(q.speed)} km/h${c.scenario==='door'?' (cyclist)':''}`:'',hit=q.hit?q.hit.own!=null&&q.hit.own<.15?` and stood still when the ${q.hit.actor} touched it.`:` and the contact came at ${c.kmh<1?'less than 1':round(c.kmh)} km/h.`:'.',two=causes[1]&&causes[1].id!=='rest'&&causes[1].share>.7*top.share
 // most of the harm stays with every known repair: then no cause may be called the main one
 const rest=causes.find(q=>q.id==='rest'),pc=q=>round(q.share*100),stays=rest&&(top===rest||rest.share>top.share)?(pc(rest)>=99?'No known repair would have changed this contact':`Mostly not avoidable with the known repairs (${pc(rest)} %)`)+(top!==rest&&pc(top)>=1?`; ${low(top.text)} explains ${pc(top)} %`:''):null
 return `${sc.name}.${speed}${speed?hit:''} ${stays??`${two?'Two causes of similar weight':'Main cause'}: ${top?low(top.text)+` (${pc(top)} %)`:'not clear'}${two?` and ${low(causes[1].text)} (${pc(causes[1])} %)`:''}`}. ${human.hit?`A careful human driver would also have had a contact, at ${round(human.v)} km/h.`:'A careful human driver would have avoided it.'}`
}
const low=t=>t[0].toLowerCase()+t.slice(1)
/** Fields of the short-term report, UN R185 Annex 4. */
export function report30(c,a,center){
 const s=center.byId.get(c.sys),d=c.data??{}
 return {headline:cases[c.scenario].name,class:c.critical?'critical':'emergency manoeuvre',status:c.state,feature:{taxi:'ADSF-2, no fallback user',bot:'Pavement delivery',humanoid:'Walking'}[c.kind],active:true,time:clock(c.t),place:d.place,weather:c.weather,light:c.light?'day':'night',speedBefore:a.replay.speed!=null?+a.replay.speed.toFixed(1):null,decelerationAfter:c.dec,recorder:'available',vin:s?.vin,mileage:s?round(s.total+s.km):null,software:c.version,
  injuries:{users:0,others:['injury','serious'].includes(c.severity)?1:0},damage:c.severity,restraints:'not triggered',towed:c.severity==='serious'||c.severity==='damage'&&c.harm>.02,description:a.summary,cause:a.causes[0]?.text,corrective:a.measures.filter(m=>!m.done).map(m=>m.what),newScenario:c.from!=='hunt',parties:['police','insurance','approval authority'],due:c.critical?clock(c.t+30*86400):'yearly summary'}
}
export const clock=t=>{const d=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],n=Math.floor(t/86400),s=t%86400,h=String(Math.floor(s/3600)).padStart(2,'0'),m=String(Math.floor(s%3600/60)).padStart(2,'0');return `Week ${1+Math.floor(n/7)}, ${d[n%7]} ${h}:${m}`}
/** Yearly summary, UN R185 Annex 5: counts per hour and per distance. */
export function periodic(center){
 const n=center.numbers(),r=n.reports,rows=Object.keys(reportable).map(k=>({kind:k,name:reportable[k].name,count:r[k]??0,perHour:(r[k]??0)/max(.001,n.hours),per1000km:(r[k]??0)/max(.001,n.km)*1000}))
 return {vehicles:center.systems.length,software:center.versions.map(v=>v.id),km:n.km,hours:n.hours,rows,contacts:n.contacts,severity:n.severity,injuries:(n.severity.injury??0)+(n.severity.serious??0)}
}
export const worst=(a,b)=>(b.harm-a.harm)||(b.t-a.t)
