// How the runs of an agent begin. Node and the page use the same lines: a run is a recipe and the commands that were
// given, and the page repeats it from both, step by step, in 3D.
import {createSim,step,zones} from './sim.js'
import {toSkidPad} from './site.js'
import {startStory} from './story.js'
import {buildNcap,ncapScenario} from './ncap.js'
import {storyConfig} from './studio.js'
import {tasks as bays} from './garage.js'
import {seekParking} from './kerb-park.js'
const {max,round,hypot}=Math
/** The scenario of a case {id, params, twin} or {model}. A twin is the same scene with the car some seconds earlier or later (or beside the target), so that nobody has to brake. */
export function scene(c){
 if(c.model)return structuredClone(c.model)
 const d=ncapScenario(c.id);if(!d)throw Error('Unknown scenario '+c.id)
 const m=buildNcap(c.id,{...d.defaults,...(c.params??{}),...(c.twin?.impact!==undefined?{impact:c.twin.impact}:{})})
 if(c.twin?.shift){const s=m.ego.start.lane;if(!s)throw Error(c.id+' has no twin');s.s-=m.ego.speed*c.twin.shift*(s.lane>0?-1:1);m.duration=(m.duration??20)+max(0,c.twin.shift)}
 return m
}
/** The simulation of a scenario, ready for its first step. */
export function openCase(model,seed=1){
 const {zone,cfg}=storyConfig({seed,density:0,walkers:0},model,model.map?.kind==='custom'?model.map:null),sim=createSim(zone,cfg)
 sim.site.quiet=true;sim.cars=sim.cars.filter(c=>c.slot!=null&&hypot(c.x-sim.ego.x,c.z-sim.ego.z)>25);sim.people=[]
 startStory(sim,model);return sim
}
// Filmed streets are private and maps from the editor need a map, so they are not in this list.
export const places=zones.map((z,i)=>({i,name:z.name,tag:z.tag,region:z.region??(i===21?'garage':'town')})).filter(z=>z.region!=='map'&&!/real/i.test(zones[z.i].site??''))
export const parkingTasks=bays.map(t=>t.name)
export const placeOf=name=>{const w=String(name).toLowerCase();return places.find(p=>p.name.toLowerCase()===w)??places.find(p=>p.name.toLowerCase().includes(w))??(/^\d+$/.test(w)?places.find(p=>p.i===+w):null)??null}
// The fleet of the operation center is loaded only when a world wants it.
let live=null
/** Call this before begin(). */
export async function prepare(o){if(o?.fleet)live??=await import('./ops-live.js')}
export const TRAFFIC={none:[0,0],light:[8,4],normal:[20,12],busy:[40,24]}
/** A free drive: {place, seed, traffic, friction, events, car, parking, speed (km/h), pilot}. */
export function begin(o){
 const p=placeOf(o.place);if(!p)throw Error('Unknown place '+o.place)
 const cfg={seed:o.seed??1,physics:'rigid'},t=TRAFFIC[o.traffic??'normal'];cfg.density=t[0];cfg.walkers=t[1]
 if(!t[0])Object.assign(cfg,{sideTraffic:0,circleCars:0,promenade:0,transit:0,overhead:0,shopWalkers:0,bike:0,oncoming:'none'})
 if(o.friction)cfg.friction=o.friction
 if(o.events||zones[p.i].incidents)cfg.incidents=2
 if(o.car)cfg.egoModel=o.car
 if(p.region==='garage'){cfg.parkingTask=max(0,bays.findIndex(b=>b.name===o.parking));delete cfg.physics}
 if(o.speed)cfg.speed=cfg.startSpeed=o.speed/3.6
 const sim=createSim(p.i,cfg)
 if(!t[0]&&sim.site){sim.site.quiet=true;sim.cars=sim.cars.filter(c=>c.slot!=null);sim.people=[]}
 if(o.pilot&&sim.site){if(o.pilot==='park')seekParking(sim);else{sim.site.pilot=o.pilot;if(o.pilot==='drift')toSkidPad(sim)}}
 if(o.fleet){if(!sim.world?.ops)throw Error('The fleet drives in the second world, for example in Little Germany');live.opsLive(sim,{...o.fleet,seed:o.fleet.seed??o.seed??1})}
 return sim
}
/** A command to the operation center travels with the command of the driver, so that a run can be repeated. */
export const tell=(sim,c)=>c.ops&&sim.ops?sim.ops.center.command({...c.ops,by:'agent',sign:'agent'}):null
// A command is rounded before it is used, so that a short text holds it exactly.
const r4=x=>round((x??0)*1e4)/1e4
export const tidy=c=>({...c,steer:r4(c.steer),throttle:r4(c.throttle),brake:r4(c.brake)})
export const pack=c=>[c.steer,c.throttle,c.brake,...(c.reverse===undefined&&c.indicator===undefined&&c.yieldTo==null&&!c.handbrake&&c.drive===undefined&&c.boost===undefined&&c.lock===undefined&&c.esc===undefined&&!c.ops?[]:[Object.fromEntries(Object.entries(c).filter(([k,v])=>!['steer','throttle','brake','reason'].includes(k)&&v!=null))])]
export const unpack=([steer,throttle,brake,rest])=>({steer,throttle,brake,...rest})
/** Repeats a run up to step n. */
export function repeat(sim,commands,n=commands.length){for(let i=sim.tick;i<n&&i<commands.length;i++){const c=unpack(commands[i]);if(c.ops)tell(sim,c);step(sim,c)}return sim}
