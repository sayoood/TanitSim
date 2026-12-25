import * as T from 'three'

// Dimensions are in metres from the soil. One indexed draw per active road
// section includes the socket, hollow moulding lip and two faceted reflectors.
export function guidepost(){
 const pos=[],colour=[],indices=[]
 function vertex(x,y,z,c){
  pos.push(x,y,z)
  colour.push(c.r,c.g,c.b)
 }
 function quad(a,b,c,d,base,shade=1){
  const n=pos.length/3,ink=new T.Color(base).multiplyScalar(shade)
  for(const p of [a,b,c,d])vertex(...p,ink)
  indices.push(n,n+1,n+2,n,n+2,n+3)
 }
 const shape=[[-.052,.049],[.052,.049],[.063,.043],[.067,.033],[.067,-.033],
  [.063,-.043],[.052,-.049],[-.052,-.049],[-.063,-.043],[-.067,-.033],[-.067,.033],[-.063,.043]]
 const body=(h,w=1,rake=0)=>shape.map(([x,z])=>[x*w,h+rake*x,z*w])
 function band(a,b,color,shade=1){
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length
   quad(a[i],a[j],b[j],b[i],color,shade)
  }
 }
 const rings=[[-.24,1.19,0],[.026,1.19,0x423e36],[.036,1.14,0x5d584d],[.037,1,0x756f5f],
  [.041,1,0x34352f],[.137,1,0xa9a795],[.223,1,0xcac9b9],[.708,1,0xe2e1d6],
  [.711,1.016,0x181916],[.939,1.016,0x171a1c],[.942,1,0x151716],
  [.993,1,0xe4e3d9,.25],[.996,1.027,0x99978c,.25],[1.013,1.027,0xd1d2c8,.25],[1.02,.92,0xe5e6dd,.25]]
 let last=body(...rings[0].slice(0,2))
 for(const [h,w,color,slope] of rings.slice(1)){
  const next=body(h,w,slope)
  band(last,next,color)
  last=next
 }
 for(let i=0;i<last.length;i++){
  const n=pos.length/3,c=new T.Color(0xdcded5)
  vertex(0,1.02,0,c)
  vertex(...last[i],c)
  vertex(...last[(i+1)%last.length],c)
  indices.push(n,n+1,n+2)
 }
 for(const side of [-1,1]){
  const frame=(w,h,d)=>[[-w,-h],[w,-h],[w,h],[-w,h]].map(([x,y])=>[x*side,.832+y,d*side])
  const pad=frame(.038,.078,.049),rim=frame(.035,.075,.055),inner=frame(.03,.07,.057)
  band(pad,rim,0x525354)
  band(rim,inner,0xc7c8c0)
  for(let j=0;j<10;j++)for(let i=0;i<4;i++){
   const p=(u,v)=>[side*((i+u)*.015-.03),.762+(j+v)*.014,side*.057]
   quad(p(0,0),p(1,0),p(1,1),p(0,1),0xf0f1e7,(i+j)%2?.79:1.04)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
 g.setIndex(indices)
 g.computeVertexNormals()
 return g
}
