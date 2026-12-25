// Places of hall 3, the integration hall: positions and sizes in metres. Every place is a parking bay with the front of a car and its own charging station, so it needs more room than in hall 2.
export const DIMS={PX:3.65,PZ:4.35,AISLE:4.4,CROSS:2.4,BLOCK:3}
// middle of the plate of a place, seen from its zero point (hips of the driver)
export const PLATE={x:-.20,z:-.46,w:3.20,d:3.62}
export function layout(n){
 const {PX,PZ,AISLE,CROSS,BLOCK}=DIMS,cols=Math.max(2,2*Math.round(Math.sqrt(n*PZ/PX*.95)/2)),rows=Math.ceil(n/cols),st=[],zOf=r=>-(r*PZ+Math.floor(r/BLOCK)*CROSS),depth=-zOf(rows-1)+PZ
 for(let i=0;i<n;i++){const r=Math.floor(i/cols),c=i%cols,k=c-(cols-1)/2;st.push({x:k*PX+Math.sign(k)*AISLE/2-PLATE.x,z:zOf(r)+depth/2-PZ/2-PLATE.z,row:r,col:c,i})}
 return {st,cols,rows,W:cols*PX+AISLE+7.5,D:depth+17,H:7.2,zMin:-depth/2,zMax:depth/2,rowZ:Array.from({length:rows},(_,r)=>zOf(r)+depth/2-PZ/2)}
}
