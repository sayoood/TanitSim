// Local x points towards the front wheel. Bikes face the road.
// Keep the row in the furnishing strip between curb and through footpath.
export const stations=[[-149,-1,'111010'],[-119,-1,'101111'],[-29,1,'011110'],[1,-1,'111011'],
 [31,1,'011101'],[91,-1,'101011'],[121,1,'111101'],[151,-1,'110100']].map(([base,side,occupied],i)=>({
 id:'TW-B'+(i+1),x:side*11.09,z:-(base+6),side,occupied,spacing:.96
}))
export function docks(station){
 const {x,z,side,occupied,id,spacing}=station
 return Array.from(occupied,(b,j)=>({id:id+'-'+j,x,z:z+(j-2.5)*spacing,angle:side===1?Math.PI:0,
  occupied:b==='1',seat:.92+.075*Math.sin(j*13.9+x+z)}))
}
