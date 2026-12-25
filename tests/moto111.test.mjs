import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const dir=new URL('../public/',import.meta.url)
const load=f=>{const b=readFileSync(new URL(f,dir));assert.equal(b.readUInt32LE(0),0x46546c67);const n=b.readUInt32LE(12);return {j:JSON.parse(b.slice(20,20+n).toString()),size:b.length,buf:b}}
const tris=j=>{let t=0;for(const m of j.meshes)for(const p of m.primitives)t+=(p.indices!=null?j.accessors[p.indices].count:j.accessors[p.attributes.POSITION].count)/3;return t}
const mul=(a,b)=>{const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
const local=n=>{const [qx,qy,qz,qw]=n.rotation||[0,0,0,1],[x,y,z]=n.translation||[0,0,0],[sx,sy,sz]=n.scale||[1,1,1]
 return [(1-2*(qy*qy+qz*qz))*sx,2*(qx*qy+qz*qw)*sx,2*(qx*qz-qy*qw)*sx,0,2*(qx*qy-qz*qw)*sy,(1-2*(qx*qx+qz*qz))*sy,2*(qy*qz+qx*qw)*sy,0,2*(qx*qz+qy*qw)*sz,2*(qy*qz-qx*qw)*sz,(1-2*(qx*qx+qy*qy))*sz,0,x,y,z,1]}
const world=j=>{const W=new Map(),par=new Map();j.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>par.set(c,i)))
 const w=i=>{if(W.has(i))return W.get(i);const l=local(j.nodes[i]);const r=par.has(i)?mul(w(par.get(i)),l):l;W.set(i,r);return r};return i=>w(i).slice(12,15)}
const named=(j,k)=>j.nodes.findIndex(n=>n.name===k)
const VEH={'moto-naked':1.5,'moto-sport':1.5,'moto-scooter':1.5,'moto-escooter':1.5}
for(const [f,mb] of Object.entries(VEH)){
 test(f+' parses, has the named nodes, size and triangle budget',()=>{
  const {j,size}=load(f+'.glb')
  assert.ok(size<mb*1e6,'size '+size)
  const t=tris(j);assert.ok(t>=25000&&t<=60000,'tris '+t)
  for(const k of ['wheel_rear','wheel_front','steering','seat','grip_l','grip_r','peg_l','peg_r'])assert.ok(named(j,k)>=0,k)
  const steer=named(j,'steering'),wf=named(j,'wheel_front')
  assert.ok((j.nodes[steer].children||[]).includes(wf),'front wheel is a child of steering')
  assert.ok(j.materials.some(m=>m.name==='frame'),'frame material')
  assert.ok(!j.extensionsRequired||j.extensionsRequired.every(e=>e==='KHR_mesh_quantization'||e==='KHR_texture_transform'),'no draco/ktx')
  const W=world(j),p=k=>W(named(j,k))
  const wr=p('wheel_rear'),wfp=p('wheel_front'),s=p('seat'),gl=p('grip_l'),gr=p('grip_r'),pl=p('peg_l'),pr=p('peg_r')
  assert.ok(wr[2]>0&&wfp[2]<0,'rear +Z, front -Z')
  assert.ok(Math.abs(wr[2]-wfp[2])>1&&Math.abs(wr[2]-wfp[2])<2.2,'wheelbase')
  assert.ok(wr[1]>.15&&wr[1]<.45&&wfp[1]>.15&&wfp[1]<.45,'axle height')
  assert.ok(s[1]>.6&&s[1]<1.05,'seat height')
  assert.ok(gl[0]<0&&gr[0]>0&&Math.abs(gl[0]+gr[0])<.16,'grips mirrored')
  assert.ok(gl[2]<s[2]&&gl[1]>s[1]-.05,'grips ahead of and above the seat')
  assert.ok(pl[1]<s[1]-.3&&pr[1]<s[1]-.3,'pegs below the seat')
  assert.ok(pl[0]<0&&pr[0]>0)
 })}
for(const [f,w0,w1] of [['helmet-bike',.17,.25],['helmet-moto',.2,.3]])test(f+' parses, size and triangle budget, origin at head centre',()=>{
 const {j,size}=load(f+'.glb')
 assert.ok(size<400e3,'size '+size)
 const t=tris(j);assert.ok(t>=3000&&t<=10500,'tris '+t)
 assert.ok(j.materials.some(m=>m.name==='frame'))
 const pos=j.accessors.filter((a,i)=>j.meshes.some(m=>m.primitives.some(p=>p.attributes.POSITION===i)))
 const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
 for(const a of pos)for(let c=0;c<3;c++){mn[c]=Math.min(mn[c],a.min[c]);mx[c]=Math.max(mx[c],a.max[c])}
 const w=mx[0]-mn[0];assert.ok(w>w0&&w<w1,'width '+w)
 assert.ok(mn[2]<-.05&&mx[2]>.0,'front towards -Z')
 assert.ok(mn[1]<0&&mx[1]>0&&Math.abs(mn[0]+mx[0])<.02,'centred')
})
test('bike pedals sit on the crank arms',()=>{
 for(const f of ['bike-city','bike-race']){const {j}=load(f+'.glb'),W=world(j)
  const c=named(j,'crank');assert.ok(c>=0)
  for(const k of ['pedal_l','pedal_r']){const i=named(j,k);assert.ok(i>=0)
   const d=Math.hypot(...W(i).map((v,q)=>v-W(c)[q]));assert.ok(d>.1&&d<.22,f+' '+k+' '+d)}}
})
