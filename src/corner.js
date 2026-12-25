// One local quadrant of the Market, Central and North junctions.
// X and Z here are distances from the centre of the intersection.
const {min,max,abs,sqrt}=Math
const r=1.36
const smooth=(a,b,x)=>{const u=min(1,max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
export function cornerEdge(z){
 const t=max(0,7.50+r-z)
 return 9.71+r-sqrt(max(0,r*r-t*t))
}
export function cornerHeight(x,z){
 const edge=cornerEdge(z)
 if(z<7.5||x<edge)return .019
 const across=smooth(.74,1.44,abs(z-9)),along=smooth(.74,1.39,abs(x-11.74))
 const run=1-(1-smooth(0,1.48,x-edge))*(1-across)
 const cross=1-(1-smooth(0,1.57,z-7.5))*(1-along)
 return .029+.122*min(run,cross)
}
// Overlap both carriageways by a few centimetres, under the road plane.
export const infill=Object.freeze({left:7.45,right:cornerEdge(7.5)+.02})
const cols=28,rows=28
export function cornerOutline(){
 const {pos}=cornerMesh(1,1)
 const point=i=>[Math.fround(pos[3*i]),Math.fround(pos[3*i+2])]
 const boundary=[point(cols),point((cols+1)*(rows+1)-1)]
 for(let j=rows;j>=0;j--)boundary.push(point(j*(cols+1)))
 return boundary
}
export function cornerMesh(side,sign){
 const pos=[],uv=[],ix=[]
 function vertex(x,y,z){pos.push(side*x,y,sign*z);uv.push(x+4096,z+4096);return pos.length/3-1}
 function quad(a,b,c,d){
  if(side*sign>0)ix.push(a,c,b,b,c,d)
  else ix.push(a,b,c,b,d,c)
 }
 const edge=[],front=[]
 for(let j=0;j<=rows;j++){
  const z=7.5+(11.65-7.5)*j/rows,left=cornerEdge(z)
  for(let i=0;i<=cols;i++){
   const x=left+(15.8-left)*i/cols
   const k=vertex(x,cornerHeight(x,z),z)
   if(i&&j)quad(k-cols-2,k-cols-1,k-1,k)
   if(!i)edge.push(k)
   if(!j)front.push(k)
  }
 }
 for(const ids of [edge,front.reverse()]){
  let a,b
  for(const id of ids){
   const x=pos[3*id]*side,z=pos[3*id+2]*sign
   const c=vertex(x,pos[3*id+1],z),d=vertex(x,-.018,z)
   if(a!=null)quad(a,b,c,d)
   a=c;b=d
  }
 }
 return {pos,uv,ix}
}
