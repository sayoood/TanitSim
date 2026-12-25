import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {at,length,random,town,width,crosses,delta} from './sim.js'
import {boulevard,span,divider,halfWidth} from './promenade.js'

const {sin,cos,PI}=Math

// Baked at load, one lane wide. R contains the wide tar seal, G the
// underlying fissure, B a sparse secondary branch / cross street joint.
// Mipmaps filter features that project to less than one pixel.
export function fissures(){
 const w=512,h=2048
 const rng=random(21651194)
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const g=c.getContext('2d',{alpha:false})
 g.fillStyle='#000';g.fillRect(0,0,w,h)
 g.lineCap='round';g.lineJoin='round'
 g.globalCompositeOperation='lighter'
 function crack(x,y,u,v,radius,n,branch){
  const p=[[x,y]]
  function bend(x,y,u,v,level){
   if(level<=0){p.push([u,v]);return}
   const r=(.5-rng())*(level<5?.45:.19)
   const a=(x+u)*.5+(v-y)*r,b=(y+v)*.5-(u-x)*r
   bend(x,y,a,b,level-1);bend(a,b,u,v,level-1)
  }
  bend(x,y,u,v,n)
  function ink(color,size){
   g.beginPath()
   g.lineWidth=size;g.strokeStyle=color
   g.moveTo(...p[0])
   for(let j=1;j<p.length;j++)g.lineTo(...p[j])
   g.stroke()
  }
  if(branch)ink('#0000cf',radius)
  else{
   ink('#5b0000',radius*1.83)
   ink('#920000',radius)
   ink('#00ff00',Math.max(1.05,radius*.285))
   for(let i=1;i<5;i++){
    const [a,b]=p[Math.floor(p.length*(.08+rng()*.78))]
    crack(a,b,a+(rng()-.5)*270,b+(rng()-.34)*193,1.3+rng()*1.38,4,true)
   }
  }
 }
 for(const v of [[126,71,196,698,5.9,7],[200,723,119,1621,4.2,8],[110,1602,104,1974,4.5,6],
   [375,88,339,421,3.8,6],[342,609,355,1133,1.9,6],[406,1531,324,1765,6.8,6]])crack(...v)
 for(const v of [[12,477,410,522],[144,972,490,960],[16,1866,253,1881],[237,126,477,140]])crack(...v,1.86,6,true)
 const t=new T.CanvasTexture(c)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
 return t
}

// All source coordinates are in road metres except the diffuse samples
// of the physical scans. The pattern breaks up at independently seeded
// lane and longitudinal intervals. Keep the work on the road draw call.
export const surfacePass=`
 // Poly Haven Asphalt 07 (2.5 m) and Asphalt 01 (secondary mottling).
 // Preserve the matched roughness map in G. The two linear data
 // channels hold photographed luminance in 8-bit display code values.
 vec4 streetPack=texture2D(roughnessMap,worldP.xz*.4);
 float mineral=clamp((streetPack.r-.299)*3.65,-.42,.51);
 float binder=texture2D(roughnessMap,worldP.xz*vec2(.052,.031)+.35).b;
 float fadeStreet=1.-smoothstep(28.,94.,length(vViewPosition));
 float grit=clamp((binder-.321)*3.73,-.125,.136);
 float urbanEdge=smoothstep(7.11,7.73,abs(roadCoords.x));
 float gutter=smoothstep(8.95,9.69,abs(worldP.x));
 float city=(1.-smoothstep(282.,338.,worldP.z))*(1.-smoothstep(253.,323.,-worldP.z))*(1.-smoothstep(10.,11.,abs(worldP.x)));
 diffuseColor.rgb*=1.+fadeStreet*(1.-snowAmount)*(.94*mineral+.84*grit-.148*gutter*city);
 diffuseColor.rgb*=1.+.037*smoothstep(.35,.73,lane)-.025*urbanEdge;
 vec2 surface=roadCoords;
 const vec2 patchSize=vec2(3.7,15.2);
 surface.y+=floor(surface.x/3.7)*6.713;
 vec2 idP=floor(surface/patchSize);
 vec2 fP=fract(surface/patchSize);
 vec2 uvP=fP;
 float aP=pickLight(idP+vec2(75.,21.));
 float bP=pickLight(idP+vec2(114.,6.));
 float cP=pickLight(idP.yx+vec2(81.,115.));
 float distP=length(vViewPosition);
 float highwayP=smoothstep(655.,703.,roadCoords.y)*(1.-smoothstep(lastMotorway-51.,lastMotorway,roadCoords.y));
 float fadeP=(1.-smoothstep(26.,74.,distP))*(1.-.94*snowAmount)*(1.-.684*highwayP);
 // Real texture pairs, meter-scale variation and independent chip edges.
 vec3 gravel=texture2D(distress,worldP.xz*.431+.204,1.15).rgb;
 // Alpha holds four rectified road luminance patches. Avoid screen-space
 // noise by projecting them onto the lane frame and filtering in metres.
 vec2 traceMeters=vec2(roadCoords.x/3.7,roadCoords.y/5.87+floor(roadCoords.x/3.7)*.317);
 vec2 traceCell=floor(traceMeters);
 float traceID=pickLight(traceCell+vec2(21.,13.));
 vec2 traceUV=fract(traceMeters);
 traceUV.x=mix(traceUV.x,1.-traceUV.x,step(.49,pickLight(traceCell+3.1)));
 vec2 traceTile=vec2(mod(floor(traceID*4.),2.),floor(traceID*2.));
 float trace=texture2D(roughnessMap,(traceUV+traceTile)*.5).a-.62745;
 diffuseColor.rgb*=1.+clamp(trace*.72,-.195,.168)*fadeP;
 float grade=clamp((gravel.b-.237)*10.,-1.,1.);
 float ragged=(gravel.g-.52)*.28+.006*grade;
 vec2 uvNoise=vec2((sector-.117)*.31, .04*(stain-.104));
 vec2 pP=abs((fP-.5)*patchSize+vec2((aP-.5)*1.6,(cP-.5)*4.25));
 float rP=max(pP.x-(.29+bP*.72),pP.y-(.41+aP*3.39))+ragged;
 float aaP=clamp(fwidth(rP)*.57,.011,.29);
 float reP=step(.644,cP)*step(.233,aP)*fadeP;
 float newP=(1.-smoothstep(-aaP,aaP,rP))*reP;
 float seamP=(1.-smoothstep(.006,.025+aaP,abs(rP)))*reP*min(1.,.049/aaP);
 float caps=(smoothstep(.002,.062,fP.y)*(1.-smoothstep(.953,.998,fP.y)))*
  smoothstep(.016,.09,fP.x)*(1.-smoothstep(.917,.986,fP.x));
 newP*=caps;
 seamP*=caps;
 // A darker mix of new aggregate, a lighter weathered rectangle and a
 // narrow band of sealed asphalt around the perimeter of each repair.
 vec3 repairedP=mix(vec3(.695,.723,.791),vec3(1.079,1.083,1.088),smoothstep(.451,.885,bP));
 diffuseColor.rgb*=mix(vec3(1.),repairedP*(1.+grade*.086),newP)*(1.-.418*seamP);
 // Continuous wear, cool wheel paths against a grey oxidised base.
 float fadeBand=texture2D(wear,roadCoords*vec2(.238,.015)+vec2(.056,.178),1.05).g;
 float corr=clamp((fadeBand-.11)*4.,-.29,.26);
 float flank=1.-smoothstep(.02,.38,abs(path-.336+.052*grade));
 diffuseColor.rgb*=vec3(1.264,1.337,1.43)*(1.+corr*.68+grade*.056*fadeP);
 diffuseColor.rgb*=1.+(.071*flank-.021*tire)*fadeP;
 uvP.x=mix(uvP.x,1.-uvP.x,step(.49,cP));
 uvP.y=mix(uvP.y,1.-uvP.y,step(.46,bP));
 uvP+=uvNoise+vec2(.19*(aP-.5),.72*bP+.42*cP);
 uvP.x+=.052*sin(fP.y*6.+aP*12.566);
 vec3 splitP=texture2D(faults,uvP).rgb;
 float sealedP=(splitP.r*.53+splitP.g*.34)*smoothstep(.24,.624,aP);
 float secondaryP=splitP.b*(.35+.6*bP);
 float crackP=fadeP*caps*clamp(sealedP+secondaryP,0.,1.)*(1.-.855*newP);
 diffuseColor.rgb*=1.-.792*crackP;
 // One of four photographed spalled edges. Avoid cutting a pothole in a
 // new repair, and keep the strip clear of painted lane boundaries.
 vec2 tileP=(fP-vec2(.5,.42+(aP-.5)*.37))*vec2(3.46,6.+bP*6.);
 tileP.x+=(bP-.5)*1.49;
 float damageP=step(.677,bP)*step(cP,.64)*fadeP*(1.-newP);
 float rowP=floor(4.*cP*1.53);
 vec2 texP=vec2(tileP.y*.477+.5,(rowP+.5+tileP.x*.933)*.25);
 vec3 spallP=texture2D(distress,texP).rgb;
 damageP*=(1.-smoothstep(.38,.49,abs(tileP.x)))*(1.-smoothstep(.86,1.02,abs(tileP.y)))*spallP.r;
 diffuseColor.rgb*=mix(vec3(1.),vec3(.872,.854,.82)*clamp(.65+4.7*(spallP.g-.5),.418,1.72),damageP);
 // Rural aggregate and the band where the wearing course gives way
 // to the gravel shoulder. Keep marks and repairs in road metres.
 float country=smoothstep(lastMotorway-2.,lastMotorway+37.,roadCoords.y)*(1.-smoothstep(4480.,4600.,roadCoords.y));
 if(country>.001){
  float wP=mix(4.1,3.3,clamp((roadCoords.y-3418.73)/60.,0.,1.));
  float dP=wP-abs(roadCoords.x);
  float nearEdge=(1.-smoothstep(.17,.55,dP+.21*grade));
  float coarse=texture2D(wear,worldP.xz*.19).r;
  float ach=clamp(.67+coarse*2.85+.22*gravel.g+.078*grade,.56,1.55);
  float runoff=smoothstep(.57,.91,abs(sin(roadCoords.y*.046+1.68*stain)));
  float dust=nearEdge*(.37+.52*runoff);
  float ribbon=1.-smoothstep(.14,.37,abs(abs(roadCoords.x)-1.54-grade*.04));
  float mottled=clamp(.8*ach+.12+.87*bed+.023*sin(roadCoords.y*.981+worldP.x*.437),.73,1.36);
  vec3 pigment=vec3(1.039,1.017,.98)*mottled*(1.+ribbon*.086);
  vec3 dirt=vec3(.057,.041,.03)*(1.+.42*grade);
  float coat=country*fadeP*(1.-.78*newP);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*pigment,dirt,dust*.73),coat*.878);
 }
`
export const roughPass=`
 roughnessFactor*=1.-(.028+.09*wet)*newP-(.02+.14*wet)*crackP-.028*seamP;
 roughnessFactor=clamp(roughnessFactor+.039*damageP,.086,1.);
`
// Surface wear across painted marks. The height gate protects bollards
// that share a material with a raised lane marker.
export function markWear(m,A,illuminance){
 m.userData.noShadow=true
 m.onBeforeCompile=shader=>{
  shader.uniforms.paintAggregate={value:A.repairs}
  shader.uniforms.deposits={value:A.wear}
  shader.fragmentShader='uniform sampler2D paintAggregate; uniform sampler2D deposits;\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 dep=texture2D(paintAggregate,worldP.xz*.417).rgb;
   float stain=texture2D(deposits,worldP.xz*.211).r;
   float dirt=smoothstep(.062,.194,stain);
   float erosion=clamp((.55-dep.g)*2.46+dep.r*.31,.0,.69);
   float edge=min(faceUV.x,1.-faceUV.x);
   float rub=smoothstep(.039,.23,edge);
   float worn=mix(.489,.789,rub)*(.894-.293*dirt-.763*erosion);
   float chipping=smoothstep(.61,.76,dep.g+.38*(.5-dep.b)-.11*rub);
   float trail=.5+.5*cos((abs(worldP.x)+.013*dep.r)*3.396);
   float polish=smoothstep(.22,.91,trail)*smoothstep(.056,.136,stain);
   float paint=mix(worn,.097,max(chipping,.29*polish));
   if(worldP.y<.067){
    diffuseColor.rgb*=mix(1.,paint,.971)*(1.-.12*damp);
    float cover=smoothstep(.22,.96,settledSnow+.21*(dep.g-.48));
    if(photoLit>.5&&settledSnow>.05){
     // Markings only show where wheels have cleared the carriageway.
     float trackM=abs(abs(mod(abs(worldP.x),3.7)-1.85)-.814);
     float openM=(abs(worldP.x)<8.?1.-smoothstep(.10,.42,trackM+.5*(dep.g-.5)):.25)-.5*(settledSnow-.5);
     if(cover*(1.-openM)>.36+.3*dep.b)discard;
     diffuseColor.rgb*=.72;cover=0.;
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.694,.733)*(.85+.25*dep.g),cover);
   }
  `)
 }
 illuminance.affect(m,'mark')
}

// Distribute the measured two-part cover as one instanced mesh per local
// batch, with a circular asphalt collar to bed the metal into the surface.
export function utilities({A,geom,put,illuminance,cellAt,linkAt}){
 const meshes=[]
 A.utility.traverse(o=>{if(o.isMesh)meshes.push(o)})
 if(meshes.length!==2)throw Error('Missing utility frame or lid')
 geom.lid=mergeGeometries(meshes.map(o=>o.geometry))
 const lid=meshes[0].material
 lid.side=T.FrontSide;lid.userData.noShadow=true
 lid.roughness=1;lid.metalness=.551;lid.color.set(0xbdbbc0)
 lid.normalScale.set(.622,.622);lid.envMapIntensity=.637
 const frostMetal=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float fleck=sin(worldP.x*111.)*sin(worldP.z*117.)*.103;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.567,.603),smoothstep(.29,1.,settledSnow+fleck));
  `)
 }
 lid.onBeforeCompile=shader=>{
  frostMetal(shader)
  shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=clamp(.565+.349*roughnessFactor-.088*damp,.51,.941);")
 }
 lid.map.anisotropy=8;lid.normalMap.anisotropy=8;lid.metalnessMap.anisotropy=8
 const rng=random(61797)
 const binder=new T.MeshStandardMaterial({color:0x292a2b,roughness:.71})
 const rim=new T.MeshStandardMaterial({color:0x45464a,roughness:.697,metalness:.548})
 binder.userData.noShadow=rim.userData.noShadow=true
 binder.onBeforeCompile=rim.onBeforeCompile=frostMetal
 for(const m of [lid,binder,rim]){m.userData.embedded=true;illuminance.affect(m,m===lid?'iron':'ironTrim')}
 geom.collar=new T.CylinderGeometry(1,1,1,40)
 function cover(p,y){
  put('collar',binder,p.x,y+.002,p.z,.379,.004,.379,-p.h)
  put('lid',lid,p.x,y-.013,p.z,1,.50,1,PI*2*rng())
 }
 // Individual metal ribs leave real gaps to the dark well below.
 function grate(at,s,d,y){
  const p=at(s,d)
  const loc=(m,dd,ds,h,w,l)=>{
   put('box',m,p.x+cos(p.h)*dd+sin(p.h)*ds,y+h,p.z+sin(p.h)*dd-cos(p.h)*ds,w,.006,l,-p.h)
  }
  loc(binder,0,0,.002,.421,.718)
  for(const a of [-1,1]){
   loc(rim,.181*a,0,.006,.034,.673)
   loc(rim,0,.32*a,.006,.337,.031)
  }
  for(let i=-5;i<=5;i++)loc(rim,0,.054*i,.006,.338,.028)
  loc(rim,0,0,.006,.024,.612)
 }
 for(let s=-224;s<290;s+=13.5+17*rng()){
  if(!town(s)||crosses.some(j=>Math.abs(delta(s,j))<12))continue
  cellAt(s)
  if(rng()<.72){
   const d=(rng()<.5?-1:1)*(.94+rng()*1.84)
   if((s>3&&s<22)||(s>98&&s<116))rng() // keep other cover placements stable
   else cover(at(s,d),.006)
  }
  for(const side of [-1,1])grate(at,s,side*(width(s)+1.923),.006)
 }
 for(const s of [13,109.8,306,354,393,length-291,length-419,length-721]){
  cellAt(s);cover(at(s,s>360?-1.98:2.46),.006)
 }
 for(let u=88;u<span-70;u+=29+rng()*22){
  linkAt(u)
  const side=rng()<.5?-1:1
  cover(boulevard(u,side*(divider(u)+rng()*2.38+.72)),.009)
 }
}


// Map the slab scan continuously in metres. Individual sidewalk tiles use
// highly different mesh sizes, so their box UVs cannot encode paving scale.
export function hardscape(A,illuminance){
 const paving=new T.MeshStandardMaterial({map:A.paving,color:0xeeeef1,side:T.DoubleSide,roughness:.89})
 paving.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   // Planar projection along the dominant face axis keeps grit on vertical faces.
   vec3 slabNormal=abs(cross(dFdx(worldP),dFdy(worldP)));
   bool upright=slabNormal.y<max(slabNormal.x,slabNormal.z);
   vec2 surface=worldP.xz;
   if(upright)surface=slabNormal.x>slabNormal.z?vec2(worldP.y,worldP.z):worldP.xy;
   vec2 slabs=surface/1.8;
   vec3 scan=texture2D(map,slabs).rgb;
   float stain=texture2D(map,slabs*.157+.63).g;
   float joints=texture2D(map,slabs*1.001+vec2(.003,0.)).r-scan.r;
   float variation=clamp(.758+1.74*stain,.861,1.203);
   float limitX=1.-smoothstep(9.95,10.33,abs(worldP.x));
   diffuseColor.rgb*=scan*variation*vec3(1.05,1.13,1.24)*(1.-limitX*.19);
   diffuseColor.rgb*=clamp(1.+joints*1.92,.74,1.27);
   // Coarse flags remain readable even when the small sand joints mip out.
   vec2 courses=surface/vec2(.59,.89);
   courses.y+=mod(floor(courses.x),2.)*.5;
   vec2 distJ=abs(fract(courses+.5)-.5)*vec2(.59,.89);
   vec2 footprint=clamp(fwidth(surface),vec2(.001),vec2(.22));
   vec2 coverage=1.-smoothstep(vec2(.003),vec2(.008)+footprint*.61,distJ);
   coverage*=min(vec2(1.),.019/footprint);
   float grouted=max(coverage.x,coverage.y);
   float tone=pickLight(floor(courses)+vec2(17.,56.));
   vec3 tint=mix(vec3(.81,.825,.864),vec3(1.11,1.038,.942),tone);
   float bevel=(1.-smoothstep(.004,.015,min(distJ.x,distJ.y)))*(1.-grouted);
   diffuseColor.rgb*=tint*(1.-grouted*.59+.132*bevel);
   // Darken the foot of the wall and gutter edge. Keep shadows separate.
   if(faceUV.x>4096.&&!upright){
    vec2 p=faceUV-4096.;
    vec2 stripX=(p-vec2(10.43,9.))/vec2(.304,1.031);
    vec2 stripZ=(p-vec2(11.74,8.205))/vec2(1.005,.308);
    float edge=min(max(abs(stripX.x),abs(stripX.y)),max(abs(stripZ.x),abs(stripZ.y)));
    float panel=1.-smoothstep(.936,1.03,edge);
    vec2 dotUV=p*16.;
    float fade=1.-smoothstep(.36,1.16,length(fwidth(dotUV)));
    vec2 q=fract(dotUV)-.5;
    float button=(1.-smoothstep(.14,.28,length(q)))*fade;
    float shade=1.+button*(q.x+q.y)*1.46;
    vec3 guide=vec3(.454,.347,.19)*(.65+scan.g*2.35)*shade;
    diffuseColor.rgb=mix(diffuseColor.rgb,guide,panel*.946);
    diffuseColor.rgb*=.49+.51*smoothstep(-.005,.126,worldP.y);
   }
   float curbAge=1.-smoothstep(9.9,10.68,abs(worldP.x)+.31*(scan.r-.32));
   float nearWall=smoothstep(13.13,13.98,abs(worldP.x));
   diffuseColor.rgb*=1.-.19*curbAge-.23*nearWall*(1.-smoothstep(14.,14.7,abs(worldP.x)));
   if(settledSnow>.01&&!upright){
    float traffic=.14*grouted+.12*curbAge+.056*nearWall;
    float scuff=smoothstep(.36,.44,sin(surface.y*.92)*.135+scan.g+.246*stain);
    vec3 cap=vec3(.78,.844,.88)*(1.-traffic-.12*scuff+.18*scan.g);
    diffuseColor.rgb=mix(diffuseColor.rgb,cap,smoothstep(.03,.862,settledSnow));
   }
  `)
 }
 const kerb=new T.MeshStandardMaterial({map:A.paving,color:0xf9f8f6,roughness:.85})
 kerb.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   float u=(abs(worldP.x)<9.99?worldP.z:worldP.x)+.31;
   float seam=abs(fract(u+.5)-.5);
   float aa=clamp(fwidth(u),.001,.062);
   float fill=smoothstep(.002,.009+aa,seam);
   vec2 uv=worldP.xz*1.32+vec2(worldP.y*2.4,worldP.y*1.1);
   vec3 aggregate=texture2D(map,uv).rgb;
   float age=pickLight(vec2(floor(u+.5),9.));
   float base=smoothstep(.006,.159,worldP.y);
   vec3 stone=vec3(1.07,1.18,1.35)*(.89+.25*age)*aggregate;
   diffuseColor.rgb*=stone*(.36+.99*base)*mix(.34,1.,fill);
  `)
 }
 illuminance.affect(paving,'paving')
 illuminance.affect(kerb,'kerb')
 return {paving,kerb}
}
