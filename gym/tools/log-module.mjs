// Turns the logs of the trainings and the measured limits into src/gym-log.js, the numbers on the displays of the hall.
//   node gym/tools/log-module.mjs <folder with full.jsonl, full.txt, g1.jsonl .. g4.txt> <limits.json of gym/tools/limits.py>
import {readFileSync,writeFileSync} from 'node:fs'
import path from 'node:path'
const dir=process.argv[2],M=JSON.parse(readFileSync(process.argv[3],'utf8')),goals=[['Full drive','full'],['Steering','g1'],['Pedals','g2','Full drive'],['Smooth driver','g3','Full drive'],['Strong wheel','g4','Full drive']],out={}
for(const [name,file,after] of goals){
 const rows=readFileSync(path.join(dir,file+'.jsonl'),'utf8').trim().split('\n').map(JSON.parse),txt=readFileSync(path.join(dir,file+'.txt'),'utf8'),end=rows.at(-1).s,keep=[]
 const m=txt.match(/done: ([\d.]+) s, .*?, (\d+) control steps\/s.*peak memory (\d+) MB/),robots=+txt.match(/(\d+) robots, \d+ threads/)[1]
 // close together at the start, where the curve falls
 for(const r of rows)if(!keep.length||r===rows.at(-1)||r.s-keep.at(-1)[0]>=Math.max(1,Math.min(end/75,r.s*.05)))keep.push([+r.s.toFixed(1),+r.steer.toFixed(2),+(50*(r.thr+r.brk)).toFixed(1),+r.lost.toFixed(1)])
 out[name]={seconds:+m[1],steps:rows.at(-1).steps,speed:+m[2],robots,memory:+m[3],...(after?{after}:{}),...(file==='full'?{stages:{beginner:rows[0].s/2,half:rows.find(r=>r.it>=160).s}}:{}),curve:keep}
}
const best=(l,f)=>l.reduce((a,b)=>f(b)>f(a)?b:a),own=M.size.find(q=>q.robots===4096),cpu=best(M.mujoco.filter(q=>q.step_ms===5),q=>q.control_steps),gpu=best(M.warp.filter(q=>q.control_steps),q=>q.control_steps),most=M.size.at(-1),t=M.seeds.map(q=>q.solved).sort((a,b)=>a-b)
const engines={bars:[{n:'TanitGym',t:'processor, 8 threads, with learning',v:own.rate,own:1},{n:'MuJoCo Warp',t:'graphics card RTX 4060, physics only',v:Math.round(gpu.control_steps)},{n:'MuJoCo',t:'processor, '+cpu.threads+' threads, physics only',v:Math.round(cpu.control_steps)}],
 facts:[[Math.round(t[0])+' to '+Math.round(t.at(-1))+' s','to learn wheel and pedals'],['472 bytes','state of one robot'],[most.robots.toLocaleString('en-US'),'robots at once in '+(most.memory/1000).toFixed(1)+' GB']],
 note:'All with steps of 5 ms. TanitGym has a simpler contact model. Its policies were checked in MuJoCo with 1 ms.'}
writeFileSync(path.join(import.meta.dirname,'../../src/gym-log.js'),`// Numbers of the trainings behind the policies in public/ and measured limits. Made by gym/tools/log-module.mjs.\n// curve: seconds, steering error in degrees, pedal error in percent, trials that lose the wheel in percent.\nexport const trained={\n${Object.entries(out).map(([k,v])=>` '${k}':${JSON.stringify(v)}`).join(',\n')}\n}\nexport const engines=${JSON.stringify(engines)}\n`)
console.log(Object.entries(out).map(([k,v])=>k+': '+v.curve.length+' points, '+v.seconds+' s, '+v.speed+' steps/s').join(' | '),'\n',JSON.stringify(engines))
