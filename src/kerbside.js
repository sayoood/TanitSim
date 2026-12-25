// City furnishing strip. Everything fits between the kerb and the pedestrian path.
import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {texture} from './models.js'

function paint(g,color){
 const c=new T.Color(color)
 const n=g.attributes.position.count,values=new Float32Array(3*n)
 for(let i=0;i<n;i++)c.toArray(values,3*i)
 g.setAttribute('color',new T.BufferAttribute(values,3))
 return g
}
function hopper(lid){
 const parts=[]
 function box(c,x,y,z,w,h,d,pitch=0){
  parts.push(paint(new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z),c))
 }
 const rubber=0x20201f,frame=0x495051,grey=0x747c79
 // Taper injection-moulded container. Top rim and fork ribs project past the bin.
 const shell=new T.BoxGeometry(1.206,.803,.699)
 const pos=shell.attributes.position
 for(let i=0;i<pos.count;i++)if(pos.getY(i)<0){
  pos.setX(i,pos.getX(i)*.906)
  pos.setZ(i,pos.getZ(i)*.836)
 }
 shell.computeVertexNormals()
 parts.push(paint(shell.translate(0,.633,0),grey))
 box(frame,0,.252,0,1.099,.04,.58)
 box(frame,0,1.018,0,1.295,.053,.749)
 box(lid,0,1.076,0,1.315,.065,.768)
 box(lid,0,1.122,-.158,1.263,.084,.418)
 box(lid,0,1.129,.149,1.257,.056,.34,.19)
 box(frame,0,1.086,.375,.379,.043,.045)
 box(0xe4e1d9,0,.899,.341,.268,.128,.004,.07)
 for(const x of [-1,1]){
  box(frame,x*.626,.963,0,.095,.08,.314)
  box(0xa6afa6,x*.554,.92,.324,.031,.18,.055)
  for(const z of [-1,1]){
   const X=x*.451,Z=z*.226
   box(frame,X,.18,Z,.08,.127,.089)
   for(const [color,r,d] of [[rubber,.078,.063],[0x9ca8a3,.039,.068]]){
    const roll=new T.CylinderGeometry(r,r,d,12).rotateZ(Math.PI/2).translate(X,.078,Z)
    parts.push(paint(roll,color))
   }
  }
  for(let i=0;i<5;i++){
   const y=.635+i*.053
   box(i%2?0xf0f0eb:0xbc3826,x*.487,y,.329+(y-.635)*.071,.074,.054,.008,.072)
  }
  box(0x69716d,x*.32,.656,.329,.046,.654,.024,.073)
 }
 return mergeGeometries(parts)
}
function board(kind){
 const map=texture((c,w,h)=>{
  c.fillStyle='#f0eee3';c.fillRect(0,0,w,h)
  c.textAlign='center'
  if(kind==='parking'){
   c.fillStyle='#11488c';c.fillRect(12,12,360,360)
   c.fillStyle='#fff';c.font='bold 374px Arial';c.fillText('P',192,320)
   c.fillStyle='#162c44';c.fillRect(0,383,384,13)
   c.fillRect(60,437,254,13)
   c.beginPath();c.moveTo(50,444);c.lineTo(114,410);c.lineTo(114,477);c.fill()
   c.font='bold 52px Arial';c.fillText('8 h – 20 h',192,533)
  }else{
   const grad=c.createLinearGradient(0,0,w,h)
   grad.addColorStop(0,'#183541');grad.addColorStop(1,'#0e8a88')
   c.fillStyle=grad;c.fillRect(0,0,w,h)
   c.fillStyle='#e07f4f';c.beginPath();c.arc(227,164,132,0,Math.PI*2);c.fill()
   c.fillStyle='#f1c57b'
   for(let j=0;j<12;j++)c.fillRect(0,138+j*14,289-j*9,6)
   c.fillStyle='#f6ead7';c.font='bold 108px Georgia';c.fillText('Jazz',192,377)
   c.font='bold 45px Arial';c.fillText('SUR QUAI',192,442)
   c.font='28px Arial';c.fillText('16 – 25  SEPTEMBRE',192,534)
  }
 },384,576)
 return new T.MeshStandardMaterial({map,roughness:.7,side:T.DoubleSide})
}
export function kerbside({geom,put,illuminance,kit}){
 const body=new T.MeshStandardMaterial({vertexColors:true,roughness:.734})
 const steel=new T.MeshStandardMaterial({color:0x656663,roughness:.52,metalness:.43})
 const pay=board('parking'),fest=board('jazz')
 for(const m of [body,steel,pay,fest])illuminance.affect(m)
 const lids=[0x23575f,0xbb8227,0x444846]
 lids.forEach((v,i)=>geom['hopper'+i]=hopper(v))
 return {
  bins(s,side,z,pair){
   const x=side*10.622
   for(let i=0;i<(pair?2:1);i++){
    const Z=z+i*1.429,rot=-side*Math.PI/2+.033*Math.cos(s)
    put('hopper'+(Math.abs(s+side)+i)%3,body,x,.155,Z,1,1,1,rot)
    kit.shadow(x,Z,2.025,1.272,rot,.175)
   }
  },
  post(s,side,z){
   const x=side*10.38
   const permit=(s+224)%60===0
   const y=permit?2.945:4.185,w=permit?.57:.794,h=w*1.5
   const dx=permit?0:side*.515
   if(dx)for(const sign of [-1,1])put('box',steel,x+dx,y+sign*h*.5,z,w+.165,.032,.039)
   put('box',steel,x+dx,y,z,w+.019,h+.018,.061)
   put('plane',permit?pay:fest,x+dx,y,z+.035,w,h,1)
  }
 }
}
