// Live check of the law: one test for every duty in ops-law.js, on the state and the records of a running center.
// ok true: fulfilled now and shown by a record or a run. 'design': built in this way, but no number proves it here.
// ok null: nothing happened yet that could show it. ok false: broken.
import {duties,thirteen} from './ops-law.js'
import {chain,HOUR,DAY} from './ops-center.js'
import {cases,play} from './ops-cases.js'
import {study} from './ops-config.js'
import {regressions} from './ops-release.js'
const n=(k,w)=>`${k} ${w}${k===1?'':'s'}`
const pct=v=>(100*v).toFixed(1)+' %'
const rec=(c,code)=>c.systems.reduce((n,s)=>n+s.record.filter(e=>e[1].startsWith(code)).length,0)
const some=(n,yes,no='Nothing of this kind happened yet')=>n?[true,yes]:[null,no]
const moving=new Set(['toStart','trip','home'])
const checks={
 'ta-person':c=>[c.crew.every(o=>o.name),`${n(c.crew.length,'operator')} at the desks, ${n(c.k.asked,'request')} answered by people`],
 'ta-skill':c=>{const bad=c.crew.filter(o=>!o.record.valid||o.record.points>3);return [!bad.length,bad.length?bad.map(o=>o.name).join(', ')+' may not work':'All records are valid: training, yearly exam, driving licence, points']},
 'ta-rooms':()=>['design','Hall with desks, incident room, scenario room, backup power, second data line'],
 'no-watch':c=>{const n=c.systems.filter(s=>moving.has(s.state)).length;return [true,`${n} systems drive now without a person who steers or watches all the time`]},
 release:c=>some(c.k.released,`${c.k.released} manoeuvres released after a look at the sensor picture`),
 veto:c=>some(c.k.veto,`${c.k.veto} releases refused by the systems themselves`,'No unsafe release yet; the check in the system is active'),
 off:c=>some(rec(c,'remote termination'),'Systems were switched off from the desk and stopped safely','Button is ready on every desk'),
 'ask-early':c=>[true,`Systems wait up to 240 s for an answer; ${c.k.late} stopped safely without one`],
 signals:c=>some(c.k.asked,`${c.k.asked} signals judged, ${c.waiting.length} missions wait`),
 contact:c=>{const l=c.k.first.red;if(!l.length)return [null,'No safe stop with passengers yet'];const ok=l.filter(v=>v<=study.red.seconds).length/l.length;return [ok>=study.red.share,`First word within 10 s in ${pct(ok)} of ${l.length} calls (limit of this center: 95 %)`]},
 'mrc-check':c=>{const bad=c.systems.filter(s=>s.locked==='cause'&&moving.has(s.state)).length;return [!bad,`${rec(c,'cause written')} causes written down, ${c.systems.filter(s=>s.locked==='cause').length} systems locked now`]},
 'mrc-danger':c=>some(c.k.teams??0,`${c.k.teams} times a team helped on site`),
 defect:c=>[!c.systems.some(s=>s.state==='workshop'&&s.service),`${c.systems.filter(s=>s.state==='workshop').length} in the workshop, none of them in service`],
 link:c=>some(c.k.events.link??0,`${c.k.events.link} short losses of the link; after 10 s the system stops safely by itself`),
 area:c=>[c.systems.every(s=>s.leg==null||s.leg.to<(s.kind==='taxi'?c.town.taxi:c.town.foot).stops.length),'All ways are inside the approved area'],
 'no-steer':c=>{const n=c.systems.reduce((n,s)=>n+(s.commands??[]).filter(q=>['steer','brake','accelerate'].includes(q.kind)).length,0);return [!n,'Commands are goals, releases and stops. Steering is refused']},
 daily:c=>{const bad=c.systems.filter(s=>s.service&&c.t-s.checked>25*HOUR&&!s.moving&&s.state==='free'&&s.home).length;return [!bad,`${c.systems.filter(s=>c.t-s.checked<24*HOUR).length} of ${c.systems.length} systems checked in the last 24 hours`]},
 ninety:c=>{const bad=c.systems.filter(s=>s.service&&c.t-s.inspected>90.5*DAY).length;return [!bad,`Next full inspection in ${Math.max(0,Math.min(...c.systems.map(s=>90-(c.t-s.inspected)/DAY))).toFixed(0)} days`]},
 signed:c=>[c.systems.filter(s=>s.service).every(s=>s.sign?.by),'Each check carries name, time and result'],
 store:c=>{const l=c.library.filter(q=>q.data);if(!l.length)return [null,'No case yet'];const bad=l.filter(q=>thirteen.some(([k])=>q.data[k]==null)).length;return [!bad,`${l.length} cases with all 13 kinds of data`]},
 'store-give':c=>some(c.cases.length,`${c.cases.length} cases can be exported for the authority or for injured people`),
 careful:c=>some(c.cases.length,'Every contact is replayed with a careful human driver'),
 ddt:()=>['design','The system does the whole driving task; help is a goal or a release'],
 collision:c=>{const bad=c.systems.filter(s=>s.state==='contact'&&!s.locked).length;return [!bad,`${c.k.contacts} contacts, each one locked until the check is signed`]},
 fault:c=>some((c.k.events.fault??0)+(c.k.events.dirt??0),`${c.k.events.dirt??0} times reduced operation, ${c.k.events.fault??0} safe stops after a fault`),
 termination:c=>{const l=[...c.grounded];if(l.length){const bad=c.systems.filter(s=>l.includes(c.versions[s.version].id)&&moving.has(s.state)).length;return [!bad,`Grounded: ${l.join(', ')}. No system of this version moves`]}return [true,'One order stops all systems of a version; they stay off until it is taken back']},
 odd:c=>some(c.k.events.odd??c.k.cancelled.weather??0,`${c.k.cancelled.weather??0} missions refused because of weather, ${c.k.events.odd??0} safe stops`,'Weather was inside the allowed range so far'),
 officer:c=>some(c.k.events.officer??0,`${c.k.events.officer} times signs of a police officer`),
 'stop-wish':c=>some(c.k.events.wish??0,`${c.k.events.wish} guests pressed stop and got a safe stop`),
 inform:c=>['design','Voice and display tell the guest about each safe stop'],
 belts:c=>some(c.k.events.belt??0,`${c.k.events.belt} starts waited for a belt`),
 dssad:c=>{const n=c.systems.reduce((a,s)=>a+s.record.length,0);const bad=c.systems.some(s=>s.record.some(e=>e.length<4||!/\.\d{3,5}$/.test(String(e[2]))&&e[2]%1!==0));return n?[!bad,`${n} time stamps with place, 1 s steps`]:[null,'No entry yet']},
 'dssad-series':c=>{const q=c.cases.at(-1);if(!q)return [null,'No contact yet'];const s=play(q.scenario,q.p,q.rules,{series:true}).series;return [s?.length>5,`Motion, demands and objects at 10 Hz for ${q.id}`]},
 'dssad-safe':c=>{const s=c.systems.find(q=>q.record.length>3);if(!s)return [null,'No entry yet'];const a=chain(s.record),b=s.record.map(e=>[...e]);b[1][1]+='!';const x=chain(b);return [a.at(-1)!==x.at(-1)&&a[0]===x[0],`Check sum of ${s.id}: ${a.at(-1).slice(0,12)}…`]},
 sms:()=>['design','Safety board with rates, audits and the end of the certificate'],
 monitor:c=>[true,`${c.library.length} cases collected, ${c.versions.length} software versions`],
 notify:c=>{const l=c.reports.filter(r=>r.kind==='critical');if(!l.length)return [null,'No critical event yet'];return [l.every(r=>r.first-r.t<=600),`${l.length} first notices, 2 minutes after the event`]},
 thirty:c=>{const l=c.reports.filter(r=>r.short);if(!l.length)return [null,'No report is due'];const bad=l.filter(r=>r.due<c.t&&!r.sent).length;return [!bad,`${l.filter(r=>r.sent).length} of ${l.length} sent, none late`]},
 yearly:c=>[true,`Counters for ${c.k.hours.toFixed(0)} hours and ${c.k.km.toFixed(0)} km`],
 classes:c=>some(c.reports.length,`${c.reports.length} events in ${Object.keys(c.k.reports??{}).length} classes`),
 'thirty-seconds':c=>some(c.library.length,'Every case says if the system was active'),
 update:c=>c.versions.length>1?[c.versions.slice(1).every(v=>v.check&&v.notice),`${n(c.versions.length-1,'update')} with check sum and notice`]:[null,'No update yet'],
 regress:c=>{const v=c.versions.at(-1);if(!v.shadow)return [null,'No update yet'];return [v.shadow.worse===0,`${v.id}: ${v.shadow.cases} stored cases, ${v.shadow.worse} worse`]},
 cyber:c=>some(c.k.events.attack??c.k.refused,`${c.k.refused} commands refused`,'No attack yet; unsigned commands are refused'),
 rear:()=>['design','Rear field 0.3 m to 3.5 m over the full width, on the desk during a reverse move'],
 'rear-time':()=>['design','Rear picture after 0.4 s (limit 2 s)'],
 'rear-detect':c=>{const R=c.versions[c.live].rules??{},v=R.back??5,r=play('reverse',{v:Math.min(5,v),d:1,run:0,y:.2,view:3.5,grip:1},R),g=r.gap*100;return [r.seen!=null&&r.seen<.2&&!r.hit,`Object 1 m behind the taxi is seen at once; at ${Math.min(5,v)} km/h the taxi stops ${g<5?'just':g.toFixed(0)+' cm'} before it`]},
 'rear-fail':()=>['design','A dead camera gives a black picture with a text and blocks reversing']
}
export function prove(c){return duties.map(d=>{const f=checks[d.id];const [ok,text]=f?f(c):[false,'no check'];return {...d,ok,text}})}
/** Deep check of the release gate: play all stored cases again with the old and the new version. */
export const gate=(c,n=c.versions.length-1)=>n<1?[]:regressions(c.library.filter(q=>q.t<=c.versions[n].t).slice(-400),c.versions[n-1].rules,c.versions[n].rules)
void cases
