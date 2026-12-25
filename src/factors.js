// Differential horizontal receiver viewing an upright Lambertian rectangle.
// d is positive in front of the wall. [left,right] runs along the wall,
// h is the top edge relative to the receiver plane at ground height.
// Integrate d*y/(pi*(x*x+y*y+d*d)^2) dy dx exactly.
export function wallFactor(d,left,right,h){
 if(d<=0||right<=left||h<=0)return 0
 const span=Math.sqrt(d*d+h*h)
 return Math.max(0,((Math.atan(right/d)-Math.atan(left/d))-
   d/span*(Math.atan(right/span)-Math.atan(left/span)))/(2*Math.PI))
}

export const fieldWidth=320,fieldDepth=640
// Four quadrants, one per cardinal outward normal: +X, −X, +Z, −Z.
// RGB is the area-weighted average reflectance times view factor.
// Alpha carries geometric coverage independent of the current illuminant.
export function bakeField(walls,colors,N=192){
 if(N%8||N<8||N>4096)throw Error('Use complete octants')
 const w=fieldWidth,d=fieldDepth,texels=new Uint8Array(w*d*16)
 const invAngle=N/(2*Math.PI),sec2=new Float64Array(N)
 for(let i=0;i<N;i++)sec2[i]=1/Math.cos((i+.5)/invAngle)**2
 // Project only onto rows touched by the emitter's finite influence.
 const rows=Array.from({length:d},()=>[])
 for(const {x,z,turn,h,w:width,type} of walls){
  const nx=Math.round(Math.sin(turn)),nz=Math.round(Math.cos(turn))
  const card=nx>0?0:nx<0?1:nz>0?2:3
  const index=[N/2,0,3*N/4,N/4][card]
  const half=width*.5,X=x+w/2-.5,Z=z+d/2-.5,extX=45+Math.abs(nz)*half,extZ=45+Math.abs(nx)*half
  const wall={nx,nz,card,index,half,X,Z,extX,h2:h*h,type}
  for(let j=Math.max(0,Math.ceil(Z-extZ));j<Math.min(d,Z+extZ);j++)rows[j].push(wall)
 }
 // Reuse a sorted list of intersections for each ray. Each wall can cover
 // less than a half-circle from any point in its visible half-space.
 const capacity=1+Math.max(...rows.map(row=>row.length))*(N/2+1)
 const heads=new Int32Array(N),link=new Int32Array(capacity)
 const depth=new Float32Array(capacity),top=new Float32Array(capacity),opacity=new Float32Array(capacity)
 const owner=new Uint16Array(capacity),acc=new Float64Array(16)
 for(let j=0;j<d;j++)for(let i=0;i<w;i++){
  const row=rows[j]
  let n=0
  heads.fill(0)
  for(const a of row){
   const X=i-a.X,Z=j-a.Z
   if(Math.abs(X)>=a.extX)continue
   const gap=X*a.nx+Z*a.nz,along=X*a.nz-Z*a.nx
   if(gap<=0||gap>=45)continue
   const lateral=Math.max(0,Math.abs(along)-a.half)
   const range=gap*gap+lateral*lateral
   if(range>=45*45)continue
   const fade=Math.min(1,(45*45-range)/(45*45-29*29))
   const start=Math.round(invAngle*Math.atan((-a.half-along)/gap))
   const end=Math.round(invAngle*Math.atan((a.half-along)/gap))
   for(let b=start;b<end;b++){
    const ray=(a.index+b+N)%N
    const radius2=gap*gap*sec2[(b+N)%N]
    const slot=++n
    owner[slot]=a.type*4+a.card;depth[slot]=radius2;opacity[slot]=fade
    // Integrated elevation fraction is sin(elevation)^2.
    top[slot]=a.h2/(a.h2+radius2)
    let previous=0,next=heads[ray]
    while(next&&depth[next]<radius2){previous=next;next=link[next]}
    if(previous)link[previous]=slot
    else heads[ray]=slot
    link[slot]=next
   }
  }
  if(!n)continue
  acc.fill(0)
  for(let ray=0;ray<N;ray++){
   let horizon=0
   for(let q=heads[ray];q;q=link[q]){
    if(top[q]<=horizon)continue
    const f=(top[q]-horizon)*opacity[q]/N
    const rgb=colors[owner[q]>>2],k=(owner[q]&3)*4
    acc[k]+=f*rgb[0];acc[k+1]+=f*rgb[1];acc[k+2]+=f*rgb[2];acc[k+3]+=f
    horizon=top[q]
   }
  }
  for(let index=0;index<4;index++){
   const p=4*((i+(index%2)*w)+2*w*(j+(index>>1)*d))
   for(let c=0;c<4;c++)texels[p+c]=Math.round(255*Math.min(1,acc[4*index+c]*(c===3?1.56:4)))
  }
 }
 return texels
}
