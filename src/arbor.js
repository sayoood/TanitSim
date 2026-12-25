// Photographic trees, build 0.110. Each cultivar grows once by space
// colonization in metres: shoots compete for light inside a crown envelope,
// so gaps, scaffolds and fine ends come from growth instead of a pattern.
// Cards carry sprays of photographed leaves. In winter the same cards show
// the bare twigs of that spray. Three levels of detail share one texture.
import * as T from 'three'
import {random} from './sim.js'
import {woodSet} from './photo-trees.js'

const {sin,cos,PI,min,max,hypot,exp}=Math,TAU=2*PI
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const sprayMetres=1.15
// Nominal height and width in metres, clear stem, lobes [x,y,z,rx,ry,rz],
// spray layers, card size, light demand (step, reach) and bark layer.
export const cultivars=[
 {name:'linden',H:13,W:9.6,stem:2.7,lobes:[[0,7.4,0,3.9,4.6,3.9],[.5,10.1,-.4,2.7,2.8,2.7]],layers:[0,1],card:1.18,cards:520,seed:101,bark:1},
 {name:'ash',H:14,W:10.6,stem:3.3,lobes:[[1.4,8.2,.8,3.2,3.1,3.1],[-1.7,8.9,-1.1,3.1,3.2,3],[.1,11.3,.3,2.9,2.5,2.9]],layers:[4,4],card:1.32,cards:470,seed:211,bark:1},
 {name:'chestnut',H:12.6,W:11.4,stem:2.5,lobes:[[0,6.6,0,4.9,3.5,4.9],[-.7,9.4,.5,3.7,3.1,3.6]],layers:[2,3],card:1.28,cards:540,seed:307,bark:1},
 // Street planes are pruned clear of the carriageway and of the houses.
 {name:'plane A',H:15.5,W:14,stem:4.9,lobes:[[2.4,9.7,.4,3.9,4.1,4.9],[1,12.5,-1.6,2.9,2.8,3.3]],layers:[3,2],card:1.34,cards:560,seed:401,bark:0,street:true},
 {name:'plane B',H:15.5,W:14,stem:5.3,lobes:[[2.8,9.9,-1.7,3.6,3.5,3.6],[1.4,10.7,2.4,3.1,3.7,3.4],[1.9,13,0,2.4,2.4,2.9]],layers:[3,0],card:1.32,cards:560,seed:503,bark:0,street:true},
 {name:'plane C',H:15.5,W:14,stem:4.5,lobes:[[1.9,8.9,0,3.6,3.3,5.3],[1.6,12.1,1.1,3.2,3.2,3.3]],layers:[2,3],card:1.34,cards:560,seed:617,bark:0,street:true},
 {name:'spruce',H:17,W:7.4,conifer:true,layers:[5,5],card:1.75,cards:330,seed:701,bark:1}
]
const inside=(p,lobes)=>{
 let depth=0
 for(const [x,y,z,a,b,c] of lobes)depth=max(depth,1-hypot((p.x-x)/a,(p.y-y)/b,(p.z-z)/c))
 return depth
}
// Returns nodes {p,parent,kids,r}. Attractors are consumed as shoots arrive.
function colonize(c,r){
 const nodes=[],add=(p,parent)=>{nodes.push({p,parent,kids:[],r:0});if(parent>=0)nodes[parent].kids.push(nodes.length-1);return nodes.length-1}
 let last=add(V(0,-.1,0),-1)
 const lean=r()*TAU,drift=.05+.05*r()
 const n=Math.round(c.stem/.5)
 for(let i=1;i<=n;i++){
  const t=i/n
  last=add(V(cos(lean)*drift*t*c.stem*.5+.05*sin(3.1*t+lean)+(c.street?.05*t*c.stem*.3:0),c.stem*t,sin(lean)*drift*t*c.stem*.5+.05*cos(2.3*t+lean)),last)
 }
 const light=[]
 while(light.length<620){
  const k=c.lobes[Math.floor(r()*c.lobes.length)]
  const p=V(k[0]+(2*r()-1)*k[3],k[1]+(2*r()-1)*k[4],k[2]+(2*r()-1)*k[5]),d=inside(p,c.lobes)
  // More light reaches the outer shell of a crown.
  if(d>0&&r()<.18+.95*(1-d)**1.6)light.push({p,near:-1,d:1e9})
 }
 const step=.42,kill=.74,reach=4.6
 const measure=from=>{for(const a of light)for(let i=from;i<nodes.length;i++){const d=a.p.distanceToSquared(nodes[i].p);if(d<a.d){a.d=d;a.near=i}}}
 measure(0)
 for(let k=0;k<70&&light.length;k++){
  const pull=new Map()
  let nearest=light[0]
  for(const a of light){
   if(a.d<nearest.d)nearest=a
   if(a.d>reach*reach)continue
   const v=a.p.clone().sub(nodes[a.near].p).normalize()
   if(pull.has(a.near))pull.get(a.near).add(v);else pull.set(a.near,v)
  }
  // Extend the leader until the first light comes within reach.
  if(!pull.size)pull.set(nearest.near,nearest.p.clone().sub(nodes[nearest.near].p).normalize())
  const from=nodes.length
  for(const [i,v] of pull){
   const parent=nodes[i]
   if(parent.kids.length>3)continue
   const before=parent.parent>=0?parent.p.clone().sub(nodes[parent.parent].p).normalize():V(0,1,0)
   v.normalize().addScaledVector(before,.55).add(V((r()-.5)*.34,.10+(r()-.5)*.3,(r()-.5)*.34)).normalize()
   add(parent.p.clone().addScaledVector(v,step),i)
  }
  measure(from)
  for(let j=light.length-1;j>=0;j--)if(light[j].d<kill*kill)light.splice(j,1)
 }
 return nodes
}
function spruce(c,r){
 const nodes=[],add=(p,parent)=>{nodes.push({p,parent,kids:[],r:0});if(parent>=0)nodes[parent].kids.push(nodes.length-1);return nodes.length-1}
 let last=add(V(0,-.1,0),-1)
 for(let y=.55;y<c.H-.2;y+=.55){
  last=add(V(.05*sin(y*.9),y,.05*cos(y*.7)),last)
  if(y<1.3)continue
  const t=y/c.H,L=c.W*.5*(1-t)**.82*(.78+.34*r()),count=t>.86?3:5
  for(let j=0;j<count;j++){
   const a=y*4.1+j*TAU/count+r()*.6,l=L*(.72+.42*r());let at=last
   const m=max(2,Math.round(l/.5))
   for(let i=1;i<=m;i++){
    const u=i/m
    at=add(V(nodes[last].p.x+cos(a)*l*u,y+l*(.12*u-.42*u*u+.17*u**4)*(1.25-t),nodes[last].p.z+sin(a)*l*u),at)
   }
  }
 }
 return nodes
}
function thickness(nodes,c){
 const tip=c.conifer?.008:c.street?.0165:.0135,q=c.conifer?2.3:2.06
 for(let i=nodes.length-1;i>=0;i--){
  const n=nodes[i]
  n.r=n.kids.length?n.kids.reduce((s,k)=>s+nodes[k].r**q,0)**(1/q):tip
 }
 // Root flare over the first half metre.
 for(const n of nodes)if(n.p.y<.6&&n.r>.06)n.r*=1+.5*exp(-5*max(0,n.p.y))
}
function buffer(){
 const pos=[],nor=[],uv=[],aux=[],ix=[]
 return {ix,
  vertex(p,n,u,v,a){pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push(u,v);aux.push(...a);return pos.length/3-1},
  finish(c,name){
   const g=new T.BufferGeometry()
   for(let i=0;i<pos.length;i+=3){pos[i]/=c.W;pos[i+1]/=c.H;pos[i+2]/=c.W}
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute(name,new T.Float32BufferAttribute(aux,aux.length/(pos.length/3)))
   g.setIndex(ix);g.computeBoundingSphere()
   return g
  }}
}
function wood(nodes,c,least,coarse){
 const b=buffer(),done=new Set()
 const chain=(from,first)=>{
  const list=[from];let i=first
  for(;;){
   list.push(i);done.add(i)
   const kids=nodes[i].kids.filter(k=>nodes[k].r>=least)
   if(!kids.length)break
   i=kids.reduce((a,k)=>nodes[k].r>nodes[a].r?k:a)
  }
  // Keep the ends and every second joint of thin wood.
  const keep=list.filter((k,j)=>j===0||j===list.length-1||(j%(coarse?3:nodes[k].r>.05?1:2))===0)
  const pts=keep.map((k,j)=>j===0||j===keep.length-1?nodes[k].p:nodes[k].p.clone().multiplyScalar(2).add(nodes[keep[j-1]].p).add(nodes[keep[j+1]].p).multiplyScalar(.25))
  const R=keep.map((k,j)=>j===0?min(nodes[k].r,nodes[first].r*1.12):nodes[k].r)
  const sides=coarse?(R[0]>.09?5:3):R[0]>.11?10:R[0]>.045?6:R[0]>.02?4:3
  let axis=pts[1].clone().sub(pts[0]).normalize(),u=(Math.abs(axis.x)<.8?V(1,0,0):V(0,0,1)).cross(axis).normalize(),length=0
  for(let j=0;j<pts.length;j++){
   axis=pts[min(j+1,pts.length-1)].clone().sub(pts[max(0,j-1)]).normalize()
   const v=axis.clone().cross(u).normalize();u=v.clone().cross(axis).normalize()
   if(j)length+=pts[j].distanceTo(pts[j-1])
   const shade=.42+.58*(c.conifer?.55:1-.75*min(1,max(0,inside(pts[j],c.lobes))*1.5))
   for(let s=0;s<=sides;s++){
    const a=TAU*s/sides,n=u.clone().multiplyScalar(cos(a)).addScaledVector(v,sin(a))
    const rough=R[j]>.08?1+.05*sin(3*a+pts[j].y*2.1)+.03*sin(5*a-pts[j].y):1
    const k=b.vertex(pts[j].clone().addScaledVector(n,R[j]*rough),n,s/sides*max(1,Math.round(TAU*R[0]/.9)),length/.9,[shade,c.bark,pts[j].y/c.H])
    if(j&&s)b.ix.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)
   }
  }
  for(const i of list.slice(1))for(const k of nodes[i].kids)if(!done.has(k)&&nodes[k].r>=least)chain(i,k)
 }
 if(nodes[0].kids.length)chain(0,nodes[0].kids[0])
 return b.finish(c,'rind')
}
function placements(nodes,c,r){
 const spots=[]
 for(let i=1;i<nodes.length;i++){
  const n=nodes[i]
  if(n.r>(c.conifer?.03:.034)||n.p.y<(c.conifer?1.1:c.stem*.82))continue
  const dir=n.p.clone().sub(nodes[n.parent].p).normalize(),end=!n.kids.length
  for(let j=0;j<(end?2:1);j++)spots.push({p:n.p,dir,end,key:r()-(end?.35:0)})
 }
 spots.sort((a,b)=>a.key-b.key)
 const list=spots.slice(0,c.cards).map(({p,dir,end})=>{
  const up=dir.clone().add(V((r()-.5)*1.1,(r()-.5)*.8-(c.conifer?.12:.05),(r()-.5)*1.1)).normalize()
  const side=V(r()-.5,(r()-.5)*(c.conifer?.25:.9),r()-.5).cross(up).normalize()
  const size=c.card*(.74+.5*r())*(end?1:.93)
  return {root:p.clone().addScaledVector(up,-size*(end?.16:.3)),up,side,size,layer:c.layers[r()<.62?0:1],flip:r()<.5?-1:1,seed:r(),centre:p.clone().addScaledVector(up,size*.3)}
 })
 // Sky visibility from the leaf area above and around each spray.
 for(const a of list){
  let above=0,around=0
  for(const b of list){
   if(a===b)continue
   const dx=b.centre.x-a.centre.x,dy=b.centre.y-a.centre.y,dz=b.centre.z-a.centre.z,d=hypot(dx,dy,dz)
   if(d>4)continue
   const w=exp(-d*d*.16);around+=w;if(dy>0)above+=w*dy/(d+.1)
  }
  a.shade=max(.26,exp(-.021*above-.005*around)*1.1)
 }
 return list
}
const middle=c=>c.conifer?V(0,c.H*.42,0):c.lobes.reduce((s,k)=>s.add(V(k[0],k[1]-k[4]*.35,k[2])),V()).multiplyScalar(1/c.lobes.length)
function crown(list,c,share,grow,folded){
 const b=buffer(),core=middle(c),n=Math.round(list.length*share)
 for(let i=0;i<n;i++){
  const a=list[Math.floor(i/share)],size=a.size*grow,face=a.side.clone().cross(a.up)
  const away=a.centre.clone().sub(core);away.y*=c.conifer?.35:1;away.normalize()
  if(c.conifer)away.y=max(away.y,.32)
  const rows=folded?[0,.5,1]:[0,1],columns=folded?[-1,0,1]:[-1,1],first=[]
  for(const v of rows)for(const x of columns){
   const p=a.root.clone().addScaledVector(a.up,v*size).addScaledVector(a.side,x*size*.5)
   // A spray hangs over at its tip and folds along the shoot.
   p.addScaledVector(face,size*(folded?.13*x*x+.16*v*(1-v):0));p.y-=size*(c.conifer?.10:.13)*v*v
   const N=away.clone().multiplyScalar(1.05).addScaledVector(a.side,x*.35).addScaledVector(a.up,.25*v).normalize()
   first.push(b.vertex(p,N,.5+.5*x*a.flip,v,[a.layer,a.shade*(.82+.18*v),a.seed]))
  }
  const w=columns.length
  for(let y=0;y<rows.length-1;y++)for(let x=0;x<w-1;x++){
   const k=first[y*w+x],l=first[y*w+x+1],m=first[(y+1)*w+x],o=first[(y+1)*w+x+1]
   b.ix.push(k,l,o,k,o,m)
  }
 }
 return b.finish(c,'spray')
}
export function growTree(k){
 const c=cultivars[k],r=random(c.seed*977+13),nodes=c.conifer?spruce(c,r):colonize(c,r)
 thickness(nodes,c)
 const list=placements(nodes,c,r)
 return {
  near:[wood(nodes,c,c.conifer?.013:.0165,false),crown(list,c,1,1,true)],
  mid:[wood(nodes,c,.045,true),crown(list,c,.36,1.55,false)],
  far:[null,crown(list,c,.095,c.conifer?2.35:2.75,false)]
 }
}
export async function floraAssets(){
 const size=768,layers=8
 const load=f=>new T.ImageLoader().loadAsync('public/'+f)
 const [colour,relief,bark]=await Promise.all(['foliage.png','foliage-n.jpg','bark.jpg'].map(load))
 // WebGL keeps straight alpha. A canvas would lose the colour beneath it.
 const gl=document.createElement('canvas').getContext('webgl2',{premultipliedAlpha:false})
 const read=(image,w,h)=>{
  const t=gl.createTexture(),f=gl.createFramebuffer(),data=new Uint8Array(w*h*4)
  gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image)
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0)
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
  gl.deleteTexture(t);gl.deleteFramebuffer(f)
  return data
 }
 const array=(data,s,n,srgb,wrap)=>{
  const t=new T.DataArrayTexture(data,s,s,n)
  if(srgb)t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=wrap;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
  t.onUpdate=()=>{t.image.data=null;t.onUpdate=null}
  return t
 }
 const flora={
  colour:array(read(colour,size,size*layers),size,layers,true,T.ClampToEdgeWrapping),
  relief:array(read(relief,size,size*layers),size,layers,false,T.ClampToEdgeWrapping),
  bark:array(read(bark,1024,2048),1024,2,true,T.RepeatWrapping)
 }
 gl.getExtension('WEBGL_lose_context')?.loseContext()
 return flora
}
const sway=`
 vec2 stand=instanceMatrix[3].xz;
 float shiftT=fract(sin(dot(stand,vec2(.79,.237)))*17.223);
 vec3 locT=(instanceMatrix*vec4(transformed,1.)).xyz;
 float bendT=sin(treePhase+locT.x*.31+locT.z*.132)+.32*sin(treePhase*2.613+locT.z*.92);
 transformed.x+=treeGust*bendT*transformed.y*transformed.y*.0011;
 transformed.z+=treeGust*sin(bendT+locT.y*.5)*transformed.y*transformed.y*.0007;
`
// Since 0.112 whole photographed trees stand for the grown ones wherever
// their pictures are available.
function photographed(A,geom,put){
 const wood=woodSet(A.treeSet,{kind:null}),shown=wood.material
 for(const k of ['fir','leaf','street'])for(const f of ['','-far'])geom['photo-'+k+f]=wood.base
 return {leaves:shown,bark:shown,stats:wood.stats,plant(k,x,y,z,w,h,turn,levels='NML'){
  const kind=k===6?'fir':k>2?'street':'leaf',tall=h*(k===6?.92:1)
  // Avenue crowns are pruned clear of the houses.
  const wide=tall*wood.width(kind,x,z)*(k>2&&k<6?.80:1);put('photo-'+kind+(levels==='NML'?'':'-far'),shown,x,y,z,wide,tall,wide)
 },update(sim,w,photo){shown.visible=photo;wood.update({time:sim.time,wind:w.wind,snow:w.snow,wet:w.rain,season:w.season})}}
}
export function flora(A,geom,put,illuminance){
 if(A.treeSet)return photographed(A,geom,put)
 const clock={treePhase:{value:0},treeGust:{value:0},treeSeason:{value:0},treeSnow:{value:0},treeWet:{value:0}}
 const maps={sprayMap:{value:A.flora.colour},sprayRelief:{value:A.flora.relief},rindMap:{value:A.flora.bark}}
 const leaves=new T.MeshLambertMaterial({alphaTest:.5,alphaToCoverage:true,side:T.DoubleSide})
 leaves.userData={shadowFoliage:'arbor',sprays:true}
 leaves.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,clock,maps)
  shader.vertexShader='uniform float treePhase,treeGust; attribute vec3 spray; varying vec3 vSpray; varying vec2 vLeaf; varying float vStand;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vSpray=spray;vLeaf=uv;vStand=.5;
   #ifdef USE_INSTANCING
    ${sway}
    vStand=shiftT;
    // Sprays flutter about their base.
    float flutter=treeGust*.0013*sin(treePhase*(3.1+2.*spray.z)+spray.z*43.);
    transformed+=vec3(uv.y*flutter,uv.y*flutter*.8,-uv.y*flutter);
   #endif
  `)
  shader.fragmentShader=`uniform float treeSeason,treeSnow,treeWet; uniform lowp sampler2DArray sprayMap,sprayRelief; varying vec3 vSpray; varying vec2 vLeaf; varying float vStand;
   vec3 reliefT; float thinT=0.;
  `+shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
   reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
   // Sunlight through the blade: yellow-green, on the side facing away.
   reflectedLight.directDiffuse += thinT*saturate(.12-dot(geometryNormal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseColor*vec3(1.25,1.55,.42));
  `)).replace('#include <map_fragment>',`
   float layerT=floor(vSpray.x+.5);
   bool needles=layerT>4.5&&layerT<5.5,bareT=treeSeason>1.5&&!needles;
   if(bareT)layerT=6.+mod(floor(vSpray.z*17.),2.);
   vec2 dxT=dFdx(vLeaf)*768.,dyT=dFdy(vLeaf)*768.;
   float lodT=max(0.,.5*log2(max(dot(dxT,dxT),dot(dyT,dyT))));
   vec3 atT=vec3(vLeaf.x,1.-vLeaf.y,layerT);
   vec4 sprayT=texture(sprayMap,atT);
   reliefT=texture(sprayRelief,atT).rgb;
   float idT=reliefT.z;
   // Averaging in distant mip levels would thin the crown.
   sprayT.a*=1.+lodT*(bareT?.30:.09);
   float turnT=0.;
   if(!needles&&!bareT){
    float shedT=treeSeason>.5?.08+.42*vStand:treeSeason<-.5?.16:0.;
    if(lodT<2.6){if(idT>.05&&idT<shedT)sprayT.a=0.;}
    else sprayT.a*=1.-.6*shedT;
    if(treeSeason>.5)turnT=clamp(.52*idT+.62*vStand+.26*vSpray.z-.12,0.,1.);
   }
   float lumT=dot(sprayT.rgb,vec3(.2126,.7152,.0722))/.062;
   if(turnT>0.&&idT>.05){
    vec3 fallT=mix(vec3(.075,.088,.020),vec3(.265,.190,.030),smoothstep(.12,.45,turnT));
    fallT=mix(fallT,vec3(.215,.095,.020),smoothstep(.50,.78,turnT));
    fallT=mix(fallT,vec3(.090,.050,.024),smoothstep(.80,1.,turnT));
    sprayT.rgb=mix(sprayT.rgb,fallT*lumT,smoothstep(.04,.2,turnT));
   }
   if(treeSeason<-.5&&!needles)sprayT.rgb*=vec3(1.42,1.30,1.05);
   sprayT.rgb*=vec3(1.24,1.12,1.02)*mix(vec3(.84,.90,.94),vec3(1.16,1.07,.98),fract(vStand*7.31))*(1.-.30*treeWet);
   thinT=needles||bareT?0.:.85*(1.-treeSnow);
   diffuseColor*=sprayT;
  `).replace('#include <alphatest_fragment>',`
   {
    float soft=bareT?1.:smoothstep(.8,2.6,lodT),sharp=smoothstep(.42,.42+max(.06,fwidth(diffuseColor.a)),diffuseColor.a);
    #ifdef ALPHA_TO_COVERAGE
     float grainT=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     diffuseColor.a=clamp(mix(sharp,diffuseColor.a,soft)+(grainT-.5)*.24*soft,0.,1.);
     if(diffuseColor.a<.07)discard;
    #else
     if(mix(sharp-.25,diffuseColor.a,soft)<(bareT?.16:.36))discard;
    #endif
   }
  `).replace('#include <normal_fragment_begin>',`
   #include <normal_fragment_begin>
   normal*=faceDirection;
   {
    vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition);vec2 q1=dFdx(vLeaf),q2=dFdy(vLeaf);
    float dt=q1.x*q2.y-q1.y*q2.x;
    vec3 tT=normalize((p1*q2.y-p2*q1.y)*sign(dt)+1e-7),bT=normalize((p2*q1.x-p1*q2.x)*sign(dt)+1e-7);
    vec3 nT=normalize(cross(p1,p2)+1e-9);
    vec2 slopeT=reliefT.xy*2.-1.;
    vec3 leafN=normalize(tT*slopeT.x+bT*slopeT.y+nT*sqrt(max(.04,1.-dot(slopeT,slopeT))));
    normal=normalize(mix(normal,leafN,.5));
   }
   {
    float upT=inverseTransformDirection(normal,viewMatrix).y;
    float coatT=treeSnow*smoothstep(-.05,.5,upT+.5*idT-.25)*(needles?.82:bareT?.40:.7);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.75,.78),coatT);
   }
  `).replace('#include <aomap_fragment>',`
   #include <aomap_fragment>
   // Light that reaches the inner crown has already passed other leaves.
   reflectedLight.indirectDiffuse*=mix(bareT||needles?vec3(.12):vec3(.15,.19,.07),vec3(1.),vSpray.y)*1.12;
   reflectedLight.directDiffuse*=mix(.6,1.,vSpray.y);
  `)
 }
 leaves.customProgramCacheKey=()=>'arbor110'
 const bark=new T.MeshLambertMaterial()
 bark.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,clock,maps)
  shader.vertexShader='uniform float treePhase,treeGust; attribute vec3 rind; varying vec3 vRind; varying vec2 vLeaf;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vRind=rind;vLeaf=uv;
   #ifdef USE_INSTANCING
    ${sway}
   #endif
  `)
  shader.fragmentShader='uniform float treeSnow,treeWet; uniform lowp sampler2DArray rindMap; varying vec3 vRind; varying vec2 vLeaf;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 rindT=texture(rindMap,vec3(vLeaf,vRind.y)).rgb;
   diffuseColor.rgb*=rindT*mix(.7,1.,smoothstep(0.,.05,vRind.z))*(1.-.42*treeWet);
  `).replace('#include <normal_fragment_begin>',`
   #include <normal_fragment_begin>
   {
    float hT=dot(rindT,vec3(.33))*.055;
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
    float detT=dot(sx,r1);
    vec3 gradT=sign(detT)*(dFdx(hT)*r1+dFdy(hT)*r2);
    normal=normalize(abs(detT)*normal-gradT);
    float upT=inverseTransformDirection(normal,viewMatrix).y;
    float coatT=treeSnow*smoothstep(.45,.85,upT+.25*rindT.r)*.9;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.77,.80),coatT);
   }
  `).replace('#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vRind.x;')
 }
 bark.customProgramCacheKey=()=>'rind110'
 // Section distance along the road in metres for each use of a level.
 const ranges={N:[['N',0,125]],M:[['M',125,430],['G',0,250]],F:[['L',430,1e5],['F',250,1e5],['H',0,1e5]]}
 const start=performance.now(),stats={triangles:[]}
 for(let k=0;k<cultivars.length;k++){
  const t=growTree(k)
  for(const [level,name] of [['near','N'],['mid','M'],['far','F']])for(const [part,g] of t[level].entries()){
   if(!g)continue
   for(const [use,from,to] of ranges[name]){
    // The levels share their buffers and differ in viewing distance only.
    const o=geom['arbor'+use+part+k]=new T.BufferGeometry()
    o.setIndex(g.index);for(const key in g.attributes)o.setAttribute(key,g.attributes[key])
    o.boundingSphere=g.boundingSphere;o.userData.range=[from,to]
   }
  }
  stats.triangles.push(['near','mid','far'].map(l=>t[l].reduce((n,g)=>n+(g?g.index.count/3:0),0)))
 }
 stats.ms=performance.now()-start
 function plant(k,x,y,z,w,h,turn,levels='NML'){
  for(const l of levels){
   if('NMG'.includes(l))put('arbor'+l+'0'+k,bark,x,y,z,w,h,w,turn)
   put('arbor'+l+'1'+k,leaves,x,y,z,w,h,w,turn)
  }
 }
 return {plant,leaves,bark,stats,update(sim,w,photo){
  leaves.visible=bark.visible=photo
  clock.treePhase.value=sim.time*(.82+w.wind*.095);clock.treeGust.value=w.wind
  clock.treeSeason.value=w.season==='spring'?-1:w.season==='autumn'?1:w.season==='winter'?2:0
  clock.treeSnow.value=w.snow;clock.treeWet.value=w.rain
 }}
}
