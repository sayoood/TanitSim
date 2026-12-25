// Photographic townscape, build 0.110. The façade photographs stay. The
// shader adds what a flat photograph lacks: window reveals with parallax,
// panes that reflect the measured sky, stone grain and ashlar joints.
// Mansards, dormers, party walls, chimney stacks and cornices are geometry.
import * as T from 'three'
import {bayGrid} from './frontage.js'
import {random} from './sim.js'
import {surfaceUniforms} from './photo-surface.js'

const {PI,cos,sin,abs,max,min,hypot}=Math
export const townUniforms={sunWorld:{value:new T.Vector3(0,1,0)},townPano:{value:null},townWall:{value:new T.Vector3()},townDay:{value:1}}
// Saturation, tint and joint strength for each photographed front.
const grade=[[.74,[1.02,1,.96],.55],[.8,[1,1,1],.25],[.70,[1.02,1,.95],.6],[.74,[.94,.96,1],0],
 [.56,[1,1.02,1.02],0],[.5,[1,1.01,1.0],.5],[.36,[.98,1.06,1.05],0],[.55,[1,1.01,1.02],0]]
const vec=a=>'vec3('+a.map(v=>v.toFixed(4)).join(',')+')'
export function reliefFront(m,type){
 const [first,step,wide,count,base,dy,high,floors]=bayGrid[type],[sat,tint,joint]=grade[type]
 const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>key+'-relief110'
 m.onBeforeCompile=(shader,renderer)=>{
  prior.call(m,shader,renderer)
  Object.assign(shader.uniforms,townUniforms,{photoSurface:surfaceUniforms.photoSurface,surfaceSet:surfaceUniforms.surfaceSet})
  shader.vertexShader='varying vec3 wallX;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   wallX=vec3(1.,0.,0.);
   #ifdef USE_INSTANCING
    wallX=instanceMatrix[0].xyz;
   #endif`)
  shader.fragmentShader=`varying vec3 wallX; uniform vec3 sunWorld,townWall; uniform float photoSurface,townDay; uniform sampler2D townPano; uniform sampler2DArray surfaceSet;
   float sillShade=1.,glassT=0.,openT=0.; vec2 paneT=vec2(0.),slopeT2=vec2(0.);
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   if(photoSurface<.5){
    #include <map_fragment>
   }else{
    float Wm=length(wallX),Hm=max(2.,(worldP.y-.145)/max(.03,faceUV.y));
    vec3 rightT=wallX/Wm,outT=vec3(-rightT.z,0.,rightT.x);
    vec3 rayW=normalize(worldP-cameraPosition);
    vec3 r=vec3(dot(rayW,rightT),rayW.y,max(.04,-dot(rayW,outT)));
    vec2 metre=vec2(faceUV.x*Wm,faceUV.y*Hm);
    vec2 gradX=dFdx(vMapUv),gradY=dFdy(vMapUv),perUV=vec2(length(vec2(gradX.x,gradY.x)),length(vec2(gradX.y,gradY.y)))/max(vec2(1e-6),vec2(length(vec2(dFdx(faceUV.x),dFdy(faceUV.x))),length(vec2(dFdx(faceUV.y),dFdy(faceUV.y)))));
    vec2 wT=fwidth(metre)+.004;
    vec2 cellT=(faceUV-vec2(${first},${base}))/vec2(${step},${dy}),idT=floor(cellT+.5);
    bool bayT=idT.x>-.5&&idT.x<${count}.-.5&&idT.y>-.5&&idT.y<${floors}.-.5;
    vec2 halfM=vec2(${wide}*Wm,${high}*Hm),q=(cellT-idT)*vec2(${step}*Wm,${dy}*Hm);
    // Wall first: grain, rain streaks below ledges, joints of dressed stone.
    vec3 wallC=texture2D(map,vMapUv).rgb;
    vec3 stoneT=mix(vec3(dot(wallC,vec3(.2126,.7152,.0722))),wallC,${sat.toFixed(3)})*${vec(tint)};
    {
     vec3 g1=texture(surfaceSet,vec3(metre*.61,0.)).rgb,g2=texture(surfaceSet,vec3(metre*vec2(.11,.031)+.37,0.)).rgb;
     float grainT=4.*g1.r*g1.r,streakT=4.*g2.g*g2.g;
     slopeT2=(texture(surfaceSet,vec3(metre*.61,1.)).xy*2.-1.)*.30;
     stoneT*=mix(1.,grainT,.34)*mix(1.,streakT,.45);
     float soot=smoothstep(.55,.0,fract((faceUV.y-${(base-high).toFixed(4)})/${dy}+.999)*${(dy).toFixed(3)}*Hm);
     stoneT*=1.-.10*soot*g2.b;
     ${joint?`{
      float row=floor(metre.y/.38);vec2 b=vec2(metre.x/.92+.5*mod(row,2.),metre.y/.38);
      vec2 j=(.5-abs(fract(b)-.5))*vec2(.92,.38),w=wT;
      float line=max(1.-smoothstep(w.x*.5,w.x*1.6,j.x),1.-smoothstep(w.y*.5,w.y*1.6,j.y));
      line*=min(1.,.009/max(w.x,w.y));
      float tone=pickLight(vec2(floor(b.x),row)+floor(cellXZ));
      stoneT*=(1.-${joint.toFixed(2)}*.62*line)*mix(1.,.93+.13*tone,${joint.toFixed(2)});
     }`:''}
    }
    if(bayT&&abs(q.x)<halfM.x+wT.x&&abs(q.y)<halfM.y+wT.y){
     const float D=.24;
     vec2 rim=clamp((halfM-abs(q))/wT+.5,0.,1.);
     openT=rim.x*rim.y;paneT=idT;q=clamp(q,-halfM,halfM);
     vec2 hit=q+r.xy/r.z*D;
     // Sunlight reaches the recessed pane only through the opening.
     vec3 s=vec3(dot(sunWorld,rightT),sunWorld.y,max(.03,dot(sunWorld,outT)));
     vec2 shadowed=abs(clamp(hit,-halfM,halfM)+s.xy/s.z*D)-halfM;
     sillShade=mix(1.,1.-smoothstep(-.03,.03,max(shadowed.x,shadowed.y)),openT);
     vec2 over=(abs(hit)-halfM)/wT;
     float revealT=smoothstep(-.7,.7,max(over.x,over.y));
     // The ray may meet the masonry of the reveal before the pane.
     vec2 t=(sign(r.xy)*halfM-q)/(r.xy+sign(r.xy)*1e-4+1e-6);
     float along=clamp(min(t.x,t.y)*r.z/D,0.,1.);
     vec2 edge=t.x<t.y?vec2(sign(r.x)*(halfM.x+.10),q.y):vec2(q.x,sign(r.y)*(halfM.y+.10));
     vec2 rate=perUV/vec2(Wm,Hm);
     vec3 revealC=textureGrad(map,vMapUv+(edge-(cellT-idT)*vec2(${step}*Wm,${dy}*Hm))*rate,gradX,gradY).rgb;
     revealC=mix(vec3(dot(revealC,vec3(.2126,.7152,.0722))),revealC,${sat.toFixed(3)})*mix(.86,.50,along)*(t.y<t.x&&r.y>0.?.72:1.);
     hit=clamp(hit,-halfM,halfM);
     vec3 paneC=textureGrad(map,vMapUv+(hit-(cellT-idT)*vec2(${step}*Wm,${dy}*Hm))*rate,gradX,gradY).rgb;
     float lumT=dot(paneC,vec3(.2126,.7152,.0722)),inset=min(halfM.x-abs(hit.x),halfM.y-abs(hit.y));
     glassT=mix(.30,1.,1.-smoothstep(.05,.30,lumT))*(1.-smoothstep(.42,.62,lumT))*(1.-revealT)*openT*smoothstep(.02,.09,inset);
     paneC*=mix(.62,1.,smoothstep(0.,.20,inset))*mix(1.,.86,smoothstep(0.,1.,hit.y/halfM.y));
     stoneT=mix(stoneT,mix(paneC,revealC,revealT),openT);
    }
    diffuseColor.rgb*=stoneT;
   }
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   if(photoSurface>.5&&openT<.25)normal=normalize(normal+(viewMatrix*vec4(normalize(wallX)*slopeT2.x+vec3(0.,slopeT2.y,0.),0.)).xyz);
  `).replace('#include <lights_fragment_end>',`
   #include <lights_fragment_end>
   if(photoSurface>.5&&openT>.25){reflectedLight.directDiffuse*=sillShade;reflectedLight.directSpecular*=sillShade*(1.-glassT);}
  `).replace('#include <opaque_fragment>',`
   if(glassT>0.){
    vec3 rightT=normalize(wallX),outT=vec3(-rightT.z,0.,rightT.x);
    // Every casement hangs a little out of true.
    float casement=paneT.x*2.+step(0.,fract((faceUV.x-${first})/${step}+.5)-.5);
    vec2 skew=vec2(pickLight(vec2(casement,paneT.y)+floor(cellXZ)),pickLight(vec2(paneT.y+7.,casement)+floor(cellXZ)))-.5;
    vec3 N=normalize(outT+rightT*skew.x*.055+vec3(0.,skew.y*.035,0.)),I=normalize(worldP-cameraPosition),R=reflect(I,N);
    float cosT=clamp(-dot(I,N),0.,1.),F=.075+.925*pow(1.-cosT,5.);
    vec3 skyT=textureLod(townPano,vec2(fract(.5+atan(R.z,R.x)*.15915494),.5+asin(clamp(R.y,-1.,1.))*.31830989),1.2).rgb;
    // Houses across the street hide the lower sky.
    float roofline=(15.5-worldP.y)/33.+.12*sin(worldP.z*.21+worldP.x*.17);
    float openSky=smoothstep(-.05,.07,R.y/max(.05,length(R.xz))-roofline);
    vec3 acrossT=townWall*mix(.35,1.,townDay)*(.55+.3*pickLight(floor(vec2(worldP.x+worldP.z,worldP.y)*.5+R.xz*9.)));
    outgoingLight=mix(outgoingLight,mix(acrossT,skyT,openSky),clamp(F*glassT*1.25,0.,1.));
   }
   #include <opaque_fragment>
  `)
 }
}
// Kinds: 0 stone, 1 slate, 2 zinc, 3 glass, 4 clay tile, 5 render, 6 clay pot, 7 joinery
const tones=[[.50,.44,.345],[.082,.088,.098],[.27,.285,.30],[.018,.021,.024],[.33,.155,.085],[.335,.305,.26],[.36,.17,.10],[.62,.60,.56]]
function solid(){
 const pos=[],nor=[],uv=[],kind=[],ix=[]
 const quad=(a,b,c,d,k,u0=0,v0=0,u1=1,v1=1)=>{
  const e=b.map((v,i)=>v-a[i]),f=d.map((v,i)=>v-a[i]),n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=hypot(...n)||1
  const o=pos.length/3
  for(const [p,s,t] of [[a,u0,v0],[b,u1,v0],[c,u1,v1],[d,u0,v1]]){pos.push(...p);nor.push(...n.map(v=>v/l));uv.push(s,t);kind.push(k)}
  ix.push(o,o+1,o+2,o,o+2,o+3)
 }
 const box=(x,y,z,w,h,d,k)=>{
  const [a,b,c,e,f,g]=[x-w/2,x+w/2,y-h/2,y+h/2,z-d/2,z+d/2]
  quad([a,c,g],[b,c,g],[b,e,g],[a,e,g],k,0,0,w,h);quad([b,c,f],[a,c,f],[a,e,f],[b,e,f],k,0,0,w,h)
  quad([b,c,g],[b,c,f],[b,e,f],[b,e,g],k,0,0,d,h);quad([a,c,f],[a,c,g],[a,e,g],[a,e,f],k,0,0,d,h)
  quad([a,e,g],[b,e,g],[b,e,f],[a,e,f],k,0,0,w,d);quad([a,c,f],[b,c,f],[b,c,g],[a,c,g],k,0,0,w,d)
 }
 // Extrude a profile [z,y] along x. Kinds per segment.
 const sweep=(p,kinds,x0=-.5,x1=.5)=>{
  let run=0
  for(let i=1;i<p.length;i++){
   const [z0,y0]=p[i-1],[z1,y1]=p[i],l=hypot(z1-z0,y1-y0)
   quad([x0,y0,z0],[x1,y0,z0],[x1,y1,z1],[x0,y1,z1],Array.isArray(kinds)?kinds[i-1]:kinds,x0,run,x1,run+l);run+=l
  }
 }
 const fan=(p,x,k,flip)=>{for(let i=1;i<p.length-1;i++){const a=[x,p[0][1],p[0][0]],b=[x,p[i][1],p[i][0]],c=[x,p[i+1][1],p[i+1][0]];flip?quad(a,c,b,b,k):quad(a,b,c,c,k)}}
 const tube=(x,y,z,r,h,k,n=8)=>{
  for(let i=0;i<n;i++){
   const a=i*2*PI/n,b=(i+1)*2*PI/n
   quad([x+r*sin(a),y,z+r*cos(a)],[x+r*sin(b),y,z+r*cos(b)],[x+.82*r*sin(b),y+h,z+.82*r*cos(b)],[x+.82*r*sin(a),y+h,z+.82*r*cos(a)],k)
  }
 }
 return {quad,box,sweep,fan,tube,build(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('kind',new T.Float32BufferAttribute(kind,1))
  g.setIndex(ix);g.computeBoundingSphere();return g
 }}
}
export const eaves=7.42
const mansardLine=[[eaves+.10,-.12],[eaves+.10,.16],[eaves-.10,.16],[eaves-.98,2.74],[eaves-.78,2.80],[eaves-.82,2.92],[3.2,3.86],[0,4.22]]
const mirrored=line=>[...line,...line.slice(0,-1).reverse().map(([z,y])=>[-z,y])]
const mirroredKinds=k=>[...k,...k.slice().reverse()]
export function roofPieces(geom){
 let s=solid()
 s.sweep(mirrored(mansardLine),mirroredKinds([2,2,1,2,2,2,2]));geom.mansard=s.build()
 // Hipped end where a block turns the corner, 2.4 m of frontage.
 s=solid()
 {
  const half=mansardLine,L=2.4,kinds=[2,2,1,2,2,2,2],end=half.map(([z])=>L-min(L,max(-.1,eaves-z)))
  let run=0
  for(let i=1;i<half.length;i++){
   const [z0,y0]=half[i-1],[z1,y1]=half[i],a=end[i-1],b=end[i],l=hypot(z1-z0,y1-y0),k=kinds[i-1]
   for(const f of [1,-1])s.quad([0,y0,f*z0],[a,y0,f*z0],[b,y1,f*z1],[0,y1,f*z1],k,0,run,b,run+l)
   s.quad([a,y0,z0],[a,y0,-z0],[b,y1,-z1],[b,y1,z1],k,-z0,run,z1,run+l)
   run+=l
  }
 }
 geom.mansardHip=s.build()
 s=solid()
 const tiles=[[8.02,-.10],[8.02,.06],[0,2.55]]
 s.sweep(mirrored(tiles),mirroredKinds([2,4]));geom.tiledRoof=s.build()
 // Party walls stand proud of both slopes and carry the flues.
 const wall=(line,lift)=>{
  const p=mirrored(line.map(([z,y])=>[z-.05,y+lift])),b=solid()
  b.sweep(p,5,-.17,.17);b.fan(p,.17,5,true);b.fan(p,-.17,5,false)
  return b.build()
 }
 geom.partyWall=wall(mansardLine.slice(2),.30);geom.partyLow=wall(tiles.slice(1),.24)
 s=solid()
 s.box(0,.95,0,.52,1.9,3.1,5);s.box(0,1.95,0,.64,.13,3.24,0)
 for(let i=0;i<8;i++)s.tube((i%2-.5)*.17,2.0,(i-3.5)*.37,.10+.02*(i%3),.42+.16*((i*5)%3),6)
 geom.flues=s.build()
 // Dormer: zinc cheeks, moulded surround, segmental hood, two casements.
 s=solid()
 s.box(0,1.02,-.55,1.22,2.04,1.3,2);s.box(-.66,.98,.13,.17,1.96,.16,0);s.box(.66,.98,.13,.17,1.96,.16,0)
 s.box(0,.03,.17,1.62,.14,.30,0);s.box(0,2.0,.15,1.62,.16,.26,0)
 for(let i=0;i<8;i++){
  const a=(i/8-.5)*1.9,b=((i+1)/8-.5)*1.9,R=.86,y=1.58
  const p=[R*sin(a),y+R*cos(a)*.72],q=[R*sin(b),y+R*cos(b)*.72]
  s.quad([p[0],p[1],.30],[q[0],q[1],.30],[q[0],q[1],-1.3],[p[0],p[1],-1.3],2)
  s.quad([p[0],2.0,.24],[q[0],2.0,.24],[q[0],q[1],.24],[p[0],p[1],.24],0)
 }
 s.quad([-.57,.1,.11],[.57,.1,.11],[.57,1.92,.11],[-.57,1.92,.11],3)
 for(const x of [-.54,-.035,.035,.54])s.box(x,1.0,.135,.06,1.82,.05,7)
 for(const y of [.14,.74,1.34,1.88])s.box(0,y,.135,1.1,.045,.04,7)
 geom.dormer=s.build()
 // One metre of main cornice with two modillions.
 s=solid()
 const line=[[0,-.62],[.05,-.60],[.05,-.46],[.13,-.40],[.13,-.27],[.50,-.25],[.50,-.10],[.58,-.06],[.64,.04],[.64,.09],[0,.14]]
 s.sweep(line,0)
 for(const x of [-.25,.25])s.box(x,-.335,.29,.17,.15,.34,0)
 geom.cornice=s.build()
 s=solid();s.sweep([[0,-.16],[.04,-.15],[.06,-.03],[.15,.02],[.15,.09],[0,.12]],0);geom.stringCourse=s.build()
}
export function townscape({geom,put,illuminance}){
 roofPieces(geom)
 const r=random(110110)
 const roofscape=new T.MeshStandardMaterial({roughness:.8,metalness:0,side:T.DoubleSide})
 roofscape.visible=false
 roofscape.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,townUniforms,{surfaceSet:surfaceUniforms.surfaceSet,roofSnow:roofSnow})
  shader.vertexShader='attribute float kind; varying float vKind; varying vec2 vRoof; varying vec2 vPlot;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vKind=kind;vRoof=uv;vPlot=vec2(0.);
   #ifdef USE_INSTANCING
    vRoof.x*=length(instanceMatrix[0].xyz);vPlot=floor(instanceMatrix[3].xz);
   #endif`)
  shader.fragmentShader=`varying float vKind; varying vec2 vRoof; varying vec2 vPlot; uniform sampler2DArray surfaceSet; uniform sampler2D townPano; uniform float roofSnow; float mirrorR=0.,coatR=.8;
   float cellR(vec2 p){vec3 k=fract(vec3(p.xyx)*vec3(.11369,.13787,.11399));k+=dot(k,k.yzx+19.19);return fract((k.x+k.y)*k.z);}
  `+shader.fragmentShader.replace('#include <map_fragment>',`
   int kindR=int(vKind+.5);
   vec3 toneR[8]=vec3[8](${tones.map(vec).join(',')});
   vec3 colorR=toneR[kindR];
   vec3 g1=texture(surfaceSet,vec3(vRoof*.7+vPlot*.13,0.)).rgb,g2=texture(surfaceSet,vec3(vRoof*vec2(.09,.05)+vPlot*.07,0.)).rgb;
   float plotR=cellR(vPlot);
   colorR*=mix(1.,4.*g1.r*g1.r,.4)*mix(1.,4.*g2.g*g2.g,.7);
   vec2 fw=fwidth(vRoof)+1e-4;
   if(kindR==1){
    vec2 c=vec2(vRoof.x/.20+.5*mod(floor(vRoof.y/.115),2.),vRoof.y/.115);
    float tile=cellR(floor(c)),lip=(1.-smoothstep(.0,.16+fw.y/.115,fract(c.y)))*min(1.,.05/fw.y),gap=(1.-smoothstep(.02,.06+fw.x/.2,min(fract(c.x),1.-fract(c.x))))*min(1.,.04/fw.x);
    colorR*=mix(1.,.70+.62*tile,min(1.,.12/max(fw.x,fw.y)))*(1.-.55*max(lip,.6*gap));coatR=.52;mirrorR=.35;
   }else if(kindR==2){
    float seam=abs(fract(vRoof.x/.62)-.5)*.62;
    float line=(1.-smoothstep(.016,.03+fw.x,.31-seam))*min(1.,.05/fw.x);
    colorR*=(.86+.3*cellR(vec2(floor(vRoof.x/.62),3.)+vPlot))*(1.-.4*line);coatR=.42;mirrorR=.55;
   }else if(kindR==3){coatR=.08;mirrorR=1.;}
   else if(kindR==4){
    float wave=fract(vRoof.x/.21),row=vRoof.y/.34;
    float round=sin(wave*3.14159);float id=cellR(vec2(floor(vRoof.x/.21),floor(row))+vPlot);
    float fade=min(1.,.07/fw.x);
    colorR*=mix(1.,(.42+.75*round)*(.72+.6*id),fade)*(1.-.35*(1.-smoothstep(0.,.12+fw.y/.34,fract(row)))*fade);
   }else if(kindR==5||kindR==0)colorR*=.86+.25*plotR;
   diffuseColor.rgb*=colorR;
  `).replace('#include <roughnessmap_fragment>','float roughnessFactor=coatR;').replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   {
    float upR=inverseTransformDirection(normal,viewMatrix).y;
    float settled=roofSnow*smoothstep(.12,.5,upR)*step(vKind,2.5)+roofSnow*step(3.5,vKind)*smoothstep(.2,.6,upR);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.81,.84),min(1.,settled*1.15));mirrorR*=1.-settled;
   }
  `).replace('#include <opaque_fragment>',`
   if(mirrorR>0.){
    vec3 nW=inverseTransformDirection(normal,viewMatrix),vW=inverseTransformDirection(normalize(vViewPosition),viewMatrix),R=reflect(-vW,nW);
    float F=.05+.6*pow(1.-clamp(dot(nW,vW),0.,1.),5.);
    vec3 sky=textureLod(townPano,vec2(fract(.5+atan(R.z,R.x)*.15915494),.5+asin(clamp(R.y,-1.,1.))*.31830989),kindR==3?1.:4.).rgb;
    outgoingLight=mix(outgoingLight,sky,F*mirrorR);
   }
   #include <opaque_fragment>`)
 }
 illuminance.affect(roofscape)
 roofscape.customProgramCacheKey=()=>'roofscape110-lit'
 // Building centre, half turn towards the street, frontage, depth, top of wall.
 function crown({x,z,turn,w,d,y,type,corners=[]}){
  const co=cos(turn),si=sin(turn)
  const local=(shape,X,Y,Z,sx=1,sy=1,sz=1,ry=0)=>put(shape,roofscape,x+co*X+si*Z,y+Y,z+co*Z-si*X,sx,sy,sz,turn+ry)
  const k=d/15.4,front=d*.5
  if(type===1)return
  const steep=type===0||type===2||type===3||type===5
  const hip=a=>steep&&corners.includes(a),L=2.4
  const from=-w*.5+(hip(-1)?L:.03),to=w*.5-(hip(1)?L:.03)
  local(steep?'mansard':'tiledRoof',(from+to)*.5,0,0,to-from,1,k)
  for(const a of [-1,1]){
   if(!hip(a)){local(steep?'partyWall':'partyLow',a*(w*.5-.19),0,0,1,1,k*(steep?.985:.93));continue}
   // The end piece points along +X. Turn it for the other side.
   local('mansardHip',a*(w*.5-L),0,0,1,1,k,a>0?0:PI)
   for(const q of [-.31,0,.31])local('dormer',a*(w*.5-.36),.24,q*d,1,1,1,a*PI/2)
   const m=Math.round(d)
   for(let i=0;i<m;i++)local('cornice',a*(w*.5+.02),-.10,((i+.5)/m-.5)*d,d/m,1,1,a*PI/2)
  }
  for(const a of [-1,1]){
   if(hip(a))continue
   if(r()<.18)continue
   const Z=(r()-.5)*d*.34
   local('flues',a*(w*.5-.30),steep?3.0:1.15,Z,1,1,.75+.35*r())
  }
  if(!steep){local('flues',(r()-.5)*w*.4,1.35,-d*.12,1,.8,.55);return}
  const [first,pitch,,count]=bayGrid[type]
  for(let i=0;i<count;i++)local('dormer',(first+i*pitch-.5)*w,.24,(eaves-.36)*k,1,1,1)
  const n=Math.round(w)
  for(let i=0;i<n;i++)local('cornice',((i+.5)/n-.5)*w,-.10,front+.02,w/n,1,1)
 }
 return {crown,material:roofscape,update(photo,w){
  roofscape.visible=photo;roofSnow.value=w.snow
 }}
}
const roofSnow={value:0}
