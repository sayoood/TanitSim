// Places of hall 5. Four robots (one register of the engine) share one kind of vehicle and stand one behind the other; from left to right the vehicles grow from the car to the road train.
// AISLE: no aisle here; the two light lines of the floor and of the ceiling run between the middle columns
export const DIMS={PX:4.95,PZ:4.75,AISLE:5.59,CROSS:0,BLOCK:2},WIDE=9
// middle of the plate of a place, seen from its zero point (hips of the driver), and its size
export const PLATE={x:.44,z:-.42,w:3.15,d:3.35}
// vehicles of the groups when every robot count shows the whole family
export const fleetOf=n=>{const g=Math.ceil(n/4),c=Math.min(g,WIDE);return Array.from({length:g},(_,i)=>c<2?16:Math.round((i%WIDE)*16/(c-1)))}
export function layout(n){
 const {PX,PZ}=DIMS,groups=Math.ceil(n/4),cols=Math.min(groups,WIDE),rows=4*Math.ceil(groups/WIDE),st=[],depth=rows*PZ
 for(let i=0;i<n;i++){const g=i>>2,c=g%WIDE,r=(i&3)+4*Math.floor(g/WIDE);st.push({x:(c-(cols-1)/2)*PX,z:-r*PZ+depth/2-PZ/2+.45,row:r,col:c,group:g,i})}
 return {st,cols,rows,W:cols*PX+8.5,D:depth+17,H:9.2,zMin:-depth/2,zMax:depth/2,rowZ:Array.from({length:rows},(_,r)=>-r*PZ+depth/2-PZ/2)}
}
