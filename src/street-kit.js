// Street furniture of the second world: real scans (Poly Haven, CC0) for the hydrant, the US litter bin,
// the picnic table and the tyres, bevelled models for the rest. Each prop is a T.LOD with level 0 (<= 12k
// triangles) and level 1 (<= 1.5k) beyond 28 m. Metres, origin at the ground centre, front towards -Z.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {STREET} from './nature-places.js'
const FILES=['public/nat-street.glb','public/nat-street-scan.glb']
export async function streetKit({illuminance,adopt}){
 const loader=new GLTFLoader(),parts=new Map(),seen=new Set()
 for(const f of FILES){
  const g=await loader.loadAsync(f)
  g.scene.traverse(o=>{
   const q=/^(.+)__([01])$/.exec(o.name);if(!q)return
   o.traverse(c=>{if(c.isMesh){c.castShadow=q[2]==='0';c.receiveShadow=true;const m=c.material;if(!seen.has(m)){seen.add(m);illuminance.affect(m,'site-plain');adopt(m)}}})
   if(!parts.has(q[1]))parts.set(q[1],[null,null]);parts.get(q[1])[+q[2]]=o
  })
 }
 const kinds=[...parts.keys()].filter(k=>parts.get(k)[0]&&parts.get(k)[1])
 const count=o=>{let n=0;o.traverse(c=>{if(c.isMesh)n+=c.geometry.index.count/3});return n}
 const triangles=Object.fromEntries(kinds.map(k=>[k,parts.get(k).map(count)]))
 // One LOD per call. Geometry and materials are shared between all copies.
 function prop(kind){
  const p=parts.get(kind);if(!p||!p[0]||!p[1])return null
  const lod=new T.LOD()
  for(const [i,d] of [[0,0],[1,28]]){const m=p[i].clone();m.position.set(0,0,0);m.rotation.set(0,0,0);m.scale.set(1,1,1);lod.addLevel(m,d)}
  lod.name=kind;lod.userData={kind,foot:STREET[kind]};return lod
 }
 // list = streetPlaces(world); every record becomes a child of group at its pose.
 function place(group,list,origin={x:0,z:0}){
  let n=0
  for(const r of list){const q=prop(r.kind);if(!q)continue;q.position.set(r.x+origin.x,r.y,r.z+origin.z);q.rotation.y=-r.h;group.add(q);n++}
  return n
 }
 return {prop,place,kinds,triangles,footprints:STREET}
}
