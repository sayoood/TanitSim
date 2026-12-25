import {meadow} from './meadow.js'
import * as T from 'three'
import {at,length,zones,width,random,clamp} from './sim.js'
import {first as startWall,last as endWall,driveway} from './court-layout.js'
import {ridge,parcel,furrow} from './parcels.js'
import {northSeam,southSeam} from './round.js'
import {mesh} from './models.js'
const {abs,max,min,sin,cos,PI}=Math
import {crossings as bridges} from './spans.js'
const rural=zones[4].s-90,village=zones[5].s-75
const ramp=t=>{t=clamp(t,0,1);return t*t*(3-2*t)}
function embankment(s,d,side){
 if(s>rural+25||s<607)return 0
 const envelope=ramp((s-607)/56)*ramp((rural+25-s)/54)
 const hill=2.7+1.54*sin(s*.036+side*2)+1.08*cos(s*.027+.8*side)
 const raised=hill*ramp((d-6)/17)*(1-ramp((d-23)/17))
 let bridge=0
 for(const x of bridges){
  const outer=Math.max(0,abs(s-x)-6.2)
  const H=6.9*ramp((d-3.3)/15.4)*(1-ramp((d-31)/12))
  bridge=Math.max(bridge,H*(1-ramp(outer/22)))
 }
 return Math.max(raised,bridge)*envelope
}
export function bed(s,d,side){
 const rise=ramp((d-.67)/2.34),fall=1-ramp((d-4.1)/3.2)
 const rim=(.137+.088*sin(s*.223+1.8*side)+.04*cos(s*.89)+.057*sin(d*1.35))*rise*fall
 const countryside=s>rural+12&&s<village-18
 const field=countryside?ramp((d-9)/8)*(1-ramp((d-28)/8))*(.15+.104*cos(s*.31)):0
 return -.047+Math.max(0,rim)+field+embankment(s,d,side)+ridge(s,d,side)
}
function margin(A,snow,verge){
 const m=new T.MeshStandardMaterial({map:A.shoulder,roughness:.96,side:T.DoubleSide})
 m.userData.turf=1
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{fieldColor:{value:verge.color},snowLevel:snow,meadow:{value:A.meadow},bank:{value:A.bank},litter:{value:A.litter}})
  shader.vertexShader='attribute vec2 boundary; attribute vec4 furrow; varying vec4 farm; varying vec2 vergeCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvergeCoord=boundary; farm=furrow;')
  shader.fragmentShader='varying vec4 farm; varying vec2 vergeCoord; uniform float snowLevel; uniform vec3 fieldColor; uniform sampler2D meadow,bank,litter;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   float s=vergeCoord.y, offset=vergeCoord.x;
   float hue=texture2D(litter,vMapUv*vec2(.157,.102)).g;
   vec3 moss=texture2D(bank,vMapUv*.41).rgb;
   vec3 lawn=texture2D(meadow,vMapUv*2.55).rgb;
   vec3 edge=texture2D(map,vMapUv*vec2(1.7,2.4)).rgb;
   float pathWidth=.39+.1*sin(s*.215)+.113*cos(s*3.13)+.52*(hue-.195);
   float grain=clamp(1.33*(edge.g-edge.b)+.57*(lawn.g-.15),-.13,.13);
   float green=smoothstep(pathWidth-.17,pathWidth+.23,offset+grain);
   vec3 slope=mix(lawn*vec3(.297,.518,.162),moss*vec3(.945,.9,.82),.469);
   slope*=.924+.22*sin(s*.193+offset*.311)+.86*(hue-.155);
   vec3 base=mix(edge.ggg*vec3(1.39,1.227,1.113),slope,green);
   base*=.69+.31*smoothstep(-.05,.41,offset);
   base*=1.-green*(.12+.25*smoothstep(.03,.24,hue));
   vec3 baseGrass=texture2D(meadow,vMapUv*1.52).rgb;
   float mass=texture2D(meadow,vMapUv*.109).g;
   float shade=.697+.157*sin(vMapUv.x*.69+vMapUv.y*.53)+1.55*mass;
   vec3 region=diffuse*mix(base,vec3(.67,.707,.739)*(.71+hue),snowLevel);
   float curve=1.-smoothstep(4.,8.81,offset);
   diffuseColor.rgb=mix(baseGrass*fieldColor*shade,region,curve);
   if(farm.z>0.||abs(farm.w)>0.){
    float row=mod(floor(farm.x+.5),27.);
    float planted=(row==15.||row==16.)?0.:1.;
    float along=abs(fract(farm.x+.5)-.5);
    float soil=1.-smoothstep(.096,.244,along+.082*(hue-.21)+.051*sin(18.*offset+s*4.4));
    float path=1.-smoothstep(.21,.57,abs(abs(farm.y+1.06)-.49)+.13*sin(.73*s));
    float zone=farm.z*smoothstep(-.43,.07,farm.y)*(1.-smoothstep(24.8,25.9,offset));
    float exposure=zone*soil*planted;
    float dirt=max(exposure,path*.67*farm.z*(1.-abs(farm.w)*.42));
    vec3 grove=mix(diffuseColor.rgb,edge.rrr*vec3(.633,.428,.216)*(.69+2.06*hue),dirt*.87*(1.-snowLevel));
    float ao=1.-zone*(.21+.53*soil)*planted*(1.-smoothstep(.08,.47,along));
    float baseShade=1.-abs(farm.w)*(1.-smoothstep(.16,.76,abs(offset-(farm.w>0.?2.15:2.66))))*.51;
    diffuseColor.rgb=grove*ao*baseShade;
   }
  `)
 }
 return m
}
function ribbon(scene,m,first,last,side,gates=null){
 const positions=[],indices=[],uv=[],coord=[],beds=[]
 const N=Math.ceil((last-first)/1.69)
 const ds=[-.09,.21,.6,1.34,2.12,3,4.7,6,7.44,9]
 if(first>rural-94&&first<village)ds.push(11,13,15,17,19,21,23,25,27,29,31,33,35,37)
 else if(first<rural+90)ds.push(12,16,19,23.5,28,33,38,44)
 else if(first<village-60)ds.push(13,17,22,29,37)
 for(let i=0;i<=N;i++){
  const s=first+(last-first)*i/N
  for(const [j,d] of ds.entries()){
   const p=at(s,side*(width(s)+d))
   const access=gates&&d<6.12&&driveway(gates,s,side,1.24)
   const y=access?-.068:d<.6?.003-.049*ramp((d+.09)/.69):bed(s,d,side)
   const k=positions.length/3,n=ds.length
   positions.push(p.x,y,p.z);coord.push(d,s);beds.push(...furrow(s,d,side));uv.push(p.x*.132,p.z*.132)
   if(i&&j){
    if(side>0)indices.push(k-n-1,k-n,k,k-n-1,k,k-1)
    else indices.push(k-n-1,k,k-n,k-n-1,k-1,k)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('boundary',new T.Float32BufferAttribute(coord,2));g.setAttribute('furrow',new T.Float32BufferAttribute(beds,4))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals()
 const obj=mesh(scene,g,m);obj.castShadow=false
 return obj
}
export function landscape({scene,A,verge,gates=[]}){
 const r=random(56901),grass=meadow(scene),snow={value:0}
 const m=margin(A,snow,verge),sections=[]
 const grassAt=(s,d,side,wide,h,hedge=false)=>{
  const p=at(s,side*(width(s)+d))
  const lot=parcel(s,side)
  if(lot&&(d>lot.base-.7||lot.wall&&d>1.82))return
  const y=bed(s,d,side)
  const radial=side*(bed(s,d+.34,side)-bed(s,d-.34,side))/.68
  const forward=(bed(s+.47,d,side)-bed(s-.47,d,side))/.94
  const grade={x:radial*cos(p.h)+forward*sin(p.h),z:radial*sin(p.h)-forward*cos(p.h)}
  const campus=p.z< -437&&p.z> -477&&abs(p.x)<15.8
  const energy=.86+.19*sin(s*1.3+side)+.108*cos(2.77*s)
  grass.add(s,p.x,y-.012,p.z,wide*1.24,h*energy*(hedge?.99:.84),-p.h+PI*.5+(r()-.5)*1.58,
   driveway(gates,s,side,.75),campus,grade)
 }
 for(const side of [-1,1]){
  for(const [start,end] of [[307,415],[415,southSeam],[northSeam,length-281]]){
   if(side>0&&start===307)continue
   for(let s=start;s<end;s+=94){
    const alternate=s+94>startWall&&s<endWall?ribbon(scene,m,s,min(s+94,end),side,gates):null
    sections.push({p:at(s,side*(width(s)+5)),obj:ribbon(scene,m,s,min(s+94,end),side),alternate})
   }
   for(let s=start;s<end;s+=.47+r()*.48){
    const small=s>village,street=s>655&&s<rural
    const phase=.5+.5*sin(s*.134+.7*side)
    const wave=sin(s*.79+side)+sin(s*.128)
    const d=.71+r()*.82
    const h=(.39+.147*phase+r()*.204)*(small?.58:1)
    grassAt(s,d,side,.52+r()*.42,h)
    if(!small){
     grassAt(s,1.65+r()*1.47,side,.79+r()*.666,.65+.58*r())
     if(wave>-.4)grassAt(s,3.54+r()*1.23,side,1.27+r()*.65,(street?1.12:.754)+r()*.651,true)
     if(!street&&s>rural&&s<village-14&&sin(s*.052+side*8)>.01){
      grassAt(s,5.04+r()*.75,side,1.31+r(),1.72+r()*.94,true)
     }
     if(street&&r()<.86)grassAt(s,6.42+r()*3.8,side,1.47+r(),.76+r()*.93,true)
    }else if(wave>.65){
     grassAt(s,1.14,side,.61+r()*.41,.32+r()*.36,true)
    }
   }
  }
 }
 const c=new T.Color(),field={spring:0x8caa61,summer:0x7d9964,autumn:0xc2a867,winter:0xaca288}
 grass.finish()
 return {stats:grass.stats,update(sim,w,far,scanned){
  snow.value=w.snow
  grass.update(sim,w,scanned)
  verge.color.set(field[w.season]).lerp(c.setRGB(3.2,3.36,3.5),w.snow)
  for(const {obj,p,alternate} of sections){
   const visible=(p.x-sim.ego.x)**2+(p.z-sim.ego.z)**2<(far+118)**2
   obj.visible=visible&&(!alternate||sim.courtyards!==true)
   if(alternate)alternate.visible=visible&&sim.courtyards===true
  }
 }}
}
