// Samples points for the comparison with esmini (geocmp.py). The file is read twice: by our reader (positions of the source, what the renderer shows)
// and as plain XML (the s values that other tools see). Usage:
//   node --import ./tools/test-scene.mjs tools/standards113/geoq.mjs in.xodr out.json
// kind 'ref': point of the reference line (and 1.8 m to both sides) at a parameter u of our geometry; esmini s = file start of the geometry + arc length of the curve
//             up to u, integrated here on a 2 cm polyline (independent of src/arcmap.js).
// kind 'obj': objects and signals: our position from the source s (after reading), esmini position at the s written in the file.
const R=new URL('../../src/',import.meta.url).href
const {parseXodr,parseXml}=await import(R+'xodr.js'),{planPoint}=await import(R+'net.js')
import {readFileSync,writeFileSync} from 'node:fs'
const text=readFileSync(process.argv[2],'utf8')
const src=parseXodr(text),xml=parseXml(text)
const fileRoads=new Map(xml.kids.filter(k=>k.tag==='road').map(r=>[r.attrs.id,r]))
const q=[]
const pt=(g,u,t)=>{const p=planPoint(g,Math.max(0,Math.min(g.length,u)));return {x:p.x-t*Math.sin(p.hdg),y:p.y+t*Math.cos(p.hdg)}}
for(const r of src.roads){
 const fr=fileRoads.get(String(r.id))
 const fg=fr.kids.find(k=>k.tag==='planView').kids.filter(k=>k.tag==='geometry')
 r.plan.forEach((g,i)=>{
  const Ts=+fg[i].attrs.s,n=Math.max(2,Math.ceil(g.length/.02));let acc=0,prev=planPoint(g,0)
  const marks=[0,.1,.25,.4,.5,.6,.75,.9,1].map(f=>f*g.length);let m=0
  for(let k=0;k<=n;k++){
   const u=g.length*k/n,p=planPoint(g,u)
   if(k)acc+=Math.hypot(p.x-prev.x,p.y-prev.y);prev=p
   if(m<marks.length&&u>=marks[m]-1e-9){for(const t of [0,1.8,-1.8]){const o=pt(g,u,t);q.push({kind:'ref',road:String(r.id),s:Ts+acc,t,x:o.x,y:o.y})}m++}
  }
 })
 const fo=fr.kids.find(k=>k.tag==='objects')?.kids.filter(k=>k.tag==='object')??[],fs=fr.kids.find(k=>k.tag==='signals')?.kids.filter(k=>k.tag==='signal')??[]
 for(const [list,flist,kind] of [[r.objects??[],fo,'obj'],[r.signals??[],fs,'sig']])list.forEach((o,i)=>{
  let gi=0;while(gi+1<r.plan.length&&r.plan[gi+1].s<=o.s+1e-9)gi++
  const g=r.plan[gi],p=pt(g,o.s-g.s,o.t)
  q.push({kind,road:String(r.id),s:+flist[i].attrs.s,t:o.t,x:p.x,y:p.y})
 })
}
writeFileSync(process.argv[3],JSON.stringify({file:process.argv[2],n:q.length,q}))
console.log(process.argv[2].split(/[\\/]/).pop(),q.length,'samples')
