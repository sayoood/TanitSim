// Lists what every system of a film run does and when, to choose the moments of the film. The page repeats the same run exactly (same seed, same steps).
//   node --import ./tools/test-scene.mjs tools/ops-film-scout.mjs <run> <minutes> <file.json>
import {writeFileSync} from 'node:fs'
import {createSite,stepSite,siteZones} from '../src/site.js'
import {opsLive,adopt} from '../src/ops-live.js'
import {Center,DAY} from '../src/ops-center.js'
import {RUNS} from './ops-film-shots.js'
const [key='town',mins=15,file]=process.argv.slice(2),R=RUNS[key],zone=siteZones.findIndex(z=>z.name==='Little Germany')
const sim=createSite(zone,{...siteZones[zone],from:undefined,quiet:true},{seed:R.config.seed??1,density:0,walkers:0,shopWalkers:0,start:{x:-1262,z:-10072,h:Math.PI/2}},{x:0,z:0,h:0,v:0,steer:0,throttle:0,braking:0,yaw:0,acc:0,gear:1});sim.ego.ghost=true
const live=opsLive(sim,R.config,{parked:true,start:(R.hour??10)*3600}),out=[],last=new Map(),scene={sim,live,center:live.center,unit:id=>live.mover.units.get(id)}
if(R.weeks){const old=new Center({...R.config,...R.old},{start:0});old.advance(R.weeks*7*DAY);adopt(live.center,old)}
for(let i=0;i<mins*3600;i++){const e=R.at?.find(([s])=>Math.round(s*60)===i);if(e)e[1](scene);if(R.tick&&i%60===0)R.tick(scene,i/60);sim.tick++;sim.time=sim.tick/60;stepSite(sim,{throttle:0,brake:1,steer:0},1/60)
 if(i%6===0)for(const u of live.mover.units.values()){const b=u.body;if(u.kind==='taxi'||u.at!=='road')continue;const row=what=>out.push([+(i/60).toFixed(1),u.s.id,what,'','',u.at,+b.x.toFixed(1),+(-9000-b.z).toFixed(1),+b.h.toFixed(2),'','']);if(!!b.crossing!==!!u.wasOn){u.wasOn=!!b.crossing;if(b.crossing)row('crosses')}
  // a person comes towards the robot and passes it
  const n=b.v>.5&&!b.crossing?sim.people.filter(p=>p.opsTown&&p.v>.5&&Math.hypot(p.x-b.x,p.z-b.z)<1.5&&Math.cos((p.h??0)-b.h)<-.7).length:0;if(n&&!(i/60-(u.metAt??-99)<8)){u.metAt=i/60;row('meets')}}
 for(const u of live.mover.units.values()){const k=u.s.state+(u.s.event?':'+u.s.event.k:'')+(u.moment?'*'+u.moment.id+u.moment.phase:'')+'|'+u.at;if(last.get(u)!==k){last.set(u,k);const b=u.body;out.push([+(i/60).toFixed(1),u.s.id,u.s.state,u.s.event?.k??'',u.moment?u.moment.id+({run:' run',end:' end'}[u.moment.phase]??''):'',u.at,+b.x.toFixed(1),+(-9000-b.z).toFixed(1),+b.h.toFixed(2),u.at==='stop'&&u.kind==='taxi'?live.town.taxi.stops[u.spot]?.kind+' '+live.town.taxi.stops[u.spot]?.name:'',u.s.mission?.party??''])}}}
// ways of a robot among people and over the road
out.sort((a,b)=>a[0]-b[0])
if(file)writeFileSync(file,JSON.stringify(out));for(const id of process.argv[5]?.split(',')??[])for(const r of out.filter(r=>r[1]===id))console.log(r.join(' '))
