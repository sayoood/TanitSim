// Agent corner: people see what the agents do, repeat every run in 3D, check the lessons and try the tools themselves.
// The page is a client like every agent: it calls the tools over the same protocol. Only the live list comes beside it.
const $=id=>document.getElementById(id),el=(tag,o={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(o))if(k==='text')e.textContent=v;else if(k.startsWith('on'))e[k]=v;else if(v===true)e.setAttribute(k,'');else if(v!==false&&v!=null)e.setAttribute(k,v);e.append(...kids.flat().filter(k=>k!=null&&k!==false));return e}
const get=async p=>{const r=await fetch(p,{cache:'no-store'});const j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.error??'The server answers '+r.status);return j}
const P='io.modelcontextprotocol/',V='2026-07-28';let n=0
/** One tool call, as an agent would make it. */
export async function call(name,args){
 const m={jsonrpc:'2.0',id:++n,method:'tools/call',params:{name,arguments:args,_meta:{[P+'protocolVersion']:V,[P+'clientInfo']:{name:'page',version:'1'},[P+'clientCapabilities']:{}}}}
 const r=await fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json','MCP-Protocol-Version':V,'Mcp-Method':'tools/call','Mcp-Name':name},body:JSON.stringify(m)}),a=await r.json();if(a.error)throw Error(a.error.message);return a.result
}
const words=(r)=>r.content.filter(c=>c.type==='text').map(c=>c.text).join('\n'),pct=x=>x==null?'–':(100*x).toFixed(1).replace(/\.0$/,'')+' %',sign=x=>(x>=0?'+':'')+x.toFixed(1)
let state={calls:[],jobs:[],lessons:[],tools:[]},chosen=null
const EXAMPLES={find:{},recall:{task:'emergency braking'},test_stack:{stack:'assist'},search_failures:{scenario:'CCFtap',stack:'aeb+elk'},tune:{ranges:{'elk.margin':[0,.8]},scenarios:['Lane departure']},inspect:{id:'CPNA-25 v=40',stack:'aeb+elk'},drive:{place:'Little Germany',seconds:30},world:{do:'open',place:'Ring Motorway',traffic:'light',speed:80},train:{task:'ebrake'},evaluate:{model:'brake-ship',against:'pilot:ebrake'},job:{},save:{what:'controller',title:'keeps its speed',text:'function drive(o){return o.base}'},export:{id:'CPNA-25 v=40',format:'openscenario'},convert:{source:'phone',imager:'all'},look:{id:'CPNA-25 v=40',stack:'aeb+elk'},remember:{do:'check'}}
// ---------------------------------------------------------------- the 3D picture
let stage3=null,playing=false,then=0,moment=0,length=0
const wait=(t,bad)=>{$('wait').hidden=!t;$('wait').textContent=t??'';$('wait').classList.toggle('bad',!!bad)}
async function theStage(){if(!stage3){wait('Preparing the 3D picture. The first time on a computer this takes about a minute.');stage3=(async()=>(await import('./agent-view.js')).stage($('world')))()}return stage3}
const marks=r=>{$('marks').replaceChildren();if(!r.row)return;const put=(t,cls,title)=>{if(t!=null)$('marks').append(el('i',{class:cls,title,style:`left:${100*t/length}%`}))};const f=r.row.frames,i=f.findIndex((x,i)=>i>2&&(f[i-2].ego[3]-x.ego[3])/(x.t-f[i-2].t)>3);if(i>0)put(f[i-1].t,'','begins to brake');put(r.row.t,'hit','contact')}
let turn=0
export async function show(id,stack){
 const my=++turn;playing=false
 try{
  wait('Computing the run…');const run=await get('/agent/run?id='+encodeURIComponent(id)+(stack?'&stack='+encodeURIComponent(JSON.stringify(stack)):'')),s=await theStage();if(my!==turn)return
  wait('Building the scene…');await s.open(run);if(my!==turn)return;wait();length=run.commands.length/60;moment=0
  const r=run.row,bad=r?r.points<1:false;$('title').hidden=$('deck').hidden=false;$('title').querySelector('b').textContent=run.title;const say=$('title').querySelector('span');say.textContent=!r?length.toFixed(0)+' s':r.hit!=null?'Contact at '+r.hit+' km/h':r.alarm?'False alarm':bad?'Criteria not met':'No contact, closest '+(r.gap??'–')+' m';say.className=r?bad?'bad':'good':''
  $('seek').max=length;marks(run);playing=true;then=performance.now();size()
 }catch(e){if(my===turn)wait(e.message,true)}
}
function size(){if(stage3)stage3.then(s=>{s.v.resize();s.draw()})}
function frame(now){
 requestAnimationFrame(frame);if(!playing||!stage3)return
 stage3.then(s=>{if(!s.sim||!playing)return;moment=Math.min(length,moment+Math.max(0,Math.min(.1,(now-then)/1000)));then=now;s.seek(moment);clock();if(moment>=length){playing=false;clock()}})
}
const clock=()=>{$('seek').value=moment;$('clock').textContent=moment.toFixed(1)+' / '+length.toFixed(1)+' s';$('play').querySelector('path').setAttribute('d',playing?'M3 1.5h3.6v13H3zM9.4 1.5H13v13H9.4z':'M3 1.5v13l11-6.5z')}
$('play').onclick=()=>{if(moment>=length)moment=0;playing=!playing;then=performance.now();clock()}
$('seek').oninput=async e=>{playing=false;moment=+e.target.value;(await theStage()).seek(moment);clock()}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=async()=>{for(const x of document.querySelectorAll('[data-view]'))x.classList.toggle('on',x===b);(await theStage()).set({view:b.dataset.view})}
addEventListener('resize',size);requestAnimationFrame(frame)
addEventListener('keydown',e=>{if(e.key===' '&&!/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)){e.preventDefault();$('play').click()}})
// ---------------------------------------------------------------- drawings
// The curve of a training. One line, one axis; the table is the text below.
export function curve(rows,{unit='%',value,label}){
 const W=330,H=150,L=34,B=22,x=rows.map(r=>r.x),y=rows.map(value),x1=Math.max(...x,1),lo=unit==='%'?0:Math.min(...y),hi=unit==='%'?100:Math.max(...y,lo+1e-6),X=v=>L+(W-L-8)*v/x1,Y=v=>8+(H-B-8)*(1-(v-lo)/(hi-lo)),short=v=>v>=1e6?(v/1e6).toFixed(1)+' M':v>=1e3?Math.round(v/1e3)+' k':String(Math.round(v))
 const S=(t,o,...k)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const [a,v] of Object.entries(o))e.setAttribute(a,v);e.append(...k);return e},g=[lo,(lo+hi)/2,hi]
 return S('svg',{viewBox:`0 0 ${W} ${H}`,class:'curve',role:'img','aria-label':label},...g.flatMap(v=>[S('line',{x1:L,x2:W-8,y1:Y(v),y2:Y(v),stroke:'#ffffff1c'}),S('text',{x:L-6,y:Y(v)+4,'text-anchor':'end'},String(+v.toFixed(1)))]),S('text',{x:L,y:H-4},'0'),S('text',{x:W-8,y:H-4,'text-anchor':'end'},short(x1)+' steps'),S('polyline',{points:rows.map((r,i)=>X(x[i])+','+Y(y[i])).join(' '),fill:'none',stroke:'var(--a)','stroke-width':2,'stroke-linejoin':'round'}),...rows.map((r,i)=>{const c=S('circle',{cx:X(x[i]),cy:Y(y[i]),r:i===rows.length-1?4:7,fill:i===rows.length-1?'var(--a)':'transparent'});c.append(S('title',{},short(x[i])+' steps: '+(+y[i].toFixed(1))+' '+unit));return c}))
}
const range=(low,gain,high)=>{const m=Math.max(5,Math.abs(low),Math.abs(high))*1.1,X=v=>50+50*v/m;return el('div',{class:'range',role:'img','aria-label':`Difference ${sign(gain)}, 95 % range ${sign(low)} to ${sign(high)} points in 100`},el('i',{class:'axis'}),el('i',{class:'zero',style:'left:50%'}),el('i',{class:'bar',style:`left:${X(low)}%;width:${X(high)-X(low)}%`}),el('i',{class:'dot',style:`left:${X(gain)}%`}))}
const tiles=list=>el('div',{class:'stats'},list.map(([v,t])=>el('div',{},el('strong',{text:v}),el('span',{text:t}))))
const kind=r=>r.points>=1?'':r.points>0?'part':'none'
function suiteView(r){
 const box=el('div'),by=new Map();for(const c of r.cases){if(!by.has(c.id))by.set(c.id,[]);by.get(c.id).push(c)}
 box.append(el('div',{class:'rows'},[...by].flatMap(([id,l])=>[el('span',{text:id,title:id}),el('div',{class:'cells'},l.map(c=>el('button',{class:kind(c)+(c.twin?' twin':''),title:c.name+(c.hit!=null?' · contact at '+c.hit+' km/h':c.alarm?' · false alarm':c.points<1?' · criteria not met':' · passed'),'aria-label':c.name,onclick(){box.querySelector('.cells .on')?.classList.remove('on');this.classList.add('on');show(c.name,r.stack)}})))])))
 const key=(cls,t)=>el('span',{},el('span',{class:'cells'},el('button',{class:cls,tabindex:-1,'aria-hidden':'true'})),t);box.append(el('div',{class:'key'},key('','full points'),key('part','part of the points'),key('none','no points'),key('twin','harmless twin')),el('p',{class:'note',text:'Choose a square to see the run in 3D.'}));return box
}
async function details(id){
 const r=await get('/agent/record?id='+encodeURIComponent(id));const box=el('div')
 if(/^train-/.test(id)){const t=await get('/agent/training?id='+id);if(!t)return box;const rows=t.rows.filter(r=>r.success!==undefined||r.main!==undefined).map(r=>({...r,x:r.step??r.steps}));box.append(el('h2',{text:t.title}),el('span',{class:'chip '+t.state,text:t.state}));if(rows.length>1)box.append(el('h3',{text:t.hall?'Result of the hall during the training':'Success on fixed starts, %'}),curve(rows,{unit:t.hall?'':'%',value:r=>t.hall?r.main:100*r.success,label:'Learning curve'}));return box}
 if(!r)return box;box.append(el('h2',{text:(r.head??r.kind)}))
 if(r.kind==='suite'){const s=r.summary;box.append(tiles([[pct(s.safety),'of the points'],[pct(s.calm),'calm in harmless twins'],[(100*s.score).toFixed(1),'score']]));if(r.recipe.split==='held-out')box.append(el('p',{class:'note',text:'Held-out cases. The single results stay closed, for people and agents alike: a test that everybody can read proves nothing.'}));else box.append(suiteView(await get('/agent/suite?id='+id)))}
 else if(r.kind==='tune'){const g=r.proof?.gain;box.append(tiles([[(100*r.dev.before.score).toFixed(1),'score before'],[(100*r.dev.after.score).toFixed(1),'score after'],[String(r.runs),'new runs']]));if(g)box.append(el('h3',{text:'On cases held out from tuning'}),range(100*g.low,100*g.gain,100*g.high),el('p',{class:'note',text:`${sign(100*g.gain)} points in 100, 95 % range ${sign(100*g.low)} to ${sign(100*g.high)}. `+(r.confirmed?'Confirmed.':'Not confirmed.')}))}
 else if(r.kind==='drive'||r.kind==='world'){show(id)}
 else if(r.kind==='search'&&r.worst.length)box.append(el('h3',{text:'Worst cases'}),...r.worst.map(w=>el('button',{class:'more',text:w,onclick:()=>show(w,r.recipe.stack)})))
 else if(r.kind==='model')box.append(...(await details(r.job)).childNodes)
 else if(r.kind==='lesson')box.append(lessonCard(r))
 return box
}
// ---------------------------------------------------------------- lists
const ago=t=>{const s=(Date.now()-Date.parse(t))/1000;return s<60?'now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' h ago':new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}
function callRow(c,fresh){
 const b=el('button',{class:(c.error?'wrong ':'')+(fresh?'fresh':''),onclick:()=>choose(c,b)},el('b',{text:c.tool}),el('span',{class:'by',text:c.client??''}),el('time',{text:ago(c.at)}),el('p',{text:c.head||'(picture)'}),el('small',{text:(c.ms<1000?c.ms+' ms':(c.ms/1000).toFixed(1)+' s')+' · about '+Math.ceil(c.chars/4)+' tokens'+(c.pictures?' · '+c.pictures+' picture'+(c.pictures>1?'s':''):'')}));return el('li',{},b)
}
async function choose(c,b){
 for(const x of $('calls').querySelectorAll('.on'))x.classList.remove('on');b?.classList.add('on');chosen=c;tab('result');const box=$('result');box.replaceChildren(el('p',{class:'note',text:'Loading…'}));const kids=[]
 try{const main=c.refs?.find(r=>!/^(eval|job)-/.test(r)),other=c.tool==='test_stack'&&c.refs?.[1];if(other){const [a,b]=await Promise.all(c.refs.slice(0,2).map(r=>get('/agent/record?id='+r)));if(a&&b)kids.push(el('h2',{text:'Comparison'}),el('table',{class:'versus'},el('tr',{},...['','Points','Calm','Score'].map(t=>el('th',{text:t}))),...[a,b].map(r=>el('tr',{},el('td',{text:r.head.split(' · ')[0]}),...[pct(r.summary.safety),pct(r.summary.calm),(100*r.summary.score).toFixed(1)].map(t=>el('td',{text:t}))))),el('p',{class:'note',text:c.head2??''}))}if(main&&/^(suite|tune|train|drive|world|search|model|lesson)-/.test(main))kids.push(await details(main));if((c.tool==='inspect'||c.tool==='look')&&!/^[a-z]+-[a-z0-9]{6}$/.test(c.args.id??''))show(c.args.id,c.args.stack)}catch(e){kids.push(el('p',{class:'note',text:e.message}))}
 if(chosen!==c)return
 const out=el('pre'),again=el('button',{class:'more',text:'Show the full answer',async onclick(){again.disabled=true;try{out.textContent=words(await call(c.tool,c.args))}catch(e){out.textContent=e.message}again.hidden=true}})
 box.replaceChildren(...kids,el('h3',{text:'Question'}),el('pre',{text:c.tool+' '+JSON.stringify(c.args,null,1)}),el('h3',{text:'Answer'}),el('p',{class:'note',text:c.head||'(picture)'}),['world','train','save','remember','convert','job','export'].includes(c.tool)?'':again,out)
}
function lessonCard(l){
 const k=l.checks?.at(-1),b=l.test&&el('button',{text:'Check again',async onclick(){b.disabled=true;b.textContent='Testing on held-out cases…';try{await call('remember',{do:'check',id:l.id})}catch(e){alertText(e.message)}refresh()}})
 return el('div',{class:'lesson'},el('span',{class:'chip '+l.state,text:{confirmed:'✓ confirmed',refuted:'✗ refuted',open:'? open',note:'note, unproven',retired:'retired'}[l.state]}),l.old&&l.state==='confirmed'?el('small',{text:'Checked with an older simulator'}):null,el('p',{text:l.text}),l.scope?el('small',{text:l.scope}):null,k?range(100*k.low,100*k.gain,100*k.high):null,k?el('small',{text:`${sign(100*k.gain)} points in 100 (${sign(100*k.low)} to ${sign(100*k.high)}), ${k.n} held-out cases`}):null,k?.outside?.gain<-.005?el('small',{class:'harm',text:`Outside its scenarios it does harm: ${sign(100*k.outside.gain)} points${k.outside.alarms>0?`, ${k.outside.alarms} more false alarm${k.outside.alarms>1?'s':''}`:''}`}):null,b)
}
const alertText=t=>{wait(t,true);setTimeout(()=>wait(),6000)}
// How far a job is and how long it still takes when it goes on like this.
const going=([d,t,m],since)=>{const s=(Date.now()-Date.parse(since))/1000,left=d>0?s*(t-d)/d:0;return Math.round(100*d/t)+' %'+(m?' · '+m:'')+(left>0&&s>4?' · about '+(left<90?Math.max(5,Math.round(left/5)*5)+' s':Math.round(left/60)+' min')+' left':'')}
function jobCard(j){const [d,t]=j.progress??[],live=j.state==='working';return el('div',{class:'job'},el('span',{class:'chip '+j.state,text:j.state}),el('p',{text:j.title}),live&&t?el('div',{class:'meter'},el('i',{style:`width:${Math.min(100,100*d/t)}%`})):null,el('small',{text:live&&t?going(j.progress,j.created):j.error?j.error:ago(j.at)}),j.training?el('button',{text:'Learning curve',async onclick(){tab('result');$('result').replaceChildren(await details(j.id))}}):null,live?el('button',{text:'Stop',onclick:()=>call('job',{do:'stop',id:j.id}).then(refresh)}):null)}
function lists(){
 // an agent that waits asks for the same job again and again: only the last time is shown
 const c=state.calls.slice().reverse(),asks=c=>c.tool==='job'&&c.args?.do!=='stop'?c.args?.id??'':null;$('calls').replaceChildren(...c.filter((x,i)=>!(i&&asks(x)&&asks(x)===asks(c[i-1]))).map(x=>callRow(x)));$('empty').hidden=c.length>0;const tok=state.calls.reduce((s,c)=>s+Math.ceil(c.chars/4),0);$('sums').textContent=c.length?c.length+' calls · '+(tok/1000).toFixed(1)+' k tokens':''
 const good=state.lessons.filter(l=>l.state!=='retired').sort((a,b)=>['confirmed','open','refuted','note'].indexOf(a.state)-['confirmed','open','refuted','note'].indexOf(b.state));$('nLessons').textContent=good.length||'';$('lessons').replaceChildren(el('h2',{text:'What the agents learned'}),el('p',{class:'note',style:'margin:0 0 10px',text:'A lesson counts as confirmed only after the simulator has tested it on cases that were held out.'}),...good.map(lessonCard),good.length?'':el('p',{class:'note',text:'No lessons yet.'}))
 jobsList()
}
function jobsList(){const run=state.jobs.filter(j=>j.state==='working').length;$('nJobs').textContent=run||'';$('jobs').replaceChildren(el('h2',{text:'Background jobs'}),...state.jobs.filter(j=>j.state!=='completed'||!/^(test|evaluate|check) /.test(j.title)).map(jobCard),state.jobs.length?'':el('p',{class:'note',text:'No jobs yet.'}))}
function tab(name){for(const b of document.querySelectorAll('[data-tab]')){const on=b.dataset.tab===name;b.setAttribute('aria-selected',on);$(b.dataset.tab).hidden=!on}}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>tab(b.dataset.tab)
async function refresh(){state=await get('/agent/state');lists()}
// ---------------------------------------------------------------- try a tool
function pick(){const t=state.tools.find(t=>t.name===$('tool').value);$('toolText').textContent=t.description;$('args').value=JSON.stringify(EXAMPLES[t.name]??{},null,1);$('answer').textContent=''}
$('tool').onchange=pick
$('run').onclick=async()=>{let a;try{a=JSON.parse($('args').value||'{}')}catch(e){$('answer').textContent='The arguments are not JSON: '+e.message;return}const b=$('run');b.disabled=true;b.textContent='Working…';$('answer').textContent='';try{const r=await call($('tool').value,a);$('answer').textContent=words(r);for(const p of r.content.filter(c=>c.type==='image'))$('answer').append(el('img',{src:'data:'+p.mimeType+';base64,'+p.data,alt:'Picture of the run',style:'width:100%;border-radius:6px;margin-top:8px'}))}catch(e){$('answer').textContent=e.message}b.disabled=false;b.textContent='Run'}
$('connect').onclick=()=>$('how').showModal()
// ---------------------------------------------------------------- start
try{
 await refresh();$('status').textContent='Server is running';$('status').className='on';$('tool').replaceChildren(...state.tools.map(t=>el('option',{value:t.name,text:t.name+' · '+t.title})));$('tool').value='test_stack';pick()
 $('url').textContent=location.origin+'/mcp';$('cmd').textContent='claude mcp add --transport http tanitsim '+location.origin+'/mcp'
 const ev=new EventSource('/agent/events');ev.onmessage=m=>{const d=JSON.parse(m.data);if(d.jobs){state.jobs=d.jobs;jobsList()}if(d.call){state.calls.push(d.call);const top=$('calls');top.prepend(callRow(d.call,true));$('empty').hidden=true;if(['remember','train','job'].includes(d.call.tool))refresh()}}
 ev.onerror=()=>{$('status').textContent='Server stopped';$('status').className='off'};ev.onopen=()=>{$('status').textContent='Server is running';$('status').className='on'}
 // Something to see at once: the last open test and its first case with a contact, or a case that everybody understands.
 const first=state.calls.findLast(c=>c.refs?.some(r=>/^suite-/.test(r))&&!c.error&&c.args?.split!=='held-out');if(first)await choose(first).catch(()=>{});const odd=$('result').querySelector('.rows button.none')??$('result').querySelector('.rows button');if(odd)odd.click();else show('CPNA-25 v=40',{assist:'aeb+elk'})
 if(!first)$('result').replaceChildren(el('p',{class:'note',text:'Choose a call on the left. Suites show every case as a square; each one can be seen in 3D.'}))
 globalThis.agentPage={show,call,choose,refresh,get state(){return state},get moment(){return moment},seek:async t=>{playing=false;moment=t;(await theStage()).seek(t);clock()},stage:theStage}
}catch(e){
 $('status').textContent='No agent server';$('status').className='off';$('empty').hidden=false;$('empty').textContent='This page needs the server for agents. Start it in the folder of the program: node agent/server.mjs --http, then open http://127.0.0.1:4180/agent.html'
}
