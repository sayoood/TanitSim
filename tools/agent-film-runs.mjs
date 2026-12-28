// The runs of the film: each is computed once more and written as start and commands.
//   node tools/agent-film-runs.mjs <out folder> <list.json>     list: [{name, id, stack}]     store: TANITSIM_AGENT_HOME
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const [out,list]=process.argv.slice(2),{recording}=await import('../agent/tools/library.mjs'),{shut}=await import('../agent/pool.mjs')
for(const {name,id,stack} of JSON.parse(readFileSync(list,'utf8'))){const r=await recording(id,stack,{}),q=r.row,f=q?.frames??[],i=f.findIndex((x,i)=>i>2&&(f[i-2].ego[3]-x.ego[3])/(x.t-f[i-2].t)>3)
 writeFileSync(join(out,name+'.json'),JSON.stringify({model:r.model,o:r.o,seed:r.seed??1,commands:r.commands}));console.log(name,r.title,'seconds',(r.commands.length/60).toFixed(1),'points',q?.points,'contact',q?.hit,'t',q?.t,'gap',q?.gap,'alarm',q?.alarm,'brakes at',i>0?f[i-1].t:null)}
shut();process.exit()
