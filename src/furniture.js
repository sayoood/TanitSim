import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {texture} from './models.js'

export function streetKit({A,geom,put,illuminance}){
 const steel=new T.MeshStandardMaterial({color:0x343936,metalness:.4,roughness:.65})
 const grain=A.wood.clone()
 grain.repeat.set(.33,1)
 const slat=new T.MeshStandardMaterial({color:0xe8934b,map:grain,roughness:.612})
 const canopy=new T.MeshBasicMaterial({map:texture((c,w,h)=>{
  const g=c.createRadialGradient(w/2,h/2,.01,w/2,h/2,w/2)
  for(const [x,a] of [[0,.78],[.12,.62],[.32,.37],[.61,.12],[1,0]])g.addColorStop(x,'rgba(22,16,10,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,w,h)
 },96,96),transparent:true,opacity:.83,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.45})
 canopy.userData.noShadow=true
 const grate=new T.MeshStandardMaterial({map:texture((c,w,h)=>{
  c.fillStyle='#25231e';c.fillRect(0,0,w,h)
  for(let i=0;i<4;i++){
   c.save();c.translate(w/2,h/2);c.rotate(Math.PI*.5*i)
   for(let k=0;k<12;k++){
    const d=88+k*14
    c.fillStyle='#6b6861';c.fillRect(-d,-d-8,2*d,9)
    c.fillStyle='#aea9a3';c.fillRect(-d,-d-8,2*d,1.3)
   }
   for(let j=-1;j<2;j++){
    c.strokeStyle='#696861';c.lineWidth=7;c.beginPath();c.moveTo(j*88,-88);c.lineTo(j*256,-256);c.stroke()
   }
   c.restore()
  }
 },512,512),roughness:.69,metalness:.514})
 for(const m of [slat,steel,grate])illuminance.affect(m)
 // Le Lyonnais reference. Height is measured from the top of paving.
 const boards=[],legs=[]
 function add(parts,x,y,z,w,h,d,pitch=0){
  parts.push(new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z))
 }
 for(let i=0;i<4;i++)add(boards,0,.4225,.225-.123*i,1.8,.035,.109)
 for(let i=0;i<2;i++)add(boards,0,.56+i*.118,-.244-i*.019,1.8,.106,.035,-.16)
 for(const a of [-1,1]){
  const X=a*.703
  add(legs,X,.359,0,.054,.088,.526)
  for(const b of [-1,1]){
   add(legs,X,.188,b*.185,.048,.367,.043,.202*b)
   add(legs,X,.027,b*.226,.091,.054,.117)
  }
  add(legs,X,.535,-.26,.051,.401,.048,-.13)
  for(let j=0;j<4;j++)add(legs,X,.44,.225-.123*j,.019,.005,.019)
 }
 geom.benchSlats=mergeGeometries(boards)
 geom.benchMetal=mergeGeometries(legs)
 function shadow(x,z,W,D,turn=0,y=.171){put('plane',canopy,x,y,z,W,D,1,turn,-Math.PI/2)}
 function bench(x,y,z,turn){
  put('benchSlats',slat,x,y,z,1,1,1,turn)
  put('benchMetal',steel,x,y,z,1,1,1,turn)
  shadow(x,z,3.8,1.476,turn,y+.021)
  for(const a of [-1,1])shadow(x+.7*a*Math.cos(turn),z-.7*a*Math.sin(turn),.488,1.231,turn,y+.022)
 }
 function treePit(x,z,y){
  put('box',steel,x,y+.002,z,1.525,.011,1.525)
  put('plane',grate,x,y+.011,z,1.5,1.5,1,0,-Math.PI/2)
  shadow(x,z,2.4,2.24,0,y+.024)
 }
 return {bench,shadow,treePit}
}
