// Real vehicle scans for the traffic of both worlds. The boxes stay those of
// the simulation; the picture comes from cars.js. Old cars remain the
// fallback for the "Eco" image and for models that fail to load.
import {garage} from './cars.js'
import {byKey,fits,modelFor} from './cars-catalog.js'
import {kindIndex,vehicles} from './catalog.js'
import {crumple} from './crumple.js'
import {rigKit} from './rigs-view.js'
const hash=n=>{let x=(n|0)^0x51ab37e9;x=Math.imul(x^x>>>16,0x45d9f3b);x=Math.imul(x^x>>>16,0x45d9f3b);return ((x^x>>>16)>>>0)/4294967296}
// Services on duty: [share, livery] per region. The same id always gets the same job.
const duty={eu:[[.05,'taxi-eu'],[.065,'police-de']],us:[[.09,'taxi-us'],[.12,'police-us']],cn:[],fr:[[.05,'taxi-eu']]}
export function trafficKit({maps,lightField}){
 const g=garage(),rigs=rigKit(g),seen=new WeakSet(),stats=g.stats,waiting=new Set()
 // Materials arrive with the file and change with the distance level.
 const join=(o,id)=>o.traverse(m=>{
  if(!m.isMesh)return
  m.userData.rasterId=id+1
  if(m.material&&!seen.has(m.material)){seen.add(m.material);if(m.material.isMeshStandardMaterial)lightField.attach({traverse:f=>f(m)})}
 })
 function choose(a,region){
  if(a.kind==='bus')return byKey.coach?{key:'coach'}:null
  if(a.kind==='truck')return null
  if(byKey[a.look?.scan])return {key:a.look.scan} // the closest scan to a filmed car (real/common.py)
  const swap=a.look?.model?vehicles.findIndex(v=>v[0]===a.look.model):-1,index=swap>=0&&swap<6?swap:kindIndex(a.id),q=hash(a.id),job=a.realId!=null?null:a.blue?[1,region==='us'?'police-us':'police-de']:(duty[region]??[]).find(([share])=>q<share)
  if(!fits(modelFor(a.id,index,region),index))return null
  return {classIndex:index,livery:index===5?undefined:a.model==='gvt'?undefined:job?.[1]}
 }
 function make(a,region,parked=false){
  if(a.rig){const o=rigs.make(a,region);maps.mark(o,a.id);join(o,a.id);const p=o.userData.ready().then(()=>{maps.mark(o,a.id);join(o,a.id)},()=>{}).finally(()=>waiting.delete(p));waiting.add(p);return o}
  const pick=choose(a,region);if(!pick)return null
  const o=g.vehicle(a.id,{...pick,region,parked:parked||!!a.parked});o.userData.garage=true
  if(a.model==='gvt')o.userData.paint(0xd9d9d6)
  maps.mark(o,a.id);join(o,a.id);const p=o.userData.ready().then(()=>join(o,a.id),()=>{}).finally(()=>waiting.delete(p));waiting.add(p)
  return o
 }
 function pose(o,a,distance,time=0){
  if(o.userData.rig){const u=o.userData;if(!a)return;const l=u.pose(a,distance);if(l!==u.joined||u.fresh!==u.stats().loaded){u.joined=l;u.fresh=u.stats().loaded;join(o,a.id)}return}
  const u=o.userData,level=u.lod(distance)
  if(level!==u.joined||u.fresh!==u.stats().loaded){u.joined=level;u.fresh=u.stats().loaded;join(o,a?.id??0)}
  if(!a)return
  const r=a.roll,radius=u.entry?.wheelRadius??.33
  if(distance<90)u.wheels((r?.[0]??(a.elevated?a.v*time:a.dist??0))/radius,r?.[4]??0)
  if(a.blue!=null||u.livery?.startsWith('police'))u.siren(a.blue===true,time)
  damage(o,a)
 }
 function damage(o,a){
  const d=a.damage
  if(!d&&!o.userData.dentKey)return
  if(o.userData.garage&&!o.userData.stats().loaded)return
  if(crumple(o,d?.dents)&&d&&o.userData.crack&&d.level>.35)o.userData.crack(d.level)
 }
 return {make,pose,damage,stats,async ready(){while(waiting.size)await Promise.all([...waiting])},preload:g.preload,
  /** Loads the models of these cars in advance. */
  prepare:(list,region)=>g.preload([...new Set(list.map(a=>{const c=choose(a,region);return c&&(c.key??modelFor(a.id,c.classIndex,region).key)}).filter(Boolean))])}
}
