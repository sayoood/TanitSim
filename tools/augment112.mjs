// Pairs for the film and the page: one recorded frame and the same frame after
// a change of the data augmentation, both rendered again at 2560 pixels.
//   node tools/augment112.mjs --tree=. --out=evidence/photo112
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import path from 'node:path'
import {open} from './lab111.mjs'
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,out=path.resolve(arg('out','evidence/photo112'));await mkdir(out,{recursive:true})
const lab=await readFile(new URL('./augment111-lab.mjs',import.meta.url),'utf8'),PAGE=lab.slice(lab.indexOf('const PAGE=`')+12,lab.indexOf('`\n',lab.indexOf('window.b64='))).replaceAll('\\`','`').replaceAll('\\\\','\\')
const changes=[
 ['Little Germany',4,420,[{op:'repaint',params:{share:1}},{op:'modelSwap',params:{share:.6,mode:'any class'}},{op:'clothing',params:{share:1}}]],
 ['Little America',5,300,[{op:'snow',params:{snow:.8}},{op:'season',params:{season:'winter'}},{op:'clouds',params:{clouds:.8}}]],
 ['Little China',3,300,[{op:'timeOfDay',params:{hour:21.5}},{op:'rain',params:{rain:.6}},{op:'clouds',params:{clouds:.9}}]]
]
const s=await open({tree:arg('tree','.')});await s.page.evaluate(PAGE)
for(const [i,[zone,seed,warm,ops]] of changes.entries())try{
 const r=await s.page.evaluate(async([zone,seed,warm,ops])=>{
  const S=await import('./src/sim.js');await A.record({zone:S.zones.findIndex(z=>z.name===zone),seconds:3,warm,seed,cams:['CAM_F0'],cfg:{density:30,walkers:46,shopWalkers:24}});await A.load();window.variants=[]
  const R=await import('./src/augment-run.js'),v=await A.makeOps(ops,7),k=8,urls=[]
  for(const meta of [src.meta,variants[0].meta]){const m={...meta,rig:meta.rig.map(c=>({...c,width:2560,height:Math.round(2560*c.height/c.width)}))};await R.renderStill(m,k,'CAM_F0',{view:lab.view});urls.push((await R.renderStill(m,k,'CAM_F0',{view:lab.view,quality:.93})).url)}
  return {v,urls}
 },[zone,seed,warm,ops])
 for(const [j,u] of r.urls.entries())await writeFile(path.join(out,'augment-'+(i+1)+'ab'[j]+'.jpg'),Buffer.from(u.split(',')[1],'base64'));console.log(i+1,zone,JSON.stringify(r.v))
}catch(e){console.log('FAILED',i+1,String(e).slice(0,500))}
await s.close()
