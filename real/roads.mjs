// The lanes of the map every half metre, for street.py: node real/roads.mjs <clip> <out.json>   (start in the project folder; TANI_REAL as for the server)
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
const R=pathToFileURL(process.cwd()+'/').href,D=process.env.TANI_REAL?pathToFileURL(process.env.TANI_REAL.replace(/[\\/]+$/,'')+'/').href:R+'public/real/',{loadReal}=await import(R+'src/real-world.js'),{createSim,zones}=await import(R+'src/sim.js'),{crossSection}=await import(R+'src/net.js'),[,,id,out]=process.argv
const get=async(p,k)=>{const b=fs.readFileSync(new URL(p,D));return k==='json'?JSON.parse(b):b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
await loadReal(id,get);const s=createSim(zones.findIndex(z=>z.site==='real:'+id),{egoModel:'q4',real:{replay:true,start:1}}),net=s.world.net,f=v=>+v.toFixed(3)
const L=net.roads.map((r,k)=>{const S=[];for(let u=0;;u=Math.min(u+.5,r.length)){const p=net.pose(r,u,0),c=crossSection(r,Math.min(u,r.length-1e-3));S.push({u:f(u),x:f(p.x),z:f(p.z),h:+p.h.toFixed(5),rows:c.rows.map(w=>[w.lane.id,w.lane.type,f(w.t0),f(w.t1)])});if(u>=r.length)break}return {k,name:r.name,junction:r.junction??null,length:f(r.length),objects:r.objects??[],stations:S}})
fs.writeFileSync(out,JSON.stringify(L));console.log(id,L.length,'roads')
