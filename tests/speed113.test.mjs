// Speed work 0.113: the simulator core was made faster without any change of its results.
// The hashes below were recorded on the untouched code, every 10th tick of the whole state
// (ego, all cars, all people, contacts, interventions). A different hash is a change of results.
// SPEED113_PRINT=1 prints the table instead of checking it.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createSim,step,pilot,overlaps,norm,length} from '../src/sim.js'
import {dimensions,variant,egoSize} from '../src/catalog.js'
import {nearestThreat,pointOn} from '../src/traffic.js'

const K=['x','z','h','v','s','d'],buf=new Float64Array(8192)
function feed(h,list){let n=0;for(const a of list){for(const k of K){const v=a[k];buf[n++]=typeof v==='number'?v:-7}if(n>8000){h.update(Buffer.from(buf.buffer,0,n*8));n=0}}h.update(Buffer.from(buf.buffer,0,n*8))}
function run({zone,seed,cfg={},bump=0,secs=12}){
 const s=createSim(zone,{workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',seed,...cfg})
 const h=createHash('sha256');let r=seed*7919+1;const rnd=()=>(r=(r*1103515245+12345)>>>0)/4294967296
 for(let i=0;i<60*secs;i++){
  let c=pilot(s)
  if(bump&&i%240<(bump===1?20:60)&&i>120)c={...c,steer:bump===1?(rnd()-.5)*2:c.steer+(rnd()-.5),throttle:bump===2?1:c.throttle,brake:bump===2?0:c.brake}
  step(s,c)
  if(i%10===0){feed(h,[s.ego]);feed(h,s.cars);feed(h,s.people);h.update(String([s.contacts,s.emergencyClamps,s.interventions?.length,s.meters,s.event]))}
 }
 h.update(JSON.stringify([s.impacts,s.interventions?.slice(-50)]))
 return h.digest('hex').slice(0,20)
}
const runs=[
 {name:'town, Central Boulevard',zone:0,seed:7},
 {name:'town, Market Crossing, dense, ego pushed around',zone:6,seed:1234,cfg:{density:60},bump:2},
 {name:'roundabout, anticipating oncoming traffic',zone:2,seed:3,cfg:{density:14,smoothTraffic:false,oncoming:'anticipate'},bump:1},
 {name:'Palm Promenade (links)',zone:8,seed:99,cfg:{density:90,walkers:30,shopWalkers:40},bump:2},
 {name:'scenario Street Life',zone:22,seed:7},
 {name:'site Little Germany',zone:25,seed:7,secs:8},
 {name:'site Little America, dense, pushed',zone:26,seed:99,cfg:{density:90,walkers:30,shopWalkers:40},bump:2,secs:8},
 {name:'site Ring Motorway',zone:28,seed:3,cfg:{density:14,smoothTraffic:false,oncoming:'anticipate'},bump:1,secs:8},
 {name:'site NCAP City',zone:30,seed:7,secs:20},
]
const EXPECT={
 'town, Central Boulevard':'22ee9ee635f19e6598e4',
 'town, Market Crossing, dense, ego pushed around':'e7fa10385cb9b2737d1d',
 'roundabout, anticipating oncoming traffic':'2113d85033c3fa00438f',
 'Palm Promenade (links)':'0e9eab8eadbe21791c30',
 'scenario Street Life':'7682bb68a0171f5145ce',
 // 0.119: the pilot also brakes for a person behind a moving car ahead (3 of 480 steps differ here). Before: 0b4dd779e1f3c911edaa
 'site Little Germany':'acf38ecf212f0f0f3aa0',
 'site Little America, dense, pushed':'e946a23e9e7b9b7b5ef9',
 'site Ring Motorway':'8a60c069603e21713787',
 'site NCAP City':'27ebe0d2c6fa7254f4db'
}
for(const r of runs)test('same results as before the speed work: '+r.name,{timeout:240000},()=>{
 const got=run(r)
 if(process.env.SPEED113_PRINT){console.log(JSON.stringify(r.name)+':'+JSON.stringify(got)+',');return}
 assert.equal(got,EXPECT[r.name])
})

// The old overlap test, written out in full, against the split version.
function oldOverlaps(a,b,margin=0){
 const dx=b.x-a.x,dz=b.z-a.z
 const range=a.kind==='bus'||b.kind==='bus'?12+margin:a.kind==='truck'||b.kind==='truck'?7+margin:6+margin
 if(Math.abs(dx)>range||Math.abs(dz)>range)return false
 const [aw,,al]=a.kind&&a.kind!=='ego'?dimensions[variant(a.kind,a.id)]:egoSize(a)
 const [bw,,bl]=b.kind&&b.kind!=='ego'?dimensions[variant(b.kind,b.id)]:egoSize(b)
 const ca=Math.cos(a.h),sa=Math.sin(a.h),cb=Math.cos(b.h),sb=Math.sin(b.h)
 const c=Math.abs(ca*cb+sa*sb),s=Math.abs(ca*sb-sa*cb)
 return Math.abs(dx*ca+dz*sa)<.5*(aw+c*bw+s*bl)+margin&&
   Math.abs(dx*sa-dz*ca)<.5*(al+s*bw+c*bl)+margin&&
   Math.abs(dx*cb+dz*sb)<.5*(bw+c*aw+s*al)+margin&&
   Math.abs(dx*sb-dz*cb)<.5*(bl+s*aw+c*al)+margin
}
test('overlaps gives the same answer as the one-piece version for 200000 random pairs',()=>{
 let r=11;const rnd=()=>(r=(r*1103515245+12345)>>>0)/4294967296
 const kinds=['car','car','car','truck','bus','person','cyclist','ego']
 const make=()=>({kind:kinds[(rnd()*kinds.length)|0],id:(rnd()*400)|0,x:rnd()*30,z:rnd()*30,h:(rnd()-.5)*7,model:rnd()<.5?'q4':undefined})
 let hits=0
 for(let i=0;i<200000;i++){
  const a=make(),b=make(),m=[0,0,.15,.072,.177][i%5]
  const x=overlaps(a,b,m);if(x!==oldOverlaps(a,b,m))assert.fail('differs at pair '+i)
  hits+=x
 }
 assert.ok(hits>1000&&hits<150000,'the sample must contain both answers, hits '+hits)
})
test('nearestThreat with position arrays gives the same answer as without',()=>{
 const s=createSim(25,{seed:5,egoModel:'q4'})
 for(let i=0;i<180;i++)step(s,pilot(s))
 const others=[...s.cars,...s.people],xs=Float64Array.from(others,o=>o.x),zs=Float64Array.from(others,o=>o.z)
 let near=0
 for(const c of s.cars){
  if(c.lane==null)continue
  for(const reach of [20,60,120]){
   const a=nearestThreat(s.world.net,c,others,reach),b=nearestThreat(s.world.net,c,others,reach,.28,xs,zs)
   assert.deepEqual([a.gap,a.speed,a.who?.id],[b.gap,b.speed,b.who?.id]);if(a.who)near++
  }
 }
 assert.ok(near>20,'the sample must contain threats, found '+near)
})
test('norm gives the same number as ((s%length)+length)%length, also for the edge cases',()=>{
 const old=s=>((s%length)+length)%length
 let r=1;const rnd=()=>(r=(r*1103515245+12345)>>>0)/4294967296
 const edge=[0,-0,length,-length,2*length,-2*length,length-1e-13,length+1e-13,-1e-17,1e-17,-length+1e-12,NaN,Infinity,-Infinity,1e300,-1e300,1.5*length,3*length,Number.MIN_VALUE,-Number.MIN_VALUE]
 const same=s=>Object.is(norm(s),old(s))||assert.fail('norm differs at '+s)
 for(const s of edge)same(s)
 for(let i=0;i<500000;i++){const k=rnd();same(k<.4?(rnd()-.5)*2*length:k<.7?(rnd()-.5)*10*length:k<.85?(rnd()-.5)*1e-9:(rnd()<.5?-1:1)*length*(1-rnd()*1e-15)*(rnd()<.5?1:2))}
})
test('pointOn gives x, z and heading of net.along bit for bit',()=>{
 const s=createSim(28,{seed:7,egoModel:'q4'}),net=s.world.net
 let r=3;const rnd=()=>(r=(r*1103515245+12345)>>>0)/4294967296,n0=net.lanes.length
 for(const lane of net.lanes)for(let k=0;k<20;k++){
  const m=(rnd()*1.2-.1)*lane.length,d=(rnd()-.5)*8,p=net.along(lane,m,d),q=pointOn(lane,m,d,7)
  assert.ok(Object.is(p.x,q[0])&&Object.is(p.z,q[1])&&Object.is(p.h,q[2])&&q[3]===7,'lane '+lane.index+' at '+m)
 }
 assert.ok(n0>50)
})
