import * as T from 'three'
import {meadowRime} from './round-wear.js'
import {hub,end,armLength,roadHalf,quarter,rotate,zc} from './round.js'

const {sin,cos,PI}=Math
const TAU=2*PI
// Offset zero is the matching drivable boundary in round.js. The road
// surface is 8 to 11 mm above datum. T2-style face, radiused arris, crown
// and 110 mm of bedding under the road. Wider blocks meet the island apron.
export function curbSection(w=.15){
 return [[0,-.096],[0,.014],[.022,.134],[.026,.144],[.032,.15],[.043,.154],
         [w-.007,.154],[w,.148],[w,-.096]]
}
export function vergeLoops(cx,p){
 const paths=[]
 const circular=(a,b,r,direction,kind='edge')=>paths.push({
  length:r*(b-a),kind,
  at:(u,d)=>{
   const t=a+u*(b-a),radius=r+direction*d
   return [cx+radius*sin(t),zc+radius*cos(t),0]
  }
 })
 circular(0,TAU,p.inner,-1,'apron')
 circular(0,TAU,p.inner-1.534,-1,'bed')
 for(const arm of p===hub?[0,1,2,3]:[cx>0?3:1]){
  const a=arm*quarter
  circular(a+p.finish,a+(p===hub?quarter:TAU)-p.finish,p.outer,1)
  for(const side of [-1,1]){
   const toWorld=(x,z,dy=0)=>{
    const point=rotate(arm,side*x,z)
    return [point.x+cx,point.z,dy]
   }
   const turn=quarter-p.finish
   paths.push({kind:'edge',length:turn*p.curb,at:(u,d)=>
    toWorld(p.curbX-(p.curb-d)*cos(u*turn),p.curbZ-(p.curb-d)*sin(u*turn))})
   const limit=p===hub?46:31
   paths.push({kind:'edge',length:limit-p.curbZ,at:(u,d)=>{
    const z=p.curbZ+u*(limit-p.curbZ)
    return toWorld(roadHalf+d,z,-.052*Math.max(0,z-40))
   }})
  }
 }
 return paths
}

// All return arcs share their terminal cross-section with the adjoining
// straight or circular sweep. Cut joints across the full width of the stone.
export function vergeGeometry(cx,p){
 const coords=[],uv=[],indices=[]
 let blocks=0
 function panel(a,b,c,d,aa,bb,cc,dd){
  const i=coords.length/3
  coords.push(...a,...b,...c,...d)
  indices.push(i,i+1,i+2,i+1,i+3,i+2)
  uv.push(...aa,...bb,...cc,...dd)
 }
 for(const path of vergeLoops(cx,p)){
  const apron=path.kind==='apron',bed=path.kind==='bed'
  const count=apron?164:Math.ceil(path.length/.995)
  const width=apron?.223:bed?.17:.15
  const section=curbSection(width)
  const point=(u,d,y,cut)=>{
   const [x,z,ramp]=path.at(u,d)
   return [x,y+(bed?.123:0)+ramp-cut,z]
  }
  for(let i=0;i<count;i++){
   // Four longitudinal samples make recessed mortar joints and a solid
   // runoff edge. No overlapping boxes, decals or depth bias.
   const fade=.904+.14*Math.sin(++blocks*138.53)
   const tone=apron?(i%4?fade*.54:fade*1.83):fade
   const cut=.009/path.length
   const positions=[i/count,i/count+cut,(i+1)/count-cut,(i+1)/count]
   for(let j=0;j<3;j++){
    const u=positions[j],v=positions[j+1]
    const before=j===0?.005:0,after=j===2?.005:0
    const a=before?.37:1,b=after?.37:1
    for(let k=1;k<section.length;k++){
     const [d,y]=section[k-1],[e,h]=section[k]
     panel(point(u,d,y,before),point(u,e,h,before),point(v,d,y,after),point(v,e,h,after),
      [tone*a,y],[tone*a,h],[tone*b,y],[tone*b,h])
    }
   }
   if(path.kind!=='edge')continue
   // The original shoulder ended in mid-air at -56 mm above a -128 mm
   // meadow. Roll the soil down through the ground and keep it behind stone.
   const rim=[[.149,.113],[.215,.107],[.39,.097],[.93,.041],[1.68,-.042],[2.43,-.146]]
   for(let k=1;k<rim.length;k++){
    const [d,y]=rim[k-1],[e,h]=rim[k]
    const u=i/count,v=(i+1)/count
    panel(point(u,d,y,0),point(u,e,h,0),point(v,d,y,0),point(v,e,h,0),
     [-1,d],[-1,e],[-1,d],[-1,e])
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere()
 g.userData.blocks=blocks
 return g
}

export function vergeMeshes(parent,A,illuminance,fieldColor){
 const m=new T.MeshStandardMaterial({map:A.forms,roughness:.89,side:T.DoubleSide})
 m.onBeforeCompile=shader=>{
  shader.uniforms.vergeGrass={value:A.meadow}
  shader.uniforms.vergeHue={value:fieldColor}
  shader.uniforms.vergeStone={value:A.shoulder}
  shader.uniforms.vergeGrit={value:A.repairs}
  shader.fragmentShader='uniform vec3 vergeHue; uniform sampler2D vergeGrass,vergeStone,vergeGrit;\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 xy=worldP.xz+worldP.y*vec2(.73,.88);
   vec3 slab=texture2D(map,xy*.84).rgb;
   // Continue the meadow in world coordinates through the toe of the bank.
   vec2 meadowUV=worldP.xz*.132;
   vec3 baseGrass=texture2D(vergeGrass,meadowUV*1.52).rgb;
   float mass=texture2D(vergeGrass,meadowUV*.109).g;
   float shade=.697+.157*sin(meadowUV.x*.69+meadowUV.y*.53)+1.55*mass;
   diffuseColor.rgb=baseGrass*vergeHue*shade;
   ${meadowRime}
   vec3 grass=diffuseColor.rgb;
   vec3 mineral=texture2D(vergeStone,xy*.74).rgb;
   vec2 grit=texture2D(vergeGrit,xy*.578).rg;
   float wear=clamp(.65+.81*grit.y,.64,1.34);
   float lift=smoothstep(.011,.156,faceUV.y+.029*(grit.x-.5));
   vec3 cement=(.102+slab*vec3(1.33,1.35,1.37))*(.51+.39*lift)*max(0.,faceUV.x);
   float soil=step(faceUV.x,0.);
   float grassEdge=smoothstep(.155,.63,faceUV.y+.56*(grit.y-.5)+.19*(grit.x-.5));
   vec3 bed=mix(mineral*vec3(.49,.421,.38),grass*.94,grassEdge);
   bed*=mix(.53,1.,smoothstep(.15,.295,faceUV.y));
   float frost=orchardWear*smoothstep(.085,.88,settledSnow)*mix(lift,1.,soil);
   vec3 dry=mix(cement,bed,soil)*wear*(1.-damp*.26);
   vec3 surface=mix(dry,vec3(.72,.79,.84)*(.71+.288*wear),frost);
   diffuseColor.rgb=mix(surface,grass,soil*smoothstep(.54,1.95,faceUV.y));
  `)
 }
 illuminance.affect(m,'verge107')
 for(const x of [-armLength,0,armLength]){
  const o=new T.Mesh(vergeGeometry(x,x?end:hub),m)
  o.name='Orchard rolled edge '+x
  o.receiveShadow=true
  parent.add(o)
 }
}
