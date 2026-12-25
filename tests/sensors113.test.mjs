import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as S from '../src/sim.js'
import * as I from '../src/ins.js'
import {classes,classify,actorClass,C,palette,byId} from '../src/semantic-classes.js'
import {encodePNG,colorize,semanticFiles,semanticPath} from '../src/semantic-files.js'
import {decodeMap} from '../src/raster.js'
import {unzlibSync} from '../vendor/fflate.js'

const zone=name=>S.zones.findIndex(z=>z.name===name)
const rigid=(name,o={})=>S.createSim(zone(name),{smoothTraffic:true,egoModel:'q4',physics:'rigid',seed:5,...o})
const calm={density:0,walkers:0,shopWalkers:0}
const g=I.gravity
const hash=s=>createHash('sha256').update(JSON.stringify([s.tick,s.ego,s.cars.map(c=>[c.x,c.z,c.h,c.v]),s.people.map(p=>[p.x,p.z]),s.contacts,s.meters])).digest('hex')
const strapdown=(out,from=1)=>{
 const o0=out[from].truth,dt=1/60
 let q=out[from].imu.orientation.slice(),v=o0.velImu.slice(),p=o0.imuPos.slice()
 for(let i=from+1;i<out.length;i++){
  const m=out[i].imu
  q=I.quatMul(q,I.quatExp(m.gyro.map(x=>x*dt)))
  const R=I.quatToMat(q),f=m.accel
  const a=[R[0]*f[0]+R[1]*f[1]+R[2]*f[2],R[3]*f[0]+R[4]*f[1]+R[5]*f[2],R[6]*f[0]+R[7]*f[1]+R[8]*f[2]-g]
  for(let k=0;k<3;k++){v[k]+=a[k]*dt;p[k]+=v[k]*dt}
 }
 const t=out.at(-1).truth,qe=I.quatLog(I.quatMul([-q[0],-q[1],-q[2],q[3]],out.at(-1).imu.orientation))
 return {pos:Math.hypot(p[0]-t.imuPos[0],p[1]-t.imuPos[1],p[2]-t.imuPos[2]),head:Math.hypot(...qe)*180/Math.PI}
}
const drive=(s,n,ctl,ins)=>{const out=[];for(let i=0;i<n;i++){S.step(s,ctl(s,i));if(ins)out.push(ins.sample(s))}return out}
const perfect={noise:false,mount:{x:0,y:0,z:0}}

test('WGS84 conversion: round trip, scale of a degree, local axes',()=>{
 const o={lat:48.85837,lon:2.29448,alt:35}
 for(const [e,n,u] of [[0,0,0],[1000,0,0],[0,1000,0],[0,0,100],[-5000,7000,-20],[20000,-30000,500]]){
  const p=I.geodetic(o,e,n,u),b=I.enu(o,p.lat,p.lon,p.alt)
  assert.ok(Math.hypot(b[0]-e,b[1]-n,b[2]-u)<1e-6,'round trip '+[e,n,u])
 }
 const north=I.geodetic(o,0,111000,0),east=I.geodetic(o,111000,0,0)
 assert.ok(north.lat>o.lat+.99&&north.lat<o.lat+1.01,'a degree of latitude is about 111 km '+(north.lat-o.lat))
 assert.ok(Math.abs(Math.abs(east.lon-o.lon)-1/Math.cos(o.lat*Math.PI/180))<.02,'a degree of longitude shrinks with cos(lat)')
 assert.ok(Math.abs(I.geodetic(o,0,0,0).alt-35)<1e-6)
 assert.ok(Math.abs(north.lon-o.lon)<1e-6,'north does not change longitude at the origin')
 // earth curvature: 100 km east drops 0.78 km below the tangent plane
 const far=I.enu(o,o.lat,o.lon+1.35,o.alt);assert.ok(far[2]<-500&&far[2]>-900,'curvature '+far[2])
})
test('quaternion helpers',()=>{
 const R=I.rpy(.7,-.3,.2),q=I.matToQuat(R),R2=I.quatToMat(q)
 for(let i=0;i<9;i++)assert.ok(Math.abs(R[i]-R2[i])<1e-12)
 const v=[.3,-.2,.5],w=I.quatLog(I.quatExp(v));for(let i=0;i<3;i++)assert.ok(Math.abs(v[i]-w[i])<1e-12)
})
test('standing still: specific force +g on z, nothing else, no turn',()=>{
 const s=rigid('Little Germany',calm),ins=I.createIns(s,perfect)
 const out=drive(s,300,()=>({steer:0,throttle:0,brake:0}),ins)
 const a=out.at(-1).imu.accel,w=out.at(-1).imu.gyro
 assert.ok(Math.abs(Math.hypot(...a)-g)<.05,'magnitude '+a)
 assert.ok(a[2]>g-.06&&Math.abs(a[0])<.1&&Math.abs(a[1])<.1,String(a))
 assert.ok(Math.hypot(...w)<1e-3,String(w))
 const k=S.createSim(0,{seed:1}),i2=I.createIns(k,perfect);k.ego.v=0;const o2=drive(k,60,()=>({steer:0,throttle:0,brake:0}),i2)
 assert.ok(Math.abs(o2.at(-1).imu.accel[2]-g)<1e-9&&Math.abs(o2.at(-1).imu.accel[0])<1e-9,'flat kinematic world reads exactly g')
})
test('slope and bank: gravity splits into the right axes (ROS rpy, nose up is negative pitch)',()=>{
 for(const [grade,bank] of [[.1,0],[0,.08],[-.12,.05]]){
  const e={x:10,z:-20,h:.4,v:0,model:'q4',parking:{grade,bank,y:3,level:1}}
  const fake={tick:0,time:0,ego:e,cars:[],people:[]},ins=I.createIns(fake,{noise:false,mount:{x:0,y:0,z:0}})
  ins.sample(fake);fake.tick=1;fake.time=1/60;const o=ins.sample(fake)
  const p=o.truth.pitch,r=o.truth.roll
  assert.ok(Math.abs(p+grade)<1e-9,'pitch '+p+' for grade '+grade)
  const f=o.imu.accel,want=[-g*Math.sin(p),g*Math.cos(p)*Math.sin(r),g*Math.cos(p)*Math.cos(r)]
  for(let i=0;i<3;i++)assert.ok(Math.abs(f[i]-want[i])<1e-9,i+' '+f[i]+' vs '+want[i])
  if(grade>0)assert.ok(f[0]>0,'uphill: specific force pushes forward')
  assert.ok(Math.abs(o.truth.bearing-.4)<1e-9,'bearing '+o.truth.bearing)
 }
})
test('braking and a constant circle give the expected signs and sizes',()=>{
 const s=S.createSim(0,{seed:1,density:0,walkers:0}),ins=I.createIns(s,perfect)
 const out=drive(s,420,(_,i)=>i<200?{steer:0,throttle:1,brake:0}:{steer:0,throttle:0,brake:1},ins)
 const brake=out[230].imu.accel
 assert.ok(brake[0]<-8&&brake[0]>-11,'braking along x '+brake[0])
 assert.ok(out[150].imu.accel[0]>2,'accelerating '+out[150].imu.accel[0])
 // circle: steer right (positive) turns clockwise: gyro z negative, lateral force towards the centre = to the right = negative y
 const c=S.createSim(0,{seed:1,density:0,walkers:0}),i2=I.createIns(c,perfect)
 const o=drive(c,240,(_,i)=>({steer:.1,throttle:.5,brake:0}),i2)
 const w=o.at(-1),v=w.truth.speed
 assert.ok(c.contacts===0&&v>2,'still driving '+v)
 assert.ok(w.imu.gyro[2]<-.01,'right turn is clockwise seen from above: '+w.imu.gyro[2])
 assert.ok(Math.abs(w.imu.accel[1]-(-v*Math.abs(w.imu.gyro[2])*1))<.15*Math.abs(w.imu.accel[1])+.05,'centripetal '+w.imu.accel[1]+' vs '+(-v*Math.abs(w.imu.gyro[2])))
})
test('integrating the perfect IMU for 60 s reproduces position and heading (kinematic and rigid worlds)',()=>{
 const rows=[]
 for(const [name,make] of [['Central Boulevard (kinematic)',()=>S.createSim(0,{seed:1})],['Central Boulevard (suspension)',()=>{const s=S.createSim(0,{seed:1,suspension:2});return s}],['Little Germany (rigid)',()=>rigid('Little Germany')],['Ring Motorway (rigid)',()=>rigid('Ring Motorway')],['Tanit Garage (ramps)',()=>S.createSim(zone('Tanit Garage'),{seed:1,rampPhysics:true})]]){
  const s=make();if(s.cfg.suspension)s.ego.ride??=undefined
  const ins=I.createIns(s,perfect),out=drive(s,3600,s=>S.pilot(s),ins),r=strapdown(out,2),dist=out.reduce((a,o)=>a+o.truth.speed/60,0)
  rows.push(name+' '+dist.toFixed(0)+' m, position error '+(r.pos*100).toFixed(2)+' cm, heading error '+r.head.toExponential(1)+' deg')
  assert.ok(r.pos<.25,name+' '+r.pos);assert.ok(r.head<.05,name+' heading '+r.head)
 }
 console.log(rows.join('\n'))
})
test('the sensor never changes the simulation (hash of the state)',()=>{
 for(const make of [()=>S.createSim(0,{seed:3}),()=>rigid('Little Germany',{density:12}),()=>S.createSim(zone('Tanit Garage'),{seed:1})]){
  const a=make(),b=make(),ins=I.createIns(b,{seed:9,gnss:{grade:'consumer'}})
  for(let i=0;i<900;i++){const c=S.pilot(a);S.step(a,c);S.step(b,S.pilot(b));ins.sample(b)}
  assert.equal(hash(a),hash(b))
 }
})
test('same seed, same bits; other seed, other noise; noise false is perfect',()=>{
 const run=(seed,noise)=>{const s=S.createSim(0,{seed:1}),ins=I.createIns(s,{seed,noise,gnss:{grade:'automotive'}});return JSON.stringify(drive(s,400,s=>S.pilot(s),ins).map(o=>[o.imu,o.gnss]))}
 const a=run(7,true),b=run(7,true),c=run(8,true),d=run(7,false)
 assert.equal(a,b);assert.notEqual(a,c);assert.notEqual(a,d)
 assert.ok(!d.includes('NaN'))
 // the perfect sensor equals the truth exactly
 const s=S.createSim(0,{seed:1}),ins=I.createIns(s,{noise:false}),o=drive(s,100,s=>S.pilot(s),ins).at(-1)
 for(let i=0;i<3;i++)assert.equal(o.imu.accel[i],o.truth.specificForce[i])
})
test('IMU noise: white level, bias, quantisation follow the documented numbers',()=>{
 const grade='consumer',P=I.imuGrades[grade]
 const fake={tick:0,time:0,ego:{x:0,z:0,h:0,v:0,model:'q4',parking:{grade:0,bank:0,y:0}},cars:[],people:[]}
 const ins=I.createIns(fake,{seed:11,imu:{grade},mount:{x:0,y:0,z:0}})
 const A=[],G=[]
 for(let i=0;i<20000;i++){fake.tick=i;fake.time=i/60;const o=ins.sample(fake);A.push(o.imu.accel);G.push(o.imu.gyro)}
 const dt=1/60,sd=(arr,k)=>{const m=arr.reduce((a,v)=>a+v[k],0)/arr.length;return Math.sqrt(arr.reduce((a,v)=>a+(v[k]-m)**2,0)/arr.length)}
 // total spread = white + slow bias wander; the white part dominates at 60 Hz for a consumer part
 const wantA=P.accel.N/Math.sqrt(dt),wantG=P.gyro.N/Math.sqrt(dt)
 for(let k=0;k<3;k++){
  assert.ok(sd(A,k)>.8*wantA&&sd(A,k)<1.35*wantA,'accel '+k+' '+sd(A,k)+' vs '+wantA)
  assert.ok(sd(G,k)>.8*wantG&&sd(G,k)<1.6*wantG,'gyro '+k+' '+sd(G,k)+' vs '+wantG)
 }
 const lsb=2*P.accel.range/2**P.accel.bits
 for(const a of A.slice(0,50))for(const x of a)assert.ok(Math.abs(x/lsb-Math.round(x/lsb))<1e-6,'quantised')
 const o=ins.sample(fake);assert.ok(o.imu.accelCov[0]>0&&o.imu.gyroCov[4]>0&&o.imu.orientationCov[8]>0)
 const perfectCov=I.createIns(fake,{noise:false}).sample(fake);assert.equal(perfectCov.imu.accelCov[0],0)
})
test('saturation: a wall hit clips at the sensor range and is flagged as a contact',()=>{
 const s=S.createSim(0,{seed:1,density:0,walkers:0}),ins=I.createIns(s,{seed:2,imu:{grade:'automotive'},mount:{x:0,y:0,z:0}}),raw=I.createIns(S.createSim(0,{seed:1}),{noise:false})
 const out=drive(s,900,(_,i)=>({steer:.5,throttle:i<300?.5:0,brake:0}),ins)
 const range=I.imuGrades.automotive.accel.range
 const hit=out.filter(o=>o.truth.contact&&Math.hypot(...o.truth.specificForce)>range)
 assert.ok(hit.length>0,'the drive has a hard contact')
 for(const o of hit)for(const x of o.imu.accel)assert.ok(Math.abs(x)<=range+1e-6)
 assert.ok(out.every(o=>o.imu.accel.every(Number.isFinite)))
})
test('GNSS: rate, latency, error size by grade, outage in the garage',()=>{
 // rate and latency without noise
 let s=S.createSim(0,{seed:1}),ins=I.createIns(s,{noise:false,gnss:{grade:'automotive',hz:10}})
 let out=drive(s,600,s=>S.pilot(s),ins)
 const fixes=out.filter(o=>o.gnss)
 assert.equal(fixes.length,100,'10 Hz')
 const lat=I.gnssGrades.automotive.latency,f=fixes.at(-1),p=ins.enu(f.gnss.lat,f.gnss.lon,f.gnss.alt),at=out.find(o=>o.gnss===f.gnss)
 const sp=at.truth.speed,dd=Math.hypot(p[0]-at.truth.antenna[0],p[1]-at.truth.antenna[1],p[2]-at.truth.antenna[2])
 assert.ok(Math.abs(dd-sp*lat)<.05,'the fix is '+dd.toFixed(3)+' m behind, expected '+(sp*lat).toFixed(3))
 assert.ok(f.gnss.vel.every(Number.isFinite)&&f.gnss.cov[0]===0)
 // errors by grade (rms of horizontal error against the delayed truth)
 const rms=(zoneName,grade)=>{
  const sm=S.createSim(zone(zoneName),{seed:1,density:0,walkers:0}),gi=I.createIns(sm,{seed:4,gnss:{grade}})
  const out=drive(sm,60*300,(_,i)=>({steer:0,throttle:i<300?.6:.0,brake:i<300?0:.2}),gi)
  let n=0,sum=0
  for(const o of out)if(o.gnss&&o.truth.gnss?.err){const e=o.truth.gnss.err;sum+=e[0]**2+e[1]**2;n++}
  return Math.sqrt(sum/Math.max(1,n)/2)
 }
 const result={}
 for(const grade of ['consumer','automotive','rtk'])result[grade]=rms('Meadow Valley',grade)
 const canyon=rms('Central Boulevard','consumer')
 console.log('GNSS error per axis in open sky (m): '+JSON.stringify(result)+', consumer between houses: '+canyon.toFixed(2))
 assert.ok(result.consumer>1&&result.consumer<3.5,'consumer '+result.consumer)
 assert.ok(result.automotive>.6&&result.automotive<2,'automotive '+result.automotive)
 assert.ok(result.rtk<.05,'rtk '+result.rtk)
 assert.ok(canyon>1.5*result.consumer,'between houses the error is larger: '+canyon)
 // garage: indoors, no fix at all
 const gs=S.createSim(zone('Tanit Garage'),{seed:1}),gi=I.createIns(gs,{seed:1,gnss:{grade:'automotive'}}),go=drive(gs,300,s=>S.pilot(s),gi)
 assert.ok(go.every(o=>o.gnss===null))
 assert.ok(go.filter(o=>o.truth.gnss).every(o=>o.truth.gnss.outage&&o.truth.gnss.reason==='indoor'))
 // second world: sky view is computed from the buildings and is below open sky between houses
 const de=rigid('Little Germany',calm),di=I.createIns(de,{noise:false}),dout=drive(de,120,s=>S.pilot(s),di)
 assert.ok(dout.some(o=>o.truth.sky<.95),'houses take some of the sky')
 assert.ok(dout.every(o=>o.truth.sky>=0&&o.truth.sky<=1))
})
test('IMU + GNSS cost per step is small',()=>{
 const s=rigid('Little Germany',calm),ins=I.createIns(s,{seed:1})
 for(let i=0;i<120;i++){S.step(s,S.pilot(s));ins.sample(s)}
 let t=process.hrtime.bigint(),a=0n
 for(let i=0;i<1200;i++){S.step(s,S.pilot(s));const t0=process.hrtime.bigint();ins.sample(s);a+=process.hrtime.bigint()-t0}
 const ms=Number(a)/1e6/1200
 console.log('sensor cost per step '+(ms*1000).toFixed(1)+' us (sample only, incl. GNSS at 10 Hz and sky view)')
 assert.ok(ms<.5,'cost '+ms)
})
// ------------------------------------------------------------------------------------------ semantic pictures (pure parts)
test('class table follows the Cityscapes ids and colours',()=>{
 const want={road:[7,[128,64,128]],sidewalk:[8,[244,35,232]],building:[11,[70,70,70]],wall:[12,[102,102,156]],fence:[13,[190,153,153]],pole:[17,[153,153,153]],'traffic light':[19,[250,170,30]],'traffic sign':[20,[220,220,0]],vegetation:[21,[107,142,35]],terrain:[22,[152,251,152]],sky:[23,[70,130,180]],person:[24,[220,20,60]],rider:[25,[255,0,0]],car:[26,[0,0,142]],truck:[27,[0,0,70]],bus:[28,[0,60,100]],train:[31,[0,80,100]],motorcycle:[32,[0,0,230]],bicycle:[33,[119,11,32]]}
 for(const [name,[id,col]] of Object.entries(want)){const c=classes.find(x=>x.name===name);assert.equal(c.id,id,name);assert.deepEqual(c.color,col,name)}
 assert.ok(classes.find(c=>c.name==='lane marking'))
 assert.equal(new Set(classes.map(c=>c.id)).size,classes.length);assert.equal(new Set(classes.map(c=>c.color.join())).size,classes.length,'colours are distinct')
 assert.deepEqual([...palette.slice(3*26,3*26+3)],[0,0,142])
})
test('actors: kind text decides the class, parts decide rider and person',()=>{
 assert.equal(actorClass('car realistic-modern-car'),C.car)
 assert.equal(actorClass('car white-delivery-van'),C.car)
 assert.equal(actorClass('truck white-box-truck'),C.truck)
 assert.equal(actorClass('bus city-transit-bus'),C.bus)
 assert.equal(actorClass('person person-business-male-02'),C.person,'"business" is no bus')
 assert.equal(actorClass('robot'),C.person)
 assert.equal(actorClass('cyclist cyclist-riding-road-bike','lod0_adult_skin'),C.rider)
 assert.equal(actorClass('cyclist cyclist-riding-road-bike','frame'),C.bicycle)
 assert.equal(actorClass('cone cone'),C.static,'cones are static in Cityscapes');assert.equal(actorClass('football'),C.dynamic);assert.equal(actorClass('carton'),C.dynamic,'"carton" is no car')
})
test('mesh rules: names first, then shape; unknown stays unlabelled',()=>{
 const d=o=>({names:'',tex:'',col:0x808080,ori:'M',size:[1,1,1],y0:0,y1:1,area:[1,1],...o})
 assert.equal(classify(d({names:'street_lamp_02'})).cls,C.pole)
 assert.equal(classify(d({tex:'asphalt_02.jpg',ori:'H',size:[100,0,15]})).cls,C.road)
 assert.equal(classify(d({tex:'pavers.jpg',ori:'H',size:[20,.1,5],y1:.15})).cls,C.sidewalk)
 assert.equal(classify(d({ori:'V',size:[10,12,.3],y1:12})).rule,'g:building')
 assert.equal(classify(d({ori:'H',size:[2,0,.1],y1:0,col:0xdedbcf})).cls,C.laneMarking)
 assert.equal(classify(d({names:'shrub_03'})).cls,C.vegetation)
 assert.equal(classify(d({names:'traffic light head traffic light signals site'})).cls,C.trafficLight)
 assert.equal(classify(d({names:'signal pole'})).cls,C.pole)
 assert.equal(classify(d({names:'bin_us metal_trash_can'})).cls,C.static)
 assert.equal(classify(d({names:'zzz widget',size:[1,1,1],y1:1.2})).rule,'g:low-box','an unknown name falls through to the shape rules')
 assert.equal(classify(d({names:'unitree g1 pelvis'})).cls,C.person,'"unitree" is no tree');assert.equal(classify(d({names:'street furniture'})).cls!==C.vegetation,true,'"street" is no tree')
 assert.equal(classify(d({names:'??',size:[3,1,3],y0:1.9,y1:2.9,ori:'M'})).rule,'none','nothing fits: unlabelled, never a crash')
 assert.equal(classify(d({size:[.5,.5,.5],y1:1.8,y0:1.3,ori:'M'})).rule,'g:small')
})
test('PNG writers: label, colour and 16 bit instance round trip',()=>{
 const W=7,H=5,label=new Uint8Array(W*H),inst=new Uint16Array(W*H)
 for(let i=0;i<W*H;i++){label[i]=classes[i%classes.length].id;inst[i]=(i*977)%65536}
 const files=semanticFiles({width:W,height:H,label,instance:inst},'view',42)
 assert.deepEqual(Object.keys(files).sort(),['label','color','instance'].map(p=>semanticPath('view',42,p)).sort())
 const png=files[semanticPath('view',42,'instance')]
 assert.deepEqual([...png.slice(0,8)],[137,80,78,71,13,10,26,10])
 const dv=new DataView(png.buffer,png.byteOffset);assert.equal(dv.getUint32(16),W);assert.equal(dv.getUint32(20),H);assert.equal(png[24],16);assert.equal(png[25],0)
 // decode the 16 bit one by hand: IDAT payload is the zlib stream
 const idat=png.subarray(41,png.length-12-4),raw=unzlibSync(idat),out=new Uint16Array(W*H)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const o=y*(2*W+1)+1+2*x;out[y*W+x]=raw[o]*256+raw[o+1]}
 assert.deepEqual([...out],[...inst])
 const lp=files[semanticPath('view',42,'label')],rawL=unzlibSync(lp.subarray(41,lp.length-16)),back=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)back.push(rawL[y*(W+1)+1+x])
 assert.deepEqual(back,[...label])
 const cp=files[semanticPath('view',42,'color')];assert.equal(cp[25],2)
 const rgb=colorize(label);assert.equal(rgb.length,3*W*H);assert.deepEqual([...rgb.slice(0,3)],byId[label[0]].color)
})
test('replay rows: the row of a frame is found by tick and printed',()=>{
 const meta={ins:{},frames:[{tick:10},{tick:13,ins:[{t:.1,a:[0,0,9.8],w:[0,0,.1],q:[0,0,0,1],p:[1,2,3],b:1},{t:.2,a:[1,0,9.8],w:[0,0,.2],q:[0,0,0,1],p:[1,2,3],b:1,g:{lat:48.1,lon:2.2,alt:30,v:[0,0,0],s:[1.2,1.2,2],st:0,n:12,m:'single'}}]}]}
 assert.equal(I.insReplayRow(meta,10),null);assert.equal(I.insReplayRow({frames:[]},1),null)
 const r=I.insReplayRow(meta,13);assert.equal(r.a[0],1)
 const t=I.insReplayText(r);assert.ok(t.includes('48.1000000')&&t.includes('12 sat'))
 const s=S.createSim(0,{seed:1}),ins=I.createIns(s,{seed:1});S.step(s,{steer:0,throttle:0,brake:0})
 const row=I.insRecord(ins.sample(s));assert.ok(row.a.length===3&&row.q.length===4&&Number.isFinite(row.b))
 assert.ok(I.insCsv([ins.sample(s)]).split('\n')[0].startsWith('t,ax'))
})
