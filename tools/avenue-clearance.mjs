// Run from the project root with node tools/avenue-clearance.mjs.
// CPU-only triangle audit and candidate search. No browser, renderer, or GPU.
// The baseline is the original avenue layout (s+2), even after a layout change.
// Mirrored world.js placement code MUST be kept in sync if its RNG consumption,
// fixture dimensions or city street grid change. Geometry comes from grove().
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import * as T from 'three'
import {lampStation} from '../src/plane-trees.js'
import {at,crosses,delta,random,town,width} from '../src/sim.js'

// models.js creates CanvasTextures on import. The CPU test needs no pixels.
globalThis.document={createElement:()=>({getContext:()=>({
 createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
})})}
const {grove}=await import('../src/orchard.js')
const {PI,abs,min}=Math
const centerBox=(x,y,z,w,h,d)=>new T.Box3(
 new T.Vector3(x-w/2,y-h/2,z-d/2),new T.Vector3(x+w/2,y+h/2,z+d/2))
function layout(compactCorners){
 const rng=random(992),geom={},plants=[],blocks=[],posts=[],bins=[]
 const trees=grove({wood:null,crown:null},geom,(key,m,x,y,z,w,h,d,a)=>{
  if(key==='plane')return
  const transform=new T.Matrix4().compose(new T.Vector3(x,y,z),
    new T.Quaternion().setFromEuler(new T.Euler(0,a,0,'YXZ')),new T.Vector3(w,h,d))
  // InstancedMesh stores a float32 matrix.
  transform.fromArray(Float32Array.from(transform.elements))
  plants.push({key,transform,side:Math.sign(x),s:Math.round(-z),leaf:key.startsWith('canopy'),avenue:Number(key.at(-1))>=3})
 },{affect(){}})
 const intersection=(s,r)=>crosses.some(c=>abs(delta(s,c))<r)
 for(const side of [-1,1]){
  // Match the RNG consumption of buildings, tree(), parking decisions, towers.
  for(const [start,end] of [[-247,-102],[-81,50],[70,176],[196,298]]){
   const count=Math.round((end-start)/17)
   for(let i=0;i<count;i++){
    const w=(end-start)/count,s=start+(i+.5)*w
    const x=side*(22.62+rng()*.86),rise=12.65+rng()*4.52
    rng()
    const id=Math.round((s+240)/17)+(side<0?5:0),type=[0,5,2,1,6,3,4,7][id%8]
    const h=type>5?9.73+rise*.091:rise
    blocks.push(centerBox(x,h*.5+.131,-s,15.4,h,w-.052))
   }
  }
  for(let s=-224;s<290;s+=15){
   if(intersection(s,12))continue
   const corner=compactCorners&&[-104,-74,46,76].includes(s),u=rng()
   const d=side*(corner?11.8+u*.34:(intersection(s,19)?13.85:11.2)+u*.78),h=8.9+rng()*4
   rng()
   const a=rng()*PI,w=h*(.68+rng()*.22),p=at(s,d)
   const k=Math.floor(abs(s*1.47+d*8.01))%3,bay=corner||d>0&&abs(s-33)<10
   assert.ok(p.x===d&&abs(p.z+s)<1e-8&&town(s))
   trees.plant(k,p.x,.135,p.z,bay?4.21:w*.86,bay?7.68:h,a,true,!bay&&abs(d)<13)
   if((s+224)%30===0)posts.push({side,s})
   else if(!intersection(s-1.8,11.1)){
    bins.push({side,s:s-1.8})
    if(!intersection(s-3.23,11.1)&&(s+224+side*15)%60===0)bins.push({side,s:s-3.229})
   }
  }
  for(let s=-225;s<292;s+=6)if(!intersection(s,15))rng()
  for(let i=0;i<40;i++){
   rng()
   const z=-410+rng()*730
   if(intersection(-z,18))continue
   rng();rng()
  }
 }
 assert.equal(plants.length,124)
 assert.equal(posts.length,34)
 const signs=[
  ['board',centerBox(5.31,6.32,-33,5.788,2.58,.13)],
  ['boardFace',centerBox(5.31,6.32,-32.92,5.72,2.52,.001)],
  ['arm',centerBox(6.305,7.085,-33.32,7.71,.245,.28)],
  ['mast',centerBox(10.16,3.63,-33,.286,7.26,.286)]
 ]
 for(const s of [21,234])signs.push(['speed'+s,centerBox(width(s)+2.72,2.884,.085-s,.886,.886,.001)])
 for(const c of crosses)for(const d of [-1,1]){
  const z=at(c).z+d*10.91
  signs.push(['trafficArm',centerBox(d*6.37,6.2,z,7.31,.119,.14)],
   ['trafficMast',centerBox(d*9.98,3.13,z,.186,6.26,.186)],
   ['trafficHigh',centerBox(d*3.1,5.56,z,.55,1.43,.425)],
   ['trafficLow',centerBox(d*9.74,2.81,z,.55,1.43,.425)])
 }
 const round=n=>+n.toFixed(5)
 const triangles=[],facade=[],minimum={},clipped={},closest={},intersections={},paddedSignalHits={}
 let count=0
 for(const plant of plants){
  const {key,transform,leaf,side,s,avenue}=plant
  const type=(avenue?'avenue':'other')+(leaf?'Foliage':'Wood')
  const g=geom[key],p=g.attributes.position,I=g.index.array
  const vs=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(transform))
  const whole=new T.Box3().setFromPoints(vs)
  const localWalls=blocks.filter(b=>whole.intersectsBox(b))
  const localSigns=signs.filter(([,b])=>whole.intersectsBox(b))
  const nearSignals=signs.filter(([k])=>k.startsWith('traffic')).map(([k,b])=>[k,b.clone().expandByScalar(.20)]).filter(([,b])=>whole.intersectsBox(b))
  const lanes=[2,5.5,7.6,9.7]
  const limits=minimum[type]??={},cut=clipped[type]??={}
  for(const v of vs){
   for(const a of lanes)if(abs(v.x)<=a&&v.y<(limits[a]?.y??Infinity))
    limits[a]={y:round(v.y),s,side}
   for(const [name,b] of signs.slice(0,4)){
    const d=b.distanceToPoint(v)
    if(d<(closest[name]?.m??Infinity))closest[name]={m:round(d),s,side,type}
   }
  }
  let wallHits=0
  for(let i=0;i<I.length;i+=3){
   count++
   const tri=new T.Triangle(vs[I[i]],vs[I[i+1]],vs[I[i+2]])
   const box=new T.Box3().setFromPoints([tri.a,tri.b,tri.c])
   // A triangle clipped to a strip has its lowest point at an original
   // vertex or a linear edge/strip intersection. Include both explicitly.
   for(const a of lanes){
    if(box.min.x>a||box.max.x< -a)continue
    let low=Infinity
    const edge=(p,q)=>{
     if(abs(p.x)<=a)low=min(low,p.y)
     for(const boundary of [-a,a])if((p.x-boundary)*(q.x-boundary)<0)
      low=min(low,p.y+(q.y-p.y)*(boundary-p.x)/(q.x-p.x))
    }
    edge(tri.a,tri.b);edge(tri.b,tri.c);edge(tri.c,tri.a)
    if(low<(cut[a]?.y??Infinity))cut[a]={y:round(low),s,side}
   }
   for(const [name,b] of nearSignals)if(b.intersectsBox(box)&&b.intersectsTriangle(tri))
    paddedSignalHits[name]=(paddedSignalHits[name]??0)+1
   for(const [name,b] of localSigns)if(b.intersectsBox(box)&&b.intersectsTriangle(tri))
    intersections[name]=(intersections[name]??0)+1
   if(localWalls.some(b=>b.intersectsBox(box)&&b.intersectsTriangle(tri)))wallHits++
   // Conservative broad phase for lamp queries only, including padding.
   if(box.min.y<=9&&box.max.x>=-11.65&&box.min.x<=11.65&&(box.min.x<=-7.5||box.max.x>=7.5))
    triangles.push({tri,box,leaf})
  }
  if(wallHits)facade.push({s,side,type,triangles:wallHits})
 }
 // All lamp placements keep x, height and horizontal reach. Tilted arm is a
 // conservative AABB. Include the sign carried by the same pole and its rails.
 function volumes({s,side},offset){
  const x=side*10.38,z=-s-offset,permit=(s+224)%60===0
  return {
   mast:centerBox(x,4.27,z,.168,8.52,.168),
   base:centerBox(x,.91,z,.286,1.8,.286),
   arm:centerBox(x-side*.87,8.5,z,1.892,.26,.092),
   head:centerBox(x-side*2.03,8.61,z,1.06,.134,.37),
   luminous:centerBox(x-side*2.03,8.524,z,.871,.033,.33),
   plaque:permit?centerBox(x,2.945,z,.589,.873,.075):centerBox(x+side*.515,4.185,z,.959,1.223,.075)
  }
 }
 function score(local,post,offset,margin){
  const parts=volumes(post,offset)
  const hits={wood:0,foliage:0,parts:{}}
  for(const [key,b] of Object.entries(parts)){
   b.expandByScalar(margin)
   for(const t of local)if(b.intersectsBox(t.box)&&b.intersectsTriangle(t.tri)){
    const kind=t.leaf?'foliage':'wood'
    hits[kind]++
    const group=hits.parts[key]??={wood:0,foliage:0}
    group[kind]++
   }
  }
  return hits
 }
 function eligible({s,side},d){
  const station=s+d
  return town(station)&&!intersection(station,13)&&
   (side===-1||[21,33,234].every(k=>abs(station-k)>=1.25))&&
   !bins.some(b=>b.side===side&&abs(station-b.s)<1.5)
 }
 const margin=.2
 const offsets=[]
 for(let i=15;i<=35;i++)offsets.push(i/4,-i/4)
 const before=[],after=[],candidates=[]
 for(const post of posts){
  const {s,side}=post
  const local=triangles.filter(t=>t.box.min.z<=-s+10&&t.box.max.z>=-s-10&&
   (side>0?t.box.max.x>0:t.box.min.x<0))
  const baseline=score(local,post,2,0)
  before.push(baseline)
  const choices=offsets.filter(d=>eligible(post,d)).map(d=>({d,...score(local,post,d,margin)}))
  const best=choices.sort((a,b)=>a.wood-b.wood||a.foliage-b.foliage||abs(a.d-7.5)-abs(b.d-7.5))[0]
  assert.ok(best)
  after.push(best)
  candidates.push({side,s,offset:best.d,baseline:baseline.parts,buffered:[best.wood,best.foliage]})
 }
 function summarize(list){
  const parts={}
  for(const item of list)for(const [part,counts] of Object.entries(item.parts)){
   const group=parts[part]??={wood:0,foliage:0}
   for(const k of ['wood','foliage'])if(counts[k])group[k]++
  }
  return {wood:list.filter(r=>r.wood).length,foliage:list.filter(r=>r.foliage).length,parts}
 }
 const result={
  units:'metres, signed station increasing toward -Z, side = sign(x)',
  scope:'Main street trees at s = -224 + 15n, both sides, unbent summer geometry. No rendering, wind or alpha masking. Composite canopy cards are conservative. Dynamic actors and crossing movements are not simulated.',
  method:'Real grove indexed triangles with float32 instance transforms. Triangle/box overlap on rectangular heads, plaque envelope, arm envelope, main approach signals, sign boxes and main building walls. Cylinders use enclosing boxes. Strip heights use triangle edge clipping over |x| <= key. Sign distances use vertex minima, not continuous clearances. Does not test sight lines, side-road signals, small facade details, parked vehicles or pedestrians.',
  trees:plants.length/2,triangles:count,minimumVertexHeights:minimum,minimumStripHeights:clipped,signalHitsWith20cmPadding:paddedSignalHits,nearestSignVertices:closest,signOrSignalTriangleHits:intersections,buildingIntersections:facade,
  lamps:{count:posts.length,baselineOffset:2,baseline:summarize(before),
  search:'Signed offsets +/-3.75 to +/-8.75 in 0.25 steps, town sidewalk, >=13 m to junction, >=1.25 to right signs, >=1.5 to bins. Minimize padded wood then foliage triangle hits, break ties nearest +7.5. Move the entire post and light source together. This does not optimize illumination uniformity.',
  padding:margin,proposed:summarize(after),candidates}
 }
 return result
}
const old=layout(false),result=layout(true)
// Production may not silently drift to a different placement.
for(const {s,side,offset} of result.lamps.candidates)
 assert.equal(lampStation(s,side),s+offset,'Unexpected station at '+[s,side])
result.lamps.productionOffsetsVerified=result.lamps.candidates.length
delete globalThis.document
result.compactCorners={stations:[-104,-74,46,76],x:"side * (11.8 + .34 * RNG)",grate:"side * 11.97",scale:[4.21,7.68]}
result.original={cornerX:'side * (13.85 + .78 * RNG)',...old,lamps:{baseline:old.lamps.baseline}}
assert.equal(result.buildingIntersections.length,0)
assert.deepEqual(result.signOrSignalTriangleHits,{})
assert.deepEqual(result.signalHitsWith20cmPadding,{})
assert.equal(result.lamps.proposed.wood+result.lamps.proposed.foliage,0)
await writeFile(new URL('../evidence/avenue-clearance-trial.json',import.meta.url),JSON.stringify(result)+'\n')
console.log('Avenue clearance audit',JSON.stringify({
 trees:result.trees,triangles:result.triangles,minimum:result.minimumStripHeights,
 before:old.lamps.baseline,after:result.lamps.proposed,
 offsetOverrides:result.lamps.candidates.filter(x=>x.offset!==7.5).map(x=>[x.side,x.s,x.offset])}))
