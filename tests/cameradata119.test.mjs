// The virtual camera data of the real drives: rules that a look at the pictures brought up.
// The parts with a filmed street run only where its files are (public/real or TANI_REAL).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as T from 'three'
import {pathToFileURL} from 'node:url'
import {parseStreet} from '../src/real-street.js'
import {parseHouses} from '../src/real-houses.js'
import {drawSign} from '../src/site-signs.js'
import {unfilmed} from '../src/real-world.js'
const root=process.env.TANI_REAL?pathToFileURL(path.resolve(process.env.TANI_REAL)+'/'):new URL('../public/real/',import.meta.url),has=(id,f)=>fs.existsSync(new URL(id+'/'+f,root)),bytes=p=>{const b=fs.readFileSync(new URL(p,root));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const src=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8')
test('a camera on our own car sees no shadow of a car that is not drawn',()=>{
 assert.match(src('src/real-view.js'),/ownShade:true/);assert.match(src('src/real-view.js'),/if\(api\.ownShade\)add\(e,1\.85,4\.6/);assert.match(src('real/data.mjs'),/st\.ownShade=false/)
})
test('the wet road mirrors in the plane of the road below our car, and reads the picture from the right end',()=>{
 const v=src('src/real-view.js');assert.equal(v.match(/mirrored\(cam\)/g).length,2);assert.doesNotMatch(v,/carSize\.value\[0\]\.z/)
 for(const f of ['src/real-light.js','src/real-splats.js']){const s=src(f);assert.match(s,/textureLod\(mirror,vec2\(s\.x,1\.-s\.y(\+lie)?\)\+/)}
 // the same steps with plain numbers: a lamp above a sloping road and its reflection, seen by the camera and by the mirrored camera
 const V=(...a)=>new T.Vector3(...a),n=V(-.08,1,.05).normalize(),o=V(3,2,-1),cam=new T.PerspectiveCamera(50,1.7,.1,500);cam.position.set(3,3.4,-1);cam.quaternion.setFromEuler(new T.Euler(-.05,.4,.02,'YXZ'));cam.updateMatrixWorld()
 const flip=(p,w)=>p.clone().addScaledVector(n,-2*(w?p.clone().sub(o):p).dot(n)),m=new T.PerspectiveCamera;m.copy(cam);m.position.copy(flip(cam.position,true));const A=[0,1,2].map(i=>flip(V().setFromMatrixColumn(cam.matrixWorld,i),false));A[1].negate();m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(...A));m.updateMatrixWorld()
 for(const lamp of [V(-6,7,-26),V(-2,5,-18)]){const seen=flip(lamp,true).project(cam),read=lamp.clone().project(m);assert.ok(Math.abs(seen.x-read.x)<1e-6&&Math.abs(seen.y+read.y)<1e-6,`${seen.x} ${seen.y}, ${read.x} ${read.y}`)}
})
test('real cars of the film in the camera data: only where plan and scenario both ask for it',()=>{
 const v=src('src/real-view.js');assert.match(v,/asFilmed:false/);assert.match(v,/unseen=a=>api\.asFilmed&&filming&&!a\.still\?/);assert.match(src('real/data.mjs'),/st\.asFilmed=!!\(own&&q\.filmed\)/)
 // from a side that the film never saw a model still stands in
 const a={x:0,z:0,h:0,ground:0,sides:{soft:2,view:[-.6,.6],near:6}},seen=b=>unfilmed(a,{x:Math.cos(b)*20,y:1.4,z:Math.sin(b)*20});let yes=0,no=0;for(let b=0;b<6.28;b+=.1)seen(b)?yes++:no++;assert.ok(no>8&&no<24,'filmed sides: '+no);assert.ok(yes>35)
})
test('no fresh snow lies under a car, so its dark place stays also in winter',()=>{
 assert.match(src('src/real-street.js'),/c\*=1\.-dark;cover\*=1\.-dark;/)
})
test('sign "pass on the right": blue disc, white arrow to the lower right',()=>{
 const calls=[],g=new Proxy({},{get:(t,k)=>k in t?t[k]:(...a)=>{calls.push([k,...a])},set:(t,k,v)=>{t[k]=v;return true}});assert.equal(drawSign(g,'keepRight',100,100),'circle');assert.ok(calls.some(c=>c[0]==='rotate'&&Math.abs(c[1]-Math.PI/4)<1e-9))
})
test('both signs of the traffic island stand on their posts, back to back, and the old picture of the far one is gone',{skip:!has('village','street.bin')},async()=>{
 const f=await parseStreet(bytes('village/street.bin')),S=f.head.signs.filter(s=>s.name==='keepRight');assert.equal(S.length,2);assert.ok(S[0].n[0]*S[1].n[0]<0)
 for(const s of S){let low=1e9,high=-1e9,n=0;for(let i=0;i<f.kind.length;i++)if(f.kind[i]===11&&Math.hypot(f.pos[i*3]-s.p[0],f.pos[i*3+2]-s.p[2])<.35){n++;low=Math.min(low,f.pos[i*3+1]);high=Math.max(high,f.pos[i*3+1])}assert.ok(n>100,'corners of post and back: '+n);assert.ok(high-s.p[1]<.32&&s.p[1]-low>.6&&s.p[1]-low<1.2,`post ${low} to ${high}, middle ${s.p[1]}`)}
})
test('only garden walls and fences are marked to stand behind the film points, never a house or a post',{skip:!has('village','houses.bin')||!has('city','houses.bin')},async()=>{
 for(const [id,min,max] of [['village',2000,6000],['city',500,3000]]){const h=await parseHouses(bytes(id+'/houses.bin'));let n=0,high=0;const I=h.index,m=I.length/3
  for(let t=0;t<m;t++){const a=I[t*3];if(h.turn[a*4+3]===0)continue;n++;let lo=1e9,hi=-1e9;for(let k=0;k<3;k++){const y=h.pos[I[t*3+k]*3+1];lo=Math.min(lo,y);hi=Math.max(hi,y)}if(hi-lo>2.6)high++}
  assert.ok(n>min&&n<max,`${id}: ${n} marked triangles`);assert.equal(high,0,id+': a marked body is higher than a garden wall')}
 assert.match(src('src/real-houses.js'),/foot\.x>0\.&&clean>\.5&&off<40\./)
})
test('every street lamp is one thing: light, head and mast together, never on the road, and the laser meets the same mast',{skip:!has('village','houses.bin')||!has('city','houses.bin')},async()=>{
 const {readShell}=await import('../src/real-solid.js')
 for(const id of ['village','city']){const h=await parseHouses(bytes(id+'/houses.bin')),f=await parseStreet(bytes(id+'/street.bin')),lamps=JSON.parse(new TextDecoder().decode(bytes(id+'/scene.json'))).lamps,shell=readShell(bytes(id+'/shell.bin')),P=h.pos;let masts=0,met=0
  for(const l of lamps){let head=0;const top=[]
   for(let i=0;i<P.length;i+=3){const dy=P[i+1]-l.y,d=Math.hypot(P[i]-l.x,P[i+2]-l.z);if(d<.5&&Math.abs(dy)<.4)head++;if(d<3&&dy>-1.1&&dy<.4&&P[i+1]>-90)top.push(i)}
   if(!head)continue // a light of the film without a drawn lamp
   // the mast: a corner near the top with corners straight below it, 4 m or more
   let foot=null;for(const i of top){for(let j=0;j<P.length;j+=3)if(P[i+1]-P[j+1]>4&&P[i+1]-P[j+1]<11&&Math.hypot(P[i]-P[j],P[i+2]-P[j+2])<.006){foot=[P[j],P[j+1],P[j+2]];break}if(foot)break}
   assert.ok(foot,`${id}: the lamp at ${l.x},${l.z} has a head but no mast`);masts++
   let on=null;for(let t=0;t<f.index.length&&on==null;t+=3){const k=f.kind[f.index[t]];if(k>7)continue;const [a,b,c]=[0,1,2].map(q=>f.index[t+q]*3),V=f.pos,D=(V[b+2]-V[c+2])*(V[a]-V[c])+(V[c]-V[b])*(V[a+2]-V[c+2]);if(Math.abs(D)<1e-9)continue;const u=((V[b+2]-V[c+2])*(foot[0]-V[c])+(V[c]-V[b])*(foot[2]-V[c+2]))/D,v=((V[c+2]-V[a+2])*(foot[0]-V[c])+(V[a]-V[c])*(foot[2]-V[c+2]))/D;if(u>=0&&v>=0&&u+v<=1)on=k}
   assert.notEqual(on,1,`${id}: the lamp at ${l.x},${l.z} stands on the road`)
   for(let i=0;i<shell.pos.length;i+=3)if(Math.hypot(shell.pos[i]-foot[0],shell.pos[i+2]-foot[2])<.25&&shell.pos[i+1]>foot[1]+3){met++;break}}
  assert.ok(masts>=14,`${id}: ${masts} lamps with mast`);assert.ok(met>=9,`${id}: the laser meets ${met} masts`)}
})
test('every traffic light hangs on its mast or on an arm that reaches a mast, and no mast hides it from the driver',{skip:!has('city','houses.bin')},async()=>{
 const h=await parseHouses(bytes('city/houses.bin')),S=JSON.parse(new TextDecoder().decode(bytes('city/scene.json'))).signals,P=h.pos,n=P.length/3,up=Int32Array.from({length:n},(_,i)=>i),top=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i}
 for(let t=0;t<h.index.length;t+=3)for(const k of [1,2])up[top(h.index[t+k])]=top(h.index[t])
 const box=new Map();for(let i=0;i<n;i++){const r=top(i),b=box.get(r)??[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(let a=0;a<3;a++){b[a]=Math.min(b[a],P[i*3+a]);b[a+3]=Math.max(b[a+3],P[i*3+a])}box.set(r,b)}
 const B=[...box.values()].map(b=>({b,w:Math.max(b[3]-b[0],b[5]-b[2]),t:b[4]-b[1],x:(b[0]+b[3])/2,z:(b[2]+b[5])/2})),masts=B.filter(q=>q.t>3&&q.w<.4),arms=B.filter(q=>q.w>1&&q.w<9&&q.t<.5),off=(b,x,z)=>Math.hypot(Math.max(b[0]-x,0,x-b[3]),Math.max(b[2]-z,0,z-b[5]));let on=0,over=0
 for(const s of S)if(!s.mast)for(const q of s.heads??[]){const face=[-Math.sin(q.h),Math.cos(q.h)],near=masts.filter(m=>Math.hypot(m.x-q.x,m.z-q.z)<.45&&m.b[1]<q.y-.5&&m.b[4]>q.y),arm=arms.find(a=>off(a.b,q.x,q.z)<.4&&Math.abs(a.b[1]-q.y)<.6&&masts.some(m=>off(a.b,m.x,m.z)<.1&&m.b[4]>a.b[1]))
  assert.ok(near.length||arm,`the signal at ${q.x},${q.y},${q.z} hangs on nothing`);near.length?on++:over++
  for(const m of near)assert.ok((m.x-q.x)*face[0]+(m.z-q.z)*face[1]<0,`a mast stands in front of the signal at ${q.x},${q.y},${q.z}`)}
 assert.ok(on>=2&&over>=2,`${on} on masts, ${over} on arms`)
 // the light pass repaints walls and masts a little nearer than they are (1.5 % and 4 cm): a signal has to count as nearer still
 const light=/d\*\.985-\.04/,near=[...src('src/real-view.js').matchAll(/ahead\(\w+,(\.\d+)\)/g)].map(m=>+m[1]);assert.match(src('src/real-light.js'),light);assert.equal(near.length,3);for(const by of near)for(const d of [3,10,25,60])assert.ok(d*(1-by)-by*2.4<d*.985-.04)
})
test('no traffic sign floats: each has a post or a wall behind it',{skip:!has('village','houses.bin')||!has('city','houses.bin')},async()=>{
 for(const id of ['village','city']){const h=await parseHouses(bytes(id+'/houses.bin')),f=await parseStreet(bytes(id+'/street.bin'))
  for(const s of f.head.signs){let n=0;for(const P of [h.pos,f.pos])for(let i=0;i<P.length;i+=3)if(P[i+1]<s.p[1]-.6&&Math.hypot(P[i]-s.p[0],P[i+2]-s.p[2])<.45&&(P!==f.pos||f.kind[i/3]===11))n++;assert.ok(n>5,`${id}: the sign ${s.name} at ${s.p.map(v=>v.toFixed(1))} has nothing below it`)}}
})
test('a recording waits only for car models that are really made, and the loading sign waits for every part of the street',()=>{
 // Models were made within 300 m and waited for within 330 m: one parked car in between held every picture for 4 seconds.
 const text=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8'),page=text('view.js'),film=text('real-view.js')
 assert.match(page,/const reach=stage\.reach=/);assert.match(page,/\(a\.x-e\.x\)\*\*2\+\(a\.z-e\.z\)\*\*2>reach\*\*2/)
 assert.match(film.split('const lacking=')[1].split('\n')[0],/<api\.reach\*\*2/);assert.match(film,/reach:\d+/)
 // Without its fine structure the road just in front of the car is white.
 assert.match(page.split('function prepareSite')[1].split('siteLoading??=')[0],/stage\.whole\(\)/)
})
