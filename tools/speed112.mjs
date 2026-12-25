// Speed of the simulation core without a picture: wall time per simulated second, one core and many cores.
import {pathToFileURL} from 'url'
import {fork} from 'child_process'
import os from 'os'
import {createHash} from 'crypto'
const [,self,tree,job]=process.argv,root=pathToFileURL(tree+'/').href
if(job){
 const {createSim,step,pilot,zones}=await import(root+'src/sim.js')
 const {zone,seed,secs,density}=JSON.parse(job)
 const s=createSim(zone,{workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',seed,density})
 for(let i=0;i<60*5;i++)step(s,pilot(s)) // warm up
 const h=createHash('sha256'),t=performance.now(),m0=s.meters
 for(let i=0;i<60*secs;i++){step(s,pilot(s));if(i%60===0)h.update([s.ego.x,s.ego.z,s.ego.h,s.ego.v,...s.cars.flatMap(c=>[c.x,c.z,c.v])].join())}
 const wall=(performance.now()-t)/1000
 process.send({zone:zones[zone].name,seed,cars:s.cars.length,people:s.people.length,x:secs/wall,m:s.meters-m0,wall,hash:h.digest('hex').slice(0,16),contacts:s.contacts,mem:Math.round(process.memoryUsage().rss/1e6)})
 process.exit(0)
}
const run=j=>new Promise((ok,no)=>{const p=fork(self,[tree,JSON.stringify(j)]);let r;p.on('message',m=>r=m);p.on('exit',c=>r?ok(r):no(Error('exit '+c+' '+JSON.stringify(j))))})
console.log(os.cpus()[0].model,os.cpus().length,'threads, node',process.version)
const zs=(process.env.ZONES??'0,14,22,23,24,25').split(',').map(Number)
for(const zone of zs){try{const a=await run({zone,seed:7,secs:60}),b=await run({zone,seed:7,secs:60});console.log('single',a.zone.padEnd(18),'cars',a.cars,'people',a.people,'x real time',a.x.toFixed(1),b.x.toFixed(1),'same result',a.hash===b.hash,'mem MB',a.mem)}catch(e){console.log(zone,e.message)}}
for(const n of [4,8,12,16,20]){if(n>os.cpus().length)break
 const t=performance.now(),r=await Promise.all(Array.from({length:n},(_,i)=>run({zone:zs[i%zs.length],seed:100+i,secs:60}))),w=(performance.now()-t)/1000
 console.log('parallel',n,'sum x real time',r.reduce((a,b)=>a+b.x,0).toFixed(0),'wall with start',w.toFixed(1),'s, km',(r.reduce((a,b)=>a+b.m,0)/1000).toFixed(2),'mean speed km/h',(r.reduce((a,b)=>a+b.m,0)/n/60*3.6).toFixed(0))}
