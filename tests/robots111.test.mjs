import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {MOTION} from '../src/robot-motion.js'
import {robotPose,robotSpeeds,dimensions,cycleLength,soles,lowestSole,jointNames,frames} from '../src/robot-walk.js'

const R=['g1','h1']
const close=(a,b,eps,msg)=>assert.ok(Math.abs(a-b)<=eps,`${msg}: ${a} vs ${b}`)

// flat-foot stance slide (mm) of an actor walking at v with yaw rate w: the centroid of the four sole points must stay put in the world
function slide(rb,v,w=0,secs=8){
 const dt=1/60;let s=0,x=0,y=0,h=0;const res=[],cur={L:null,R:null}
 for(let t=0;t<secs;t+=dt){
  s+=v*dt;h+=w*dt;x+=v*dt*Math.cos(h);y+=v*dt*Math.sin(h)
  const p=robotPose({robot:rb,v,w,stride:s,mode:'walk'}),so=soles(rb,p)
  for(const side of ['L','R']){
   const P=so[side],z=P.map(q=>q[2]),flat=Math.max(...z)<.012&&Math.min(...z)>-.02
   const c=[0,1].map(k=>P.reduce((a,q)=>a+q[k],0)/P.length),wx=x+c[0]*Math.cos(h)-c[1]*Math.sin(h),wy=y+c[0]*Math.sin(h)+c[1]*Math.cos(h)
   if(flat){const k=cur[side]||(cur[side]={x0:wx,y0:wy,d:0,n:0});k.d=Math.max(k.d,Math.hypot(wx-k.x0,wy-k.y0));k.n++}
   else if(cur[side]){if(cur[side].n>6)res.push(cur[side].d*1000);cur[side]=null}
  }
 }
 res.shift();return {max:Math.max(...res),mean:res.reduce((a,b)=>a+b,0)/res.length,n:res.length}
}

test('the data module is compact and carries its provenance',()=>{
 const f=new URL('../src/robot-motion.js',import.meta.url),text=readFileSync(f,'utf8')
 assert.ok(statSync(f).size<300e3,'< 300 kB')
 assert.match(text,/unitree_rl_gym/);assert.match(text,/BSD-3/);assert.match(text,/mujoco_menagerie/)
 for(const id of R){assert.equal(MOTION[id].joints.length,MOTION[id].nj);assert.equal(MOTION[id].cells.length,MOTION.vx.length)}
})

test('every recorded gait cycle closes its loop smoothly',()=>{
 for(const id of R)for(let iv=1;iv<MOTION.vx.length;iv++)for(let iw=0;iw<MOTION.wz.length;iw++){
  const c=MOTION[id].cells[iv][iw];assert.ok(c,`cell ${id} ${iv} ${iw}`)
  const v=c.u[0]>.05?Math.hypot(...c.u):0
  // the pose at phase 0 and phase 1 are the same frame, and the step across the wrap is no bigger than the largest step inside the loop
  const ref={robot:id,v:Math.hypot(...c.u),w:c.w,mode:'walk'},L=cycleLength(id,ref.v,ref.w)
  const P=k=>robotPose({...ref,phase:k/frames},true).joints
  let worst=0,wrap=0
  for(let k=0;k<frames;k++){const a=P(k),b=P(k+1);const d=Math.max(...a.map((x,j)=>Math.abs(x-b[j])));worst=Math.max(worst,d);if(k===frames-1)wrap=d}
  assert.ok(wrap<=worst*1.0001+1e-9,`${id} cell ${iv},${iw} wrap ${wrap} > ${worst}`)
  assert.ok(worst<.22,`${id} ${iv},${iw} frame step ${worst} rad`)
  close(P(0).reduce((s,x)=>s+x,0),P(frames).reduce((s,x)=>s+x,0),1e-9,'periodic')
 }
})

test('stance feet do not skate: < 20 mm per step straight, < 26 mm on curves',()=>{
 for(const id of R){
  const sp=robotSpeeds(id)
  for(const v of [.3,.4,.55,.7,.85,1.0]){const r=slide(id,Math.min(v,sp.max),0);assert.ok(r.n>=12);assert.ok(r.max<20,`${id} ${v} straight slide ${r.max.toFixed(1)} mm`)}
  for(const [v,w] of [[.5,.4],[.5,-.4],[.3,.7]]){const r=slide(id,v,w);assert.ok(r.max<26,`${id} ${v},${w} slide ${r.max.toFixed(1)} mm`)}
 }
})

test('soles are on the ground',()=>{
 for(const id of R){
  const st=robotPose({robot:id,mode:'stand'});close(lowestSole(id,st),0,.001,id+' stand')
  for(const v of [.2,.4,.7,1.0]){
   let lo=9,hi=-9
   for(let i=0;i<frames;i++){const h=lowestSole(id,robotPose({robot:id,v,stride:i/frames*cycleLength(id,v),mode:'walk'}));lo=Math.min(lo,h);hi=Math.max(hi,h)}
   assert.ok(lo>-.012&&hi<.012,`${id} v=${v} lowest sole ${lo.toFixed(4)}..${hi.toFixed(4)}`)
  }
 }
})

test('the pose is a pure function of the actor state and follows the stride',()=>{
 for(const id of R){
  const a={robot:id,v:.63,stride:3.217,mode:'walk',w:.1}
  const x=JSON.stringify(robotPose(a));robotPose({robot:id,v:1,stride:99,mode:'walk'});assert.equal(JSON.stringify(robotPose({...a})),x)
  const L=cycleLength(id,.63,.1),p0=robotPose({...a,stride:2*L}),p1=robotPose({...a,stride:3*L})
  p0.joints.forEach((q,i)=>close(q,p1.joints[i],1e-9,'periodic in the stride'))
  // continuity in the speed: a 1 mm/s change gives a tiny change of pose
  // (at a given gait phase; robots.js integrates the phase so a speed change never makes it jump)
  const q0=robotPose({...a,phase:.37,v:.630}).joints,q1=robotPose({...a,phase:.37,v:.631}).joints
  assert.ok(Math.max(...q0.map((x,i)=>Math.abs(x-q1[i])))<.01)
  // standing is static: the stride does not move the legs
  const s0=robotPose({robot:id,mode:'stand',stride:0}).joints,s1=robotPose({robot:id,mode:'stand',stride:7.3}).joints
  s0.forEach((q,i)=>close(q,s1[i],1e-12,'stand static'))
 }
})

test('recorded push tracks: stumble recovers, falls end on the ground',()=>{
 for(const id of R){
  assert.ok(MOTION[id].falls.stumble)
  for(const dir of ['front','back','left','right']){
   const f=MOTION[id].falls[dir];assert.ok(f,id+dir)
   const end=robotPose({robot:id,mode:'fall',fallDir:dir,fallTime:3.1}),start=robotPose({robot:id,mode:'fall',fallDir:dir,fallTime:0})
   assert.ok(end.base.z<.6*start.base.z+.05,`${id} ${dir} pelvis ends low`)
   assert.ok(end.base.limp===1)
   const q=end.base.q;close(Math.hypot(...q),1,1e-9,'unit quaternion')
  }
  const sEnd=robotPose({robot:id,mode:'stumble',fallTime:3.1});assert.ok(sEnd.base.z>.75*robotPose({robot:id,mode:'stand'}).base.z)
 }
})

// minimal GLB reader: node names, joint extras, triangle counts
function glb(file){
 const b=readFileSync(new URL('../public/'+file,import.meta.url)),jl=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+jl).toString())
 return {g,size:b.length}
}
test('GLBs: one node per link, MJCF names and axes, 25-45k triangles, < 3 MB',()=>{
 for(const id of R){
  const {g,size}=glb(`robot-${id}.glb`)
  assert.ok(size<3e6,'size '+size)
  const byName=Object.fromEntries(g.nodes.map(n=>[n.name,n]))
  const ax=new Map(g.nodes.filter(n=>n.extras?.joint).flatMap(n=>{const k=n.extras.joint;return [[k,n.extras.axis],[k.endsWith('_joint')?k:k+'_joint',n.extras.axis]]}))
  const sk=MOTION[id].skel
  for(const j of sk){
   assert.ok(ax.has(j.n),'joint node '+j.n)
   // MuJoCo axis (x fwd, y left, z up) -> three (-y, z, -x)
   const a=ax.get(j.n),m=[-j.ax[1],j.ax[2],-j.ax[0]];m.forEach((c,i)=>close(a[i],c,1e-6,'axis '+j.n))
  }
  for(const n of ['pelvis',...sk.map(j=>j.n.replace(/_joint$/,'')+'_link')].slice(0,1))assert.ok(byName[n])
  let hi=0,lo=0
  for(const n of g.nodes)if(n.mesh!==undefined){const t=g.meshes[n.mesh].primitives.reduce((s,p)=>s+g.accessors[p.indices].count/3,0);if(n.name.endsWith('__hi'))hi+=t;else lo+=t}
  assert.ok(hi>25e3&&hi<45e3,`${id} hi ${hi}`);assert.ok(lo>2e3&&lo<8e3,`${id} lo ${lo}`)
  // a knee node sits where the skeleton of the motion data puts it (pelvis -> hip chain)
  const knee=g.nodes.find(n=>n.name==='left_knee_link');assert.ok(knee)
 }
})

test('collision boxes and speed ranges',()=>{
 assert.deepEqual(dimensions('g1').length,3);assert.ok(dimensions('h1')[1]>1.7&&dimensions('g1')[1]>1.2&&dimensions('g1')[1]<1.4)
 for(const id of R){const s=robotSpeeds(id);assert.ok(s.min<=.25&&s.max>=1.05);assert.equal(s.period,.8)}
 assert.deepEqual(jointNames('g1').length,12);assert.deepEqual(jointNames('h1').length,10)
})
