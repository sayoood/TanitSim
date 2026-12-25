// Evidence: fall / stumble / turning sequences. usage: node robots111-falls-sheet.mjs <outdir>
import {studio} from './robots111-studio.mjs'
const out=process.argv[2]
const s=await studio({width:1800,height:520})
for(const model of ['g1','h1']){
 const sc=model==='g1'?1:1.35
 for(const dir of ['front','back','left','right','stumble']){
  const robots=[]
  for(let i=0;i<8;i++){
   const t=i*.4
   robots.push({key:'f'+i,model,pos:[0,0,(i-3.5)*1.35],h:0,actor:dir==='stumble'?{mode:'stumble',fallTime:t}:{mode:'fall',fallDir:dir,fallTime:t}})
  }
  // robots are spread along z (south) and seen from the east: side view of the fall; the robot walks to -Z... shown from the side
  await s.save(`${out}/fall-${model}-${dir}.png`,{cam:[11,1.0*sc,0],look:[0,.5*sc,0],fov:26,robots,az:200,elev:40})
 }
 const robots=[]
 for(const [i,w] of [-.7,-.4,0,.4,.7].entries())robots.push({key:'t'+i,model,pos:[(i-2)*1.3,0,0],h:0,actor:{mode:'walk',v:.35,w,stride:.5}})
 await s.save(`${out}/turn-${model}.png`,{cam:[0,1.2*sc,-8],look:[0,.7*sc,0],fov:24,robots,az:60,elev:35})
}
await s.close()
