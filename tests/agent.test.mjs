// The server for agents: protocol, tools, memory, borders. The store lies in a folder of its own that is deleted at the end.
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import http from 'node:http'
const home=mkdtempSync(join(tmpdir(),'tanitsim-agent-test-'));process.env.TANITSIM_AGENT_HOME=home;process.env.TANITSIM_AGENT_WORKERS??='2'
const {server,tools,end}=await import('../agent/server.mjs'),{serveHttp,keys}=await import('../agent/mcp.mjs'),{check,closest}=await import('../agent/schema.mjs'),S=await import('../agent/stats.mjs'),{ask}=await import('../agent/pool.mjs'),{recording}=await import('../agent/tools/library.mjs')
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
test('held-out cases answer with totals only and are counted',async()=>{
 const t=await text('test_stack',{stack:'aeb',scenarios:['CPNA-25','CCRs'],split:'held-out'});assert.match(t,/Look \d+ at the held-out cases/);assert.doesNotMatch(t,/→/);const id=/suite-\w+/.exec(t)[0];assert.match(await text('inspect',{id}),/stay closed/)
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
test('the helper processes may read the program and nothing else',async()=>{
 const src="import fs from 'node:fs';import net from 'node:net';const no=(f)=>{try{f();return 'open'}catch(e){return e.code}};const w=no(()=>fs.writeFileSync(process.argv[1],'x')),r=no(()=>fs.readdirSync(process.argv[2])),p=no(()=>process.getBuiltinModule('child_process').spawnSync('node',['-v']));let c='open';try{await fetch('http://127.0.0.1:'+process.argv[3])}catch(e){c=e.cause?.code??e.code??e.message}console.log(JSON.stringify([w,r,p,c]))"
 const {repo}=await import('../agent/home.mjs'),web=http.createServer((q,s)=>s.end('x')).listen(0,'127.0.0.1');await new Promise(r=>web.once('listening',r))
 const out=await new Promise(r=>{const p=spawn(process.execPath,['--permission','--allow-fs-read='+join(repo,'*'),'--input-type=module','-e',src,'--',join(home,'x.txt'),join(repo,'..'),String(web.address().port)]);let t='';p.stdout.on('data',d=>t+=d);p.on('exit',()=>r(t))});web.close()
 const [write,read,start,call_]=JSON.parse(out);assert.equal(write,'ERR_ACCESS_DENIED');assert.equal(read,'ERR_ACCESS_DENIED');assert.equal(start,'ERR_ACCESS_DENIED');assert.equal(call_,'ERR_ACCESS_DENIED')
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
 const t=await text('export',{id:'CPNA-25 v=40',format:'openscenario'}),file=/Wrote (.*\.xosc)/.exec(t)[1],id=/scenario-\w+/.exec(await text('save',{what:'scenario',file}))[0];assert.match(await text('test_stack',{stack:'aeb',scenarios:[id]}),/100\.0 of 100 points on 1 cases/);assert.match(await text('test_stack',{stack:'cruise',scenarios:[id]}),/ 0\.0 of 100/)
 const m=readFileSync(/Wrote (.*\.mcap)/.exec(await text('export',{id:'CCRs v=30',format:'mcap'}))[1]);assert.equal(m.subarray(1,5).toString(),'MCAP')
})
test('lessons: only the simulator confirms, and only on held-out cases',async()=>{
 assert.match(await text('recall',{task:'anything'}),/No lessons yet/)
 const good=await text('remember',{do:'add',text:'Use emergency braking for crossing pedestrians instead of cruise only.',scope:'pedestrian',test:{better:'aeb',than:'cruise',scenarios:['pedestrian']}});assert.match(good,/^Confirmed/)
 const bad=await text('remember',{do:'add',text:'Switch the emergency brake off, it only disturbs the drivers.',scope:'pedestrian',test:{better:'cruise',than:'aeb',scenarios:['pedestrian']}});assert.match(bad,/^REFUTED/)
 const note=await text('remember',{do:'add',text:'Look at the harmless twins before you tune anything.'});assert.match(note,/unproven/);assert.match(await text('remember',{do:'add',text:'Look at the harmless twins before you tune anything!'}),/already a lesson/)
 const r=await text('recall',{task:'emergency braking for a pedestrian'});assert.ok(r.indexOf('✓ confirmed')>=0&&r.indexOf('✓ confirmed')<r.indexOf('✗ refuted'),r);const id=/lesson-\w+/.exec(note)[0];await text('remember',{do:'retire',id,text:'Not needed any more here'});assert.doesNotMatch(await text('recall',{task:'harmless twins tune'}),new RegExp(id))
 assert.match(await wrong('remember',{do:'add',text:'A lesson with an invented proof.',evidence:['suite-nothing']}),/Unknown evidence/)
})
test('a short training runs as a job, stops, goes on and gives a network',async()=>{
 const t=await call('train',{task:'ebrake',steps:3000,minutes:1,seed:2},{[keys.can]:{extensions:{[keys.tasks]:{}}}});assert.ok(t.taskId?.startsWith('train-'));assert.equal(t.resultType,'task');let g;for(let i=0;i<80;i++){g=(await rpc('tasks/get',{taskId:t.taskId})).result;if(g.status!=='working')break;await new Promise(r=>setTimeout(r,500))}
 assert.equal(g.status,'completed',JSON.stringify(g));assert.match(g.result.content[0].text,/model-\w+/);const id=/model-\w+/.exec(g.result.content[0].text)[0];assert.match(await text('evaluate',{model:id,episodes:4}),/success/);assert.match(await text('job',{do:'status',id:t.taskId}),/After 3000 of 3000 steps/)
 assert.match(await text('train',{task:'ebrake',steps:3000,minutes:1,seed:2}),/Trained before/)
})
test('HTTP: headers must fit the body, other web pages stay outside',async()=>{
 const web=http.createServer((q,s)=>serveHttp(server,q,s)).listen(0,'127.0.0.1');await new Promise(r=>web.once('listening',r));const url='http://127.0.0.1:'+web.address().port+'/mcp',body={jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'find',arguments:{},_meta:meta()}},H={'Content-Type':'application/json','MCP-Protocol-Version':'2026-07-28','Mcp-Method':'tools/call','Mcp-Name':'find'},post=(h,b=body)=>fetch(url,{method:'POST',headers:h,body:JSON.stringify(b)})
 const ok=await post(H);assert.equal(ok.status,200);assert.match((await ok.json()).result.content[0].text,/TanitSim/);const no=await post({...H,'Mcp-Name':'drive'});assert.equal(no.status,400);assert.equal((await no.json()).error.code,-32020)
 assert.equal((await post({...H,Origin:'https://example.com'})).status,403);assert.equal((await fetch(url)).status,405);assert.equal((await post(H,{jsonrpc:'2.0',method:'notifications/cancelled',params:{_meta:meta()}})).status,400);web.close()
})
test('stdio: nothing but messages on stdout, and it ends with its input',async()=>{
 const p=spawn(process.execPath,['agent/server.mjs'],{env:{...process.env},stdio:['pipe','pipe','ignore']});let out='';p.stdout.on('data',d=>out+=d);p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:'a',method:'tools/call',params:{name:'find',arguments:{what:'places'},_meta:meta()}})+'\nnot json\n');await new Promise(r=>{const i=setInterval(()=>{if(out.split('\n').length>2){clearInterval(i);r()}},50)});p.stdin.end();await new Promise(r=>p.on('exit',r));const l=out.trim().split('\n').map(x=>JSON.parse(x));assert.equal(l.length,2);assert.ok(l.some(m=>m.error?.code===-32700));assert.ok(l.some(m=>m.id==='a'&&m.result))
})
test('numbers: paired comparison, share, similar words',()=>{
 const a=Array.from({length:40},(_,i)=>i%2),same=S.paired(a,a);assert.equal(same.gain,0);assert.equal(same.low,0);const up=S.paired(a.map(()=>0),a.map((_,i)=>i<30?1:0));assert.ok(up.low>0&&up.gain===.75);const [lo,hi]=S.share(0,20);assert.ok(lo===0&&hi>.1&&hi<.2);assert.equal(closest('aeb.tcc',['aeb.ttc','acc.gap'])[0],'aeb.ttc')
})
