// Limits of the points of a filmed street: from which side and distance a point is drawn. The file below was written by real/export.py.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parseWorld} from '../src/real-splats.js'
import {order,opening,fastOrder} from '../src/real-order.js'
const file='VFNSMUgAAAB7ImNvdW50IjogMywgInNoIjogdHJ1ZSwgImxpbWl0cyI6IHRydWUsICJvYmplY3RzIjogZmFsc2UsICJzdHlsZXMiOiBbXX0AAAAAAAAAAAAAoMAAAIBAAADAQAAAAAAAQACAmZn/////AAAAAAAA//8AAHp6enp6enp6egAAAAAACCAAAAggAAAIIICAgOaAgIDmgICA5gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACBAH8AfwAAAAAAOQCAeQAAAAA='
test('limits written by the pipeline are read as the page needs them',()=>{
 const w=parseWorld(Uint8Array.from(Buffer.from(file,'base64')).buffer);assert.equal(w.n,3)
 const found=[];for(let i=0;i<3;i++)found.push({x:Math.round(w.points[i*3]),aim:[...w.aim.slice(i*3,i*3+3)].map(v=>Math.round(v/127)),cone:w.range[i*2]?(w.range[i*2]-1)/254*180:null,near:w.range[i*2+1]?.25*2**((w.range[i*2+1]-1)/24):0})
 found.sort((a,b)=>a.x-b.x)
 // map: east, north, up; page: east, up, south
 assert.equal(found[0].cone,null);assert.equal(found[0].near,0)
 assert.deepEqual(found[1].aim.map(v=>v+0),[0,0,-1]);assert.ok(Math.abs(found[1].cone-40)<.5);assert.equal(found[1].near,0)
 assert.deepEqual(found[2].aim.map(v=>v+0),[0,1,0]);assert.ok(Math.abs(found[2].cone-90)<.5);assert.ok(Math.abs(found[2].near-8)<.2)
})
test('a world without limits is read as before',()=>{const b=Uint8Array.from(Buffer.from(file,'base64')),t=new TextDecoder().decode(b.slice(8,80)).replace('"limits": true','"limits":false');b.set(new TextEncoder().encode(t),8);const w=parseWorld(b.buffer);assert.equal(w.aim,null);assert.equal(w.n,3)})
test('the page hides a point outside its limits',()=>{const s=fs.readFileSync(new URL('../src/real-splats.js',import.meta.url),'utf8');assert.match(s,/smoothstep\(cone-\.0698,cone\+\.0698/);assert.match(s,/n>30\.\?smoothstep\(\.985,1\.,far\/n\):n>8\.\?smoothstep\(\.96,1\.03,far\/n\):smoothstep\(\.85,1\.1,far\/n\)/)})
// what the film saw from afar only goes within a short way, so that it is never seen as a blur (the modelled bodies take over, src/real-houses.js)
const step=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},leaves=(far,n)=>n>30?step(.985,1,far/n):n>8?step(.96,1.03,far/n):step(.85,1.1,far/n)
test('the sorting leaves out only what the shader would hide anyway',()=>{
 const n=20000,P=new Float32Array(n*3),O=new Uint8Array(n),aim=new Int8Array(n*3),range=new Uint8Array(n*2),out=new Uint32Array(n),key=new Uint16Array(n),eye=[3,1.4,-2],smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647
 for(let i=0;i<n;i++){for(let a=0;a<3;a++)P[i*3+a]=(r()-.5)*[60,8,60][a];const v=[r()-.5,r()-.5,r()-.5],l=Math.hypot(...v);for(let a=0;a<3;a++)aim[i*3+a]=Math.round(v[a]/l*127);range[i*2]=r()<.3?0:1+Math.floor(r()*254);range[i*2+1]=r()<.5?0:1+Math.floor(r()*150);O[i]=r()<.1?1:0}
 const pose=new Float32Array(24);pose.set([1,0,0,0,1,0,0,0,1,0,0,0],12)
 const live=order(P,O,n,eye,pose,out,key,null,-1e9,{aim,range}),drawn=new Set(out.subarray(0,live));let shown=0,kept=0
 for(let i=0;i<n;i++){let k=1;const to=[0,1,2].map(a=>eye[a]-P[i*3+a]),far=Math.hypot(...to);if(!O[i]&&range[i*2]){const c=(range[i*2]-1)/254*Math.PI,A=[...aim.subarray(i*3,i*3+3)];k*=1-smooth(c-.0698,c+.0698,Math.acos(Math.max(-1,Math.min(1,(to[0]*A[0]+to[1]*A[1]+to[2]*A[2])/(far*Math.hypot(...A))))))}
  if(!O[i]&&range[i*2+1])k*=leaves(far,.25*2**((range[i*2+1]-1)/24));if(k>.004){shown++;assert.ok(drawn.has(i),'point '+i+' is missing')}else if(drawn.has(i))kept++}
 assert.ok(shown>5000&&kept<n*.06,`${shown} shown, ${kept} kept without need`);assert.equal(order(P,O,n,eye,pose,out,key),n)
})
test('a street that the film never entered shows only from inside, and the filmed way stays as it was',()=>{
 const gate={x:10,z:0,dx:1,dz:0,from:.5,to:6},n=3,P=new Float32Array([40,1,0, 60,1,2, 0,1,5]),O=new Uint8Array(n),kind=new Uint8Array([1<<1,1<<1|64,0]),aim=new Int8Array(n*3),range=new Uint8Array(n*2),out=new Uint32Array(n),key=new Uint16Array(n)
 const drawn=eye=>[...out.subarray(0,order(P,O,n,eye,null,out,key,null,-1e9,{aim,range,kind,gates:[gate]}))].sort()
 assert.deepEqual(drawn([0,1.4,0]),[1,2]);assert.deepEqual(drawn([30,1.4,1.7]),[0,2]);assert.deepEqual(drawn([13,1.4,0]),[0,1,2]);assert.deepEqual(drawn([30,1.4,40]),[1,2])
 assert.equal(opening(gate,0,0),0);assert.equal(opening(gate,30,1.7),1);const half=opening(gate,13.2,0);assert.ok(half>.3&&half<.7);assert.equal(opening(gate,12,14),0)
 const s=fs.readFileSync(new URL('../src/real-splats.js',import.meta.url),'utf8');assert.match(s,/\(many&64\)!=0\?1\.-open\[gate\]:open\[gate\]/)
})
test('the C++ sorter draws the same points in the right order',async()=>{
 let a=7;const r=()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
 for(const n of [1,7,16,20011]){
  const P=Float32Array.from({length:n*3},()=>(r()-.5)*300),O=Uint8Array.from({length:n},()=>r()<.9?0:1+(r()*3|0)),aim=Int8Array.from({length:n*3},()=>r()*254-127),range=Uint8Array.from({length:n*2},(_,i)=>i%2?(r()<.1?1+r()*200|0:0):(r()<.3?0:1+r()*254|0)),kind=Uint8Array.from({length:n},()=>r()<.7?0:r()<.5?1<<1:(1<<1)|64)
  const pose=new Float32Array(256*12).fill(-1e7);pose.set([0,0,1,0,1,0,-1,0,0,5,1,-8],12);pose.set([1,0,0,0,1,0,0,0,1,-30,0,60],24) // the third road user stays hidden
  for(const limits of [null,{aim,range,kind,gates:[]},{aim,range,kind,gates:[{x:0,z:0,dx:1,dz:0,from:-3,to:1}]}]){
   const F=await fastOrder(P,O,n,limits);assert.ok(F,'WebAssembly with SIMD is there');const out=new Uint32Array(n),key=new Uint16Array(n)
   for(const eye of [[0,1.5,0],[40,2,-3],[-90,6,70]]){
    const live=order(P,O,n,eye,pose,out,key,null,-1e9,limits);assert.equal(F.sort(eye,pose),live);const L=F.list();assert.deepEqual(Uint32Array.from(L).sort(),out.slice(0,live).sort())
    let last=1e9;for(const i of L){let x=P[i*3],y=P[i*3+1],z=P[i*3+2];const o=O[i]*12;if(o){const q=[x,y,z];x=pose[o]*q[0]+pose[o+1]*q[1]+pose[o+2]*q[2]+pose[o+9];y=pose[o+3]*q[0]+pose[o+4]*q[1]+pose[o+5]*q[2]+pose[o+10];z=pose[o+6]*q[0]+pose[o+7]*q[1]+pose[o+8]*q[2]+pose[o+11]}const d=Math.max(.3,Math.hypot(x-eye[0],y-eye[1],z-eye[2]));assert.ok(d<=last*1.0006,'from far to near');last=d}
   }}}
})
test('a filmed car seen from a side that the film never saw is drawn as a model',async()=>{
 const {unfilmed,aloft}=await import('../src/real-world.js')
 // a parked car that points north (h 0); the film drove past on its left and saw its tail and left flank: bearings 180 to 215 degrees
 const a={x:0,z:0,h:0,ground:0,sides:{view:[Math.PI,215/180*Math.PI],near:8}},eye=(bearing,d,y=1.4)=>({x:d*Math.sin(bearing/180*Math.PI),y,z:-d*Math.cos(bearing/180*Math.PI)})
 assert.equal(unfilmed(a,eye(180,20)),false);assert.equal(unfilmed(a,eye(214,9)),false);assert.equal(unfilmed(a,eye(170,20)),false)   // as filmed, and a little beside it
 assert.equal(unfilmed(a,eye(0,20)),true);assert.equal(unfilmed(a,eye(90,20)),true);assert.equal(unfilmed(a,eye(250,20)),true)          // from the front, from the pavement
 assert.equal(unfilmed(a,eye(180,4)),true);assert.equal(unfilmed(a,eye(180,20,14)),true)                                               // much nearer, from a drone
 assert.equal(unfilmed(a,eye(180,20,4.5)),false);assert.equal(unfilmed(a,eye(180,12,4.5),true),true);assert.equal(unfilmed(a,eye(180,36,4.5),true),false)   // chase view: near cars become models, far ones stay film
 assert.equal(aloft(1.5),0);assert.equal(aloft(4),1);assert.ok(aloft(2.8)>.2&&aloft(2.8)<.6)
 assert.equal(unfilmed({...a,h:Math.PI},eye(0,20)),false);assert.equal(unfilmed({...a,sides:undefined},eye(0,20)),false)               // turned round; without a measurement nothing changes
})

test('119: who turns off hands over to the clean models early, who changes the lane keeps the film',async()=>{
 const {parting}=await import('../src/real-world.js'),x=[],z=[],h=[];for(let i=0;i<60;i++){x.push(i);z.push(0);h.push(Math.PI/2)}for(let i=1;i<60;i++){x.push(59);z.push(i);h.push(Math.PI)}
 const ego={x,z,h},at=(a,b,g)=>parting(ego,{x:a,z:b},g),east=Math.PI/2
 assert.equal(at(20,0,east),0);assert.equal(at(20,-3.6,east),0);assert.equal(at(20,-3.6,east-.05),0)   // the filmed way, the next lane, changing the lane
 assert.equal(at(20,-.8,0),0);assert.ok(at(20,-2,0)>.1);assert.equal(at(20,-4,0),1)                    // turning off to the north
 assert.equal(at(20,-3.6,-east),0)                                                                      // driving against the film
 assert.ok(at(63,1,east)>.9)                                                                            // straight on where the film turned
})
test('119: side, rear and very wide cameras show the clean models near the car, a front camera keeps the film',async()=>{
 const {aside}=await import('../src/real-world.js'),x=[],z=[],h=[];for(let i=0;i<60;i++){x.push(i);z.push(0);h.push(Math.PI/2)}
 const ego={x,z,h},at={x:20,z:0},r=Math.PI/180,look=(yaw,fov)=>aside(ego,at,Math.PI/2+yaw*r,fov*r/2)
 assert.equal(look(0,60),0);assert.equal(look(0,75),0);assert.equal(look(8,75),0)                       // front cameras, also in a gentle lane change
 for(const [yaw,fov] of [[55,100],[-55,100],[140,90],[180,100],[0,120]])assert.equal(look(yaw,fov),1)     // side, rear, very wide
})
test('119: far beside the filmed way the clean models lead, not on it, beside it or beyond its end',async()=>{
 const {astray}=await import('../src/real-world.js'),x=[],z=[],h=[];for(let i=0;i<60;i++){x.push(i);z.push(0);h.push(Math.PI/2)}for(let i=1;i<60;i++){x.push(59);z.push(i);h.push(Math.PI)}
 const ego={x,z,h},at=(a,b)=>astray(ego,{x:a,z:b})
 assert.equal(at(20,0),0);assert.equal(at(20,-3.6),0);assert.equal(at(20,3.9),0)      // on the way and in the next lane
 assert.ok(at(20,-6)>0&&at(20,-6)<at(20,-7));assert.equal(at(20,-9.5),1)              // in a side street
 assert.equal(at(-30,0),0);assert.equal(at(59,90),0)                                  // before the start and beyond the end
 assert.ok(at(75,0)>.9)                                                               // straight on where the film turned
})
test('119: a model that stands in for a filmed car has the paint of the film, or the one the user chose',async()=>{
 const {dress}=await import('../src/real-world.js'),a={paint:[.013,.013,.015]},c={look:{model:'cream-hatchback-car',scan:'fabia',paint:a.paint}}
 dress(c,a,undefined);assert.deepEqual(c.look.paint,a.paint)
 const white=[.93,.94,.95];dress(c,a,white);assert.ok(c.look.paint.every(v=>v>.7&&v<.9));assert.equal(c.look.scan,'fabia')
 const was=c.look;dress(c,a,white);assert.equal(c.look,was)                                              // nothing new while nothing changes
 dress(c,a,undefined);assert.deepEqual(c.look.paint,a.paint)                                             // back to the film
})
test('119: the model of a filmed car stands on the road that is drawn, its height in the film stays',async()=>{
 const {floorFor}=await import('../src/real-world.js'),w={land:{height:()=>1.5}}
 assert.equal(floorFor(w,{realId:7,x:0,z:0,ground:1.1,pinned:true}),1.5)                       // drives on the new, smooth street
 assert.equal(floorFor(w,{realId:7,x:0,z:0,ground:1.6,still:true,pinned:true}),1.6)            // parked a little higher, on the kerb
 assert.ok(Math.abs(floorFor(w,{realId:7,x:0,z:0,ground:1.35,still:true})-1.48)<1e-9) // but never sinks in
 assert.equal(floorFor(w,{realId:7,x:0,z:0,ground:1.7,pinned:true}),1.5);assert.equal(floorFor(w,{realId:7,x:0,z:0,ground:7}),7)                           // on a bridge above
 assert.equal(floorFor(w,{realId:7,x:0,z:0,ground:1.1,loose:true}),1.1)
 assert.equal(floorFor(w,{x:0,z:0,ground:1.1}),1.1)
})
test('119: an oncoming car whose points stayed blurred is a model near by and film points far away',async()=>{
 const {unfilmed}=await import('../src/real-world.js'),car={x:0,z:0,h:0,ground:0,sides:{view:[-.3,.3],near:5,soft:60}},eye=d=>({x:0,y:1.3,z:-d})
 assert.equal(unfilmed(car,eye(40)),true);assert.equal(unfilmed(car,eye(80)),false)
 assert.equal(unfilmed({...car,sides:{...car.sides,soft:0}},eye(40)),false)
})
