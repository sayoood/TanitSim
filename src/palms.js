import * as T from 'three'
import {texture} from './models.js'
import {random} from './sim.js'
const {cos,sin,PI,pow}=Math

function leaflets(r){
 // Two ranks of pinnate leaflets, with light veins and occasional dry tips.
 // Opacity is used for the gaps. The curvature comes from the frond mesh.
 const leaf=texture((ctx,w,h)=>{
  ctx.translate(w*.5,h);ctx.scale(1,-1)
  for(const sign of [-1,1])for(let i=0;i<78;i++){
   const k=i/77,base=h*(.045+k*.88)+r()*7
   const len=pow(Math.max(.02,sin(k*PI)),.46)*(.75+.23*r())
   const x=sign*len*w*.497,y=len*(54+87*r()+k*135)
   const f=.53+r()*.61
   ctx.beginPath();ctx.moveTo(-2*sign,base)
   ctx.quadraticCurveTo(x*.52,base+y*.72+22,x,base+y*.77)
   ctx.quadraticCurveTo(x*.54,base+y*.58,0,base-7)
   const grad=ctx.createLinearGradient(0,0,x,0)
   grad.addColorStop(0,'rgb('+(35*f)+','+(52*f)+','+(26*f)+')')
   grad.addColorStop(.64,'rgb('+(110*f)+','+(126*f)+','+(63*f)+')')
   grad.addColorStop(1,r()<.16?'#b4975d':'#899452')
   ctx.fillStyle=grad;ctx.fill()
   ctx.strokeStyle='#e2d69165';ctx.lineWidth=1.24
   ctx.beginPath();ctx.moveTo(0,base);ctx.quadraticCurveTo(x*.49,base+y*.67+12,x*.92,base+y*.76);ctx.stroke()
  }
  ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(-2,h*.75);ctx.lineTo(0,h);ctx.lineTo(3,h*.75);ctx.lineTo(7,0)
  ctx.fillStyle='#867948';ctx.fill()
 },512,1536)
 leaf.anisotropy=4
 return leaf
}
function fronds(r){
 const points=[],indices=[],uv=[],colors=[],steps=9
 for(let j=0;j<52;j++){
  const a=j*2.39996323+r()*.69
  const k=j/51,z=cos(a),x=sin(a)
  const reach=(.71+3.83*sin(.85*PI*k+.035))*(.81+r()*.26)
  const lift=3.12-k*3.47+r()*1.23
  const sag=.043+2.42*k+r()*.88
  const width=.351+.219*r()
  const twist=(r()-.5)*1.13
  const first=points.length/3,shade=1.04-.28*k+.38*r()
  const leafColor=new T.Color().setRGB(shade*(k>.87?1.52:1),shade*(k>.87?.82:1.04),shade*(k>.87?.51:1.07))
  for(let i=0;i<=steps;i++){
   const t=i/steps,along=reach*(t*(1.62-.62*t)),height=lift*t+sin(PI*t)*(.536+.63*k)-sag*t*t
   const roll=twist*t+.12*sin(t*4.4+a)
   for(let q=-1;q<=1;q++){
    const side=width*q*cos(roll)
    points.push(x*along+side*z,height-width*(q*q*.425-q*sin(roll)),z*along-side*x)
    uv.push(q*.5+.5,t)
    const value=(.52+.49*t)*(q===0?1.13:.93)
    colors.push(leafColor.r*value,leafColor.g*value,leafColor.b*value)
   }
   if(i<steps)for(let q=0;q<2;q++){
    const v=first+i*3+q
    indices.push(v,v+3,v+1,v+1,v+3,v+4)
   }
  }
 }
 const g=new T.BufferGeometry()
 for(const [key,arr,n] of [['position',points,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new T.Float32BufferAttribute(arr,n))
 g.setIndex(indices);g.computeVertexNormals()
 return g
}
export function palms(A,geom){
 const r=random(845)
 A.palm.repeat.set(1,2.77);A.palmN.repeat.copy(A.palm.repeat)
 const bark=new T.MeshStandardMaterial({map:A.palm,normalMap:A.palmN,roughness:.92,color:0xbba78f})
 const g=new T.CylinderGeometry(.226,.328,1,10,19)
 const p=g.attributes.position
 for(let i=0;i<p.count;i++){
  const y=p.getY(i)+.5
  const k=1+.04*cos(y*93)+.32*pow(y,14)+.18*pow(1-y,14)
  p.setXYZ(i,p.getX(i)*k+.391*y*y,y,p.getZ(i)*k+.16*sin(PI*y))
 }
 g.computeVertexNormals()
 geom.trunk=g;geom.crown=fronds(r)
 const wind={value:0},gust={value:0}
 const canopy=new T.MeshLambertMaterial({map:leaflets(r),alphaTest:.405,alphaToCoverage:false,vertexColors:true,side:T.DoubleSide})
 canopy.onBeforeCompile=shader=>{
  shader.uniforms.wind=wind;shader.uniforms.gust=gust
  shader.vertexShader='uniform float wind; uniform float gust;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float flutter=sin(wind+dot(instanceMatrix[3].xz,vec2(.073,.123))+position.z*.754+position.x*.86);
   transformed.x+=gust*flutter*uv.y*uv.y;
   transformed.y+=gust*.35*sin(2.07*wind+position.z+position.x)*uv.y;
  `)
 }
 canopy.userData.shadowFoliage='palm'
 return {bark,canopy,update(sim,w){
  wind.value=sim.time*(1.21+.047*w.wind);gust.value=Math.min(.35,w.wind*.014)
  canopy.color.set(w.season==='autumn'?0xd4b077:0xf9fff1).lerp(new T.Color(1.7,1.8,1.84),w.snow*.58)
 }}
}

