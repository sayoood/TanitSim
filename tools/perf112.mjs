// Time per picture in two builds. Both are open at the same time and draw short
// blocks in turns, so other work on the graphics card meets both of them.
// The lower quarter of each block counts, then the median over all blocks.
//   node tools/perf112.mjs <old tree> <new tree or .> [--blocks=9] [--only=de,us] [--out=performance.txt]
import {writeFile} from 'node:fs/promises'
import {open} from './lab111.mjs'
const [old,now]=process.argv.slice(2),arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,only=arg('only')?.split(','),blocks=+arg('blocks',9)
const places=[
 ['Central Boulevard','Central Boulevard',6,{hour:14,clouds:.35}],['Market Crossing','Market Crossing',6,{hour:14,clouds:.35}],['Meadow Valley','Meadow Valley',6,{hour:14,clouds:.35}],
 ['Boulevard rain night','Central Boulevard',6,{hour:21.4,rain:.55,clouds:.9,fog:.12}],['Little Germany','Little Germany',6,{hour:14.2,clouds:.35}],['Little America','Little America',5,{hour:14.2,clouds:.2}],
 ['Little China','Little China',5,{hour:13.5,clouds:.5}],['Little China rain night','Little China',12,{hour:21.4,rain:.55,clouds:.9,fog:.12}],['Ring Motorway','Ring Motorway',8,{hour:14,clouds:.4}],
 ['Service Area','Service Area',12,{hour:12,clouds:.35}],['Tanit Ring','Tanit Ring',9,{hour:15,clouds:.3}],['Off-road Park','Off-road Park',14,{hour:14,clouds:.3}]
].filter(p=>!only||only.some(o=>p[0].toLowerCase().includes(o)))
const pages=[await open({tree:old}),await open({tree:now})]
const place=(s,[,site,seconds,weather])=>s.page.evaluate(async([site,seconds,weather])=>{
 const S=await import('./src/sim.js'),V=await import('./src/view.js'),v=lab.view,sim=S.createSim(S.zones.findIndex(z=>z.name===site),{egoModel:'q4',seed:42,smoothTraffic:true,density:32})
 for(let i=0;i<seconds*60;i++)S.step(sim,{...S.pilot(sim)})
 await v.prepareSite?.(sim);const w={...V.skies,...weather},gl=v.renderer.getContext(),px=new Uint8Array(4)
 window.drawOne=()=>{v.update(sim,w);v.show(sim,w,'front',V.droneDefault);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)}
 drawOne();await v.actors.ready();for(let i=0;i<20;i++)drawOne()
 return {calls:v.renderer.info.render.calls,tris:v.renderer.info.render.triangles}
},[site,seconds,weather])
const block=s=>s.page.evaluate(()=>{for(let i=0;i<8;i++)drawOne();const a=[];for(let i=0;i<24;i++){const t=performance.now();drawOne();a.push(performance.now()-t)}a.sort((x,y)=>x-y);return a[6]})
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1],rows=['Place                       old ms   new ms   change   new calls   new triangles'];let sum=0,n=0
for(const p of places)try{
 await place(pages[0],p);const i=await place(pages[1],p),t=[[],[]];for(let k=0;k<blocks;k++)for(const j of k%2?[1,0]:[0,1])t[j].push(await block(pages[j]))
 const a=med(t[0]),b=med(t[1]),c=med(t[0].map((x,k)=>t[1][k]/x));sum+=Math.log(c);n++
 rows.push(p[0].padEnd(26)+a.toFixed(1).padStart(8)+b.toFixed(1).padStart(9)+((c-1)*100).toFixed(0).padStart(8)+'%'+String(i.calls).padStart(12)+(i.tris/1e6).toFixed(1).padStart(15)+'M');console.log(rows.at(-1))
}catch(e){console.log(p[0],'FAILED',String(e).slice(0,200))}
rows.push('Mean change '+((Math.exp(sum/n)-1)*100).toFixed(1)+' %');console.log(rows.at(-1));if(arg('out'))await writeFile(arg('out'),rows.join('\n')+'\n')
for(const s of pages)await s.close()
