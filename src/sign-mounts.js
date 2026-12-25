import {patina} from './patina.js'
import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'
const {PI}=Math
function assembled(parts){
 const g=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p))
 for(const p of parts)p.dispose()
 g.computeBoundingBox()
 return g
}
export function galvanized(map){
 return new T.MeshStandardMaterial({map,color:0xe6e9eb,metalness:.43,roughness:.48,side:T.DoubleSide})
}
// Face is local +Z, post centre Z = 0. Keep the two pressed rims,
// the rail flanges and the clamp fasteners as real silhouettes.
export function mounts(geom,A,illuminance){
 const zinc=galvanized(A.zinc)
 illuminance.affect(zinc);patina(zinc,{layer:'zinc'})
 const box=(x,y,z,w,h,d)=>new T.BoxGeometry(w,h,d).translate(x,y,z)
 const bolt=(x,y,z,r,h)=>new T.CylinderGeometry(r,r,h,6).rotateX(PI/2).translate(x,y,z)
 function rails(tall){
  const parts=[]
  for(const s of [-1,1]){
   const y=s*(tall?.218:.161),x=tall?(s>0?.15:.408):.32
   for(const a of [-1,1]){
    parts.push(box(0,y+a*.024,.061,2*x,.006,.029))
    parts.push(bolt(a*.073,y,-.066,.015,.022),bolt(a*.073,y,-.01,.008,.127))
    parts.push(box(a*.069,y,-.05,.062,.047,.012))
   }
   parts.push(box(0,y,.048,2*x,.046,.006),box(0,y,-.054,.129,.048,.014))
  }
  return parts
 }
 const face=new T.CircleGeometry(.443,72)
 geom.speedFace=face
 geom.speedMount=assembled([
  new T.CylinderGeometry(.448,.448,.026,72).rotateX(PI/2).translate(0,0,.086),
  new T.TorusGeometry(.446,.0062,8,72).translate(0,0,.099),
  new T.TorusGeometry(.443,.008,8,72).translate(0,0,.074),
  ...rails(false)
 ])
 // Whole right-hand plate in the supplied highway frame measured 132 × 125
 // pixels. Undo unknown perspective with a regular central triangle, then
 // follow the ink contour at 512 by 449. Leave 4 mm around the enamel.
 const plate=new T.Shape()
 const pts=[[.717,-.598],[0,.638],[-.717,-.598]]
 for(let i=0;i<3;i++){
  const [x,y]=pts[i],a=pts[(i+2)%3],b=pts[(i+1)%3]
  plate[i?'lineTo':'moveTo'](x+.049*(a[0]-x),y+.049*(a[1]-y))
  plate.quadraticCurveTo(x,y,x+.049*(b[0]-x),y+.049*(b[1]-y))
 }
 plate.closePath()
 const skin=new T.ShapeGeometry(plate,10)
 const p=skin.attributes.position
 for(let i=0;i<p.count;i++)skin.attributes.uv.setXY(i,.5+p.getX(i)/1.47,.5+p.getY(i)/1.29)
 geom.iceFace=skin
 geom.iceMount=assembled([
  new T.ExtrudeGeometry(plate,{depth:.02,bevelSegments:3,bevelThickness:.004,bevelSize:.014,curveSegments:10}).translate(0,0,.079),
  ...rails(true)
 ])
 return zinc
}
export function buildCastings(geom,put,illuminance,A){
 const dark=new T.MeshStandardMaterial({color:0x202126,roughness:.51,metalness:.14})
 const skin=new T.MeshStandardMaterial({color:0x393e40,roughness:.52,metalness:.18})
 const zinc=galvanized(A.zinc)
 for(const m of [dark,skin,zinc]){illuminance.affect(m);patina(m,m===zinc?{layer:'zinc'}:{})}
 const cores=[],faces=[],clips=[]
 for(let i=-1;i<=1;i++){
  const y=.438*i
  cores.push(new RoundedBoxGeometry(.49,.434,.343,2,.043).translate(0,y,-.204))
  // Weather seal, flanged door and two external hinges for each section.
  faces.push(new RoundedBoxGeometry(.505,.433,.051,2,.022).translate(0,y,-.025))
  for(const k of [-1,1]){
   clips.push(new T.CylinderGeometry(.014,.014,.078,8).translate(-.249,y+.139*k,-.045))
   clips.push(new T.BoxGeometry(.046,.026,.057).translate(.247,y+.131*k,-.045))
   clips.push(new T.CylinderGeometry(.009,.009,.019,6).rotateX(PI/2).translate(.236,y+.131*k,-.01))
  }
  for(let n=0;n<4;n++)cores.push(new T.BoxGeometry(.254,.009,.023).translate(0,y-.106+n*.026,-.38))
 }
 // Rounded end caps and rear lugs. Scale with the visibility range of the mast.
 for(const k of [-1,1]){
  cores.push(new RoundedBoxGeometry(.291,.079,.257,2,.024).translate(0,k*.673,-.214))
  clips.push(new T.CylinderGeometry(.061,.061,.071,12).rotateX(PI/2).translate(0,k*.569,-.399))
 }
 geom.darkSignal=assembled(cores)
 geom.signalDoors=assembled(faces)
 geom.signalHinges=assembled(clips)
 function add(x,y,z,ry,scale){
  for(const [shape,m] of [['darkSignal',dark],['signalDoors',skin],['signalHinges',zinc]])put(shape,m,x,y,z,scale,scale,scale,ry)
 }
 add.finish=amber=>skin.color.set(amber?0xe29223:0x393e40)
 return add
}

