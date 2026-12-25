// All cells of all NCAP grids with the light runner, timed: node tools/ncap-grid112.mjs .
import {pathToFileURL} from 'url'
import {createHash} from 'crypto'
const root=pathToFileURL(process.argv[2]+'/').href
const {ncapScenarios,buildNcap,ncapMap}=await import(root+'src/ncap.js'),{runLight}=await import(root+'src/story.js'),{compile}=await import(root+'src/net.js')
const net=ncapMap().net
function pass(ctrl){
 const h=createHash('sha256');let n=0,sim=0,avoided=0,crit=0,err=[],t=performance.now()
 const by={}
 for(const d of ncapScenarios)for(const p of d.grid()){
  try{const m=buildNcap(d.id,{...d.defaults,...p});m.ego.controller=ctrl==='cruise'?'cruise':/acc/.test(m.ego.controller)?m.ego.controller:'aeb+elk'
   const {result}=runLight(m,{net:m.map.kind==='custom'?compile(m.map.source):net}),c=result.collisions.find(c=>!c.pair)
   n++;sim+=result.time??result.t??result.duration??0;avoided+=!c;const ok=result.criteria.every(c=>c.pass);crit+=ok;(by[d.id]??=[0,0]);by[d.id][0]++;by[d.id][1]+=ok
   h.update(d.id+JSON.stringify(p)+JSON.stringify(result.criteria)+(c?c.t.toFixed(6)+c.egoSpeed.toFixed(6):'-'))
  }catch(e){err.push(d.id+JSON.stringify(p)+e.message)}
 }
 return {ctrl,cells:n,seconds:((performance.now()-t)/1000).toFixed(1),simSeconds:Math.round(sim),noCollision:avoided,allCriteria:crit,errors:err.length,firstErr:err[0],hash:h.digest('hex').slice(0,16),by}
}
for(const c of ['cruise','aeb+elk','aeb+elk']){const r=pass(c),{by,...o}=r;console.log(JSON.stringify(o));if(c!=='cruise')console.log(Object.entries(by).filter(([k,v])=>v[0]!==v[1]).map(([k,v])=>k+' '+v[1]+'/'+v[0]).join(', '))}
const m=buildNcap('CCRs',{v:50,impact:50});m.ego.controller='aeb+elk';const r=runLight(m,{net}).result;console.log(Object.keys(r).join(),JSON.stringify(r).slice(0,500))
