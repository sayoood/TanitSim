import * as T from 'three'
import {blades,point} from './tandem.js'
import {physical,sat} from './a6-shapes.js'
// One indexed mesh for both sweeping linkages, including the thin contact
// lips, carriers, tapered spring arms, clips and hinge caps.
export function tandem(car,wind,scale,dz){
 const rows=[],colors=[],index=[]
 function bar(b,start,end,n,color,shape){
  const rgb=new T.Color(color)
  const base=colors.length/3
  for(let i=0;i<=n;i++){
   const t=i/n,r=start+(end-start)*t
   const [w,h,low,off]=shape(t)
   rows.push({b,r,low,off,w,h})
   for(let j=0;j<8;j++){
    const a=base+i*8+j,k=base+i*8+(j+1)%8
    colors.push(rgb.r,rgb.g,rgb.b)
    if(i>0)index.push(a-8,k-8,k,k,a,a-8)
    if((i===0||i===n)&&j>0&&j<7)index.push(base+i*8,a,k)
   }
  }
 }
 for(const b of blades){
  const mid=(b.start+b.end)*.5
  const taper=t=>.6+.4*Math.sin(Math.PI*t)
  bar(b,b.start,b.end,40,0x0b0c10,()=>[.0031,.006,.0006,b.lift])
  bar(b,b.start,b.end,40,0x272b2e,t=>[.008*taper(t),.007*taper(t),.006,b.lift])
  bar(b,b.start+.005,b.end-.005,32,0x16191e,t=>[.005*taper(t),.008*taper(t),.009,b.lift+.003])
  bar(b,.009,mid,24,0x23252a,t=>[.009-.005*t,.009,.014+.01*(1-t),b.lift*(.16+.84*t*t)])
  bar(b,0,.127,8,0x141619,t=>[.014-.007*t,.016,.018,.012])
  bar(b,mid-.045,mid+.045,12,0x12141a,t=>[.012*taper(t),.013*taper(t),.012,b.lift])
  bar(b,mid-.018,mid+.017,3,0x34363a,()=>[.0125,.004,.021,b.lift])
 }
 const geom=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(new Float32Array(colors.length),3)
 geom.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
 geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.setIndex(index)
 const blade=new T.Mesh(geom,physical(0xffffff,.48,.19,{vertexColors:true}))
 blade.name='A6 tandem wipers';blade.frustumCulled=false;car.add(blade)
 const profile=[[-1,.24],[-.78,0],[.78,0],[1,.24],[1,.76],[.78,1],[-.78,1],[-1,.76]]
 let last
 function sweep(angle){
  if(last===angle)return
  last=angle
  let i=0
  for(const {b,r,low,off,w,h} of rows){
   const [x,y]=point(b,r,angle,off),[dx,dy]=point(b,r,angle,off+w)
   const left=wind(sat(.5+(2*x-dx)/1.68),sat(2*y-dy))
   const right=wind(sat(.5+dx/1.68),sat(dy))
   for(const [u,v] of profile){
    const t=(1+u)*.5,a=1-t,l=low+v*h
    pos.setXYZ(i++,a*left[0]+t*right[0],a*left[1]+t*right[1]+.86*l,(a*left[2]+t*right[2])*scale+dz-.51*l)
   }
  }
  pos.needsUpdate=true;geom.computeVertexNormals()
 }
 sweep(0)
 return {blade,sweep}
}
