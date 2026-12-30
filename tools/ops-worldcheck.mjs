// Fingerprint of the second world, to prove that a new hall changes nothing old (limit W1 of docs/notes-ops/concept.md).
//   node tools/ops-worldcheck.mjs save <folder with src> <file.json>
//   node tools/ops-worldcheck.mjs compare <old.json> <new.json>
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [,,op,a,b]=process.argv
const h=v=>createHash('sha1').update(typeof v==='string'?v:JSON.stringify(v)).digest('base64').slice(0,12)
if(op==='save'){
 const {siteWorld}=await import(pathToFileURL(resolve(a,'src/site.js')).href),w=siteWorld('ring'),n=w.net
 const plain=o=>{const q={};for(const k of Object.keys(o)){const v=o[k];if(v==null||typeof v!=='object')q[k]=v;else if(v.name&&v.id!=null)q[k]='→'+v.id}return q}
 const out={
  roads:n.roads.map(r=>[r.id+' '+r.name,h([r.id,r.name,r.length,r.district,r.closed,r.quiet,r.speed,r.plan,r.elevation,r.sections?.length])]),
  lanes:n.lanes.map(l=>[l.index+' '+l.road.name,h([l.index,l.road.id,l.id,l.dir,l.type,l.length,l.speed,[...l.X],[...l.Z],[...l.H],[...(l.W??[])],l.next.map(q=>q.index),l.prev.map(q=>q.index),l.inner?.index,l.outer?.index,l.stopBack,l.arm])]),
  junctions:n.junctions.map(j=>[j.id+' '+j.name,h([j.id,j.name,j.rule,j.program,j.main])]),
  samples:n.samples.map((s,i)=>[String(i),h([s.lane.index,s.m,s.x,s.z])]),
  footNodes:n.foot.nodes.map(q=>[String(q.i),h([q.x,q.z,q.y,q.links])]),
  footEdges:n.foot.edges.map(q=>[String(q.i),h([q.a,q.b,q.pts,q.w,q.cross,q.length])])}
 for(const k of ['solids','buildings','trees','lamps','rails','props','slots','floors','areas','under','street'])out[k]=(w[k]??[]).map((q,i)=>[k==='under'||k==='street'||k==='solids'||k==='props'?String(q.kind??q.type??''):String(i),h(plain(q))+(q.pts?h(q.pts):'')])
 const o=n.origin,g=[];for(let x=-1900;x<=1300;x+=20)for(let y=-1400;y<=1500;y+=20)g.push([x+','+y,h(w.land.height(o.x+x,o.z-y).toFixed(6))])
 out.ground=g
 writeFileSync(b,JSON.stringify(out));for(const k in out)console.log(k.padEnd(12),out[k].length)
}else{
 const A=JSON.parse(readFileSync(a)),B=JSON.parse(readFileSync(b));let bad=0
 for(const k in A){
  // Ordered lists (numbers matter): the old list must be the start of the new one. Objects: every old one must still exist.
  const ordered=['roads','lanes','junctions','samples','footNodes','footEdges','ground','slots'].includes(k)
  let miss=[]
  if(ordered)miss=A[k].filter((q,i)=>!B[k][i]||B[k][i][1]!==q[1])
  else{const m=new Map();for(const q of B[k])m.set(q[1],(m.get(q[1])??0)+1);for(const q of A[k]){const n=m.get(q[1])??0;if(!n)miss.push(q);else m.set(q[1],n-1)}}
  bad+=miss.length;console.log(k.padEnd(12),'old',String(A[k].length).padStart(6),'new',String(B[k].length).padStart(6),'changed or gone',miss.length,miss.slice(0,4).map(q=>q[0]).join(' | '))
 }
 console.log(bad?bad+' differences':'No old thing has changed.');process.exitCode=bad?1:0
}
