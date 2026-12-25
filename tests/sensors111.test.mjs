import test from 'node:test'
import assert from 'node:assert/strict'
import {lidars,scanPattern,beamDir,assemble,deskew,planFaces,pixelDegFor,rangeAt,detectProb,signal,extinction,hash32,unit,gauss,saltOf,defaultMounts,bodyOf,mountRotation,intensityByte,beamTable,BEAM_COLS} from '../src/lidar-models.js'
import {writePCD,readPCD,writeKitti,readKitti,writeNuscenes,readNuscenes,validateSensorFiles,pushSensors,lidarPath,surroundPath,readLidarSetup} from '../src/lidar-files.js'
import {surroundMounts,cameraFrame,fisheyePixel,fisheyeRay,fisheyeFocal,topMapping,trajectory,ultrasonicReadings,distanceToBox,surroundDefaults} from '../src/surround-math.js'
const deg=r=>r*180/Math.PI,rad=d=>d*Math.PI/180

test('channel tables', ()=>{
 assert.equal(lidars.vlp16.elevations.length,16)
 const s=[...lidars.vlp16.elevations].sort((a,b)=>a-b)
 assert.deepEqual(s,Array.from({length:16},(_,i)=>-15+2*i))
 assert.equal(lidars.at128p.elevations.length,128)
 const e=lidars.at128p.elevations
 assert.ok(Math.abs(e.at(-1)-e[0]-25.4)<1e-9)
 for(let i=1;i<128;i++)assert.ok(Math.abs(e[i]-e[i-1]-.2)<1e-9)
 for(const id of ['vls128','pandar128']){
  const v=lidars[id].elevations
  assert.equal(v.length,128)
  assert.ok(Math.abs(v[0]+25)<1e-9&&Math.abs(v.at(-1)-15)<1e-9)
  let min=Infinity
  for(let i=1;i<128;i++){assert.ok(v[i]>v[i-1]);min=Math.min(min,v[i]-v[i-1])}
  assert.ok(min>=.1&&min<.2,id+' minimum spacing '+min)
 }
 assert.equal(lidars.ft120.cols*lidars.ft120.rows,19200)
 assert.equal(lidars.ft120.points,192000)
})
test('VLP-16 firing sequence and azimuth step', ()=>{
 const p=scanPattern('vlp16',{rate:10})
 const N=Math.round(1/(10*55.296e-6))
 assert.equal(N,1808)
 assert.equal(p.n,N*16)
 // laser k of cycle c fires at c*55.296 us + k*2.304 us
 for(const [c,k] of [[0,0],[0,15],[1,0],[900,7],[1807,15]])assert.ok(Math.abs(p.t[c*16+k]-(c*55.296e-6+k*2.304e-6))<1e-7)
 // clockwise rotation, 360/1808 = 0.19912 degrees per cycle
 const a0=deg(p.az[0]),a1=deg(p.az[16])
 let d=a0-a1;if(d<0)d+=360
 assert.ok(Math.abs(d-360/N)<1e-3,'azimuth step '+d)
 assert.ok(p.t[p.n-1]<.1)
 const rings=new Set(p.ring);assert.equal(rings.size,16)
})
test('AT128P pattern', ()=>{
 const p=scanPattern('at128p')
 assert.equal(p.n,1200*128)
 let a=Infinity,b=-Infinity,tmax=0
 for(let i=0;i<p.n;i++){a=Math.min(a,deg(p.az[i]));b=Math.max(b,deg(p.az[i]));tmax=Math.max(tmax,p.t[i])}
 assert.ok(Math.abs(a+59.95)<1e-3&&Math.abs(b-59.95)<1e-3)
 assert.ok(tmax<.1&&tmax>.0999)
 assert.equal(p.refTime,.1)
 assert.throws(()=>scanPattern('at128p',{rate:20}))
})
test('faces cover every beam', ()=>{
 for(const id of ['at128p','ft120','vlp16','vls128']){
  const m=lidars[id],p=scanPattern(m),plan=planFaces(p,{pixelDeg:pixelDegFor(m)})
  for(let i=0;i<p.n;i+=Math.max(1,p.n>>12)){
   const d=beamDir(p.az[i],p.el[i])
   const ok=plan.faces.some(f=>{
    const fw=d[0]*Math.cos(f.yaw)+d[1]*Math.sin(f.yaw)
    if(fw<=.05)return false
    const u=(d[0]*Math.sin(f.yaw)-d[1]*Math.cos(f.yaw))/fw,v=d[2]/fw
    return u>=f.l&&u<=f.r&&v>=f.b&&v<=f.t
   })
   assert.ok(ok,id+' beam '+i)
  }
  assert.ok(plan.width*plan.height<4e6,id+' atlas '+plan.width+'x'+plan.height)
 }
})
test('beam table layout', ()=>{
 const p=scanPattern('vlp16'),t=beamTable(p)
 assert.equal(t.width,BEAM_COLS);assert.equal(t.data.length,t.width*t.height*4)
 assert.equal(t.data[4*5],p.az[5]);assert.equal(t.data[4*5+2],p.t[5])
})

// A flat ground at z=0 seen from a mounted sensor: analytic raw returns, run through assemble().
function groundRaw(model,mount,p,rho=.1){
 const R=mountRotation(mount),first=new Float32Array(4*p.n),last=new Float32Array(4*p.n)
 for(let i=0;i<p.n;i++){
  const d=beamDir(p.az[i],p.el[i])
  const v=[R[0][0]*d[0]+R[0][1]*d[1]+R[0][2]*d[2],R[1][0]*d[0]+R[1][1]*d[1]+R[1][2]*d[2],R[2][0]*d[0]+R[2][1]*d[1]+R[2][2]*d[2]]
  if(v[2]>=-1e-4)continue
  const r=mount.z/-v[2]
  if(r>model.rangeMax)continue
  first[4*i]=r;first[4*i+1]=rho*(-v[2]);first[4*i+2]=0*65536+0;first[4*i+3]=255+256*255*(-v[2])
 }
 return [first,last]
}
test('ground rings against theory', ()=>{
 const m=lidars.vlp16,p=scanPattern(m),mount={x:1.5,y:0,z:1.7,yaw:0,pitch:0,roll:0}
 const raw=groundRaw(m,mount,p,.6)
 const c=assemble(m,raw,{tick:5,salt:saltOf('test'),weather:{},mode:'strongest',p,mount,backscatter:false})
 // Every returned ground point must lie on z=0 within the range noise.
 let worst=0
 for(let i=0;i<c.n;i++)worst=Math.max(worst,Math.abs(c.xyz[3*i+2]))
 assert.ok(worst<.3,'worst ground height '+worst)
 // Ring k ground distance in the sensor frame is h/tan(-elevation).
 const per={}
 for(let i=0;i<c.n;i++){const r=Math.hypot(c.xyz[3*i]-mount.x,c.xyz[3*i+1]);(per[c.ring[i]]??=[]).push(r)}
 const el=[...m.elevations].sort((a,b)=>a-b)
 for(const k of [0,1,2,3,4,5,6]){
  const mean=per[k].reduce((a,b)=>a+b,0)/per[k].length,theory=mount.z/Math.tan(-rad(el[k]))
  assert.ok(Math.abs(mean-theory)<.03*theory,'ring '+k+' '+mean+' vs '+theory)
 }
 // Ring spacing: neighbouring rings are 2 degrees apart.
 const r0=per[0].reduce((a,b)=>a+b)/per[0].length,r1=per[1].reduce((a,b)=>a+b)/per[1].length
 assert.ok(Math.abs((r1-r0)-(mount.z/Math.tan(rad(13))-mount.z/Math.tan(rad(15))))<.1)
})
test('mount pitch tilts the pattern', ()=>{
 const m=lidars.at128p,p=scanPattern(m),mount={x:2,y:.1,z:1.5,yaw:0,pitch:-5,roll:0}
 const raw=groundRaw(m,mount,p,.5)
 const c=assemble(m,raw,{tick:1,salt:1,weather:{},mode:'strongest',p,mount,backscatter:false})
 let worst=0
 for(let i=0;i<c.n;i++)worst=Math.max(worst,Math.abs(c.xyz[3*i+2]))
 assert.ok(c.n>2000&&worst<.35,'points '+c.n+' worst '+worst)
 // With the sensor pitched down, the lowest ring meets the ground nearer than without.
 const mount0={...mount,pitch:0}
 const c0=assemble(m,groundRaw(m,mount0,p,.5),{tick:1,salt:1,weather:{},mode:'strongest',p,mount:mount0,backscatter:false})
 const near=c=>{let a=1e9;for(let i=0;i<c.n;i++)a=Math.min(a,c.xyz[3*i])-0;return a}
 assert.ok(near(c)<near(c0)-.5)
})
test('noise is deterministic and has the specified statistics', ()=>{
 const m=lidars.at128p,p=scanPattern(m),mount={x:1.5,y:0,z:1.5,yaw:0,pitch:0,roll:0}
 // A wall at 20 m facing the sensor, 50 % reflectivity.
 const first=new Float32Array(4*p.n),last=new Float32Array(4*p.n)
 for(let i=0;i<p.n;i++){first[4*i]=20;first[4*i+1]=.5;first[4*i+3]=255+256*255}
 const ctx=tick=>({tick,salt:saltOf('roof'),weather:{},mode:'strongest',p,mount,backscatter:false})
 const a=assemble(m,[first,last],ctx(10)),b=assemble(m,[first,last],ctx(10)),c=assemble(m,[first,last],ctx(11)),d=assemble(m,[first,last],{...ctx(10),salt:saltOf('bumper')})
 assert.equal(a.n,b.n);assert.deepEqual(a.xyz,b.xyz);assert.deepEqual(a.intensity,b.intensity)
 assert.notDeepEqual(a.xyz.subarray(0,300),c.xyz.subarray(0,300))
 assert.notDeepEqual(a.xyz.subarray(0,300),d.xyz.subarray(0,300))
 // Range error: sigma(S) = sigma0 (0.6 + 0.4/sqrt(S)), S>>1 here.
 let s=0,s2=0
 for(let i=0;i<a.n;i++){const e=a.range[i]-20;s+=e;s2+=e*e}
 const mean=s/a.n,std=Math.sqrt(s2/a.n-mean*mean),S=signal(m,.5,20)
 const expected=m.sigma*(.6+.4/Math.sqrt(Math.max(S,.25)))
 assert.ok(Math.abs(mean)<.0015,'bias '+mean)
 assert.ok(Math.abs(std/expected-1)<.05,'std '+std+' expected '+expected)
 assert.ok(a.n>p.n*.995,'detection '+a.n/p.n)
 // The hash is uniform and independent enough for this.
 let u=0;for(let i=0;i<20000;i++)u+=unit(i,3,7,1)
 assert.ok(Math.abs(u/20000-.5)<.01)
 let g=0,g2=0;for(let i=0;i<20000;i++){const x=gauss(i,3,7,1);g+=x;g2+=x*x}
 assert.ok(Math.abs(g/20000)<.03&&Math.abs(g2/20000-1)<.05)
})
test('range against reflectivity follows the link budget', ()=>{
 const m=lidars.at128p
 assert.ok(Math.abs(rangeAt(m,.1,0,0)-200)<.5)
 assert.ok(Math.abs(rangeAt(m,.025,0,0)-100)<.5) // quarter of the signal, half the range
 assert.ok(rangeAt(m,.8,0,0)>=m.rangeMax*.99)
 const v=lidars.vls128
 // Data sheet: 150 m at 5 %, 220 m at 10 %
 assert.ok(Math.abs(rangeAt(v,.05,0,0)-155.6)<1)
 assert.ok(Math.abs(rangeAt(v,.1,0,0)-220)<1)
 // Fog shortens the range monotonically.
 const clear=rangeAt(m,.1,extinction({}),0),fog=rangeAt(m,.1,extinction({fog:.7}),0),rain=rangeAt(m,.1,extinction({rain:.8}),0)
 assert.ok(fog<clear*.5&&rain<clear*.9,'clear '+clear+' fog '+fog+' rain '+rain)
 assert.ok(Math.abs(detectProb(1)-.9)<1e-9&&detectProb(.2)<.1&&detectProb(5)>.99)
 // Sun background lowers the range.
 assert.ok(rangeAt(m,.1,0,1)<rangeAt(m,.1,0,0))
 assert.equal(intensityByte('hesai',.5),128);assert.equal(intensityByte('velodyne',.5),50);assert.ok(intensityByte('velodyne',10)>200)
})
test('dual return keeps a far surface behind a near one', ()=>{
 const m=lidars.vlp16,p=scanPattern(m),mount={x:1,y:0,z:1.7,yaw:0,pitch:0,roll:0}
 const first=new Float32Array(4*p.n),last=new Float32Array(4*p.n)
 for(let i=0;i<p.n;i++){first[4*i]=10;first[4*i+1]=.5;first[4*i+3]=255+256*255;last[4*i]=15;last[4*i+1]=.5;last[4*i+3]=255+256*255}
 const c=assemble(m,[first,last],{tick:1,salt:2,weather:{},mode:'dual',p,mount,backscatter:false})
 const r1=[...c.ret].filter(x=>x===1).length,r2=[...c.ret].filter(x=>x===2).length
 assert.ok(r1>p.n*.99&&r2>p.n*.99)
 const single=assemble(m,[first,last],{tick:1,salt:2,weather:{},mode:'last',p,mount,backscatter:false})
 assert.ok(single.range.every(r=>r>13))
})
test('motion distortion is removed by deskew', ()=>{
 // Static world points seen from a moving, turning vehicle.
 const v=18,w=.25,n=400,t=Float32Array.from({length:n},(_,i)=>i/n*.1),P=[]
 const xyz=new Float32Array(3*n)
 for(let i=0;i<n;i++){
  const world=[20+(i%7),-6+i%13,.5]
  P.push(world)
  const a=w*t[i],c=Math.cos(a),s=Math.sin(a),px=world[0]-v*t[i],py=world[1]
  xyz[3*i]=c*px+s*py;xyz[3*i+1]=-s*px+c*py;xyz[3*i+2]=world[2]
 }
 const out=deskew({n,xyz,time:t},v,w,0)
 for(let i=0;i<n;i++){
  assert.ok(Math.abs(out[3*i]-P[i][0])<1e-3&&Math.abs(out[3*i+1]-P[i][1])<1e-3)
 }
})
test('PCD, KITTI and nuScenes round trips', ()=>{
 const n=1000,xyz=new Float32Array(3*n),intensity=new Uint8Array(n),ring=new Uint16Array(n),time=new Float32Array(n),ret=new Uint8Array(n),label=new Uint16Array(n)
 for(let i=0;i<n;i++){xyz[3*i]=Math.fround(Math.sin(i)*50);xyz[3*i+1]=Math.fround(Math.cos(i*1.3)*20);xyz[3*i+2]=Math.fround(i/500-1);intensity[i]=i%256;ring[i]=i%128;time[i]=Math.fround(i/n*.1);ret[i]=1+i%2;label[i]=i*7%65535}
 const c={n,xyz,intensity,ring,time,ret,label}
 const pcd=writePCD(c),r=readPCD(pcd)
 assert.equal(r.n,n);assert.deepEqual(r.xyz,xyz);assert.deepEqual(r.intensity,intensity);assert.deepEqual(r.ring,ring);assert.deepEqual(r.time,time);assert.deepEqual(r.ret,ret);assert.deepEqual(r.label,label)
 assert.ok(new TextDecoder().decode(pcd.subarray(0,400)).includes('DATA binary'))
 const k=readKitti(writeKitti(c));assert.equal(k.n,n);assert.deepEqual(k.xyz,xyz);assert.deepEqual(k.intensity,intensity)
 const u=readNuscenes(writeNuscenes(c));assert.deepEqual(u.xyz,xyz);assert.deepEqual(u.ring,ring)
 assert.throws(()=>readKitti(new Uint8Array(15)))
 assert.throws(()=>readPCD(pcd.subarray(0,pcd.length-10)))
 assert.throws(()=>readPCD(new Uint8Array(40)))
})
test('recording extension validates paths and counts', ()=>{
 const cloud={n:3,xyz:new Float32Array(9),intensity:new Uint8Array(3),ring:new Uint16Array(3),time:new Float32Array(3),ret:new Uint8Array(3),label:new Uint16Array(3)}
 const rec={meta:{lidar:[{name:'roof',model:'at128p',mount:{x:2,y:0,z:1.5,yaw:0,pitch:0,roll:0},hz:10,mode:'dual',format:'pcd'}],surround:{name:'avm',cameras:[{name:'SV_FRONT'}],raw:true},frames:[{tick:6}]},files:{},bytes:0,overhead:0}
 pushSensors(rec,6,{lidar:{roof:cloud},surround:{name:'avm',top:new Uint8Array([1,2,3]),raw:{SV_FRONT:new Uint8Array([4])}}})
 assert.equal(rec.meta.frames[0].lidar.roof,lidarPath('roof',6))
 assert.equal(validateSensorFiles(rec.meta,rec.files),3)
 assert.throws(()=>validateSensorFiles({...rec.meta,frames:[{tick:7,lidar:{roof:lidarPath('roof',6)}}]},rec.files))
 assert.throws(()=>validateSensorFiles({...rec.meta,lidar:[{...rec.meta.lidar[0],name:'bad name'}]},rec.files))
 assert.throws(()=>readLidarSetup([{name:'a',model:'x',mount:{x:99,y:0,z:1},hz:10,mode:'dual'}]))
 assert.equal(surroundPath('avm','top',6),'surround/avm/top/000000006.jpg')
})
test('default mounts sit on the body of every ego vehicle', ()=>{
 for(const model of ['concept','a6','avant','q4']){
  const b=bodyOf(model),[roof,bumper]=defaultMounts(model)
  // Roof sensor: above the roof line, behind the windshield header, inside the body footprint.
  assert.ok(roof.mount.z>b.h-.03&&roof.mount.z<b.h+.06,model+' roof z '+roof.mount.z)
  assert.ok(roof.mount.x>b.rear&&roof.mount.x<b.rear+b.l/2,model+' roof x')
  assert.equal(roof.model,'at128p')
  // Bumper sensor: at the front end, low.
  assert.ok(Math.abs(bumper.mount.x-(b.rear+b.l/2))<.12,model+' bumper x '+bumper.mount.x)
  assert.ok(bumper.mount.z>.3&&bumper.mount.z<.8)
 }
})
test('surround camera model', ()=>{
 const cam={width:960,height:720,fov:190},f=fisheyeFocal(cam)
 assert.ok(Math.abs(f-480/(rad(95)))<1e-9)
 for(const mount of surroundMounts('q4')){
  const fr=cameraFrame(mount)
  // orthonormal basis
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  assert.ok(Math.abs(dot(fr.right,fr.up))<1e-9&&Math.abs(dot(fr.right,fr.forward))<1e-9&&Math.abs(dot(fr.up,fr.forward))<1e-9)
  // The optical axis maps to the image centre and rays invert the projection.
  const p=fr.pos.map((v,i)=>v+fr.forward[i]*3)
  const [u,v]=fisheyePixel(cam,fr,p)
  assert.ok(Math.abs(u-480)<1e-6&&Math.abs(v-360)<1e-6)
  for(const [pu,pv] of [[100,200],[800,600],[480,100]]){
   const ray=fisheyeRay(cam,fr,pu,pv),q=fr.pos.map((x,i)=>x+ray[i]*4)
   const [u2,v2]=fisheyePixel(cam,fr,q)
   assert.ok(Math.abs(u2-pu)<1e-6&&Math.abs(v2-pv)<1e-6)
  }
  // Equidistant: 45 degrees off axis lands at f*pi/4 from the centre.
  const side=fr.pos.map((x,i)=>x+(fr.forward[i]+fr.right[i])*2)
  const [us,vs,th]=fisheyePixel(cam,fr,side)
  assert.ok(Math.abs(th-Math.PI/4)<1e-9&&Math.abs(us-480-f*Math.PI/4)<1e-6)
 }
 // Side cameras look outwards and down, front and rear along the car.
 const [fr,l,re,r]=surroundMounts('q4').map(cameraFrame)
 assert.ok(fr.forward[0]>.8&&re.forward[0]<-.8&&l.forward[1]>.4&&r.forward[1]<-.4&&l.forward[2]<-.8)
})
test('top view mapping round trip and scale', ()=>{
 const body=bodyOf('q4'),v={width:720,height:960,range:8,centerShift:0},map=topMapping(body,v)
 for(const [x,y] of [[0,0],[3,-2],[-4.4,1.1]]){const [px,py]=map.toPixel(x,y),[gx,gy]=map.toGround(px,py);assert.ok(Math.abs(gx-x)<1e-9&&Math.abs(gy-y)<1e-9)}
 // The covered area reaches `range` metres beyond the body on the limiting axis.
 const edge=map.toGround(map.cx,0)[0]
 assert.ok(edge>=body.l/2+8-1e-6&&edge<body.l/2+8+4)
 // Forward is up in the picture, left is left.
 assert.ok(map.toPixel(2,0)[1]<map.toPixel(0,0)[1]);assert.ok(map.toPixel(0,1)[0]<map.toPixel(0,0)[0])
})
test('trajectory geometry', ()=>{
 const body=bodyOf('q4'),wb=2.764
 const t0=trajectory(body,0,1,{wheelbase:wb,rear:body.rear,length:5})
 for(const [x,y] of t0.left)assert.ok(Math.abs(y-(.8+.1))<1e-9)
 for(const [x,y] of t0.right)assert.ok(Math.abs(y+(.8+.1))<1e-9)
 assert.ok(Math.abs(t0.left[0][0]-body.l/2)<1e-9&&Math.abs(t0.left.at(-1)[0]-body.l/2-5)<1e-9)
 // Steering 0.3 rad left: turn radius at the rear axle is wb/tan(delta); both tyre lines are concentric about the turn centre.
 const d=.3,t=trajectory(body,d,1,{wheelbase:wb,rear:body.rear,length:5}),R=wb/Math.tan(d)
 assert.ok(Math.abs(t.radius-R)<1e-9)
 const centre=[-body.rear,R]
 for(const [x,y] of t.mid)assert.ok(Math.abs(Math.hypot(x-centre[0],y-centre[1])-R)<1e-6)
 for(const [x,y] of t.left)assert.ok(Math.abs(Math.hypot(x-centre[0],y-centre[1])-(R-.9))<1e-6)
 for(const [x,y] of t.right)assert.ok(Math.abs(Math.hypot(x-centre[0],y-centre[1])-(R+.9))<1e-6)
 // Right steering mirrors it, reverse goes backwards.
 const m=trajectory(body,-d,1,{wheelbase:wb,rear:body.rear}),rv=trajectory(body,d,-1,{wheelbase:wb,rear:body.rear})
 assert.ok(Math.abs(m.mid.at(-1)[1]+t.mid.at(-1)[1])<1e-9)
 assert.ok(rv.mid[0][0]<-body.l/2+.2&&rv.mid.at(-1)[0]<rv.mid[0][0])
})
test('ultrasonic distances', ()=>{
 const body=bodyOf('q4')
 const wall={x:body.l/2+1.2,y:0,h:0,hl:.1,hw:3}
 const r=ultrasonicReadings(body,[wall],{maxRange:3}).filter(s=>s.zone==='front')
 assert.equal(r.length,4)
 for(const s of r){assert.ok(Math.abs(s.distance-(wall.x-wall.hl-(body.l/2-.05)))<.2,'distance '+s.distance)}
 assert.equal(ultrasonicReadings(body,[wall]).filter(s=>s.zone==='rear'&&isFinite(s.distance)).length,0)
 assert.ok(Math.abs(distanceToBox([5,0],{x:3,y:0,h:0,hl:1,hw:1})-1)<1e-9)
 assert.equal(distanceToBox([3,.5],{x:3,y:0,h:0,hl:1,hw:1}),0)
})
test('defaults are consistent', ()=>{
 const d=surroundDefaults('a6')
 assert.equal(d.cameras.length,4);assert.ok(d.camera.fov>=180)
 assert.ok(hash32(1,2,3,4)===hash32(1,2,3,4)&&hash32(1,2,3,4)!==hash32(1,2,3,5))
})
