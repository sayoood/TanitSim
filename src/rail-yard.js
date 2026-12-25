import * as T from 'three'
import {concrete} from './expressway.js'
import {mat} from './models.js'
import {turnPose,turnStart,arcLength} from './turnaround.js'

// One local coordinate system per portal. Distance is measured from the
// junction, transverse offsets increase with world Z on both approaches.
export function railYard({A,put,illuminance,sunlit,paint,cellAt,sign}){
 const enamel=concrete(A.enamel,0xdddddc),soot=concrete(A.enamel,0x78838a)
 for(const m of [enamel,soot]){m.metalness=.31;m.roughness=.54}
 const concreteWall=concrete(A.forms,0xb9b5aa),cap=concrete(A.viaduct,0xe2d6c3)
 const damp=concrete(A.viaduct,0x716b60)
 const iron=mat(0x424744,.57,.53),zinc=mat(0x95948b,.46,.49),copper=mat(0x784c38,.68,.33)
 const lacquer=mat(0xf0b536,.53,.15),black=mat(0x232627,.84,.04)
 const lamp=new T.MeshStandardMaterial({emissive:0xfff3d9,emissiveIntensity:2.5})
 for(const m of [enamel,soot,cap,damp,concreteWall])illuminance.affect(m,'structural')
 for(const m of [iron,zinc,copper,lacquer,black])illuminance.affect(m)
 const placard=sign('Accès réservé','Service des voies','#234048')
 return (s,d,z)=>{
  cellAt(s,d,0)
  const box=(m,x,y,l,w,h,b,rx=0)=>put('box',m,d*x,y,z+l,w,h,b,0,rx)
  const pipe=(m,x,y,l,r,h,rx=0,rz=0)=>put('cyl',m,d*x,y,z+l,r,h,r,0,rx,rz)
  const east=d>0,deck=east?5.84:5.49,front=east?99.36:100.22
  const beam=(m,x,y,l,dy,dl,w,h)=>box(m,x,y,l,w,h,Math.hypot(dy,dl),-Math.atan2(dy,dl))
  // Rolled plate web, projecting flanges, footways, parapet and braces.
  const base=deck+.08
  box(soot,front+.375,base+1.314,0,1.14,2.7,23.27)
  box(enamel,front-.22,base+1.305,0,.104,2.53,22.94)
  for(const k of [0,1]){
   const y=base+k*2.59
   box(iron,front-.247,y,0,.87,.134,23.45)
   box(enamel,front-.614,y+.04,0,.178,.168,23.52)
   box(soot,front-.382,y+(k?-.19:.19),0,.22,.077,23.16)
   box(enamel,front-.292,base+2.921+k*.71,0,.056,.055,23.38)
  }
  for(let i=-6;i<=6;i++){
   const l=1.92*i
   box(enamel,front-.391,base+1.29,l,.259,2.455,.08)
   box(soot,front-.544,base+1.29,l,.091,2.49,.23)
   box(enamel,front-.312,base+3.095,l,.068,1.16,.068)
   if(i===6)break
   const dy=2.16*(i<0?-1:1)
   beam(enamel,front-.359,base+1.299,l+.96,dy,1.78,.142,.156)
   for(let j=1;j<=6;j++)box(iron,front-.298,base+3.15,l+.274*j,.034,.94,.031)
  }
  for(const a of [-1,1]){
   box(concreteWall,front+.346,deck*.5,a*9.67,1.58,deck,4.32)
   for(const [y,h] of [[.375,.73],[.79,.139],[deck-.53,.22],[deck-.28,.19],[deck-.091,.18]])
    box(y<.8?damp:cap,front-.348,y,a*9.72,.658,h,4.405)
   box(cap,front-.48,deck*.5,a*7.883,.38,deck-.66,.71)
   for(let i=0;i<5;i++){
    const x=103.02+5.14*i
    box(concreteWall,x,2.68,a*7.591,5.124,5.39,.222)
    box(damp,x,.425,a*7.55,5.13,.862,.149)
    box(soot,x,1.26,a*7.54,5.125,.166,.17)
    box(soot,x+2.58,deck-.153,0,.175,.369,15.098)
    box(enamel,x+2.58,deck-.34,0,.366,.046,15.117)
    box(iron,x+2.58,2.57,a*7.523,.329,5.2,.19)
    beam(enamel,x+2.58,deck-.86,a*6.92,-1.136,a*1.14,.21,.162)
    box(iron,x,deck-.467,a*3.01,2.02,.16,.53)
    box(lamp,x,deck-.558,a*3.01,1.825,.055,.409)
    illuminance.add(d*x,deck-.61,z+a*3.01,-51,true)
   }
   for(const offset of [0,.16,.32])
    pipe(iron,112.97,deck-.235,a*(4.97+offset),.055,26.8,0,Math.PI/2)
  }
  // Depot shutters sit behind the solid road closure, no invisible
  // collision objects in the turning envelope.
  box(damp,126.73,2.707,0,.566,5.46,15.11)
  for(const a of [-1,1]){
   const l=a*3.75
   box(soot,126.426,2.2,l,.15,4.4,6.52)
   box(iron,126.11,4.54,l,.68,.579,6.75)
   for(const b of [-1,1])box(enamel,126.15,2.11,l+b*3.26,.5,4.22,.169)
   for(let i=0;i<14;i++)box(iron,126.32,1.39+i*.207,l,.085,.044,6.41)
   for(let i=0;i<6;i++)box(black,126.31,3.54,l+(i-2.5)*.88,.141,.32,.71)
   box(iron,126.19,4.932,l,.681,.179,2.54)
   box(lamp,125.93,4.858,l,.285,.056,2.23)
   for(let j=0;j<3;j++){
    const edge=l+(j-1)*2.12
    box(enamel,126.27,2.397,edge,.197,1.814,.083)
    box(zinc,126.15,2.076,edge,.049,.153,.187)
   }
  }

  // Guide line around the inside of the permitted turn. The path is
  // shared with the controller and leaves the centre open to the driver.
  for(let i=0;i<14;i++){
   const p=turnPose(turnStart+arcLength*(i+.5)/14,d,z,0,0)
   put('box',paint,p.x,.021,p.z,.12,.012,.676,-p.h)
  }
  cellAt(s,d,1)
  for(const a of [-1,1]){
   const l=a*8.556
   pipe(iron,front-.61,deck*.5,l,.117,deck)
   for(let j=0;j<5;j++){
    const y=.58+j*1.07
    pipe(copper,front-.61,y,l,.15,.11)
    box(iron,front-.456,y,l,.392,.065,.185)
   }
   box(black,front-.692,1.3,a*7.9,.092,2.4,.453)
   for(let i=0;i<7;i++){
    box(lacquer,front-.744,.31+.323*i,a*7.9,.04,.16,.457,a*.371)
   }
   for(let i=0;i<10;i++){
    box(damp,front-.46,.91+.41*i,a*10.15,.053,.019,3.32)
    box(damp,front-.46,1.118+.41*i,a*(9.44+i%2*.94),.053,.409,.022)
   }
   box(enamel,front-.49,2.91,a*9.967,.056,1.1,2.157)
   put('plane',placard,d*(front-.523),2.91,z+a*9.967,2.08,1.04,1,-d*Math.PI/2)
  }
  for(let i=-6;i<=6;i++){
   const l=1.92*i
   for(const a of [-1,1]){
    box(enamel,front-.594,base+1.29+a*.959,l,.073,.415,.399)
    for(let k=0;k<8;k++)
     pipe(iron,front-.627,base+1.297+a*(.086+k*.149),l,.034,.057,0,Math.PI/2)
    if(i<6)for(let k=0;k<7;k++)
     pipe(iron,front-.71,base+1.34+a*1.3,l+.14+.27*k,.035,.038,0,Math.PI/2)
   }
  }
 }
}
