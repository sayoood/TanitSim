// Page of the operation center: start and settings, cameras, live panels, a desk that the user can take.
import {OpsScene,places} from './ops-scene.js'
import {settings,defaults,tasks,readConfig,study} from './ops-config.js'
import {events} from './ops-events.js'
import {cases,ruleTable} from './ops-cases.js'
import {sides,clock,report30,analyse} from './ops-incident.js'
import {prove} from './ops-proof.js'
import {Center,DAY} from './ops-center.js'
import {ink,kindName,wordOf,levelOf,answers,secs,hms,drawSense,drawReplay,drawTimeline,sideColour,lawName} from './ops-board.js'
const $=id=>document.getElementById(id),el=(t,o={},...k)=>{const e=document.createElement(t);for(const [a,b] of Object.entries(o)){if(a==='class')e.className=b;else if(a==='html')e.innerHTML=b;else if(a.startsWith('on'))e[a]=b;else if(a in e&&a!=='role')e[a]=b;else e.setAttribute(a,b)}e.append(...k.filter(q=>q!=null));return e}
const {max,min,round,PI,floor}=Math,q=new URLSearchParams(location.search),test=q.has('test')
// The page starts with a busy town; the study uses the defaults.
const cfg={...defaults,taxis:12,bots:10,humanoids:4,taxiDemand:5,botDemand:4,walkDemand:6};for(const [k,v] of q)if(k in defaults)cfg[k]=v
Object.assign(cfg,readConfig(cfg));let scene,tab='systems',pick=null,running=true,chosenCase=null,chosenScene=null,busy=false,extra={weeks:+(q.get('weeks')??0)}
const say=(t,bad=false)=>{const m=$('message');m.textContent=t;m.hidden=false;m.classList.toggle('bad',bad);clearTimeout(say.t);say.t=setTimeout(()=>{m.hidden=true},7000)}
// ------------------------------------------------------------ settings
const first=['taxis','bots','humanoids','operators','group','stress']
function control(s){
 const id='set-'+s.key
 if(s.options){const e=el('select',{id},...Object.entries(s.options).map(([v,t])=>el('option',{value:v,textContent:t,selected:cfg[s.key]===v})));e.onchange=()=>{cfg[s.key]=e.value};return el('label',{class:'set'},s.label,e)}
 if(typeof s.value==='boolean'){const e=el('input',{type:'checkbox',id,checked:cfg[s.key]});e.onchange=()=>{cfg[s.key]=e.checked};return el('label',{class:'set'},s.label,e,s.note?el('small',{textContent:s.note}):null)}
 const o=el('output',{textContent:cfg[s.key]}),e=el('input',{type:'range',id,min:s.min,max:s.max,step:s.step,value:cfg[s.key]});e.oninput=()=>{cfg[s.key]=+e.value;o.textContent=e.value};return el('label',{class:'set'},s.label,o,e,s.note||s.src==='assumption'?el('small',{textContent:s.note??'Our assumption'}):null)
}
const groupName={fleet:'Fleet',crew:'Operators',events:'Events',release:'Software',world:'Town'}
function form(){
 $('main').replaceChildren(...first.map(k=>control(settings.find(s=>s.key===k))));const w=el('input',{type:'range',min:0,max:12,step:1,value:extra.weeks,id:'set-weeks'}),o=el('output',{textContent:extra.weeks});w.oninput=()=>{extra.weeks=+w.value;o.textContent=w.value}
 $('main').append(el('label',{class:'set'},'Weeks of experience before the start',o,w,el('small',{textContent:'The fleet drives these weeks in fast mode first. Incidents, stored cases and software updates come from there'})))
 $('more').replaceChildren();for(const g in groupName){const l=settings.filter(s=>s.group===g&&!first.includes(s.key));if(l.length)$('more').append(el('h3',{textContent:groupName[g]}),...l.map(control))}
 const E=$('event');E.replaceChildren();for(const [name,kind] of [['Robotaxi','taxi'],['TanitBot','bot'],['Humanoid robot','humanoid']]){const g=el('optgroup',{label:name});for(const [id,c] of Object.entries(cases))if(c.who===kind)g.append(el('option',{value:'case:'+id,textContent:c.name}));for(const [id,e] of Object.entries(events))if(e.who?.includes(kind)&&!e.critical)g.append(el('option',{value:`event:${id}:${kind}`,textContent:e.name}));E.append(g)}
 E.onchange=()=>{const k=kindOf(E.value),s=scene?.center.byId.get(pick);if(s&&s.kind!==k){const n=scene.center.systems.find(q=>q.kind===k&&q.leg)??scene.center.systems.find(q=>q.kind===k);if(n)choose(n.id)}}
}
const kindOf=v=>v.startsWith('case:')?cases[v.slice(5)].who:v.split(':')[2]
// ------------------------------------------------------------ start
/** The fleet lives some weeks in fast mode; what it learned goes into the world. */
async function experience(weeks){
 const c=new Center({...cfg},{start:0});for(let i=0;i<weeks*7;i++){c.advance(c.t+DAY);$('loadText').textContent=`The fleet collects experience: week ${floor(i/7)+1} of ${weeks}`;await new Promise(r=>setTimeout(r))}return c
}
export function adopt(center,old){
 center.versions=old.versions;center.live=old.live;center.library.push(...old.library);center.cases.push(...old.cases);center.reports.push(...old.reports);center.caseN=old.caseN;center.scenarioIndex=old.scenarioIndex;for(const s of center.systems)s.version=old.live
 const v=center.versions[center.live];v.stats={...v.stats}
}
async function start(){
 if(busy)return;busy=true;$('loading').classList.remove('off');$('loadText').textContent='The town is being built …';await new Promise(r=>setTimeout(r,30))
 try{
  if(!scene){scene=new OpsScene($('world'));await scene.init(q.get('quality')??$('quality').value)}
  const old=extra.weeks?await experience(extra.weeks):null;scene.cam.id=null;await scene.start({...cfg},{hour:+(q.get('hour')??10)});if(old)adopt(scene.center,old)
  pick=scene.cam.id;chosenCase=chosenScene=null;choose(pick);await scene.view.actors.ready();globalThis.ops=scene
 }finally{busy=false;$('loading').classList.add('off')}
 draw()
}
// ------------------------------------------------------------ cameras
const views=[['map','Town'],['follow','Follow'],['ride','On board'],['seat','Guest seat'],['yard','Yard'],['lobby','Entrance'],['control','Control room'],['wall','Video wall'],['desk','Desk'],['incident','Incident room'],['scenario','Scenario room']]
let view='follow'
function look(v){
 view=v;const c=scene.cam;if(places[v])Object.assign(c,{mode:'room',room:v,free:{...places[v]},fov_:null});else if(v==='map')Object.assign(c,{mode:'map',yaw:0,tilt:-52,high:185,at:{x:scene.origin.x-880,z:scene.origin.z-1075}});else Object.assign(c,{mode:v,yaw:v==='follow'?.35:0,tilt:v==='follow'?-14:null,dist:13})
 for(const b of $('views').children){b.classList.toggle('on',b.dataset.v===v);b.setAttribute('aria-pressed',b.dataset.v===v)}
}
$('views').append(...views.map(([v,t])=>el('button',{textContent:t,'data-v':v,onclick:()=>look(v)})))
function choose(id){pick=id;scene.cam.id=id;$('who').textContent=id;if(places[view]||view==='map'){const h=scene.view.site?.ops;if(h)h.data.focus=id}const s=scene.center.byId.get(id);if(s?.kind!=='taxi'&&view==='seat')look('follow');draw()}
// ------------------------------------------------------------ panels
const tabs=[['systems','Systems'],['desk','My desk'],['incidents','Incidents'],['cases','Scenarios'],['software','Software'],['law','Law'],['numbers','Numbers']]
$('tabs').append(...tabs.map(([v,t])=>el('button',{role:'tab',textContent:t,'data-t':v,onclick:()=>{tab=v;draw()}})))
const row=(a,b)=>[el('dt',{textContent:a}),el('dd',{textContent:b})],mark=k=>el('span',{class:'mark '+k,title:kindName[k]})
const pic=(w,h,f,label)=>{const c=el('canvas',{class:'pic',width:w,height:h,role:'img','aria-label':label});f(c.getContext('2d'),w,h);return c}
let live_=null
const panels={
 systems(){
  const c=scene.center,s=c.byId.get(pick)??c.systems[0],u=scene.unit(s.id),m=s.mission,C=el('canvas',{class:'pic',width:720,height:440,role:'img','aria-label':'What the sensors of '+s.id+' see from above'});live_=()=>drawSense(C.getContext('2d'),720,440,scene.live,s.id)
  const send=el('select',{'aria-label':'Destination'},...scene.live.town[s.kind==='taxi'?'taxi':'foot'].stops.map((p,i)=>el('option',{value:i,textContent:p.name??'Stop '+(i+1)}))),cmd=k=>{const r=c.command({kind:k,sys:s.id,by:'user',sign:'desk',to:+send.value});say(r.ok?'Done':r.why,!r.ok);draw()}
  return [C,el('dl',{},...row('State',wordOf(s)),...row('Mission',m?`${m.id}${s.kind==='taxi'?`, ${m.party} ${m.party===1?'guest':'guests'}`:''}`:'none'),...row('Speed',`${(u.body.v*3.6).toFixed(1)} km/h`),...row('Energy',round(s.soc*100)+' %'),...row('Operator',c.crew.find(o=>o.id===s.operator)?.name??'–'),...row('Software',c.versions[s.version].id),...row('Daily check',s.sign?`${s.sign.by}`:'–')),
   el('div',{class:'pair'},send,el('button',{textContent:'New mission',onclick:()=>cmd('goal')}),s.state==='off'?el('button',{textContent:'Switch on',onclick:()=>cmd('on')}):el('button',{textContent:'Switch off',title:'The system goes to a safe stop (§ 1e (2) no. 8 StVG)',onclick:()=>cmd('off')})),
   el('h2',{textContent:`${c.systems.length} systems`}),el('div',{class:'list'},...c.systems.map(o=>el('button',{class:'item'+(o.id===s.id?' on':''),onclick:()=>choose(o.id)},mark(o.kind),el('b',{textContent:o.id}),el('span',{class:'t l'+levelOf(o),textContent:wordOf(o)}),el('span',{class:'n',textContent:round(o.soc*100)+' %'}))))]
 },
 desk(){
  const c=scene.center,mine=c.crew.findIndex(o=>o.human),o=c.crew[mine]
  if(!o)return [el('h2',{textContent:'Take a desk'}),el('p',{class:'hint',textContent:'You take the place of one operator. You confirm missions, answer questions and release manoeuvres. The others go on.'}),el('div',{class:'list'},...c.crew.map((o,i)=>el('button',{class:'item',onclick:()=>{c.desk(i,true);draw()}},el('span'),el('b',{textContent:o.id}),el('span',{class:'t',textContent:o.name}),el('span',{class:'n',textContent:o.group.length+' systems'}))))]
  const list=o.queue.filter(t=>t.kind!=='round').sort((a,b)=>a.rank-b.rank||a.t0-b.t0),n=c.numbers()
  return [el('div',{class:'row'},el('h2',{textContent:`Desk of ${o.name}`}),el('button',{textContent:'Leave the desk',onclick:()=>{c.desk(mine,false);draw()}})),el('p',{class:'hint',textContent:`${o.group.length} systems, ${o.tasks??0} answers so far. Red requests need a first answer in ${study.red.seconds} s, the others in ${study.amber.seconds} s.`}),
   ...list.length?list.map(t=>{const s=c.byId.get(t.sys),red=t.red;return el('div',{class:'card '+(red?'red':t.rank<5?'amber':'')},el('div',{class:'row'},el('b',{textContent:`${t.sys}  ${t.ev?events[t.ev.k]?.name??tasks[t.kind].name:tasks[t.kind].name}`}),el('span',{class:c.t-t.t0>t.limit?'l2':'soft',textContent:secs(c.t-t.t0)})),el('p',{class:'soft',textContent:s.mission?`Mission ${s.mission.id}. ${wordOf(s)}`:wordOf(s)}),
    ...answers(t,s).map((a,i)=>el('button',{class:i?'':'go',textContent:a.text,onclick:()=>{const r=c.command({kind:'answer',task:t.id,choice:a.choice,by:'user',sign:'desk'});if(!r.ok)say(r.why,true);draw()}})),el('button',{textContent:'See it',onclick:()=>{choose(t.sys);look('follow')}}))}):[el('p',{class:'hint',textContent:'No open request. All your systems work alone.'})],void n]
 },
 incidents(){
  const c=scene.center,l=[...c.cases].reverse();if(!l.length)return [el('h2',{textContent:'No incident yet'}),el('p',{class:'hint',textContent:'Contacts are rare. Trigger one on the left, or start with some weeks of experience.'})]
  const k=chosenCase&&l.includes(chosenCase)?chosenCase:l[0],A=k.page_??=analyse(k),r=report30(k,A,c),hall=scene.view.site?.ops;if(hall)hall.data.case=k
  const C=el('canvas',{class:'pic',width:720,height:260,role:'img','aria-label':'The contact seen from above'}),t0=performance.now();live_=()=>{const e=A.replay.series.at(-1).t+1.4;drawReplay(C.getContext('2d'),720,260,k,((performance.now()-t0)/1000)%e,{play_:A.replay,human:A.human})}
  return [el('select',{'aria-label':'Incident',onchange:e=>{chosenCase=l[e.target.value];draw()}},...l.slice(0,60).map((q,i)=>el('option',{value:i,selected:q===k,textContent:`${q.id}  ${cases[q.scenario].name}, ${q.severity}`}))),C,el('p',{textContent:A.summary}),
   el('h3',{textContent:'Causes'}),el('div',{class:'bars'},...A.causes.map(q=>{const d=el('div',{},el('div',{class:'row'},q.text,el('b',{textContent:round(q.share*100)+' %'})),el('i'),el('small',{textContent:`${sides[q.side]}. ${q.law}`}));d.children[1].style.cssText=`width:${max(1,q.share*100)}%;--c:${sideColour[q.side]}`;return d})),
   pic(1440,620,g=>drawTimeline(g,1440,620,k,A),'Speed and braking of the system and of a careful human driver'),
   el('h3',{textContent:'First view on liability'}),el('table',{},...A.liability.rows.map(q=>el('tr',{},el('td',{},el('b',{textContent:q[0]}),el('br'),el('span',{class:'soft',textContent:q[1]})),el('td',{textContent:q[2]}),el('td',{class:'r',textContent:q[3]})))),el('p',{class:'hint',textContent:`First reserve: ${A.liability.reserve.map(v=>v.toLocaleString('en')).join(' to ')} €. ${A.disclaimer}`}),
   el('h3',{textContent:'Next steps'}),el('table',{},...A.measures.map(m=>el('tr',{},el('td',{class:m.done?'ok':'l1',textContent:m.done?'done':'open'}),el('td',{},m.what,el('br'),el('span',{class:'soft',textContent:m.law+', '+m.who}))))),
   el('div',{class:'pair'},el('button',{textContent:'Save report (UN R185 Annex 4)',onclick:()=>save(`${k.id}-report.json`,{report:r,data:k.data,causes:A.causes,liability:A.liability,measures:A.measures})}))]
 },
 cases(){
  const c=scene.center,l=[...c.library].reverse();if(!l.length)return [el('h2',{textContent:'No stored scenario yet'}),el('p',{class:'hint',textContent:'Each near miss and each contact is stored here and tested before every software release.'})]
  const k=chosenScene&&l.includes(chosenScene)?chosenScene:null,hall=scene.view.site?.ops;if(hall)hall.data.scene=k;const by={};for(const q of l)(by[q.scenario]??=[]).push(q)
  const out=[el('h2',{textContent:`${l.length} stored scenarios`}),el('table',{},el('tr',{},el('th',{textContent:'Scenario'}),el('th',{class:'r',textContent:'Stored'}),el('th',{class:'r',textContent:'Contacts'})),...Object.entries(by).sort((a,b)=>b[1].length-a[1].length).map(([id,v])=>el('tr',{},el('td',{},mark(cases[id].who),' ',cases[id].name),el('td',{class:'r',textContent:v.length}),el('td',{class:'r',textContent:v.filter(q=>q.hit).length}))))]
  out.push(el('select',{'aria-label':'Scenario',onchange:e=>{chosenScene=l[e.target.value];draw()}},el('option',{textContent:'Show one scenario …',disabled:true,selected:!k}),...l.slice(0,80).map((q,i)=>el('option',{value:i,selected:q===k,textContent:`${q.id}  ${cases[q.scenario].name}`}))))
  if(k){const A=k.page_??=analyse(k),C=el('canvas',{class:'pic',width:720,height:260}),t0=performance.now();live_=()=>drawReplay(C.getContext('2d'),720,260,k,((performance.now()-t0)/1000)%(A.replay.series.at(-1).t+1.4),{play_:A.replay,human:A.human});out.push(C,el('p',{textContent:A.summary}),el('dl',{},...Object.entries(k.p).flatMap(([n,v])=>row(cases[k.scenario].p[n]?.label??n,`${typeof v==='number'?+v.toFixed(2):v} ${cases[k.scenario].p[n]?.unit??''}`))))}
  out.push(el('div',{class:'pair'},el('button',{textContent:'Save the library',onclick:()=>save('tanit-scenarios.json',l.map(({id,t,sys,scenario,p,version,severity,gap,ttc,from})=>({id,t,sys,scenario,p,version,severity,gap,ttc,from})))})));return out
 },
 software(){
  const c=scene.center;return [el('h2',{textContent:'Releases'}),el('p',{class:'hint',textContent:`Every ${cfg.releaseDays} days the safety team changes the rules that caused contacts. A release goes out only when no stored case becomes worse.`}),...[...c.versions].reverse().map(v=>{const s=v.shadow,g=c.grounded.has(v.id);return el('div',{class:'card'},el('div',{class:'row'},el('b',{textContent:v.id}),el('span',{class:'soft',textContent:g?'grounded':v===c.versions[c.live]?'in use':v.state})),...(v.changes??[]).map(q=>el('p',{textContent:`${ruleTable[q.key].text}: ${q.from} → ${q.to} ${ruleTable[q.key].unit}`})),s?el('p',{class:'soft',textContent:`${s.cases} stored cases tested, ${s.worse} worse. Harm ${s.before} → ${s.after}`}):null,el('button',{textContent:g?'Allow again':'Ground this version',onclick:()=>{const r=c.command({kind:g?'unground':'ground',version:v.id,by:'user',sign:'desk'});say(r.ok?'Done':r.why,!r.ok);draw()}}))})]
 },
 law(){
  const l=prove(scene.center);return [el('h2',{textContent:'Duties and their proof'}),el('p',{class:'hint',textContent:'Each line is checked with the data of this moment. This is an engineering check and no legal advice.'}),el('table',{},...l.map(r=>el('tr',{},el('td',{class:r.ok===false?'l2':r.ok==null?'soft':'ok',textContent:r.ok===false?'open':r.ok==null?'not yet':r.ok==='design'?'built in':'proven'}),el('td',{},el('b',{textContent:`${lawName[r.src]} ${r.clause}`}),el('br'),r.duty,el('br'),el('span',{class:'soft',textContent:r.text??''})))))]
 },
 numbers(){
  const c=scene.center,n=c.numbers(),p=v=>v==null||!Number.isFinite(v)?'–':round(v*100)+' %';return [el('h2',{textContent:'Since the start'}),el('dl',{},...row('Missions done',n.done.taxi+n.done.bot+n.done.humanoid),...row('Distance',n.km.toFixed(1)+' km'),...row('Pick-up time, median',secs(n.pickup)),...row('Critical moments',n.critical),...row('Near misses',n.near),...row('Contacts',n.contacts),...row('Safe stops',n.mrc),...row('Requests to operators',n.asked),...row('Solved without a person',n.alone)),
   el('h2',{textContent:'Operators'}),el('table',{},el('tr',{},el('th',{textContent:'Name'}),el('th',{class:'r',textContent:'Systems'}),el('th',{class:'r',textContent:'Busy'}),el('th',{class:'r',textContent:'Answers'})),...c.crew.map((o,i)=>el('tr',{},el('td',{textContent:o.name}),el('td',{class:'r',textContent:o.group.length}),el('td',{class:'r',textContent:p(n.busy[i])}),el('td',{class:'r',textContent:o.tasks})))),
   el('dl',{},...row('Red requests answered in 10 s',p(n.red.n?n.red.ok:null)),...row('Other requests answered in 30 s',p(n.amber.n?n.amber.ok:null)),...row('Wrong releases, all stopped by the system',`${n.wrong} of ${n.released}`))]
 }
}
const save=(name,data)=>{const a=el('a',{href:URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'})),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function draw(){
 if(!scene?.center)return;live_=null;for(const b of $('tabs').children){b.classList.toggle('on',b.dataset.t===tab);b.setAttribute('aria-selected',b.dataset.t===tab)}
 const B=$('side'),top=B.scrollTop,f=document.activeElement?.closest?.('#body')?[...$('body').querySelectorAll('button,select')].indexOf(document.activeElement):-1;$('body').replaceChildren(...panels[tab]().flat().filter(Boolean));B.scrollTop=top;if(f>=0)$('body').querySelectorAll('button,select')[f]?.focus({preventScroll:true});live_?.()
}
// ------------------------------------------------------------ hands
{const c=$('world');let drag=null,moved=0;const keys=new Set()
 c.onpointerdown=e=>{drag=[e.clientX,e.clientY];moved=0;c.setPointerCapture(e.pointerId)}
 c.onpointermove=e=>{if(!drag||!scene?.live)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=[e.clientX,e.clientY];moved+=Math.abs(dx)+Math.abs(dy);const m=scene.cam;if(m.mode==='room'){m.free.h-=dx*.0032;m.free.tilt=max(-80,min(60,m.free.tilt+dy*.16))}else if(m.mode==='map'){const k=m.high*.0016,p=m.at??={x:scene.origin.x-820,z:scene.origin.z-1080};if(e.shiftKey||e.buttons===2)m.yaw-=dx*.004;else{p.x-=(dx*Math.cos(m.yaw)-dy*Math.sin(m.yaw))*k;p.z-=(dx*Math.sin(m.yaw)+dy*Math.cos(m.yaw))*k}}else{m.yaw-=dx*.006;m.tilt=max(-80,min(20,(m.tilt??-6)+(m.mode==='follow'?-dy:dy)*.18))}}
 c.onpointerup=e=>{if(drag&&moved<5&&scene?.live){const id=scene.pick(e.offsetX,e.offsetY);if(id){choose(id);if(view==='map')look('follow')}}drag=null}
 c.oncontextmenu=e=>e.preventDefault()
 c.addEventListener('wheel',e=>{e.preventDefault();const m=scene?.cam;if(!m)return;const k=Math.exp(e.deltaY*.0011);if(m.mode==='map')m.high=max(18,min(420,m.high*k));else if(m.mode==='room')m.fov_=max(18,min(85,(m.fov_??places[m.room].fov)*k));else m.dist=max(4,min(90,m.dist*k))},{passive:false})
 addEventListener('keydown',e=>{if(/INPUT|SELECT/.test(e.target.tagName))return;keys.add(e.key.toLowerCase());if(e.key==='h')document.body.classList.toggle('clean')});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>keys.clear())
 // walk through the hall with W A S D or the arrow keys
 globalThis.walkHall=dt=>{const m=scene.cam;if(m.mode!=='room'||!keys.size)return;const p=m.free,v=(keys.has('shift')?7:3)*dt,f=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0),r=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);p.x=max(-37,min(37,p.x+(Math.sin(p.h)*f+Math.cos(p.h)*r)*v));p.z=max(-20,min(66,p.z+(-Math.cos(p.h)*f+Math.sin(p.h)*r)*v));p.y=max(.5,min(9.5,p.y+((keys.has('e')?1:0)-(keys.has('q')?1:0))*v))}}
for(const b of $('speeds').children)b.onclick=()=>{scene.speed=+b.dataset.speed;for(const o of $('speeds').children)o.classList.toggle('on',o===b)};$('speeds').children[1].classList.add('on')
$('hour').onchange=()=>{scene.hour=$('hour').value===''?null:+$('hour').value};$('quality').onchange=()=>{scene.view.resize($('quality').value)}
$('restart').onclick=start;$('on').onchange=()=>{if($('on').checked)start();else{scene.live.on=false;scene.live.stop();say('The mode is off. The town goes on without autonomous systems.')}}
$('inject').onclick=()=>{const v=$('event').value,s=scene.center.byId.get(pick);if(!s)return;const r=scene.center.command(v.startsWith('case:')?{kind:'inject',sys:pick,scenario:v.slice(5),by:'user',sign:'desk'}:{kind:'inject',sys:pick,event:v.split(':')[1],by:'user',sign:'desk'});say(r.ok?r.waits?`${pick} is armed. The event starts at the next free piece of road`:`Triggered at ${pick}`:r.why,!r.ok);if(r.ok&&!places[view])look('follow')}
addEventListener('resize',()=>scene?.view.resize())
// ------------------------------------------------------------ loop
let last=0,frames=0,slow=0,tick=0
/** Names over the systems, on their own layer above the picture. */
function names(){
 const c=$('names'),on=$('labels').checked&&!places[view]&&view!=='seat'&&view!=='ride';scene.pins=on;c.hidden=!on;if(!on)return
 const k=min(2,devicePixelRatio||1),W=round(c.clientWidth*k),H=round(c.clientHeight*k);if(c.width!==W||c.height!==H){c.width=W;c.height=H}scene.labels(c.getContext('2d'),W,H,pick)
}
function frame(t){
 if(!test)requestAnimationFrame(frame);const dt=min(.1,(t-last)/1000);last=t;if(busy||!scene?.live||!running)return
 if($('on').checked&&scene.speed)scene.step(dt*scene.speed);walkHall(dt);scene.render(dt);frames++
 if(t-tick>500){$('fps').textContent=round(frames*1000/(t-tick))+' /s';frames=0;tick=t;const c=scene.center;$('clock').textContent=clock(c.t).replace(/ \d\d:\d\d$/,'')+' '+hms(c.t);$('sky').textContent={clear:'Clear',rain:'Rain',storm:'Storm',fog:'Fog',snow:'Snow'}[c.weather.kind];if((slow=(slow+1)%2)===0&&['systems','desk','numbers'].includes(tab)&&!document.activeElement?.matches?.('#body select'))draw()}
 names();if(live_&&(frames%3===0))live_()
}
form();start().then(()=>{look(q.get('view')??'follow');globalThis.page={scene,look,choose,start,draw,names,tab:t=>{tab=t;draw()},frame,cfg,extra};globalThis.ready=true;if(!test)requestAnimationFrame(t=>{last=t;frame(t)})}).catch(e=>{$('loadText').textContent='The page could not start: '+e.message;console.error(e)})
void ink;void PI
