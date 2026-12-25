import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {zones,createSim,step,pilot} from '../src/sim.js'
import {planRoute,beginTrip,gymZone,gymOrigins} from '../src/navigator.js'
import {siteWorld,groundAt} from '../src/site.js'
import {CX,CY,FLOOR,W,D,Z0,Z1,boxes,L,PLACES} from '../src/hall-plan.js'
import {layout} from '../src/gym-layout.js'
const id=name=>zones.findIndex(z=>z.name===name),w=siteWorld('ring'),o=w.net.origin
const hall=(x,z)=>({x:o.x+CX+x,z:o.z-CY+z})
const inside=e=>{const a=hall(-W/2,Z0),b=hall(W/2,Z1);return e.x>a.x&&e.x<b.x&&e.z>a.z&&e.z<b.z}

test('the hall is a zone and a destination of the Navigator, reachable from Little Germany and the service area', () => {
 assert.ok(gymZone>0&&zones[gymZone].name==='TanitRLGym'&&zones[gymZone].site==='ring')
 assert.ok(gymOrigins.includes(id('Little Germany'))&&gymOrigins.includes(id('Service Area')))
 for(const from of gymOrigins){
  const plan=planRoute(from,gymZone)
  assert.equal(plan.spec.destination,'TanitRLGym')
  assert.ok(plan.distance>100&&plan.distance<4000,plan.distance+' m')
  assert.ok(plan.path.every((p,i)=>!i||Math.hypot(p.x-plan.path[i-1].x,p.z-plan.path[i-1].z)<6),'no jump in the way')
 }
})
test('the place of the robots in the hall is the one of the gym page', () => {
 const a=layout(PLACES)
 assert.equal(a.cols*a.rows,PLACES)
 assert.equal(L.W+6,W)
 assert.equal(L.D,D)
})
test('the pilot drives from Little Germany into the hall, slowly past the robots, stops under the big wall and leaves again', {timeout:300000}, () => {
 const from=id('Little Germany'),s=beginTrip(from,gymZone,'pilot',{seed:5,density:24,walkers:20,smoothTraffic:true})
 let slow=0,maxIn=0,seenIn=0,left=0
 const roads=new Set()
 for(let i=0;i<60*400&&s.trip.status==='driving';i++){
  step(s,pilot(s));roads.add(s.ego.site.road);left=Math.max(left,s.site.left)
  if(inside(s.ego)){seenIn++;maxIn=Math.max(maxIn,s.ego.v)}
 }
 assert.equal(s.trip.status,'arrived')
 assert.equal(s.contacts,0)
 assert.equal(left,0,'the car stayed on the road')
 for(const r of ['Feldstraße','Gym access','Gym in'])assert.ok(roads.has(r),r)
 assert.ok(seenIn>60*20,'long drive inside: '+seenIn/60+' s')
 assert.ok(maxIn*3.6<10.5,'9 to 10 km/h inside: '+(maxIn*3.6).toFixed(1))
 // stop place: in the aisle under the big wall, facing it
 const e=s.ego,p=hall(0,-33)
 assert.ok(Math.hypot(e.x-p.x,e.z-p.z)<1.2,'at the stop place')
 assert.ok(Math.abs(Math.sin(e.h))<.1&&Math.cos(e.h)>.9,'facing the big wall')
 assert.ok(Math.abs(e.v)<.05)
 // leave the trip: the loop goes on to the second gate and back to the road
 delete s.trip;delete s.ego.route;s.site.goal=null
 for(let i=0;i<60*120;i++){step(s,pilot(s));roads.add(s.ego.site.road)}
 for(const r of ['Gym loop','Gym out'])assert.ok(roads.has(r),r)
 assert.equal(s.contacts,0)
 assert.ok(!inside(s.ego),'outside again')
})
test('the loop of the hall is clear of walls and rows by at least a hand on both sides of the car', () => {
 const lanes=w.net.lanes.filter(l=>l.road.district==='gym'&&!l.junction)
 assert.ok(lanes.length>=3)
 const list=boxes().map(([x,z,bw,bl])=>({...hall(x,z),w:bw,l:bl}))
 let least=1e9
 for(const lane of lanes)for(let m=0;m<=lane.length;m+=1.5){
  const p=w.net.along(lane,m)
  for(const b of list){const dx=Math.max(0,Math.abs(p.x-b.x)-b.w/2),dz=Math.max(0,Math.abs(p.z-b.z)-b.l/2);least=Math.min(least,Math.hypot(dx,dz))}
 }
 assert.ok(least>1.1,'least distance of a lane centre to a box: '+least.toFixed(2))
})
test('a manual driver hits the big wall', () => {
 const t=createSim(gymZone,{seed:1,density:0,walkers:0}),q=hall(0,-36)
 Object.assign(t.ego,{x:q.x,z:q.z,h:0,v:4})
 for(let i=0;i<60*6&&!t.contacts;i++)step(t,{steer:0,throttle:.3,brake:0})
 assert.match(String(t.impacts.at(-1)?.event),/Building contact/)
})
test('the old places drive as before: same seeds, same state at a millimetre after 900 steps', {timeout:600000}, () => {
 // made before the hall was added (positions of the ego, cars and walkers every half second)
 const before={'Little Germany':'47195eb5610349de','Little America':'7b99f5e887d39eaa','Little China':'c611121f1e041245','Service Area':'8768b2b9bbcf621a','Central Boulevard':'41b3556b95f9da34','A6 Expressway':'0e7155d2230584e2','Orchard Circle':'f35fabc56ebdcaca'}
 for(const [name,hash] of Object.entries(before)){
  const z=id(name),s=createSim(z,{seed:5,density:24,walkers:20,smoothTraffic:true}),h=createHash('sha1'),f=v=>(v??0).toFixed(3)
  for(let i=0;i<900;i++){step(s,pilot(s));if(i%30===0)h.update([s.ego.x,s.ego.z,s.ego.h,s.ego.v].map(f).join()+s.cars.map(c=>f(c.x)+f(c.z)).join()+s.people.map(c=>f(c.x)+f(c.z)).join()+s.contacts)}
  assert.equal(h.digest('hex').slice(0,16),hash,name)
 }
})
test('the old roads keep their numbers and the new ones come after them', () => {
 const ids=w.net.roads.map(r=>r.id)
 assert.equal(w.net.byId.get('394').name,'Pit lane')
 assert.equal(w.net.byId.get('92').name,'Feldstraße')
 assert.equal(w.net.byId.get('g1').name,'Feldstraße')
 for(const g of ['g2','g3','g4','g5'])assert.ok(ids.includes(g),g)
 // the ground in the hall is the floor, the forecourt is level with it
 const a=groundAt(w,o.x+CX,o.z-CY+10),b=groundAt(w,o.x+CX+10,o.z-CY+60)
 assert.ok(Math.abs(a.y-FLOOR)<.1&&Math.abs(b.y-FLOOR)<.1,a.y+' '+b.y)
})
