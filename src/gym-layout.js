// Places of the hall: positions, sizes, aisle. Plain numbers without three.js, so the core can use them headless.
export const PX=1.72,PZ=3.3,AISLE=4.4,CROSS=2.8,BLOCK=5
export function layout(n){
 const cols=Math.max(4,2*Math.round(Math.sqrt(n*PZ/PX*.62)/2)),rows=Math.ceil(n/cols),st=[],zOf=r=>-(r*PZ+Math.floor(r/BLOCK)*CROSS),depth=-zOf(rows-1)+PZ
 for(let i=0;i<n;i++){const r=Math.floor(i/cols),c=i%cols,k=c-(cols-1)/2;st.push({x:k*PX+Math.sign(k)*AISLE/2,z:zOf(r)+depth/2-PZ/2,row:r,col:c,i})}
 return {st,cols,rows,W:cols*PX+AISLE+9,D:depth+22,H:9.5,zMin:-depth/2,zMax:depth/2,rowZ:Array.from({length:rows},(_,r)=>zOf(r)+depth/2-PZ/2)}
}
