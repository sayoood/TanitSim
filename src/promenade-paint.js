// Straight arrow template after Cerema IISR part 7, annex B.2.
// The seven points are in metres, along and across the road. The marks
// face away from the pedestrian crossing on the two receiving lanes.
export const arrowOutline=[[-2,-.075],[0,-.075],[0,-.35],[2,0],[0,.35],[0,.075],[-2,.075]]
export function receivingLanes(){
 const arrows=[]
 for(const x of [25.4,48.4])for(const offset of [1.864,5.564])arrows.push({x,offset})
 return arrows
}
export function approachBands(){
 // Keep the crossing, stop bar and rounded paving unobstructed.
 return {start:15.24,end:60.5,centreWidth:.158,dash:3.24,pitch:10,divider:3.705}
}
export function flowPaint(T,geom,put,oldMaterial,paint){
 const {start,end,centreWidth,dash,pitch,divider}=approachBands()
 const shape=new T.Shape()
 for(const [i,[u,v]] of arrowOutline.entries())i?shape.lineTo(u,v):shape.moveTo(u,v)
 shape.closePath()
 geom.flowArrow??=new T.ExtrudeGeometry(shape,{depth:.004,bevelEnabled:false,steps:1})
 return z=>{
  // The old markings get their own material so a recording can still
  // select the dashed layout without painting a second layer over it.
  put('box',paint,(end+start)/2,.014,z,end-start,.004,centreWidth)
  for(let i=0;i<5;i++){
   const x=18+pitch*i
   put('box',oldMaterial,x,.018,z,4,.013,.144)
   for(const side of [-1,1]){
    put('box',oldMaterial,x,.018,z+divider*side,3.32,.014,.135)
    put('box',paint,x,.014,z+divider*side,dash,.004,.137)
   }
  }
  for(const a of receivingLanes())put('flowArrow',paint,a.x,.012,z+a.offset,1,1,1,0,-Math.PI/2)
 }
}
