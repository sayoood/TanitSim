// Sparse 3D leaves in the avenue parking channel, with windrows at
// the gutter and occasional spill into the wheel paths. No physics actors.
import * as T from 'three'
import {random,at,crosses,delta} from './sim.js'
const {cos,sin,PI}=Math
const tones=[0xb88135,0x96612d,0xc58b36,0xb3934e,0x896233,0x775332,0x605028,0xb0a294,0x6a612e]
const blade=[[0,-.52],[-.44,-.335],[-.247,-.156],[-.546,.16],[-.175,.124],
 [0,.5],[.163,.111],[.505,.202],[.251,-.158],[.407,-.304]]
export function fallStrip(seed){
 const r=random(seed*383+7227)
 const coords=[],colors=[],ix=[]
 const append=(x,z,L,angle,tone)=>{
  const idx=coords.length/3,step=L*(.5+.43*r())
  const tint=new T.Color(tone).multiplyScalar(.52+r()*.49),h=.011+r()*.003
  coords.push(x,h+.002,z)
  tint.clone().multiplyScalar(1.32).toArray(colors,colors.length)
  for(const [j,[u,v]] of blade.entries()){
   const amp=v*L,w=u*step
   coords.push(x+amp*sin(angle)+w*cos(angle),h+L*.091*r(),z+amp*cos(angle)-w*sin(angle))
   tint.clone().multiplyScalar(j<5?.79:.462).toArray(colors,colors.length)
   ix.push(idx,idx+j+1,idx+1+(j+1)%blade.length)
  }
 }
 for(let i=0;i<32;i++){
  const z=(r()-.5)*12.6,x=9.57-r()**3*1.41
  for(let n=0;n<4+15*r();n++){
   const L=.055+r()*.113
   append(x-.52*r()**2,z+(r()-.5)*1.12,L,r()*2*PI,tones[Math.floor(tones.length*r())])
  }
 }
 for(let j=0;j<68;j++){
  const x=.32+r()**.59*8.46
  const gap=Math.abs((x%3.7)-1.85)
  if(gap>.51&&gap<1.17&&r()<.86)continue
  append(x,(r()-.5)*14.6,.049+r()**1.62*.107,r()*2*PI,tones[Math.floor(tones.length*r())])
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere()
 return g
}
export function fallenLeaves(geom,put,illuminance,setSection){
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 material.userData.noShadow=true
 illuminance.affect(material,'leaves')
 const r=random(547463)
 for(let i=0;i<4;i++)geom['fallen'+i]=fallStrip(i)
 for(let s=-224;s<285;s+=15){
  if(crosses.some(c=>Math.abs(delta(s,c))<18.7))continue
  setSection(s)
  for(const side of [-1,1]){
   const p=at(s)
   put('fallen'+Math.floor(4*r()),material,p.x,0,p.z,1,1,.827+r()*.172,side===1?0:PI)
  }
 }
 return w=>{
  material.visible=w.season==='autumn'&&w.snow<.24
  material.color.setScalar((1-w.rain*.48)*(1-w.snow*1.8))
 }
}
