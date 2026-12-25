// Places of the car halls: positions and sizes in metres. A place needs more room on the left, where the door opens and the robot stands.
export const PX=3.05,PZ=3.0,AISLE=4.6,CROSS=2.6,BLOCK=3
// middle of the plate of a place, seen from its zero point (hips of the driver)
export const PLATE={x:-.44,z:-.02,w:2.62,d:2.5}
export function layout(n){
 const cols=Math.max(4,2*Math.round(Math.sqrt(n*PZ/PX*1.15)/2)),rows=Math.ceil(n/cols),st=[],zOf=r=>-(r*PZ+Math.floor(r/BLOCK)*CROSS),depth=-zOf(rows-1)+PZ
 for(let i=0;i<n;i++){const r=Math.floor(i/cols),c=i%cols,k=c-(cols-1)/2;st.push({x:k*PX+Math.sign(k)*AISLE/2-PLATE.x,z:zOf(r)+depth/2-PZ/2-PLATE.z,row:r,col:c,i})}
 return {st,cols,rows,W:cols*PX+AISLE+7.5,D:depth+17,H:7.2,zMin:-depth/2,zMax:depth/2,rowZ:Array.from({length:rows},(_,r)=>zOf(r)+depth/2-PZ/2)}
}
