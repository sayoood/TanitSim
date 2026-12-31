// A helper process. It only computes: started with Node's permission model it can read the program, but it cannot
// write files, start programs or (without the extra right for driving programs) use the network.
import {ahead} from './ahead.mjs'
await ahead(['agent/engine.mjs'])
const engine=await import('./engine.mjs')
let lab=null,files=null,fleet=null
const center=async()=>{if(!fleet){await ahead(['agent/fleet.mjs','src/ops-center.js','src/ops-incident.js','src/ops-proof.js','src/ops-study.js']);fleet=await import('./fleet.mjs')}return fleet}
const ops={
 async cases({cases,stack,options},say){const out=[];for(const c of cases){let row;try{row=await engine.runCase(c,stack,options)}catch(e){row={error:e.message,points:0,colour:'red',hit:null}}out.push(row);say(out.length)}return out},
 drive:a=>engine.drive(a),
 world:a=>engine.world(a),
 fleet:async a=>(await center()).run(a),
 fleetReport:async a=>(await center()).report(a),
 fleetLevel:async(a,say)=>(await center()).level({...a,step:say}),
 async file({what,...a}){files??=await import('./files.mjs');return files[what](a)},
 async policy({task,env,policy,episodes,seed}){if(!lab){await ahead(['agent/lab.mjs']);lab=await import('./lab.mjs')};return lab.score({task,env,policy,episodes,seed})}
}
process.on('message',async({n,op,args})=>{
 try{process.send({n,out:await ops[op](args,k=>process.send({n,step:k}))})}
 catch(e){process.send({n,error:e.message,stack:e.stack?.split('\n').slice(0,3).join(' | ')})}
})
process.on('disconnect',()=>process.exit())
process.send({ready:true})
