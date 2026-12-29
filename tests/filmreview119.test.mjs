// What a viewer noticed in the first film of the real drives, as rules: wheels turn, feet stand still on the ground, a queue waits at red,
// lines and signs are drawn exactly, rear lamps are red. The parts with a filmed street run only where its files are (public/real or TANI_REAL).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {loadReal,redLines,vary,blocked,floorFor,cleanShare} from '../src/real-world.js'
import {createSim,step,pilot,zones} from '../src/sim.js'
import {takeWheel} from '../src/site.js'
import {parseStreet} from '../src/real-street.js'
const root=process.env.TANI_REAL?pathToFileURL(path.resolve(process.env.TANI_REAL)+'/'):new URL('../public/real/',import.meta.url),has=(id,f='street.bin')=>fs.existsSync(new URL(id+'/'+f,root))
const get=async(p,k)=>{const b=fs.readFileSync(new URL(p,root));return k==='json'?JSON.parse(b):b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)},wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),STILL={steer:0,throttle:0,brake:0}
const drive=async(id,start,turn='straight')=>{await loadReal(id,get);const s=createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:true,start}});for(let i=0;i<20;i++)step(s,STILL);takeWheel(s);s.site.turn=turn;return s}
for(const [id,start] of [['city',17],['village',9]])test('free drive, '+id+': wheels turn with the way, steps fit the way, nobody jumps',{skip:!has(id)},async()=>{
 const s=await drive(id,start),cars=new Map,people=new Map;let rolled=0,walked=0
 for(let i=0;i<60*12;i++){step(s,pilot(s));if(i<90)continue // the change from the film to free traffic is over
  for(const c of s.cars){if(c.kind==='cyclist'||!c.roll)continue;const o=cars.get(c.id),way=o?Math.hypot(c.x-o.x,c.z-o.z):0;if(o&&way>.02){const turned=c.roll[0]-o.roll;assert.ok(turned>.55*way&&turned<1.6*way,`${c.realId}: ${turned.toFixed(3)} m rolled on ${way.toFixed(3)} m`);rolled+=way;assert.ok(way<.9,`${c.realId} jumps ${way.toFixed(2)} m`)}cars.set(c.id,{x:c.x,z:c.z,roll:c.roll[0]})}
  for(const p of s.people){if(p.stride==null)continue;const o=people.get(p.id),way=o?Math.hypot(p.x-o.x,p.z-o.z):0;if(o){assert.ok(way<.12,`person ${p.realId} moves ${way.toFixed(2)} m in one step of the clock`);o.way+=way;o.steps+=Math.abs(p.stride-o.stride);walked+=way;Object.assign(o,{x:p.x,z:p.z,stride:p.stride})}else people.set(p.id,{x:p.x,z:p.z,stride:p.stride,way:0,steps:0})}}
 assert.ok(rolled>200,'cars were on the way: '+rolled.toFixed(0)+' m')
 if(id==='city')assert.ok(walked>10,'people were on the way: '+walked.toFixed(0)+' m')
 // a double step (one turn of the gait) covers 0.75 to 1.6 m: feet that stand do not slide
 const long=[...people.values()].filter(o=>o.way>4).map(o=>o.way/o.steps);for(const q of long)assert.ok(q>.12&&q<.26,'way for each radian of the step: '+q.toFixed(3))
})
for(const id of ['city','village'])test('free drive, '+id+': no two cars stand in each other and ours touches nobody, also with random changes',{skip:!has(id)},async()=>{
 await loadReal(id,get);const {sin,cos,abs,hypot}=Math,corner=(c,i,j)=>[c.x+sin(c.h)*c.l/2*i+cos(c.h)*c.w/2*j,c.z-cos(c.h)*c.l/2*i+sin(c.h)*c.w/2*j],inside=(p,b)=>{const x=p[0]-b.x,z=p[1]-b.z;return abs(x*sin(b.h)-z*cos(b.h))<b.l/2-.15&&abs(x*cos(b.h)+z*sin(b.h))<b.w/2-.15},hit=(a,b)=>[-1,0,1].some(i=>[-1,0,1].some(j=>inside(corner(a,i,j),b)||inside(corner(b,i,j),a)))
 for(const seed of [0,1,3,4,7]){const s=createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:true}}),S=s.world.real.scene;if(seed)Object.assign(s.site.real.edits,vary(s,seed,['filmed']).edits);else takeWheel(s)
  for(let i=0;i<60*(S.duration-1);i++){if(s.site.real.replay&&blocked(s))takeWheel(s);step(s,s.site.real.replay?STILL:pilot(s));if(i%10||s.site.real.replay)continue;const L=s.cars.filter(c=>!c.hidden)
   for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++)if(!(L[a].still&&L[b].still)&&hypot(L[a].x-L[b].x,L[a].z-L[b].z)<9)assert.ok(!hit(L[a],L[b]),`change ${seed}, second ${s.site.real.t.toFixed(1)}: ${L[a].realId??'new'} and ${L[b].realId??'new'}`)}
  assert.equal(s.contacts,0,'contact of our car in change '+seed)}
})
test('calm ways stay where the film saw a near car, and never slide sideways',{skip:!has('city')},async()=>{
 for(const id of ['village','city']){const {scene:S}=await loadReal(id,get),land=createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:false}}).world.land;for(const a of S.actors)if(a.calm&&a.path&&a.kind!=='person'&&!a.still){const p=a.calm,e=S.ego,at=(q,t,k)=>{let i=0;while(i<q.t.length-2&&q.t[i+1]<t)i++;const u=Math.min(1,Math.max(0,(t-q.t[i])/(q.t[i+1]-q.t[i])));return q[k][i]+(q[k][i+1]-q[k][i])*u}
  for(let i=1;i<p.t.length;i++){const d=p.t[i]-p.t[i-1],vx=(p.x[i]-p.x[i-1])/d,vz=(p.z[i]-p.z[i-1])/d,v=Math.hypot(vx,vz),side=Math.abs(vx*Math.cos(p.h[i])+vz*Math.sin(p.h[i]));if(v>2)assert.ok(side<.24*v+.25,/* the middle of a car runs to the side in a tight bend: 13 degrees with a radius of 6 m */`${id} ${a.id}: ${side.toFixed(2)} m/s to the side at ${v.toFixed(1)} m/s, second ${p.t[i]}`)
   const near=Math.hypot(p.x[i]-at(e,p.t[i],'x'),p.z[i]-at(e,p.t[i],'z'));const X=at(a.path,p.t[i],'x'),Z=at(a.path,p.t[i],'z'),wide=a.kind==='truck'?1.15:.8,onRoad=[-wide,wide].every(k=>land.kind(X+Math.cos(p.h[i])*k,Z+Math.sin(p.h[i])*k)===1) /* a box cut off by the edge of the picture stands on the pavement */;if(near<18&&a.id!==88&&p.t[i]<a.seen[1]&&onRoad)assert.ok(Math.hypot(p.x[i]-at(a.path,p.t[i],'x'),p.z[i]-at(a.path,p.t[i],'z'))<.7,`${id} ${a.id} moved at ${near.toFixed(0)} m`)}}}
})
test('the queue under the bridge stands at red in its lanes and starts one after the other',{skip:!has('city')},async()=>{
 const s=await drive('city',17),of=id=>s.cars.find(c=>c.realId===id),start={};let red=0,near=1e9
 for(let i=0;i<60*18;i++){step(s,pilot(s));const t=s.site.real.t;for(const id of [34,38,42]){const c=of(id);if(!c)continue;if(redLines(s).length&&t<26){red++;assert.ok(c.v<.6,`${id} moves with ${c.v.toFixed(1)} m/s at red`)}if(start[id]==null&&c.v>1)start[id]=t}
  const q=[34,38,42,49].map(of).filter(Boolean);for(let a=0;a<q.length;a++)for(let b=a+1;b<q.length;b++){const h=q[a].h,dx=q[b].x-q[a].x,dz=q[b].z-q[a].z,f=Math.abs(dx*Math.sin(h)-dz*Math.cos(h)),r=Math.abs(dx*Math.cos(h)+dz*Math.sin(h));near=Math.min(near,Math.max(f-4.2,r-1.8))}}
 assert.ok(red>500);assert.ok(near>.2,'smallest space between two of them: '+near.toFixed(2)+' m');const t=Object.values(start).sort((a,b)=>a-b);assert.equal(t.length,3);assert.ok(t[0]>=27&&t[2]-t[0]>.4,'they start at '+t.map(v=>v.toFixed(1)))
})
test('the oncoming van keeps to its own half of the road',{skip:!has('city')},async()=>{
 const s=await drive('city',17);let seen=0;for(let i=0;i<60*8;i++){step(s,pilot(s));const v=s.cars.find(c=>c.realId===49);if(!v||v.v<2)continue;const p=s.world.net.nearestLane?.(v.x,v.z,v.h,6,null);if(!p)continue;seen++;assert.ok(Math.abs(wrap((p.h??v.h)-v.h))<.5,'against the lane at '+v.x.toFixed(0)+' '+v.z.toFixed(0))}assert.ok(seen>60)
})
for(const id of ['city','village'])test('clean street, '+id+': whole file, exact lines, signs from the catalogue',{skip:!has(id)},async()=>{
 const f=await parseStreet(await get(id+'/street.bin')),h=f.head,up=[0,0];assert.equal(f.index.length,h.triangles*3);assert.ok(f.index.every(i=>i<h.corners));assert.ok(f.pos.every(Number.isFinite))
 for(let i=0;i<h.corners;i++)if(f.kind[i]<9)f.turn[i*3+1]>88?up[0]++:up[1]++;assert.ok(up[1]/up[0]<.02,'surfaces that do not look up: '+up[1])
 // a line is a distance field: inside a tile the value rises by no more than its own step for each dot, so an edge is one clean line
 let steps=0,jumps=0;const T=h.tile;for(let k=0;k<h.tiles;k+=3)for(let y=8;y<T-8;y+=5)for(let x=8;x<T-9;x++){const a=f.tiles[(k*T*T+y*T+x)*4],b=f.tiles[(k*T*T+y*T+x+1)*4];if(a>0&&a<255&&b>0&&b<255){steps++;if(Math.abs(a-b)>h.dot/h.paint*127.5*1.5+2)jumps++}}assert.ok(steps>1e3&&jumps/steps<.004,`${jumps} jumps in ${steps}`)
 assert.ok(h.signs.length>=5);const signs=fs.readFileSync(new URL('../src/site-signs.js',import.meta.url),'utf8');for(const s of h.signs){assert.ok(Math.abs(Math.hypot(...s.n)-1)<.01);assert.ok(s.w>.2&&s.w<1.2);assert.match(signs,new RegExp('  '+s.name+':'),s.name+' is in the catalogue')}
})
test('feet and wheels stand on the clean street: the height map is the same surface',{skip:!has('city')},async()=>{
 const f=await parseStreet(await get('city/street.bin')),D=await loadReal('city',get),s=createSim(zones.findIndex(z=>z.site==='real:city'),{egoModel:'q4',real:{replay:true,start:5}}),land=s.world.land,off=[];for(let i=0;i<f.head.corners;i+=7)if(f.kind[i]===1)off.push(Math.abs(land.height(f.pos[i*3],f.pos[i*3+2])-f.pos[i*3+1]));off.sort((a,b)=>a-b);assert.ok(D&&off[off.length>>1]<.02&&off[Math.floor(off.length*.98)]<.09,`middle ${off[off.length>>1]?.toFixed(3)}, 98 % ${off[Math.floor(off.length*.98)]?.toFixed(3)}`)
})
test('every car of the traffic has red rear lamps, in all three levels of detail',()=>{
 const src=fs.readFileSync(new URL('../src/cars-catalog.js',import.meta.url),'utf8')
 for(const key of ['fabia','astra','sprinter','fiat500','rs6','eclass']){const b=fs.readFileSync(new URL('../public/car-'+key+'.glb',import.meta.url)),J=JSON.parse(b.subarray(20,20+b.readUInt32LE(12))),at=J.meshes.filter(m=>/^(mid_|far_)?lamp_rear/.test(m.name));assert.ok(at.length>=2,key+' has '+at.map(m=>m.name))
  const half=+src.match(new RegExp('"key":"'+key+'".*?"size":\\[[\\d.]+,[\\d.]+,([\\d.]+)\\]'))[1]/2;for(const m of at)for(const p of m.primitives){const a=J.accessors[p.attributes.POSITION];if(a.componentType!==5126||a.normalized)continue;assert.ok(a.max[2]>half*.6&&a.max[2]<half*1.15&&a.min[1]>.3,`${key} ${m.name}: ${a.min} to ${a.max}`)}}
})
test('night: the glow sits on the lamps of the model, and our beam lights the car ahead',()=>{
 const src=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8')
 assert.match(src('cars.js'),/u\.spots=\{front:/);assert.match(src('view.js'),/stage\.lampsOf=/);assert.match(src('real-view.js'),/api\.lampsOf\?\.\(u\)/)
 assert.match(src('view.js'),/street&&stage\.dark \? stage\.dark : 1-day/)
 // the road under the low beam gets no bright blob near the car: light at 5, 10, 20 and 30 m falls evenly
 const E=d=>{const y=.68/Math.hypot(d,.68);return 9/(1+y*y*494)*2.2/(d*d+.46+30)*(y+.06)},q=[5,10,20,30].map(E);for(let i=1;i<4;i++)assert.ok(q[i]<q[i-1]*1.05&&q[i]>q[i-1]*.4,q.join(' '))
})
test('parked cars stand with their wheels on the drawn street',{skip:!has('city')||!has('village')},async()=>{
 for(const id of ['city','village']){await loadReal(id,get);const s=createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:false}}),land=s.world.land;let n=0
  for(const a of s.world.real.scene.actors)if(a.stand2){const [y,p,r]=a.stand2,h=a.h;n++
   for(const f of [1.3,-1.3])for(const k of [.78,-.78]){const x=a.x+Math.sin(h)*f+Math.cos(h)*k,z=a.z-Math.cos(h)*f+Math.sin(h)*k,gap=y+Math.tan(p)*f+Math.tan(r)*k-land.height(x,z);assert.ok(Math.abs(gap)<.14,id+' '+a.id+': '+gap.toFixed(2)+' m')}}
  assert.ok(n>5)}
})
test('no filmed car drives over a kerb or a traffic island',{skip:!has('city')||!has('village')},async()=>{
 for(const id of ['city','village']){await loadReal(id,get);const s=createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:false}}),land=s.world.land;let n=0
  for(const a of s.world.real.scene.actors){const p=a.calm;if(!p||a.still||a.kind==='person'||a.kind==='bike'||id==='city'&&a.id===1/* the film shows how it leaves the road and parks */)continue;n++;let off=0
   for(let i=0;i<p.t.length;i++){const h=p.h[i],F=[Math.sin(h),-Math.cos(h)];if(p.t[i]<0||land.kind(p.x[i],p.z[i])!==1&&land.kind(p.x[i]+F[0]*9,p.z[i]+F[1]*9)!==1)continue /* past the end of the drawn street */
    for(const f of [1.3,-1.3])for(const k of [.7,-.7])if(land.kind(p.x[i]+F[0]*f+Math.cos(h)*k,p.z[i]+F[1]*f+Math.sin(h)*k)!==1){off++;break}}
   assert.ok(off<=6,id+' '+a.id+': '+off+' places with a wheel off the carriageway')}
  assert.ok(n>5)}
})
test('cars that drive on after their filmed track keep off islands too',{skip:!has('village')},async()=>{
 const s=await drive('village',5),L=s.world.land;let off=0,n=0
 for(let i=0;i<60*14;i++){step(s,pilot(s));if(i%6)continue;for(const a of s.cars){if(a.hidden||a.still||a.kind!=='car')continue;const F=[Math.sin(a.h),-Math.cos(a.h)];if(L.kind(a.x+F[0]*9,a.z+F[1]*9)!==1)continue;n++;for(const f of [1.3,-1.3])for(const k of [.72,-.72])if(L.kind(a.x+F[0]*f+Math.cos(a.h)*k,a.z+F[1]*f+Math.sin(a.h)*k)!==1)off++}}
 assert.ok(n>200);assert.equal(off,0)
})
test('our own car keeps its wheels off kerbs and islands, straight on and in every turn',{skip:!has('city')||!has('village')},async()=>{
 for(const [id,start,turn] of [['village',9,'right'],['village',17,'right'],['village',17,'left'],['village',27,'straight'],['city',9,'straight'],['city',17,'left']]){const s=await drive(id,start,turn),L=s.world.land;let off=0
  for(let i=0;i<60*16;i++){step(s,pilot(s));const e=s.ego,F=[Math.sin(e.h),-Math.cos(e.h)];if(i%6===0)for(const f of [1.38,-1.38])for(const k of [-.78,.78])if(L.kind(e.x+F[0]*f+Math.cos(e.h)*k,e.z+F[1]*f+Math.sin(e.h)*k)!==1)off++}
  assert.equal(off,0,`${id} from second ${start}, ${turn}`);assert.equal(s.contacts,0)}
})
test('every car darkens the drawn ground under itself; no flat sheet that a slope could hide',()=>{
 const src=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8'),g=src('real-street.js')
 assert.match(g,/uniform vec4 cars\[32\],carSize\[32\];uniform int carCount/);assert.match(g,/c\*=1\.-dark/);assert.match(src('view.js'),/patches\(ego,!\(street&&stage\.tidy>\.5\)\)/)
 assert.match(src('real-view.js'),/const q=poseOf\(a\);add\(q,q\.w\?\?1\.8/) // at the place where the model is drawn, also in changed weather
})
test('people who stand in the film stand exactly on the drawn ground',()=>{
 const w={land:{height:()=>6.40}},high={x:0,z:0,realId:87,still:true,ground:6.58},low={...high,ground:6.1}
 assert.equal(floorFor(w,high,true),6.40);assert.equal(floorFor(w,low,true),6.40) // two people of the city film hung 16 and 19 cm in the air before
 assert.equal(floorFor(w,high),6.58) // the exact replay keeps the height of the film
 const src=fs.readFileSync(new URL('../src/view.js',import.meta.url),'utf8');assert.match(src,/floorFor\(sim\.world,g\|\|a,stage\.tidy>\.5\)/)
})
test('the halo of a car lamp shows only to the side where the lamp shines',()=>{
 const src=fs.readFileSync(new URL('../src/cars.js',import.meta.url),'utf8');assert.match(src,/new T\.Sprite\(beam\(hex,op,z\)\)/);assert.match(src,/scale\*=smoothstep\(\.08,\.45,dot\(normalize\(modelMatrix\[2\]\.xyz\)/)
 const three=fs.readFileSync(new URL('../vendor/three.module.min.js',import.meta.url),'utf8');assert.ok(three.includes('vec2 alignedPosition =')) // the place in the shader of three.js where the rule goes in
 assert.match(fs.readFileSync(new URL('../src/real-view.js',import.meta.url),'utf8'),/f=facing\(own_\(x,y\+p\[1\],z\)/)
})

test('taking the wheel in another weather never brings the old ground back',()=>{
 assert.equal(cleanShare(true,0),0,'the exact replay shows the film');assert.equal(cleanShare(true,1),1,'another weather shows the drawn street')
 for(let t=5;t<7;t+=1/30)assert.equal(cleanShare(false,1,{t,taken:5}),1,'and it stays when somebody takes the wheel')
 let last=0;for(let t=5;t<7;t+=1/30){const s=cleanShare(false,0,{t,taken:5});assert.ok(s>=last&&s<=1);last=s}assert.equal(last,1);assert.equal(cleanShare(false,0,{}),1)
})
