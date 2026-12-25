// Same place, same second in two builds. The older build comes from its source
// archive, unpacked to a folder of its own.
//   node tools/pairs112.mjs <old tree> <new tree or .> <out folder> [--only=fr,de] [--build=111|112]
import {writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {open,shoot} from './lab111.mjs'
const [old,now,out]=process.argv.slice(2),arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3),only=arg('only')?.split(','),build=arg('build')
const people={walkers:44,shopWalkers:24,robots:.1}
export const list=[
 ['fr','Central Boulevard',6,'front',{hour:14,clouds:.35}],['de','Little Germany',6,'front',{hour:14.2,clouds:.35}],['us','Little America',5,'front',{hour:14.2,clouds:.2}],
 ['cn','Little China',9,'front',{hour:13.5,clouds:.45},{cfg:people}],['off','Off-road Park',45,'front',{hour:16,clouds:.4}],['track','Tanit Ring',40,'front',{hour:10,clouds:.4}],
 ['rain','Little America',12,'front',{hour:17,clouds:.9,rain:.5}],['works','Central Boulevard',34,'front',{hour:17.3,clouds:.25,azimuth:108}],['people','Little America',20,'front',{hour:14,clouds:.4},{near:['person',3,7,3],cfg:people}]
]
await mkdir(out,{recursive:true})
for(const [tag,tree] of [['111',old],['112',now]]){
 if(build&&build!==tag)continue
 const s=await open({tree,width:2560,height:1440})
 for(const shot of list){if(only&&!only.includes(shot[0]))continue
  try{const {url,...r}=await shoot(s.page,shot);await writeFile(path.join(out,shot[0]+'-'+tag+'.jpg'),Buffer.from(url.split(',')[1],'base64'));console.log(tag,r.name,r.p50.toFixed(1),r.calls,r.tris,r.gl)}catch(e){console.log(tag,shot[0],'FAILED',String(e).slice(0,300))}}
 await s.close()
}
