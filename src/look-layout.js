// Places of hall 4: a whole car front with a ring of light around it needs more room than the slice of halls 2 and 3.
export const DIMS={PX:4.75,PZ:4.35,AISLE:4.4,CROSS:2.2,BLOCK:2}
// middle of the plate of a place, seen from its zero point (hips of the driver), and its size
export const PLATE={x:.30,z:-.62,w:2.75,d:2.95}
export function layout(n){
 const {PX,PZ,AISLE,CROSS,BLOCK}=DIMS,cols=Math.max(2,2*Math.round(Math.sqrt(n*PZ/PX*1.15)/2)),rows=Math.ceil(n/cols),st=[],zOf=r=>-(r*PZ+Math.floor(r/BLOCK)*CROSS),depth=-zOf(rows-1)+PZ
 for(let i=0;i<n;i++){const r=Math.floor(i/cols),c=i%cols,k=c-(cols-1)/2;st.push({x:k*PX+Math.sign(k)*AISLE/2,z:zOf(r)+depth/2-PZ/2+.45,row:r,col:c,i})}
 return {st,cols,rows,W:cols*PX+AISLE+7.5,D:depth+17,H:8.2,zMin:-depth/2,zMax:depth/2,rowZ:Array.from({length:rows},(_,r)=>zOf(r)+depth/2-PZ/2)}
}
