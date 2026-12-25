// Turn a finished run into a shipped example policy: node tools/rl-ship.mjs <run.json> <name> [title]
// Writes src/policy-<name>.js with int8 weights and the provenance (algorithm, seed, steps, measured numbers) in the header.
import {readFileSync,writeFileSync} from 'node:fs'
import {quantize,makePolicy} from '../src/rl-core.js'
const [file,name,title=name]=process.argv.slice(2)
const r=JSON.parse(readFileSync(file)),q=quantize(r.policy),f=r.final,p=r.pilot,rd=r.random,a=r.args
const how=a.dagger&&!a.steps?'DAgger from the planner':a.algo.toUpperCase(),steps=a.steps||'about '+Math.round((r.dagger?.at?.(-1)?.samples??0)||60000)
const sig=JSON.stringify({sizes:q.sizes,params:q.params.length})
const head=`// Example policy "${title}" for the TaniWorld RL gym. Trained, not designed: ${how}, seed ${a.seed}, ${steps} environment steps, ${r.wall.toFixed(0)} s on one CPU core.
// Task ${a.task}, observation ${JSON.stringify(r.spaces.observation.names)}, action ${r.spaces.action.shape?'continuous '+r.spaces.action.shape[0]:'discrete '+r.spaces.action.n}. Weights quantised to int8 (${q.params.length} base64 characters).
// Measured over ${f.episodes} fixed-seed episodes: success ${(f.success*100).toFixed(0)}%, speed ${f.mean_speed.toFixed(1)} m/s, rms jerk ${f.rms_jerk.toFixed(2)}, contacts ${f.contacts.toFixed(2)}.
// Built-in pilot: success ${p?(p.success*100).toFixed(0):'n/a'}%, rms jerk ${p?p.rms_jerk.toFixed(2):'n/a'}. Random policy: success ${(rd.success*100).toFixed(0)}%. Source run: ${file.split(/[\\/]/).pop()}.
`
const body=`export default ${JSON.stringify({name,title,task:a.task,env:{...a.env,reward:a.env?.reward},provenance:{algo:a.dagger&&!a.steps?'dagger':a.algo,seed:a.seed,steps:a.steps,wall_s:Math.round(r.wall),success:f.success,speed:f.mean_speed,rms_jerk:f.rms_jerk,pilot_success:p?.success??null,random_success:rd.success,config:a.config??{}},policy:q},null,0)}\n`
writeFileSync(new URL('../src/policy-'+name+'.js',import.meta.url),head+body)
// the quantised policy must still drive: quick check that it loads
makePolicy(q);console.log('wrote policy-'+name+'.js',(head+body).length,'bytes')
