// Filmed streets: the replay keeps the recorded way, the wheel can be taken at any moment, changes of the user work, sensors get a solid street.
import {pathToFileURL} from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {covered,glowAt,loadReal,place,vary,room,overlap,recorded,atTime,realZones,isReal,realTraffic,blocked,bring} from '../src/real-world.js'
import {createSim,step,pilot,zones} from '../src/sim.js'
import {takeWheel} from '../src/site.js'
import {readShell,bodyShape} from '../src/real-solid.js'
const root=(process.env.TANI_REAL?pathToFileURL(process.env.TANI_REAL.replace(/[\\/]*$/,'/')):new URL('../public/real/',import.meta.url)),none={steer:0,throttle:0,brake:0},{hypot,abs,cos,sin,PI}=Math
const get=async(p,kind)=>{const b=fs.readFileSync(new URL(p,root));return kind==='json'?JSON.parse(b):b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const clips=['village','city'].filter(id=>fs.existsSync(new URL(id+'/scene.json',root))&&JSON.parse(fs.readFileSync(new URL(id+'/scene.json',root))).net)
const start=(id,real={})=>createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:true,...real}})
for(const id of clips)test(id+': the drawn road lies on the height map in every lane, also in the new streets',async()=>{
 // the map carries the cars and the drawn road is what one sees; where they differ, cars sink into the tar or float
 if(!fs.existsSync(new URL(id+'/houses.bin',root)))return
 await loadReal(id,get);const {parseHouses}=await import('../src/real-houses.js'),H=parseHouses(await get(id+'/houses.bin','bin')),s=start(id),net=s.world.net,O=net.origin,want=new Map(),size=2,places=[]
 for(const l of net.lanes)for(let q=1;q<l.length;q+=7){const p=net.along(l,q,0),o={x:p.x-O.x,z:p.z-O.z,map:s.world.land.height(p.x,p.z),top:-1e9},k=Math.floor(o.x/size)+','+Math.floor(o.z/size);places.push(o);want.has(k)?want.get(k).push(o):want.set(k,[o])}
 const P=H.pos,I=H.index;for(let i=0;i<I.length;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3,ax=P[a],az=P[a+2],bx=P[b]-ax,bz=P[b+2]-az,cx=P[c]-ax,cz=P[c+2]-az,D=bx*cz-cx*bz;if(abs(D)<1e-6)continue
  const x0=Math.min(0,bx,cx)+ax,x1=Math.max(0,bx,cx)+ax,z0=Math.min(0,bz,cz)+az,z1=Math.max(0,bz,cz)+az
  for(let u=Math.floor(x0/size);u<=Math.floor(x1/size);u++)for(let v=Math.floor(z0/size);v<=Math.floor(z1/size);v++)for(const o of want.get(u+','+v)??[]){const x=o.x-ax,z=o.z-az,m=(x*cz-cx*z)/D,n=(bx*z-x*bz)/D;if(m<-1e-6||n<-1e-6||m+n>1+1e-6)continue;const y=P[a+1]+m*(P[b+1]-P[a+1])+n*(P[c+1]-P[a+1]);if(y<o.map+1.5&&y>o.top)o.top=y}}
 assert.ok(places.length>200);const off=places.filter(o=>o.top-o.map>.08||o.top-o.map<-.16);assert.ok(off.length<=places.length*.004,off.length+' of '+places.length+' places, first at '+JSON.stringify(off[0]))
})
test('both filmed streets are listed as places',()=>{assert.equal(realZones.length,2);for(const z of realZones){assert.ok(isReal(z.site));assert.ok(zones.some(q=>q.site===z.site))}})
test('a slow disk is asked again, a missing file is not, and a failure is never silent',async()=>{
 const answers=(...codes)=>{let n=0;const f=async()=>{const c=codes[Math.min(n++,codes.length-1)];if(c==='cut')throw Error('cut');return {status:c,ok:c===200}};f.count=()=>n;return f}
 const slow=answers(503,'cut',200);assert.equal((await bring('a',5,1,slow)).status,200);assert.equal(slow.count(),3)
 const gone=answers(404);assert.equal(await bring('a',5,1,gone),null);assert.equal(gone.count(),1)
 const dead=answers(503);await assert.rejects(bring('a',3,1,dead),/503/);assert.equal(dead.count(),3)
})
for(const id of clips){
 const D=await loadReal(id,get),S=D.scene
 test(id+': the replay is the recorded drive',()=>{
  const s=start(id);let far=0,high=0,speed=0
  for(let i=0;i<60*Math.min(20,S.duration-3);i++){step(s,none);const q=atTime(S.ego,s.site.real.t);far=Math.max(far,hypot(q.x-s.ego.x,q.z-s.ego.z));high=Math.max(high,abs(q.y-s.ego.body.y));speed=Math.max(speed,abs(q.v-s.ego.v))}
  assert.ok(far<.02,'way '+far);assert.ok(high<.02,'height '+high);assert.ok(speed<.05,'speed '+speed);assert.equal(s.contacts,0)
 })
 test(id+': a jump in time stays a replay; only a car that really left the way counts as apart',()=>{
  const s=start(id),R=s.site.real;for(let i=0;i<30;i++)step(s,none)
  for(const at of [15,4,22]){R.t=at;for(let i=0;i<3;i++)step(s,none);assert.ok(!R.apart,'jump to '+at)}
  assert.ok(takeWheel(s));for(let i=0;i<240;i++)step(s,{steer:0,throttle:0,brake:1});assert.ok(R.away>1.2&&R.apart)
 })
 test(id+': a change in the way gives the wheel to the pilot, and nobody is hit',()=>{
  const s0=start(id);while(s0.site.real.t<S.duration-.1){assert.equal(blocked(s0),false,'the film alone never blocks, second '+s0.site.real.t);step(s0,none)}
  // two boxes overlap? points of each on the other, 10 cm smaller
  const on=(a,b)=>[-1,0,1].some(i=>[-1,0,1].some(j=>{const L=(a.l??.5)/2-.1,W=(a.w??.5)/2-.1,x=a.x+sin(a.h??0)*L*i+cos(a.h??0)*W*j-b.x,z=a.z-cos(a.h??0)*L*i+sin(a.h??0)*W*j-b.z;return abs(x*sin(b.h??0)-z*cos(b.h??0))<(b.l??.5)/2-.1&&abs(x*cos(b.h??0)+z*sin(b.h??0))<(b.w??.5)/2-.1}))
  let taken=0
  for(const [seed,from] of id==='city'?[[2,0],[21,27],[22,27],[29,27]]:[[3,0],[22,11],[27,11]]){
   const s=start(id,{start:from}),R=s.site.real;Object.assign(R.edits,vary(s,seed,['filmed','sun','evening','night','rain','snow','autumn']).edits)
   for(let i=0;i<720&&R.t<S.duration-.1;i++){
    if(blocked(s)){assert.ok(takeWheel(s));taken++}
    step(s,R.replay?none:pilot(s));const e={...s.ego,l:4.93,w:1.96}
    for(const c of [...s.cars,...s.people,...(s.objects??[])])if(!c.hidden&&hypot(c.x-e.x,c.z-e.z)<9)assert.ok(!on(c,e)&&!on(e,c),`change ${seed}, second ${R.t.toFixed(1)}: ${c.kind}`)
   }
  }
  assert.ok(taken>=2,'pilot asked '+taken)
 })
 test(id+': in changed drives nobody vanishes in view and nobody gets stuck in another car',()=>{
  for(const seed of id==='city'?[4,14,40]:[16]){
   const s=start(id),R=s.site.real;Object.assign(R.edits,vary(s,seed,['filmed']).edits);let was=new Map();const stuck=new Map()
   for(let i=0;R.t<S.duration-1;i++){
    if(blocked(s))takeWheel(s);step(s,R.replay?none:pilot(s));if(i%6)continue
    const cars=s.cars.filter(c=>!c.hidden&&!c.still),e=s.ego
    // the recording itself has cars that graze for a moment; more than a second and a half is a fault of ours
    for(const a of cars)for(const b of cars)if(a!==b&&(a.late||a.added)&&overlap({...a,l:a.l-.3,w:a.w-.3},{...b,l:b.l-.3,w:b.w-.3})){const k=a.id+' '+b.id,n=(stuck.get(k)??0)+1;stuck.set(k,n);assert.ok(n<16,`change ${seed}, second ${R.t.toFixed(1)}: ${a.realId??'new'} in ${b.realId??'new'}`)}
    if(!R.replay){const now=new Map(cars.filter(c=>c.realId!=null).map(c=>[c.realId,[hypot(c.x-e.x,c.z-e.z),(c.x-e.x)*sin(e.h)-(c.z-e.z)*cos(e.h)]]));for(const [n,[d,f]] of was)assert.ok(now.has(n)||d>80||f<4,`change ${seed}, second ${R.t.toFixed(1)}: ${n} vanished ${d.toFixed(0)} m away`);was=now}
   }
  }
 })
 test(id+': something stands in the lane: everybody waits for the gap, drives around it and goes on along the filmed way',()=>{
  // city 2: a broken-down car and cones right behind it, 21: oncoming cars first, 7: only the way of the film; village 3: two filmed cars wait before us
  for(const seed of id==='city'?[2,7,21]:[3,31]){
   const s=start(id),R=s.site.real,E=S.ego,k=E.t.length-1;Object.assign(R.edits,vary(s,seed,['filmed']).edits);const block=(R.edits.add??[]).filter(o=>o.still||o.kind==='cone');let passed=0
   for(let i=0;R.t<S.duration-.5;i++){if(blocked(s))takeWheel(s);step(s,R.replay?none:pilot(s));const e=s.ego
    if(i%6===0)for(const c of [...s.cars,...s.objects])if(c.added&&hypot(c.x-e.x,c.z-e.z)<9)assert.ok(!overlap({...e,l:4.93,w:1.96},c),`change ${seed}, second ${R.t.toFixed(1)}: touched ${c.kind}`)}
   for(const o of block){const q=s.ego;passed+=(o.x-q.x)*sin(o.h)-(o.z-q.z)*cos(o.h)<0||hypot(o.x-q.x,o.z-q.z)>60?1:0}
   assert.ok(!R.replay&&passed===block.length,`change ${seed}: ${passed} of ${block.length} passed`)
   let off=1e9;for(let i=0;i<=k;i+=2)off=Math.min(off,hypot(E.x[i]-s.ego.x,E.z[i]-s.ego.z));assert.ok(off<3,`change ${seed}: ${off.toFixed(1)} m beside the filmed way at the end`)
   for(const o of s.cars.filter(c=>c.added&&c.still)){const w=R.edits.add.find(a=>hypot(a.x-o.x,a.z-o.z)<.05);assert.ok(w,'the standing car was pushed')}
  }
 })
 test(id+': the pilot keeps to the filmed way, and leaves it when the visitor chooses another turn',()=>{
  const E=S.ego,far=s=>{let b=1e9;for(let i=0;i<E.x.length;i+=2)b=Math.min(b,hypot(E.x[i]-s.ego.x,E.z[i]-s.ego.z));return b},[at,turn,sec]=id==='city'?[15,'straight',17]:[14,'right',18]
  for(const wish of [null,turn]){const s=start(id,{start:at});step(s,none);if(wish)s.site.turn=wish;takeWheel(s);for(let i=0;i<60*sec;i++)step(s,pilot(s));assert.equal(s.contacts,0);assert.ok(wish?far(s)>25:far(s)<2,`${wish??'as filmed'}: ${far(s).toFixed(1)} m from the filmed way`)}
 })
 test(id+': every recorded road user stands where it was filmed',()=>{
  const s=start(id);for(let i=0;i<600;i++)step(s,none)
  let n=0;for(const a of S.actors){const q=recorded(a,s.site.real.t),c=[...s.cars,...s.people].find(c=>c.realId===a.id);if(!q){if(c)assert.ok(a.on.passed&&s.site.real.t>a.on.end,'road user '+a.id+' after its recording');continue}assert.ok(c,'road user '+a.id);n++;assert.ok(c.id<65533);assert.ok(hypot(c.x-q.x,c.z-q.z)<.12,a.id+' off by '+hypot(c.x-q.x,c.z-q.z))}
  assert.ok(n>2)
 })
 test(id+': filmed road users drive on after their recording, along the lane, and nobody vanishes in front of a driver',()=>{
  const s=start(id),w=s.world;let far=0
  for(const a of S.actors){if(!a.on)continue;const p=a.on,n=p.t.findIndex(t=>t>p.end);assert.ok(n>1&&abs(p.S[n-1]-a.path.S[n-1])<1e-9);far=Math.max(far,p.length-p.S[n-1])
   for(let i=n;i<p.t.length;i++){const d=hypot(p.x[i]-p.x[i-1],p.z[i]-p.z[i-1]);assert.ok(p.t[i]>p.t[i-1],a.id+' time');assert.ok(d<1.6,a.id+' step '+d);if(d>.1&&a.kind!=='person'){const turn=Math.atan2(sin(p.h[i]-p.h[i-1]),cos(p.h[i]-p.h[i-1]));assert.ok(abs(turn)<.125,a.id+' turn '+turn)}assert.ok(abs(p.y[i]-w.land.height(p.x[i],p.z[i]))<.6,a.id+' height')}}
  assert.ok(far>100,'longest added way '+far)
  // exact replay: whoever is shown after the recording is outside the picture of the film (36.5 degrees to each side)
  let after=0;for(let i=0;i<60*S.duration-60;i++){step(s,none);if(i%6)continue;const e=s.ego;for(const c of [...s.cars,...s.people]){const a=S.actors.find(a=>a.id===c.realId);if(!a?.on||s.site.real.t<=a.on.end)continue;after++;const dx=c.x-e.x,dz=c.z-e.z,f=dx*sin(e.h)-dz*cos(e.h)+c.l/2,r=abs(dx*cos(e.h)+dz*sin(e.h));assert.ok(f<0||r>.8*f,`${a.id} shown in the film picture at ${s.site.real.t.toFixed(1)}`)}}
  assert.ok(after>50,'seen after the recording '+after)
  // and in the replay, where nobody reacts, the added ways do not lead through each other
  {const r=start(id);for(let i=0;i<60*S.duration-60;i++){step(r,none);if(i%10)continue;const L=r.cars.filter(c=>{const a=S.actors.find(a=>a.id===c.realId);return a?.on&&r.site.real.t>a.on.end&&a.on.V.at(-1)>1});for(const c of L)for(const o of L)if(o!==c)assert.ok(hypot(c.x-o.x,c.z-o.z)>2.2,`${c.realId} and ${o.realId} at ${r.site.real.t.toFixed(1)}`)}}
  // a slower driver: no car within 90 m disappears from one moment to the next
  const q=start(id,{start:1});step(q,none);takeWheel(q);let was=new Map();for(let i=0;i<60*Math.min(24,S.duration-2);i++){step(q,q.ego.v>6?{steer:pilot(q).steer,throttle:0,brake:.3}:pilot(q));const now=new Map(q.cars.filter(c=>c.realId!=null).map(c=>[c.realId,hypot(c.x-q.ego.x,c.z-q.ego.z)]));for(const [n,d] of was)if(!now.has(n)){const p=S.actors.find(a=>a.id===n).on;assert.ok(d>90||!p||p.length-atTime(p,q.site.real.t).s<3,`car ${n} vanished at ${d.toFixed(0)} m, second ${q.site.real.t.toFixed(1)}`)}was=now}
 })
 test(id+': new things appear only where filmed cars can stop, and cars never stand inside each other',()=>{
  // 15 m in front of a car at 49 km/h there is no room, 60 m in front there is
  {const s=start(id),a=S.actors.filter(a=>a.path&&/car|van|truck/.test(a.kind)&&a.path.length>60).sort((a,b)=>b.path.V[0]-a.path.V[0])[0];s.site.real.t=a.path.t[0];const at=d=>{const p=a.path,i=p.S.findIndex(v=>v>=d);return {x:p.x[i],z:p.z[i]}};assert.equal(room(s,at(15),1),false)}
  const corner=(c,i,j)=>[c.x+sin(c.h)*c.l/2*i+cos(c.h)*c.w/2*j,c.z-cos(c.h)*c.l/2*i+sin(c.h)*c.w/2*j],in_=(p,b)=>{const x=p[0]-b.x,z=p[1]-b.z;return abs(x*sin(b.h)-z*cos(b.h))<b.l/2-.15&&abs(x*cos(b.h)+z*sin(b.h))<b.w/2-.15},hit=(a,b)=>[-1,0,1].some(i=>[-1,0,1].some(j=>in_(corner(a,i,j),b)||in_(corner(b,i,j),a)))
  // far away the film places a car within a metre or two: a pair that already touches in the recording says nothing about the simulation
  const filmedSo=(c,o,t)=>{const [a,b]=[c,o].map(q=>{const w=S.actors.find(a=>a.id===q.realId),r=w&&!w.still?recorded(w,t):null;return r&&{...q,x:r.x,z:r.z,h:r.h}});return !!a&&!!b&&hit(a,b)}
  for(let seed=1;seed<=6;seed++){const s=start(id);Object.assign(s.site.real.edits,vary(s,seed,['filmed']).edits)
   for(let i=0;i<60*(S.duration-1);i++){if(blocked(s))takeWheel(s);step(s,s.site.real.replay?none:pilot(s));if(i%15)continue;const L=s.cars.filter(c=>!c.hidden&&(c.late||c.added));for(const c of L)for(const o of s.cars)if(o!==c&&!o.still&&hypot(o.x-c.x,o.z-c.z)<9&&!filmedSo(c,o,s.site.real.t))assert.ok(!hit(c,o),`change ${seed}, second ${s.site.real.t.toFixed(1)}: ${c.realId??'new'} and ${o.realId??'new'}`)}}
 })
 test(id+': the wheel can be taken without a jump and the pilot drives on along the filmed line',()=>{
  for(const at of [6,16]){const s=start(id,{start:at});for(let i=0;i<30;i++)step(s,none);const before={...s.ego};assert.ok(takeWheel(s));step(s,pilot(s));assert.ok(hypot(s.ego.x-before.x,s.ego.z-before.z)<before.v/60+.05);assert.ok(abs(s.ego.v-before.v)<.3)
   // the filmed line, with the lane changes of the film: at most half a metre beside it
   const E=S.ego;let off=0;for(let i=0;i<600;i++){step(s,pilot(s));if(i<90||i%5||s.site.around||!s.site.film)continue;let best=1e9;for(let k=1;k<E.x.length;k++){const dx=E.x[k]-E.x[k-1],dz=E.z[k]-E.z[k-1],l=dx*dx+dz*dz||1,u=Math.max(0,Math.min(1,((s.ego.x-E.x[k-1])*dx+(s.ego.z-E.z[k-1])*dz)/l));best=Math.min(best,hypot(E.x[k-1]+u*dx-s.ego.x,E.z[k-1]+u*dz-s.ego.z))}off=Math.max(off,best)}
   assert.ok(off<.5,'beside the filmed line '+off);assert.equal(s.contacts,0)}
 })
 test(id+': a removed car is gone, a stopped car stays behind its plan',()=>{
  const a=S.actors.filter(a=>!a.still&&a.kind!=='person'&&a.n!==undefined).sort((a,b)=>(b.path.t.at(-1)-b.path.t[0])-(a.path.t.at(-1)-a.path.t[0]))[0],t0=Math.max(0,a.path.t[0])+1
  const s=start(id,{start:t0,actors:{[a.id]:{hide:true}}});step(s,none);assert.ok(!s.cars.some(c=>c.realId===a.id))
  const q=start(id,{start:t0,actors:{[a.id]:{stop:t0+.5}}});for(let i=0;i<360;i++)step(q,none);const c=q.cars.find(c=>c.realId===a.id);assert.ok(c.v<.2,'speed '+c.v)
 })
 test(id+': things put into the street are seen by the pilot',()=>{
  for(const o of [{kind:'person',d:34},{kind:'cone',d:40},{kind:'car',d:45,still:true,hazard:true},{kind:'car',d:26}]){const s=start(id,{start:12});step(s,none);s.site.real.edits.add=[{...o,...place(s,o),at:s.site.real.t}];takeWheel(s);for(let i=0;i<540;i++)step(s,pilot(s));assert.equal(s.contacts,0,o.kind)}
 })
 test(id+': random variations are repeatable and the pilot drives through them without contact',()=>{
  const looks=['filmed','rain','night'],kinds=new Set;for(let seed=1;seed<=10;seed++){const s=start(id,{start:seed%2?5:12});step(s,none);const v=vary(s,seed,looks);assert.deepEqual(v,vary(s,seed,looks));kinds.add(v.weather.look+v.edits.add.length);for(const [n,e] of Object.entries(v.edits.actors))assert.ok(!e.hide||!s.world.real.scene.actors.find(q=>q.id==n).still,'the film saw nothing behind a parked car, so it stays');Object.assign(s.site.real.edits,v.edits);takeWheel(s);for(let i=0;i<540;i++)step(s,pilot(s));assert.equal(s.contacts,0,'variation '+seed)}
  assert.ok(kinds.size>3)
 })
 test(id+': the same changes give the same drive',()=>{const run=()=>{const s=start(id,{start:5});takeWheel(s);for(let i=0;i<300;i++)step(s,pilot(s));return [s.ego.x,s.ego.z,s.ego.v,...s.cars.map(c=>c.x)].join()};assert.equal(run(),run())})
 test(id+': lanes lie on the measured road and lead on',()=>{
  const s=start(id),w=s.world;assert.ok(w.net.lanes.length>6);for(const l of w.net.lanes)if(!l.junction)for(let m=0;m<l.length;m+=6){const p=w.net.along(l,m);assert.ok(abs(p.y-w.land.height(p.x,p.z))<.7,l.index+' '+m)}
  // one road into a crossing, at least two roads out of it (from one lane or from neighbouring lanes)
  const roads=new Map();for(const l of w.net.lanes)for(const n of l.next)if(n.junction&&!l.junction)for(const q of n.next)roads.set(l.road,(roads.get(l.road)??new Set).add(q.road));assert.ok([...roads.values()].some(s=>s.size>1),'somewhere the driver can choose')
 })
 if(S.signals.length){
  test(id+': the filmed car reaches the crossing with the filmed green light',()=>{const s=start(id),g=S.signals[0],j=s.world.net.junctions.find(j=>j.name===g.junction);assert.ok(j);step(s,none);assert.equal(j.now[0],'green');for(const h of g.heads)assert.ok(h.y-s.world.land.height(h.x,h.z)>2,'head height')})
  test(id+': red light chosen by the user stops the pilot and the filmed car ahead',()=>{
   const s=start(id,{start:16});step(s,none);s.site.real.edits.lights='red';takeWheel(s);for(let i=0;i<900;i++)step(s,pilot(s))
   const [x,z,h]=S.signals[0].arms[0].stop,ahead=c=>(c.x-x)*sin(h)-(c.z-z)*cos(h);assert.ok(s.ego.v<.3,'speed '+s.ego.v);assert.ok(ahead(s.ego)<0,'ego behind the line '+ahead(s.ego));assert.equal(s.contacts,0)
   const lead=s.cars.find(c=>c.realId===1);assert.ok(lead&&lead.v<.3&&ahead(lead)<.5,'filmed car waits '+(lead&&ahead(lead)))
   s.site.real.edits.lights='green';for(let i=0;i<780;i++)step(s,pilot(s));assert.ok(ahead(s.ego)>5,'goes on at green, after the oncoming van '+ahead(s.ego));assert.equal(s.contacts,0)
  })
 }
 if(fs.existsSync(new URL(id+'/shell.bin',root)))test(id+': the solid street fits the road',async()=>{
  const s=start(id),q=readShell(await get(id+'/shell.bin'));let n=0,sum=0,near=0;const o=s.world.net.origin,ix=q.index
  // points spread evenly over the lying faces, so that a flat road with few corners counts as much as a bumpy one with many
  for(let f=0;f<ix.length;f+=3){const v=k=>[0,1,2].map(e=>q.pos[3*ix[f+k]+e]),[a,b,c]=[v(0),v(1),v(2)],e=b.map((w,k)=>w-a[k]),g=c.map((w,k)=>w-a[k]),up=e[2]*g[0]-e[0]*g[2],area=Math.hypot(e[1]*g[2]-e[2]*g[1],up,e[0]*g[1]-e[1]*g[0])/2;if(abs(up)<1.8*area)continue
   const m=Math.floor(area*2+((f*.618034)%1));for(let i=0;i<m;i++){let u=((i+1)*.754878+f*.1)%1,w=((i+1)*.56984+f*.3)%1;if(u+w>1){u=1-u;w=1-w}const [x,y,z]=a.map((r,k)=>r+u*e[k]+w*g[k]),p=s.world.net.nearestLane(x+o.x,z+o.z,0,1,null);if(!p)continue;const d=y-s.world.land.height(x+o.x,z+o.z);if(abs(d)<.5){sum+=abs(d);n++}else if(abs(d)<1.2)near++}}
  assert.ok(n>2000,'points '+n);assert.ok(sum/n<.12,'mean '+sum/n);assert.ok(near<.02*n,'beside the road surface '+near+' of '+n);console.log(id,'points',n,'mean',(sum/n).toFixed(3),'far',near)
 })
}
test('bodies of filmed road users have the measured size',()=>{for(const [kind,size] of [['car',[4.4,1.8,1.5]],['truck',[8,2.5,3.4]],['person',[.5,.6,1.7]]]){const g=bodyShape(kind,size);g.computeBoundingBox();const b=g.boundingBox;assert.ok(abs(b.max.x-b.min.x-size[1])<.02);assert.ok(abs(b.max.y-size[2])<.02)}})
// a car that drives ahead hides its road until it has moved on; where it turns off, the film never sees that road free, and without the car the modelled road leads there
test('road below a car: only what the film never saw free counts as covered',()=>{
 const track=f=>{const p={t:[],x:[],y:[],z:[],h:[],V:[],S:[]};for(let i=0;i<=200;i++){const t=i/10,q=f(t);p.t.push(t);p.x.push(q[0]);p.y.push(0);p.z.push(-q[1]);p.h.push(0);p.V.push(q[2]);p.S.push(q[1])}return p}
 const ego=track(t=>[0,10*t,10]),car=f=>({id:1,kind:'car',size:[4.4,1.8,1.5],path:track(f)})
 assert.equal(covered(car(t=>[-3.5,150-10*t,-10]),ego).length,0,'an oncoming car: its lane was free before and after')
 assert.equal(covered(car(t=>[0,Math.min(12+14*t,400),14]),ego).length,0,'a faster car ahead: the road is free as soon as it has moved on')
 const stops=covered(car(t=>[Math.min(3.5,Math.max(0,(t-8)*1.2)),Math.min(18+10*t,118),0]),ego);assert.ok(stops.length>0,'a car that stops at the side covers its place to the end')
 for(const q of stops)assert.ok(q[1]<-85&&q[3]<-90&&q[5]<1.4,'only its last place '+q);assert.equal(covered({kind:'person',size:[.5,.5,1.7],path:ego},ego).length,0)
})
// the glow of a rear lamp slid down to the wheels where the city street climbs, because the eye was taken for 1.5 m above zero
test('the glow of a lamp lies on the line from the eye to the lamp, also high up on a hill',()=>{
 for(const hill of [-3,0,4.6]){const eye={x:1,y:hill+1.4,z:0},lamp={x:2,y:hill+.9,z:-9},g=glowAt(lamp,eye);assert.ok(g.y<eye.y&&g.y>lamp.y&&g.y-lamp.y<.1,'hill '+hill);const u=(g.z-lamp.z)/(eye.z-lamp.z);assert.ok(abs(g.x-lamp.x-(eye.x-lamp.x)*u)<1e-9&&abs(g.y-lamp.y-(eye.y-lamp.y)*u)<1e-9);assert.ok(abs(1-g.size-u)<1e-9)}
 const near=glowAt({x:0,y:1,z:-.5},{x:0,y:1.4,z:0});assert.ok(near.size>=.6,'very near it keeps most of its size')
})
