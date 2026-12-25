import * as T from 'three'
import {boulevard,halfWidth,divider} from './promenade.js'
// Adjacent kerbstones share an extruded, bevelled section, including the
// widening before the junction. Joints are recessed at their actual station.
export function curbCourse(start,end,side,median=false){
 const positions=[],uv=[],indices=[],colors=[]
 const n=Math.ceil((end-start)/1.02)
 const profile=[[-.108,-.008],[-.108,.118],[-.106,.138],[-.091,.156],[-.068,.163],[.103,.163],[.113,.138],[.113,.002]]
 const row=profile.length
 let ring=0
 for(let i=0;i<=n;i++){
  const u=start+(end-start)*i/n
  for(const off of (i===0?[0,.008]:i===n?[-.008,0]:[-.008,0,.008])){
   const a=u+off,w=median?divider(a):halfWidth(a),joint=off===0
   for(let j=0;j<row;j++){
    const [dx,y]=profile[j]
    const x=dx+(joint?.004:0),p=boulevard(a,side*(median?Math.max(0,w-.11-x):w+x))
    const y0=y-(joint?.004:0)
    const v=positions.length/3
    positions.push(p.x,y0,p.z)
    const intensity=(joint?.45:1)*(.57+.43*Math.min(1,Math.max(0,y/.135)))*(.95+.05*Math.sin(u*11.4))
    colors.push(intensity,intensity,intensity)
    uv.push(a*.67,(j<3?y:y+.108+dx)*.67)
    if(ring&&j)indices.push(v-row-1,v-row,v,v-row-1,v,v-1)
   }
   ring++
  }
 }
 if((side>0)!==median)indices.reverse()
 const g=new T.BufferGeometry()
 for(const [name,array,size] of [['position',positions,3],['uv',uv,2],['color',colors,3]])g.setAttribute(name,new T.Float32BufferAttribute(array,size))
 g.setIndex(indices);g.computeVertexNormals()
 return g
}
