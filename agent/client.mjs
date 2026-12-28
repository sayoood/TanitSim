// The same tools for programs and for agents that have a shell but no MCP client.
//   node agent/client.mjs                              the list of tools, one line each
//   node agent/client.mjs <tool>                       its arguments
//   node agent/client.mjs <tool> '{"json":"arguments"}'    one call (or - to read the arguments from stdin)
// As a module: import {connect} from './client.mjs'; const t=await connect(); console.log(await t.test_stack({stack:'aeb'})); await t.close()
// With a running server (--http) set TANITSIM_AGENT_URL=http://127.0.0.1:4180/mcp: calls then start at once and jobs go on between them.
import {spawn} from 'node:child_process'
import {realpathSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
const here=fileURLToPath(new URL('.',import.meta.url)),V='2026-07-28',P='io.modelcontextprotocol/',meta=o=>({[P+'protocolVersion']:V,[P+'clientInfo']:{name:o.name??'tanitsim-client',version:'1'},[P+'clientCapabilities']:{},...(o.json?{'com.tanitsim/format':'json'}:{})})
export async function connect(o={}){
 const url=o.url??process.env.TANITSIM_AGENT_URL;let send,stop=async()=>{}
 if(url)send=async m=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':V,'Mcp-Method':m.method,...(m.params.name?{'Mcp-Name':m.params.name}:{})},body:JSON.stringify(m)}),t=await r.text();return JSON.parse(r.headers.get('content-type')?.includes('event-stream')?t.trim().split('\n').filter(l=>l.startsWith('data: ')).at(-1).slice(6):t)}
 else{
  const p=spawn(process.execPath,[join(here,'server.mjs')],{stdio:['pipe','pipe',o.quiet===false?'inherit':'ignore'],env:{...process.env,...(o.env??{})},windowsHide:true}),open=new Map();let rest=''
  p.stdout.setEncoding('utf8');p.stdout.on('data',d=>{rest+=d;const l=rest.split('\n');rest=l.pop();for(const x of l)if(x.trim()){const m=JSON.parse(x);if(m.id!==undefined){open.get(m.id)?.(m);open.delete(m.id)}else o.onMessage?.(m)}})
  let gone=false;p.on('exit',()=>{gone=true;for(const f of open.values())f({error:{message:'The server stopped'}})})
  send=m=>new Promise(r=>{if(gone)return r({error:{message:'The server stopped'}});open.set(m.id,r);p.stdin.write(JSON.stringify(m)+'\n')});stop=()=>new Promise(r=>{p.on('exit',r);p.stdin.end();setTimeout(()=>p.kill(),4000).unref()})
 }
 let n=0;const ask=async(method,params={})=>{const a=await send({jsonrpc:'2.0',id:++n,method,params:{...params,_meta:{...meta(o),...params._meta}}});if(a.error)throw Object.assign(Error(a.error.message),{code:a.error.code,data:a.error.data});return a.result}
 const call=(name,args={})=>ask('tools/call',{name,arguments:args}),{tools}=await ask('tools/list')
 // Errors of a tool are thrown; the text is the answer; pictures lie in the property `pictures`.
 const easy=Object.fromEntries(tools.map(t=>[t.name,async args=>{const r=await call(t.name,args),text=r.content.filter(c=>c.type==='text').map(c=>c.text).join('\n');if(r.isError)throw Error(text);return o.json?r.structuredContent??text:text}]))
 return {...easy,ask,call,tools,close:stop}
}
if(process.argv[1]&&realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))){
 const [name,text]=process.argv.slice(2),me='node '+(relative(process.cwd(),process.argv[1])||process.argv[1]).replace(/\\/g,'/'),t=await connect({name:'shell'});let code=0
 try{
  if(!name)console.log(t.tools.map(x=>x.name+' · '+x.description.split('. ')[0]).join('\n')+'\nArguments of a tool: '+me+' <tool> --help')
  else{
   const it=t.tools.find(x=>x.name===name);if(!it)throw Error('Unknown tool '+name+'. Tools: '+t.tools.map(x=>x.name).join(', '))
   if(text===undefined&&it.inputSchema.required?.length||text==='--help')console.log(it.description+'\n'+Object.entries(it.inputSchema.properties).map(([k,p])=>'  '+k+(it.inputSchema.required?.includes(k)?' (needed)':'')+': '+[].concat(p.type??'').join('|')+(p.enum?' '+p.enum.join('|'):'')+(p.default!==undefined?' = '+JSON.stringify(p.default):'')+(p.description?' · '+p.description:'')).join('\n'))
   else{
    let args=text??'{}';if(args==='-'){args='';for await(const d of process.stdin)args+=d}
    try{args=JSON.parse(args)}catch(e){throw Error('The arguments are not JSON: '+e.message+'. On Windows PowerShell pass them through stdin: \'{"a":1}\' | '+me+' '+name+' -')}
    const r=await t.call(name,args);let i=0;for(const c of r.content)if(c.type==='text')console.log(c.text);else if(c.type==='image'){const f=join(process.env.TEMP??'.','tanitsim-'+process.pid+'-'+(++i)+'.jpg');writeFileSync(f,Buffer.from(c.data,'base64'));console.log('Picture: '+f)}
    if(r.isError)code=1
    // A job lives as long as its server: wait for it here when no server is running.
    const job=!process.env.TANITSIM_AGENT_URL&&/(?:Still running \[|background\.\n)(\S+?)[\] ]/.exec(r.content[0]?.text??'')?.[1]
    if(job)for(;;){const w=await t.job({do:'wait',id:job,seconds:100});if(!/ · working/.test(w)){console.log(w);break}console.error(w.split('\n')[0])}
   }
  }
 }catch(e){console.error(e.message);code=1}
 await t.close();process.exit(code)
}
