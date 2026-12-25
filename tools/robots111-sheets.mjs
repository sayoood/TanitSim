// Evidence pictures: contact sheets (side / front, three speeds), close-ups, dusk and night. usage: node robots111-sheets.mjs <outdir>
import {studio} from './robots111-studio.mjs'
import {cycleLength} from '../src/robot-walk.js'
const out=process.argv[2]
const s=await studio({width:1800,height:560})
const N=8
for(const model of ['g1','h1']){
 const sc=model==='g1'?1:1.35
 for(const [view,cam] of [['side',[0,.95*sc,9.5]],['front',null]]){
  for(const v of [.4,.7,1.0]){
   const L=cycleLength(model,v),robots=[]
   for(let i=0;i<N;i++){
    const ph=i/N
    // side: the robots stand in a row along the walking direction (x east), spaced 1 m; front: staggered in depth
    robots.push({key:'r'+i,model,pos:view==='side'?[(i-(N-1)/2)*1.15,0,0]:[(i-(N-1)/2)*.62,0,0],h:view==='side'?Math.PI/2:0,actor:{mode:'walk',v,stride:ph*L,robot:model}})
   }
   await s.save(`${out}/sheet-${model}-${view}-${v}.png`,{cam:view==='side'?[0,.9*sc,9.5]:[0,1.0*sc,-8.2],look:[0,.7*sc,0],fov:view==='side'?24:24,robots,az:view==='side'?110:60,elev:38})
  }
 }
}
await s.close()
