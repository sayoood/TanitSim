// The server for agents: protocol, tools, memory, borders. The store lies in a folder of its own that is deleted at the end.
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import http from 'node:http'
const home=mkdtempSync(join(tmpdir(),'tanitsim-agent-test-'));process.env.TANITSIM_AGENT_HOME=home;process.env.TANITSIM_AGENT_WORKERS??='2'
const {server,tools,end}=await import('../agent/server.mjs'),{serveHttp,keys}=await import('../agent/mcp.mjs'),{check,closest}=await import('../agent/schema.mjs'),S=await import('../agent/stats.mjs'),store=await import('../agent/store.mjs'),{ask}=await import('../agent/pool.mjs'),{recording}=await import('../agent/tools/library.mjs')
after(async()=>{await end();rmSync(home,{recursive:true,force:true,maxRetries:5,retryDelay:300})})
let n=0
const meta=(o={})=>({[keys.version]:'2026-07-28',[keys.client]:{name:'test',version:'1'},[keys.can]:{},...o}),rpc=(method,params={},m={})=>server.handle({jsonrpc:'2.0',id:++n,method,params:{...params,_meta:meta(m)}},{})
const call=async(name,args={},m)=>{const a=await rpc('tools/call',{name,arguments:args},m);assert.ok(a.result,JSON.stringify(a.error));return a.result},text=async(name,args,m)=>{const r=await call(name,args,m);assert.ok(!r.isError,r.content[0].text);return r.content[0].text},wrong=async(name,args)=>{const r=await call(name,args);assert.ok(r.isError,'an error was expected: '+r.content[0].text);return r.content[0].text}

test('the protocol of 2026: discover, versions, missing fields, unknown methods',async()=>{
 const d=(await rpc('server/discover')).result;assert.equal(d.resultType,'complete');assert.ok(d.supportedVersions.includes('2026-07-28')&&d.supportedVersions.includes('2025-11-25'));assert.ok(d.capabilities.extensions[keys.tasks]);assert.ok(d.instructions.length<4096)
 const bad=async(m,code)=>{const a=await server.handle(m,{});assert.equal(a.error.code,code,JSON.stringify(a));return a.error}
 await bad({jsonrpc:'2.0',id:1,method:'tools/list',params:{}},-32602);const e=await bad({jsonrpc:'2.0',id:2,method:'tools/list',params:{_meta:meta({[keys.version]:'2031-01-01'})}},-32022);assert.equal(e.data.requested,'2031-01-01')
 await bad({jsonrpc:'2.0',id:3,method:'tools/dance',params:{_meta:meta()}},-32601);await bad([],-32600);assert.match((await bad({jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'test_stak',_meta:meta()}},-32602)).message,/test_stack/)
 assert.equal(await server.handle({jsonrpc:'2.0',method:'notifications/cancelled'},{}),null)
})
test('older clients open with initialize',async()=>{
 const a=await server.handle({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'old',version:'1'}}},{});assert.equal(a.result.protocolVersion,'2025-06-18')
 const l=await server.handle({jsonrpc:'2.0',id:2,method:'tools/list',params:{}},{legacy:true});assert.equal(l.result.tools.length,tools.length);assert.equal(l.result.resultType,undefined)
})
test('the tools fit into the budget and explain themselves',async()=>{
 const l=(await rpc('tools/list')).result.tools,cost=l.reduce((s,t)=>s+Math.ceil(JSON.stringify({name:t.name,description:t.description,input_schema:t.inputSchema}).length/4),0);assert.ok(cost<=5000,'all definitions together: '+cost+' tokens')
 for(const t of tools){assert.ok(t.description.length>60&&t.description.length<1000,t.name);assert.deepEqual(check(t.input,t.example),[],t.name+': its own example must fit');assert.equal(t.input.additionalProperties,false,t.name)}
})
test('mistakes are answered with the way out',async()=>{
 assert.match(await wrong('test_stack',{stak:'aeb'}),/Did you mean stack/);assert.match(await wrong('test_stack',{stack:'abe'}),/Did you mean aeb/);assert.match(await wrong('test_stack',{scenarios:['CPNA25']}),/CPNA-25/);assert.match(await wrong('test_stack',{stack:{assist:'aeb',params:{'aeb.tcc':1}}}),/aeb\.ttc/)
 assert.match(await wrong('inspect',{id:'CPNA-25 v=400'}),/10 to 60/);assert.match(await wrong('drive',{place:'Little Germny'}),/Little Germany/);assert.match(await wrong('world',{do:'act',id:'world-none'}),/Open one first/);assert.match(await wrong('evaluate',{model:'brake-shp'}),/brake-ship/)
 assert.match(await wrong('test_stack',{stack:'https://example.com/drive'}),/on this computer/)
})
test('find: overview, scenarios, guides',async()=>{
 const o=await text('find');assert.match(o,/58 NCAP scenarios/);assert.ok(o.length<1600);assert.match(await text('find',{what:'scenarios',query:'bicyclist'}),/CBNA/);assert.match(await text('find',{what:'guides',query:'controller'}),/function drive/);assert.match(await text('find',{query:'zzqq'}),/Nothing fits/)
})
test('a test gives the same numbers again, the second time from the store',async()=>{
 const a={stack:'aeb+elk',scenarios:['CPNA-25','CCRs'],set:'nominal'},x=await text('test_stack',a),t0=performance.now(),y=await text('test_stack',a);assert.match(x,/100\.0 of 100 points on 2 cases/);assert.ok(performance.now()-t0<300);assert.equal(x.replace(/, \d+ new/,', from the store'),y.replace(/, \d+ new/,', from the store'))
 const c=await text('test_stack',{...a,against:'cruise'});assert.match(c,/Difference aeb\+elk minus cruise: \+/)
})
test('single cases, lists of speeds and one number varied',async()=>{
 const t=await text('test_stack',{stack:{assist:'aeb',params:{'aeb.ttc':.9}},scenarios:['CCRs v=40:60:10','CPNA-25 v=20']});assert.match(t,/on 4 cases/);assert.equal((t.match(/ → /g)??[]).length,4);assert.match(t,/v=60 impact=50 → hit/)
 const v=await text('test_stack',{stack:'aeb',scenarios:['CPNA-25 v=60'],vary:{'aeb.ttc':'1.05:1.1:0.05'}});assert.match(v,/ttc=1\.05\): .*hit[^]*ttc=1\.1\): .*ok/);assert.match(await wrong('test_stack',{scenarios:['CCRs v=1:80:0.01']}),/more than 400|10 to 80/)
})
test('touching something beside the road is not braking',async()=>{const [r]=await ask('cases',{cases:[{id:'CBTAns',params:{v:25},twin:{shift:2}}],stack:{assist:'aeb+elk'},options:{}});assert.equal(r.points,1);assert.ok(r.wall>8&&r.brake<5)})
test('operate: an injected moment is named by its true end: contact, near miss or avoided',async()=>{
 const {run}=await import('../agent/fleet.mjs'),config={taxis:8,bots:0,humanoids:0,operators:1,group:8,seed:3},t=await text('operate',{do:'run',config,hours:2}),id=/fleet-\w+/.exec(t)[0],seen=new Set()
 const count=t=>/Critical moments (\d+), near misses (\d+), contacts (\d+)/.exec(t).slice(1).map(Number)
 let before=count(t);for(const [scenario,p,want] of [['child',{},'near miss'],['child',{d:7,run:3.6,deep:.3,grip:.45},'contact'],['child',{d:30},'avoided'],['red',{},'near miss'],['turn',{},'avoided']]){
  let s;for(let i=0;i<40&&!(s=(await text('operate',{do:'report',id,what:'systems'})).split('\n').find(l=>/^T-\d+ trip/.test(l)));i++)before=count(await text('operate',{do:'act',id,hours:.1}))// until a taxi drives
  const a=await text('operate',{do:'act',id,command:{kind:'inject',sys:s.slice(0,4),scenario,p}}),n=count(a),d=n.map((x,i)=>x-before[i]),end=/^Done: inject T-\d+ → (contact|near miss|avoided)/.exec(a)?.[1];assert.equal(end,want,a.split('\n')[0]);seen.add(end)
  assert.deepEqual(d,[1,+(end==='near miss'),+(end==='contact')],a.split('\n')[0])
  if(end==='near miss')assert.match(await text('operate',{do:'report',id,what:'incident',case:/C-\d+/.exec(a)[0]}),/was a near miss, not a contact[^]*Smallest gap/);if(end==='contact')assert.match(await text('operate',{do:'report',id,what:'incident',case:/C-\d+/.exec(a)[0]}),/Who pays, first view/)
  before=count(await text('operate',{do:'act',id,hours:.1}))
 }
 assert.equal(seen.size,3,[...seen].join());const free=(await text('operate',{do:'report',id,what:'systems'})).split('\n').find(l=>/^T-\d+ (free|charging)/.test(l));if(free)assert.match(await text('operate',{do:'act',id,command:{kind:'inject',sys:free.slice(0,4),scenario:'child'},hours:.1}),/REFUSED: .*The 0\.1 h went on all the same/)
})
test('operate: a fleet runs, takes commands, explains its contacts; the same call gives the same numbers',async()=>{
 const o={do:'run',config:{taxis:6,bots:5,humanoids:2,operators:1,group:13,stress:20},hours:12},t=await text('operate',o),id=/fleet-\w+/.exec(t)[0];assert.match(t,/13 systems/);assert.match(t,/Operators busy/);assert.equal(await text('operate',o),t)
 assert.match(await text('operate',{do:'act',id,command:{kind:'ground'}}),/systems stop safely/);assert.match(await text('operate',{do:'act',id,command:{kind:'on',sys:'T-01'}}),/REFUSED: /)
 const l=await text('operate',{do:'report',id,what:'incidents'}),c=/C-\d+/.exec(l);if(c){const i=await text('operate',{do:'report',id,what:'incident',case:c[0]});assert.match(i,/Who pays, first view/);assert.match(i,/not legal advice/)}
 assert.match(await text('operate',{do:'report',id,what:'law'}),/0 broken|broken \(✗\)/);assert.match(await wrong('operate',{do:'run',config:{taxi:3}}),/Did you mean taxis/);assert.match(await wrong('operate',{do:'act',id:'fleet-none'}),/Start one/)
 assert.match(await text('operate',{do:'capacity',groups:[6,90],exposure:2000,config:{operators:1,rounds:0,selfcheck:true}}),/n \| L1 red[^]*\n {2}6 \| [^]*Only 2 sizes were tested/)
})
test('a world with the fleet of the operation center can be played again',async()=>{
 const id=/world-\w+/.exec(await text('world',{do:'open',place:'Operation Center',traffic:'light',fleet:{taxis:4,bots:3,humanoids:1}}))[0],t=await text('world',{do:'act',id,seconds:4,kmh:20});assert.match(t,/Fleet: /)
 assert.match(await text('world',{do:'act',id,seconds:1,kmh:20,fleet:{kind:'off',sys:'T-01'}}),/operation center: done/);const {release}=await import('../agent/pool.mjs');release(id);assert.match(await text('world',{do:'act',id,seconds:1,kmh:20}),/1 off/)
 const r=await recording(id),A=await import('../src/agent-run.js');await A.prepare(r.o);const sim=A.repeat(A.begin(r.o),r.commands);assert.equal(sim.ops.center.systems[0].state,'off');assert.match(await wrong('world',{do:'open',place:'Little Germany',fleet:{taxi:1}}),/Did you mean taxis/)
})
test('open worlds do not block other work, and one more world than there is room for replaces the one that rested longest',async()=>{
 // Two helpers and two open worlds: before, everything else waited up to 15 minutes until a world gave up its helper.
 const {helpers}=await import('../agent/pool.mjs'),ids=[],open=async i=>{const id=/world-\w+/.exec(await text('world',{do:'open',place:'Tanit Ring',traffic:'none',seed:900+i}))[0];ids.push(id);await text('world',{do:'act',id,seconds:1,kmh:20})}
 await open(1);await open(2);assert.ok(helpers().filter(h=>h.pinned).length>=2);assert.match(await text('evaluate',{model:'brake-ship',episodes:4,seed:1000100}),/start seeds 1000100/)
 for(const i of [3,4,5])await open(i);const held=helpers().map(h=>h.pinned);assert.ok(held.includes(ids[4])&&!held.includes(ids[0])&&helpers().length<=6,JSON.stringify(helpers()))
 assert.match(await text('world',{do:'act',id:ids[0],seconds:1}),/t=2 s/);assert.match(await text('evaluate',{model:'brake-ship',episodes:4,seed:1000200}),/start seeds 1000200/)
 for(const id of ids)await text('world',{do:'close',id})
})
test('evaluate names its start seeds and takes others',async()=>{const t=await text('evaluate',{model:'brake-ship',episodes:4,seed:1000000});assert.match(t,/start seeds 1000000 to 1000003/);assert.match(await text('evaluate',{model:'policy-brake',episodes:4}),/start seeds 2000000/)})
test('held-out cases answer with totals only and are counted',async()=>{
 const t=await text('test_stack',{stack:'aeb',scenarios:['CPNA-25','CCRs'],split:'held-out'});assert.match(t,/Look \d+ at the held-out cases/);assert.doesNotMatch(t,/→/);{const {select,caseName}=await import('../agent/cases.mjs'),c=select({scenarios:['CPNA-25','CCRs'],set:'grid',split:'held-out'}).danger[0];assert.match(await text('inspect',{id:caseName(c),stack:'aeb'}),/held-out case/);assert.match(await text('test_stack',{stack:'aeb',scenarios:['CPNA-25','CCRs'],split:'held-out'}),/[1-9] of these cases were already looked at/)}const id=/suite-\w+/.exec(t)[0];assert.match(await text('inspect',{id}),/stay closed/)
 const {select,splitOf,caseName}=await import('../agent/cases.mjs'),d=select({set:'grid',harmless:true}),h=select({set:'grid',split:'held-out',harmless:true}),names=new Set([...d.danger,...d.calm].map(caseName));for(const c of [...h.danger,...h.calm]){assert.equal(splitOf(c),'held-out');assert.ok(!names.has(caseName(c)))}assert.ok(h.danger.length>200)
})
test('braking always does not win: the harmless twins count it',async()=>{
 const id=/code-\w+/.exec(await text('save',{what:'controller',title:'brakes always',text:'function drive(o){return {accel:-6,steer:o.base.steer}}'}))[0],t=await text('test_stack',{stack:id,scenarios:['CPNA-25','CPFA-50'],set:'grid'});assert.match(t,/100\.0 of 100 points/);assert.match(t,/calm in 0 of/);assert.match(t,/score 0\.0/)
})
test('controllers of agents: checked, limited, without files, clock or network',async()=>{
 assert.match(await wrong('save',{what:'controller',text:'const x=1'}),/drive/);assert.match(await wrong('save',{what:'controller',text:'function drive(o){return o.nothing.here}'}),/Not saved/)
 for(const t of ['process.exit()','require("fs")','fetch("http://127.0.0.1")','Math.random()','Date.now()'])assert.match(await wrong('save',{what:'controller',text:'function drive(o){'+t+';return o.base}'}),/Not saved/,t)
 await assert.rejects(ask('file',{what:'readCode',text:'function drive(o){for(;;);}',sample:{}},{silent:3000}),/endless loop/)
})
test('a controller on top of the built-in functions: unchanged it is them, changed only where it wants',async()=>{
 const id=/code-\w+/.exec(await text('save',{what:'controller',text:'function drive(o,m){m.n=(m.n??0)+1;return o.params.stop&&o.t>1?{accel:-6,steer:o.base.steer,note:"stop "+m.n}:o.base}'}))[0],cases=[{id:'CPNA-25',params:{v:50}},{id:'ELK-edge',params:{v:80,vlat:.3}},{id:'CCRs',params:{v:60}}],run=async stack=>{const S=await import('../agent/suite.mjs'),it=await S.ready((await import('../agent/stack.mjs')).normalise(stack));return ask('cases',{cases,stack:it.stack,options:{...it.more}})}
 const pure=await run('aeb+elk'),same=await run({code:id,base:'aeb+elk'}),bare=await run(id);assert.deepEqual(same,pure);assert.ok(bare.filter(r=>r.points<1).length>pure.filter(r=>r.points<1).length)
 const t=await text('inspect',{id:'CCRs v=50',stack:{code:id,base:'aeb+elk',params:{stop:1,'aeb.ttc':1.2}}});assert.match(t,/on aeb\+elk\(/);assert.match(t,/\| note\)/);assert.match(t,/\| stop \d+/);assert.match(await wrong('test_stack',{stack:{code:id,base:'aeb+elq'}}),/Did you mean/)
})
test('answers say where points are won and lost, and show the way of the car without another car',async()=>{
 const t=await text('test_stack',{stack:'aeb+elk+lka',against:'aeb',scenarios:['LKA-solid','CPNA-25'],set:'grid',show:1});assert.match(t,/Points won or lost by scenario: LKA-solid \+\d/);assert.doesNotMatch(t,/won or lost.*CPNA-25/)
 const f=await text('test_stack',{stack:'aeb',scenarios:['LKA-solid'],set:'grid',show:1});assert.match(f,/Failed by scenario: LKA-solid \d+\/\d+/)
 const h=await text('test_stack',{stack:'aeb+elk+lka',against:'aeb',scenarios:['LKA-solid'],split:'held-out'});assert.doesNotMatch(h,/won or lost|Failed by/)
 const id=/code-\w+/.exec(await text('save',{what:'controller',text:'function drive(o){return {...o.base,note:"left "+o.lane.offset.toFixed(1)}}'}))[0],stack={code:id,base:'aeb+elk'},i=await text('inspect',{id:'LKA-solid v=72 vlat=0.4',stack});assert.match(i,/m left of the lane centre \| note\)/);assert.match(i,/\| left -?\d\.\d/)
 const file=/Wrote (.+?\.csv)/.exec(await text('export',{id:'LKA-solid v=72 vlat=0.4',stack,format:'csv'}))[1],rows=readFileSync(file,'utf8').trim().split('\n');assert.match(rows[0],/left_of_lane_centre_m,note$/);assert.match(rows[9],/,"left -?\d\.\d"$/)
})
test('the helper processes may read the program and nothing else',async()=>{
 const src="import fs from 'node:fs';import net from 'node:net';const no=(f)=>{try{f();return 'open'}catch(e){return e.code}};const w=no(()=>fs.writeFileSync(process.argv[1],'x')),r=no(()=>fs.readdirSync(process.argv[2])),p=no(()=>process.getBuiltinModule('child_process').spawnSync('node',['-v']));let c='open';try{await fetch('http://127.0.0.1:'+process.argv[3])}catch(e){c=e.cause?.code??e.code??e.message}console.log(JSON.stringify([w,r,p,c]))"
 const {repo}=await import('../agent/home.mjs'),web=http.createServer((q,s)=>s.end('x')).listen(0,'127.0.0.1');await new Promise(r=>web.once('listening',r))
 const out=await new Promise(r=>{const p=spawn(process.execPath,['--permission','--allow-fs-read='+join(repo,'*'),'--input-type=module','-e',src,'--',join(home,'x.txt'),join(repo,'..'),String(web.address().port)]);let t='';p.stdout.on('data',d=>t+=d);p.on('exit',()=>r(t))});web.close()
 const [write,read,start,call_]=JSON.parse(out);assert.equal(write,'ERR_ACCESS_DENIED');assert.equal(read,'ERR_ACCESS_DENIED');assert.equal(start,'ERR_ACCESS_DENIED');if(process.allowedNodeEnvironmentFlags.has('--allow-net'))assert.equal(call_,'ERR_ACCESS_DENIED')      // older versions of Node cannot block the network; the server says so when it starts
})
test('a driving program of the user is asked over HTTP',async()=>{
 let asked=0;const web=http.createServer(async(q,s)=>{let t='';for await(const d of q)t+=d;const {obs}=JSON.parse(t);asked++;s.end(JSON.stringify({accel:obs.objects.some(a=>a.x>0&&a.x<25)?-8:obs.base.accel,steer:obs.base.steer}))}).listen(0,'127.0.0.1');await new Promise(r=>web.once('listening',r))
 const t=await text('test_stack',{stack:'http://127.0.0.1:'+web.address().port+'/act',scenarios:['CCRs'],limit:1});web.close();assert.ok(asked>20);assert.match(t,/on 1 cases/)
})
test('worlds: acting, reading, the same again after the helper is gone',async()=>{
 const id=/world-\w+/.exec(await text('world',{do:'open',place:'Ring Motorway',traffic:'light',speed:80,seed:3}))[0],a=await text('world',{do:'act',id,seconds:3,kmh:60});assert.match(a,/km\/h/)
 await text('world',{do:'close',id});const {release}=await import('../agent/pool.mjs');release(id);const b=await text('world',{do:'act',id,seconds:1});assert.match(b,/t=4 s/);const r=await recording(id);assert.equal(r.commands.length,240)
})
test('a run can be repeated from its commands, step by step',async()=>{
 const r=await recording('CPNA-25 v=40','aeb+elk'),A=await import('../src/agent-run.js'),sim=A.repeat(A.openCase(structuredClone(r.model),r.seed),r.commands),f=r.row.frames.at(-1).ego;assert.ok(Math.hypot(sim.ego.x-f[0],sim.ego.z-f[1])<.3);assert.equal(sim.tick,r.commands.length)
})
test('export and read back: a scenario stays the same test',async()=>{
 const t=await text('export',{id:'CPNA-25 v=40',format:'openscenario'}),file=/Wrote (.*\.xosc)/.exec(t)[1];assert.match(readFileSync(file,'utf8'),/LogicFile filepath="[^"]+\.xodr"/);assert.match(readFileSync(file.replace('.xosc','.xodr'),'utf8'),/<OpenDRIVE/);const id=/scenario-\w+/.exec(await text('save',{what:'scenario',file}))[0];assert.match(await text('test_stack',{stack:'aeb',scenarios:[id]}),/100\.0 of 100 points on 1 cases/);assert.match(await text('test_stack',{stack:'cruise',scenarios:[id]}),/ 0\.0 of 100/)
 const m=readFileSync(/Wrote (.*\.mcap)/.exec(await text('export',{id:'CCRs v=30',format:'mcap'}))[1]);assert.equal(m.subarray(1,5).toString(),'MCAP')
})
test('the camera prediction says for which video size it is',async()=>{
 const small=await text('convert',{source:'gopro',imager:'ox03c10'}),big=await text('convert',{source:'gopro',imager:'ox03c10',size:'3840x2160'}),sharp=t=>+/reached ([\d.]+)/.exec(t)[1];assert.match(small,/video of 1920 x 1080/);assert.match(big,/video of 3840 x 2160/);assert.ok(sharp(big)>1.8*sharp(small));assert.match(await wrong('convert',{source:'gopro',size:'4K'}),/size/)
})
test('export to a chosen file: both files, nothing overwritten',async()=>{
 const file=join(process.env.TANITSIM_AGENT_HOME,'my-case.xosc');await text('export',{id:'CPNA-25 v=40',format:'openscenario',file});assert.match(readFileSync(file,'utf8'),/filepath="my-case\.xodr"/);assert.match(readFileSync(file.replace('.xosc','.xodr'),'utf8'),/<OpenDRIVE/)
 assert.match(await wrong('export',{id:'CPNA-25 v=40',format:'openscenario',file}),/exists already/);assert.match(await wrong('export',{id:'CPNA-25 v=40',format:'openscenario',file:join(process.env.TANITSIM_AGENT_HOME,'server.mjs')}),/ending/);assert.match(await wrong('export',{id:'CPNA-25 v=40',format:'openscenario',file:'here.xosc'}),/full path/)
})
test('tuning in rounds finds the way back from bad numbers and tries lessons first',async()=>{
 const t=await text('tune',{stack:{assist:'aeb',params:{'aeb.ttc':.6}},ranges:{'aeb.ttc':[.4,3]},scenarios:['CPNA-25','CPFA-50'],candidates:6});assert.match(t,/Best: aeb\(aeb\.ttc=(1\.[1-9]|2)/);assert.match(t,/quick and \d+ full new runs/);const id=/tune-\w+/.exec(t)[0];assert.ok(store.get(id).dev.after.score>store.get(id).dev.before.score+.2)
 const L=await import('../agent/lessons.mjs');await text('remember',{do:'add',text:'Warn early for people who cross: 1.4 seconds.',scope:'crossing',test:{better:{assist:'aeb',params:{'aeb.ttc':1.4}},than:{assist:'aeb',params:{'aeb.ttc':.6}},scenarios:['CPNA-25']}});assert.equal(L.all()[0].state,'open','a few cases without a difference prove nothing');assert.deepEqual(L.starts({assist:'aeb'},{'aeb.ttc':[.4,3]}).map(k=>k.p),[{'aeb.ttc':1.4}]);assert.equal(L.starts({assist:'aeb'},{'aeb.ttc':[.4,1]}).length,0);await text('remember',{do:'retire',id:L.all()[0].id,text:'only for this test'})
})
test('lessons: only the simulator confirms, and only on held-out cases',async()=>{
 assert.match(await text('recall',{task:'anything'}),/No lessons yet|None of the/)
 const good=await text('remember',{do:'add',text:'Use emergency braking for crossing pedestrians instead of cruise only.',scope:'pedestrian',test:{better:'aeb',than:'cruise',scenarios:['pedestrian']}});assert.match(good,/^Confirmed/)
 const bad=await text('remember',{do:'add',text:'Switch the emergency brake off, it only disturbs the drivers.',scope:'pedestrian',test:{better:'cruise',than:'aeb',scenarios:['pedestrian']}});assert.match(bad,/^REFUTED/)
 const note=await text('remember',{do:'add',text:'Look at the harmless twins before you tune anything.'});assert.match(note,/unproven/);assert.match(await text('remember',{do:'add',text:'Look at the harmless twins before you tune anything!'}),/already a lesson/)
 const r=await text('recall',{task:'emergency braking for a pedestrian'});assert.ok(r.indexOf('✓ confirmed')>=0&&r.indexOf('✓ confirmed')<r.indexOf('✗ refuted'),r);const id=/lesson-\w+/.exec(note)[0];await text('remember',{do:'retire',id,text:'Not needed any more here'});assert.doesNotMatch(await text('recall',{task:'harmless twins tune'}),new RegExp(id))
 assert.match(await wrong('remember',{do:'add',text:'A lesson with an invented proof.',evidence:['suite-nothing']}),/Unknown evidence/)
})
test('a lesson says what it does outside its scenarios',async()=>{
 // brakes for everything ahead: good for a standing car, bad for the harmless twins and for lane keeping
 const id=/code-\w+/.exec(await text('save',{what:'controller',text:'function drive(o){return o.objects.some(a=>a.x>0&&a.x<45&&Math.abs(a.y)<8)?{accel:-9,steer:o.base.steer}:o.base}'}))[0]
 const t=await text('remember',{do:'add',text:'Brake hard as soon as anything stands near the road ahead of the car.',scope:'standing car',test:{better:id,than:'cruise',scenarios:['CCRs']}});assert.match(t,/^Confirmed lesson-\w+: .*(Outside its scenarios it does harm: .*against cruise|In the other scenarios not worse than cruise)/)
 const u=await text('remember',{do:'add',text:'An own controller without lane keeping replaces the emergency functions for standing cars.',scope:'standing car ahead, own code',test:{better:id,than:'aeb+elk',scenarios:['CCRs']}});assert.match(u,/Outside its scenarios it does harm: -\d+\.\d points, \d+ more false alarms.* against aeb\+elk/)
 assert.match(await text('recall',{task:'standing cars own code'}),/outside its scenarios it does harm/)
})
test('a short training runs as a job, stops, goes on and gives a network',async()=>{
 const t=await call('train',{task:'ebrake',steps:3000,minutes:1,seed:2},{[keys.can]:{extensions:{[keys.tasks]:{}}}});assert.ok(t.taskId?.startsWith('train-'));assert.equal(t.resultType,'task');let g;for(let i=0;i<80;i++){g=(await rpc('tasks/get',{taskId:t.taskId})).result;if(g.status!=='working')break;await new Promise(r=>setTimeout(r,500))}
 assert.equal(g.status,'completed',JSON.stringify(g));assert.match(g.result.content[0].text,/model-\w+/);const id=/model-\w+/.exec(g.result.content[0].text)[0];assert.match(await text('evaluate',{model:id,episodes:4}),/success/);assert.match(await text('job',{do:'status',id:t.taskId}),/After 3000 of 3000 steps/)
 assert.match(await text('train',{task:'ebrake',steps:3000,minutes:1,seed:2}),/Trained before/)
})
test('every hall can be trained, and a training writes only into its own folder',async t=>{
 const {HALLS,available,trainArgs}=await import('../agent/halls.mjs');for(const [k,h] of Object.entries(HALLS))assert.ok(h.train&&h.row&&h.eval,k)
 const here=available();if(!here.length)return t.skip('the programs of the halls are not on this computer')
 for(const k of here)for(const from of [undefined,join(home,'before.bin')])for(const options of k==='charging'?[{},{skill:2}]:[{}]){
  const {args}=trainArgs(k,join(home,'job'),{minutes:1,options,from}),all=args.filter(a=>/^resume=/.test(a)),shipped=args.filter(a=>a.includes('public')&&/policy|lib/.test(a))
  assert.equal(args[0],'train',k);assert.ok(args.includes(join(home,'job','model.bin')),k);assert.ok(args.includes('log='+join(home,'job','log.jsonl')));assert.ok(args.includes('seconds=60'));assert.ok(shipped.every(a=>/^(resume|teacher2?|look)=/.test(a)),k+' must only read shipped networks: '+shipped)
  assert.ok(all.length<=1,k+' starts from one network');if(from)assert.equal(all[0],'resume='+from);assert.ok(!args.some(a=>a.startsWith('skill=')))
 }
 assert.match(await wrong('train',{task:'hall:charging',options:{skill:3}}),/skill must be a number from 1 to 2/)
})
test('HTTP: headers must fit the body, other web pages stay outside',async()=>{
 const web=http.createServer((q,s)=>serveHttp(server,q,s)).listen(0,'127.0.0.1');await new Promise(r=>web.once('listening',r));const url='http://127.0.0.1:'+web.address().port+'/mcp',body={jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'find',arguments:{},_meta:meta()}},H={'Content-Type':'application/json','MCP-Protocol-Version':'2026-07-28','Mcp-Method':'tools/call','Mcp-Name':'find'},post=(h,b=body)=>fetch(url,{method:'POST',headers:h,body:JSON.stringify(b)})
 const ok=await post(H);assert.equal(ok.status,200);assert.match((await ok.json()).result.content[0].text,/TanitSim/);const no=await post({...H,'Mcp-Name':'drive'});assert.equal(no.status,400);assert.equal((await no.json()).error.code,-32020)
 assert.equal((await post({...H,Origin:'https://example.com'})).status,403);assert.equal((await fetch(url)).status,405);assert.equal((await post(H,{jsonrpc:'2.0',method:'notifications/cancelled',params:{_meta:meta()}})).status,400);web.close()
})
// Claude Code waits 30 s for the first answer. In the folder of a cloud drive every file can take half a second.
test('the first answers need only a few small files, and the tools described there are the real ones',async()=>{
 const seen=new Set(),walk=f=>{if(seen.has(f))return;seen.add(f);for(const m of readFileSync(new URL('../agent/'+f,import.meta.url),'utf8').matchAll(/^(?:import|export)\b[^'"\n]*?from\s*['"]\.\/([^'"]+)['"]/gm))walk(m[1])};walk('server.mjs')
 assert.deepEqual([...seen].sort(),['ahead.mjs','mcp.mjs','schema.mjs','server.mjs'],'server.mjs must not load the simulator before it answers')
 const {definitions}=await import('../agent/app.mjs');assert.deepEqual(JSON.parse(readFileSync(new URL('../agent/tools.json',import.meta.url),'utf8')),definitions(),'run: node agent/server.mjs --write-tools')
 const p=spawn(process.execPath,['agent/server.mjs'],{env:{...process.env},stdio:['pipe','pipe','ignore']});let out='';p.stdout.on('data',d=>out+=d);const say=m=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n'),until=n=>new Promise(r=>{const i=setInterval(()=>{if(out.split('\n').length>n){clearInterval(i);r()}},20)})
 // A call that comes before the simulator is there waits for it; the list, asked later, is answered first.
 say({id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'t',version:'1'}}});say({id:2,method:'tools/call',params:{name:'find',arguments:{what:'places'}}});say({id:3,method:'tools/list',params:{}});await until(3);p.stdin.end();await new Promise(r=>p.on('exit',r))
 const l=out.trim().split('\n').map(x=>JSON.parse(x));assert.deepEqual(l.map(m=>m.id),[1,3,2]);assert.equal(l[1].result.tools.length,tools.length);assert.ok(!l[2].result.isError)
})
test('a local copy has the program and nothing private, and knows what is newer in the project folder',async()=>{
 const {copy,MARK}=await import('../tools/agent-local.mjs'),{existsSync,mkdirSync,readFileSync,utimesSync,writeFileSync}=await import('node:fs'),from=join(home,'project'),to=join(home,'copy'),put=(f,t='x')=>{mkdirSync(join(from,f,'..'),{recursive:true});writeFileSync(join(from,f),t)}
 for(const f of ['agent/home.mjs','agent/ahead.mjs'])put(f,readFileSync(new URL('../'+f,import.meta.url),'utf8'))
 for(const f of ['src/sim.js','server.mjs','package.json','public/a.jpg','gym/bin/a.exe','gym/bin/a.pdb','Keys.txt','laptop/film.mp4','public/real/village/film.json','agent-data/records.jsonl','docs/a.md','.git/config'])put(f)
 const one=await copy(from,to);assert.equal(one.files,7);for(const f of ['Keys.txt','laptop','public/real','agent-data','docs','.git','gym/bin/a.pdb'])assert.ok(!existsSync(join(to,f)),f)
 put('src/sim.js','changed');rmSync(join(from,'public/a.jpg'));const two=await copy(from,to);assert.deepEqual([two.copied,two.removed],[1,1]);assert.equal(readFileSync(join(to,'src/sim.js'),'utf8'),'changed');assert.equal((await copy(from,to)).copied,0)
 await assert.rejects(copy(from,join(from,'inside')),/outside/);mkdirSync(join(home,'other'));writeFileSync(join(home,'other','mine.txt'),'x');await assert.rejects(copy(from,join(home,'other')),/not empty/);assert.ok(existsSync(join(home,'other','mine.txt')));assert.equal(JSON.parse(readFileSync(join(to,MARK),'utf8')).for,from)
 // The copy keeps its data in the project folder. Only a file that is different and newer there is reported.
 const ask=()=>new Promise(r=>{const env={...process.env};delete env.TANITSIM_AGENT_HOME;const p=spawn(process.execPath,['--input-type=module','-e',"const h=await import(process.argv[1]),{ahead}=await import(process.argv[2]);await ahead(['src/sim.js']);await h.compare();console.log(JSON.stringify([h.home,h.newer.files]))",new URL('file:///'+join(to,'agent/home.mjs')).href,new URL('file:///'+join(to,'agent/ahead.mjs')).href],{env});let t='';p.stdout.on('data',d=>t+=d);p.on('exit',()=>r(JSON.parse(t)))}),old=new Date(Date.now()-864e5),later=new Date(Date.now()+6e4)
 assert.deepEqual(await ask(),[join(from,'agent-data'),[]]);put('src/sim.js','older work');utimesSync(join(from,'src/sim.js'),old,old);assert.deepEqual((await ask())[1],[]);utimesSync(join(from,'src/sim.js'),later,later);assert.deepEqual((await ask())[1],['src/sim.js'])
 // Copied again from a folder that is itself behind: the notice stays.
 const behind=join(home,'behind');for(const f of ['agent/home.mjs','agent/ahead.mjs','src/sim.js']){mkdirSync(join(behind,f,'..'),{recursive:true});writeFileSync(join(behind,f),readFileSync(join(to,f)))}
 await copy(behind,to,{project:from});assert.deepEqual((await ask())[1],['src/sim.js']);writeFileSync(join(behind,'src/sim.js'),'older work');await copy(behind,to,{project:from});assert.deepEqual((await ask())[1],[])
})
test('a file that is listed but cannot be read yet does not stop the server: a training goes on without its log',async()=>{
 const {jobDir,readTraining}=await import('../agent/jobs.mjs'),{mkdirSync,writeFileSync}=await import('node:fs'),dir=jobDir('train-cloud');writeFileSync(join(dir,'job.json'),JSON.stringify({id:'train-cloud',title:'x',recipe:{hall:'wheel',minutes:1,options:{}}}))
 for(const f of ['log.jsonl','pid','end.json'])mkdirSync(join(dir,f));const t=readTraining('train-cloud');assert.deepEqual([t.rows,t.state],[[],'interrupted']);rmSync(dir,{recursive:true});assert.equal(readTraining('train-cloud'),null)
})
test('progress is told only until the call is answered, also when it became a task',async()=>{
 // The test holds the work back itself. The simulation is no measure for it: with warm helpers it is over before the server makes a task of it (3 s).
 const {createServer}=await import('../agent/mcp.mjs'),{long}=await import('../agent/tools/shared.mjs'),J=await import('../agent/jobs.mjs');let go;const held=new Promise(r=>go=r)
 const own=createServer({info:{name:'test',version:'1'},instructions:'',resources:{templates:[],list:()=>[],read:()=>null},prompts:[],jobs:{asTask:J.asTask,stop:J.stop},tools:[{name:'work',title:'Work',description:'Three steps',input:{type:'object',additionalProperties:false,properties:{hold:{type:'boolean'}}},
  run:(a,ctx)=>long(ctx,{id:a.hold?'job-held':'job-quick',title:'three steps',recipe:{tool:'work'},async work(c){await null;c.progress(1,3);if(a.hold)await held;c.progress(2,3);c.progress(3,3);return {text:'All steps done'}}})}]})
 const m=meta({[keys.can]:{extensions:{[keys.tasks]:{}}}}),ask=async hold=>{const told=[],a=await own.handle({jsonrpc:'2.0',id:++n,method:'tools/call',params:{name:'work',arguments:{hold},_meta:{...m,progressToken:'p'}}},{notify:x=>told.push(x.params.progress)});return {told,r:a.result}}
 const quick=await ask(false);assert.equal(quick.r.resultType,'complete');assert.equal(quick.r.content[0].text,'All steps done');assert.deepEqual(quick.told,[1,2,3])
 const slow=await ask(true);assert.equal(slow.r.resultType,'task');assert.equal(slow.r.status,'working');assert.deepEqual(slow.told,[1])
 const j=J.lookup(slow.r.taskId);let steps=0;j.waiters.add(()=>steps++);go();await j.done;assert.equal(steps,2,'the work goes on');assert.deepEqual(slow.told,[1],'nothing is told after the answer')
 const got=(await own.handle({jsonrpc:'2.0',id:++n,method:'tasks/get',params:{taskId:j.id,_meta:m}},{})).result;assert.equal(got.status,'completed');assert.equal(got.result.content[0].text,'All steps done')
})
test('the server of a copy computes, and its data go to the project folder',async()=>{
 // Started like Claude Code does it: nothing says where the data are, only the mark of the copy.
 const {copy}=await import('../tools/agent-local.mjs'),{repo}=await import('../agent/home.mjs'),{mkdirSync,readFileSync}=await import('node:fs'),project=join(home,'owner'),to=join(home,'real-copy');mkdirSync(join(project,'agent'),{recursive:true})
 await copy(repo,to,{project,parts:['agent','src','vendor','node_modules/fflate','server.mjs','photo-pass.mjs','package.json']});const env={...process.env};delete env.TANITSIM_AGENT_HOME
 const p=spawn(process.execPath,['agent/server.mjs'],{cwd:to,env,stdio:['pipe','pipe','ignore']}),answer=new Promise((r,no)=>{let t='';p.stdout.on('data',d=>{t+=d;const l=t.split('\n').find(l=>l.includes('"id":"copy"'));if(l)r(JSON.parse(l))});p.on('exit',()=>no(Error('ended: '+t)))}),ended=new Promise(r=>p.on('exit',r))
 p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:'copy',method:'tools/call',params:{name:'test_stack',arguments:{stack:'aeb+elk',scenarios:['CPNA-25 v=40']},_meta:meta()}})+'\n')
 const r=(await answer).result;p.stdin.end();setTimeout(()=>p.kill(),5000).unref();await ended;assert.ok(!r.isError,r.content[0].text);assert.match(r.content[0].text,/points/);assert.match(readFileSync(join(project,'agent-data','records.jsonl'),'utf8'),/CPNA-25/)
})
test('the 3D world has a stand-in for every picture that the public repository leaves out',()=>{
 const text=readFileSync(new URL('../src/world.js',import.meta.url),'utf8'),left=readFileSync(new URL('../.gitignore',import.meta.url),'utf8').split(/\r?\n/),used=[...text.matchAll(/'([\w./-]+\.(?:png|jpg))'/g)].map(m=>m[1]),plain=[...text.matchAll(/'([\w./-]+)':'data:image/g)].map(m=>m[1]),need=[...new Set(used.filter(f=>left.includes('public/'+f)))]
 assert.ok(used.length>20);assert.deepEqual(need,['streetRough.png']);assert.deepEqual(plain,need)
})
test('modules read ahead are the files on the disk, with everything they import',async()=>{
 const {ahead,textOf}=await import('../agent/ahead.mjs'),{repo}=await import('../agent/home.mjs'),n=await ahead(['agent/engine.mjs']);assert.ok(n>40,n+' files')
 for(const f of ['agent/engine.mjs','src/agent-run.js','src/ncap.js','src/sim.js'])assert.equal(textOf(join(repo,f)),readFileSync(join(repo,f),'utf8'),f)
 assert.equal(await ahead(['agent/not-there.mjs']),1);assert.equal(textOf(join(repo,'agent/not-there.mjs')),undefined)
})
test('stdio: nothing but messages on stdout, and it ends with its input',async()=>{
 const p=spawn(process.execPath,['agent/server.mjs'],{env:{...process.env},stdio:['pipe','pipe','ignore']});let out='';p.stdout.on('data',d=>out+=d);p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:'a',method:'tools/call',params:{name:'find',arguments:{what:'places'},_meta:meta()}})+'\nnot json\n');await new Promise(r=>{const i=setInterval(()=>{if(out.split('\n').length>2){clearInterval(i);r()}},50)});p.stdin.end();await new Promise(r=>p.on('exit',r));const l=out.trim().split('\n').map(x=>JSON.parse(x));assert.equal(l.length,2);assert.ok(l.some(m=>m.error?.code===-32700));assert.ok(l.some(m=>m.id==='a'&&m.result))
})
test('numbers: paired comparison, share, similar words',()=>{
 const a=Array.from({length:40},(_,i)=>i%2),same=S.paired(a,a);assert.equal(same.gain,0);assert.equal(same.low,0);const up=S.paired(a.map(()=>0),a.map((_,i)=>i<30?1:0));assert.ok(up.low>0&&up.gain===.75)
 // one scenario: the range must have a width, and five cases are never a proof
 const one=S.paired(Array(20).fill(0),Array.from({length:20},(_,i)=>i%4?0:1),{groups:Array(20).fill('a')});assert.equal(one.low,0);const four=S.paired([0,0,0,0],[1,1,1,0],{groups:Array(4).fill('a')});assert.ok(four.low===0&&four.high===1&&four.gain===.75);const many=S.paired(Array(20).fill(0),Array.from({length:20},(_,i)=>i%4?1:0),{groups:Array(20).fill('a')});assert.ok(many.low>.4&&many.low<.75&&many.high>.75)
 const [lo,hi]=S.share(0,20);assert.ok(lo===0&&hi>.1&&hi<.2);assert.equal(closest('aeb.tcc',['aeb.ttc','acc.gap'])[0],'aeb.ttc')
})
