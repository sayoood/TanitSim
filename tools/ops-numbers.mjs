// Numbers of the fast engine for the report: limits E1, E2, E4 and what the incident room finds.
//   node tools/ops-numbers.mjs        Result: docs/report-ops/results/engine.json
import {writeFileSync,mkdirSync} from 'node:fs'
import {Center,WEEK} from '../src/ops-center.js'
import {cases,caseIds,ruleTable} from '../src/ops-cases.js'
import {duties} from '../src/ops-law.js'
import {bodies} from '../src/ops-live.js'
import {analyse} from '../src/ops-incident.js'
import {quantile} from '../src/ops-random.js'
import table from '../src/ops-town-table.js'
const big={taxis:46,bots:38,humanoids:16,operators:5,group:20,seed:1},opt={record:'light',big:true}
const week=()=>{const c=new Center(big,opt),t=performance.now();c.advance(c.t+WEEK);return {c,s:(performance.now()-t)/1000}}
const a=week(),b=week();let waiting=0
// E4: every mission of the week ends or has a written reason
{const n=a.c.numbers(),ended=Object.values(n.done).reduce((x,y)=>x+y,0),reasons=Object.values(n.cancelled).reduce((x,y)=>x+y,0),running=a.c.systems.filter(s=>s.mission).length+a.c.waiting.length;waiting=a.c.missionN-ended-reasons-running;var missions={all:a.c.missionN,ended,reasons:n.cancelled,running,lost:waiting}}
// six weeks with twelve times the events: enough incidents for the incident room
const c=new Center({taxis:46,bots:38,humanoids:16,operators:6,group:20,seed:3,stress:12},opt);c.advance(c.t+6*WEEK)
const hits=c.cases.filter(q=>q.hit),times=[],who={},human={yes:0,no:0};for(const q of hits){const t=performance.now(),r=analyse(q);times.push(performance.now()-t);const top=[...r.causes].sort((x,y)=>y.share-x.share)[0];who[top.side??'open']=(who[top.side??'open']??0)+1;human[r.human.hit?'no':'yes']++}
const versions=c.versions.map(v=>({id:v.id,state:v.state,share:v.share}))
const out={E1:{seconds:[a.s,b.s].map(v=>+v.toFixed(2)),systems:100},E2:{same:a.c.checksum()===b.c.checksum()},E4:missions,cases:caseIds.length,duties:duties.length,rules:Object.keys(ruleTable).length,bot:bodies.bot,stops:{taxi:table.taxi.stops.length,foot:table.foot.stops.length},incidents:{weeks:6,contacts:hits.length,critical:c.k.critical,library:c.library.length,reports:c.reports.length,ms:+quantile(times,.5).toFixed(1),cause:who,human,scenarios:Object.fromEntries(caseIds.map(id=>[id,{name:cases[id].name,n:hits.filter(q=>q.scenario===id).length}]).filter(([,q])=>q.n))},versions}
const file=new URL('../docs/report-ops/results/engine.json',import.meta.url);mkdirSync(new URL('.',file),{recursive:true});writeFileSync(file,JSON.stringify(out,null,1));writeFileSync(new URL('names.json',file),JSON.stringify(Object.fromEntries(caseIds.map(id=>[id,cases[id].name])),null,1));console.log(JSON.stringify(out,null,1))
