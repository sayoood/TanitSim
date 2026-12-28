// Numbers about the agent server for the report: size of the tools, size and time of answers.
//   node tools/agent-measure.mjs <out.json>
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const home=mkdtempSync(join(tmpdir(),'tanitsim-measure-'));process.env.TANITSIM_AGENT_HOME=home
const {connect}=await import('../agent/client.mjs'),{select}=await import('../agent/cases.mjs'),tok=s=>Math.ceil(s.length/4),seen=d=>JSON.stringify({name:d.name,description:d.description,input_schema:d.inputSchema}),out={calls:[]}
const t0=performance.now(),t=await connect({quiet:true}),list=t.tools
out.start=Math.round(performance.now()-t0);out.tools=list.map(d=>({name:d.name,tokens:tok(seen(d))}));out.deftokens=out.tools.reduce((s,d)=>s+d.tokens,0)
const src=new URL('../src/',import.meta.url);out.lines=readdirSync(src,{recursive:true}).filter(f=>/\.js$/.test(f)).reduce((s,f)=>s+readFileSync(new URL(f.replaceAll('\\','/'),src),'utf8').split('\n').length,0);out.kilotokens=Math.round(readdirSync(src,{recursive:true}).filter(f=>/\.js$/.test(f)).reduce((s,f)=>s+readFileSync(new URL(f.replaceAll('\\','/'),src),'utf8').length,0)/4000)
const n=o=>{const x=select({scenarios:['all'],...o});return [x.danger.length,x.calm.length]};[out.nominal]=n({set:'nominal'});[out.dev,out.devcalm]=n({set:'grid',split:'dev',harmless:true});[out.held,out.heldcalm]=n({set:'grid',split:'held-out',harmless:true});out.grid=out.dev+out.held;out.twins=out.devcalm+out.heldcalm
const ask=async(label,name,args)=>{const s=performance.now(),r=await t.call(name,args),x=r.content.filter(c=>c.type==='text').map(c=>c.text).join('\n');out.calls.push({label,name,args,ms:Math.round(performance.now()-s),tokens:tok(x)});console.log(label,out.calls.at(-1).ms+' ms',out.calls.at(-1).tokens+' tokens');return x}
await ask('overview','find',{});await ask('one guide','find',{what:'guides',query:'improve'})
await ask('one case, helpers cold','test_stack',{stack:'aeb',scenarios:['CCRs v=50']});await ask('one case','test_stack',{stack:'aeb',scenarios:['CCRs v=40']})
await ask('all scenarios, one case each','test_stack',{stack:'aeb+elk'});await ask('the same again','test_stack',{stack:'aeb+elk'})
await ask('one run in detail','inspect',{id:'CPNA-25 v=60',stack:'aeb'});await ask('camera prediction','convert',{source:'phone',imager:'ar0341'});await ask('all imagers','convert',{source:'phone',imager:'all'})
await ask('30 seconds in a town','drive',{place:'Little Germany',seconds:30})
await t.close();rmSync(home,{recursive:true,force:true});if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(out,null,1));process.exit()
