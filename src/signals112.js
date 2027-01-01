// 3D heads, lenses and pedestrian signals of the second world. Their places come
// from signal-plan.js.
import {LED,ledVertex,ledStart} from './led-flicker.js'
import * as T from 'three'
import {Mesher,plainAttributes} from './mesher.js'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'
import {signal} from './traffic.js'
import {signalPlan,sightLines,clearSight,remaining} from './signal-plan.js'
export {signalPlan,sightLines,clearSight,remaining}
const {sin,cos,abs,min,max,hypot,PI,atan2,round}=Math
const wrap=a=>{while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a}
const dist=(r,end,s)=>end==='end'?r.length-s:s
const station=(r,end,d)=>end==='end'?r.length-d:d
// ---------------------------------------------------------------- kits
const strip=g=>{g=g.index?g.toNonIndexed():g;g.deleteAttribute('uv');return g}
const tint=(g,c)=>{g=strip(g);const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[3*i]=c[0];a[3*i+1]=c[1];a[3*i+2]=c[2]}g.setAttribute('color',new T.BufferAttribute(a,3));return g}
const rbox=(w,h,d,r,x=0,y=0,z=0)=>new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z)
const box=(w,h,d,x=0,y=0,z=0)=>new T.BoxGeometry(w,h,d).translate(x,y,z)
const cylZ=(r0,r1,l,z,seg=20,open=false,t0=0,tl=PI*2)=>new T.CylinderGeometry(r0,r1,l,seg,1,open,t0,tl).rotateX(PI/2).translate(0,0,z)
// Visor shell: a cylinder along +z, open at the bottom so that it shades from above.
const visor=(r,len,z,y=0,x=0)=>new T.CylinderGeometry(r,r,len,28,1,true,PI*.37,PI*1.26).rotateX(PI/2).translate(x,y,z+len/2)
export const SPEC={
 de:{n:3,dir:'v',p:.365,w:.36,d:.25,r:.135,housing:[.035,.052,.045],visor:[.018,.019,.02],len:.27,plate:{w:.70,pad:.34,c:[.012,.012,.013],border:[.80,.80,.76]}},
 us:{n:3,dir:'v',p:.395,w:.37,d:.24,r:.135,housing:[.028,.029,.03],visor:[.02,.02,.021],len:.2,plate:{w:.70,pad:.36,c:[.012,.012,.013],border:[.80,.60,.04]}},
 usY:{n:3,dir:'v',p:.395,w:.37,d:.24,r:.135,housing:[.42,.30,.02],visor:[.02,.02,.021],len:.2,plate:{w:.70,pad:.36,c:[.012,.012,.013],border:[.80,.60,.04]}},
 cn:{n:3,dir:'h',p:.46,w:.43,d:.25,r:.19,housing:[.03,.033,.034],visor:[.02,.02,.021],len:.24,plate:null},
 dePed:{n:2,dir:'v',p:.27,w:.27,d:.17,r:.09,housing:[.035,.052,.045],visor:[.018,.019,.02],len:.13,plate:null,fig:true},
 usPed:{n:2,dir:'v',p:.30,w:.31,d:.17,r:.10,housing:[.028,.029,.03],visor:[.02,.02,.021],len:.12,plate:null,fig:true}
}
// Geometry of one head in local space: +z towards the driver, centre of the
// housing at the origin. mount: 'pole' (clamps at the back) or 'arm' (hanger on top).
export function headKit(spec,mount){
 const s=spec,parts=[],lens=[],metal=[.22,.23,.23],total=s.p*s.n,v=s.dir==='v'
 for(let i=0;i<s.n;i++){
  const o=(s.n-1)/2-i,x=v?0:-o*s.p,y=v?o*s.p:0
  parts.push([rbox(v?s.w:s.p-.014,v?s.p-.014:s.w,s.d,.035,x,y,-.02),s.housing])
  // pressed door rim, dark cup behind the glass and the tunnel visor
  parts.push([new T.TorusGeometry(s.r+.018,.012,8,32).translate(x,y,s.d/2-.02),s.housing.map(q=>q*1.6)])
  parts.push([new T.CircleGeometry(s.r+.014,32).translate(x,y,s.d/2-.0185),[.004,.004,.005]])
  parts.push([visor(s.r+.036,s.len,s.d/2-.045,y,x),s.visor])
  lens.push({x,y,z:s.d/2-.0175})
  if(i<s.n-1){const q=v?[0,y-s.p/2,0]:[x+s.p/2,0,0];parts.push([box(v?s.w+.01:.012,v?.012:s.w+.01,s.d+.006,q[0],q[1],-.02),[.006,.007,.007]])}
 }
 if(s.plate){
  const w=s.plate.w,h=(v?total:s.w)+s.plate.pad,z=s.d/2-.1,c=s.plate.c,b=s.plate.border,e=.022,i=.014
  parts.push([box(w,h,.016,0,0,z),c])
  for(const [bw,bh,bx,by] of [[w-2*i,e,0,h/2-i-e/2],[w-2*i,e,0,-h/2+i+e/2],[e,h-2*i,w/2-i-e/2,0],[e,h-2*i,-w/2+i+e/2,0]])parts.push([box(bw,bh,.004,bx,by,z+.009),b])
 }
 // clamps
 if(mount==='pole'){
  const hy=(v?total:s.w)/2
  for(const y of [hy-.1,-hy+.1]){parts.push([box(.05,.05,.15,0,y,-.20),metal]);parts.push([new T.CylinderGeometry(.068,.068,.06,12).translate(0,y,-.30),metal])}
 }else{
  const top=(v?total:s.w)/2
  parts.push([new T.CylinderGeometry(.03,.03,.14,8).translate(0,top+.06,-.02),metal],[new T.CylinderGeometry(.045,.045,.03,10).translate(0,top+.012,-.02),metal])
  if(!v)parts.push([new T.CylinderGeometry(.03,.03,.14,8).translate(0,top+.06,-.02),metal])
 }
 const g=mergeGeometries(parts.map(([g,c])=>tint(g,c)));g.userData.shared=true;return {geom:g,lens}
}
function countKit(){
 const p=[[rbox(.52,.36,.16,.035,0,0,0),[.03,.033,.034]],[new T.CylinderGeometry(.03,.03,.16,8).translate(0,.25,-.02),[.22,.23,.23]],[box(.56,.03,.2,0,.19,.0),[.02,.02,.022]]]
 const g=mergeGeometries(p.map(([g,c])=>tint(g,c)));g.userData.shared=true;return g
}
function digitAtlas(){
 const c=document.createElement('canvas');c.width=640;c.height=128;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,640,128);g.fillStyle='#fff'
 const seg=[0b1110111,0b0100100,0b1011101,0b1101101,0b0101110,0b1101011,0b1111011,0b0100101,0b1111111,0b1101111]
 for(let d=0;d<10;d++){const x=d*64+10,y=10,w=44,h=108,t=9,m=seg[d]
  const H=(yy)=>{g.beginPath();g.moveTo(x+t,yy);g.lineTo(x+w-t,yy);g.lineTo(x+w-t-4,yy+t);g.lineTo(x+t+4,yy+t);g.closePath();g.fill()}
  const V=(xx,y0)=>{g.beginPath();g.moveTo(xx,y0+t);g.lineTo(xx+t,y0+t+4);g.lineTo(xx+t,y0+h/2-4);g.lineTo(xx,y0+h/2);g.closePath();g.fill()}
  if(m&1)H(y);if(m&2)V(x,y);if(m&4)V(x+w-t,y);if(m&8)H(y+h/2-t/2);if(m&16)V(x,y+h/2-t);if(m&32)V(x+w-t,y+h/2-t);if(m&64)H(y+h-t)}
 const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.anisotropy=8;return t
}
function buttonKit(){
 const p=[[rbox(.1,.16,.06,.012,0,0,0),[.72,.54,.015]],[box(.07,.04,.004,0,.04,.031),[.02,.02,.02]],[new T.CylinderGeometry(.018,.018,.012,10).rotateX(PI/2).translate(0,-.03,.034),[.55,.55,.56]],[box(.12,.02,.03,0,0,-.04),[.22,.23,.23]]]
 const g=mergeGeometries(p.map(([g,c])=>tint(g,c)));g.userData.shared=true;return g
}
// Pictograms (own drawings) for the pedestrian lenses.
function pictogram(kind){
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#0b0b0b';g.fillRect(0,0,128,128);g.fillStyle='#fff';g.strokeStyle='#fff';g.lineCap='round';g.lineJoin='round'
 if(kind==='stand'){
  g.beginPath();g.arc(64,24,12,0,7);g.fill();g.beginPath();g.roundRect(46,40,36,44,9);g.fill()
  g.lineWidth=13;g.beginPath();g.moveTo(56,82);g.lineTo(56,116);g.moveTo(72,82);g.lineTo(72,116);g.stroke()
  g.fillStyle='#0b0b0b';g.fillRect(63,52,2,32)
 }else if(kind==='walk'){
  g.beginPath();g.arc(67,22,12,0,7);g.fill();g.lineWidth=15;g.beginPath();g.moveTo(64,40);g.lineTo(60,78);g.stroke()
  g.lineWidth=12;g.beginPath();g.moveTo(60,78);g.lineTo(76,98);g.lineTo(80,118);g.moveTo(60,78);g.lineTo(44,100);g.lineTo(36,116);g.moveTo(64,46);g.lineTo(80,64);g.lineTo(90,72);g.moveTo(64,46);g.lineTo(48,66);g.lineTo(40,64);g.stroke()
 }else{
  // open hand
  g.beginPath();g.roundRect(38,56,50,48,12);g.fill();g.lineWidth=11
  for(const [x,y] of [[44,30],[56,22],[68,24],[80,34]]){g.beginPath();g.moveTo(x,y+20);g.lineTo(x,62);g.stroke()}
  g.beginPath();g.moveTo(40,82);g.lineTo(26,70);g.stroke()
 }
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
}
// LED lens: lattice of dots when lit, tinted dark glass with reflection when off.
export function ledLens(map=null){
 const m=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false,map})
 m.onBeforeCompile=sh=>{
  sh.uniforms.uLed=LED
  sh.vertexShader='varying vec2 sUV;\n'+ledVertex+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sUV=uv*2.-1.;'+ledStart)
  sh.fragmentShader='varying vec2 sUV;varying float vLed;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   diffuseColor.rgb*=vLed;vec2 v=sUV;float rad=length(v);
   float lit=smoothstep(.2,.55,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
   vec3 col=diffuseColor.rgb;
   ${map?'':`
   vec2 lat=v*vec2(8.4,9.7);float detail=1.-smoothstep(.35,1.1,max(fwidth(lat.x),fwidth(lat.y)));
   lat.x+=mod(floor(lat.y),2.)*.5;float led=1.-smoothstep(.2,.43,length(fract(lat)-.5));
   float core=exp(-rad*rad*2.2);
   vec3 on=col*(.78+.55*detail*(led-.4)+.12*core*(1.-detail));
   on=mix(on,vec3(1.),.10*core*(.5+.5*detail*led));
   on*=1.-.30*smoothstep(.6,1.,rad);
   `}
   float glass=pow(max(0.,1.-length((v-vec2(-.22,.5))*vec2(1.,2.6))),2.);
   vec3 off=vec3(.012,.014,.017)+vec3(.55,.7,.95)*(.12*glass+.025*pow(rad,3.))+${map?'vec3(0.)':'vec3(.01)*detail*led'};
   ${map?'vec3 on=col;':''}
   diffuseColor.rgb=mix(off*(1.-.5*lit)+col*.0,on,lit);
   ${map?'diffuseColor.rgb=mix(vec3(.012,.014,.017)+vec3(.5,.65,.9)*.1*glass,col,lit);':''}
  `)
 }
 return m
}
const halo=()=>new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,uniforms:{uLed:LED},
 vertexShader:'varying vec2 u;varying vec3 c;'+ledVertex+'void main(){'+ledStart+'u=uv*2.-1.;c=instanceColor*vLed;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 u;varying vec3 c;void main(){float r=length(u);float a=exp(-r*r*5.5)*(1.-smoothstep(.85,1.,r));gl_FragColor=vec4(c*a,1.);}'})
// --------------------------------------------------------------- scene
export function signalScene({root,plain,illuminance,adopt}){
 const kits=new Map(),lampOff=new T.Color(.03,.034,.04)
 const lit=[new T.Color(1,.03,.01),new T.Color(1,.40,.015),new T.Color(0,.86,.40)]
 const walkLit={de:[new T.Color(1,.03,.01),new T.Color(0,.86,.40)],us:[new T.Color(1,.30,.02),new T.Color(.88,.92,1)]}
 const kit=(name,mount)=>{const k=name+'/'+mount;if(!kits.has(k))kits.set(k,headKit(SPEC[name],mount));return kits.get(k)}
 let state=null
 function load(w,plan){
  dispose()
  const {net}=w,insts=new Map(),rows=[],counts=[]
  const mesher=new Mesher(plainAttributes)
  const put=(key,x,y,z,face,scale=1)=>{if(!insts.has(key))insts.set(key,[]);insts.get(key).push([x,y,z,atan2(face[0],face[1]),scale])}
  for(const rec of plan){
   const us=rec.country==='us',cn=rec.country==='cn',pc=us?[.27,.28,.28]:cn?[.38,.39,.39]:rec.country==='de'?[.34,.36,.35]:[.33,.34,.34]
   for(const p of rec.poles){
    if(p.kind==='pole'){mesher.tube([p.x,p.y,p.z],[p.x,p.y+p.top,p.z],p.rad,p.rad,{color:pc},12);mesher.tube([p.x,p.y+p.top,p.z],[p.x,p.y+p.top+.03,p.z],p.rad*.6,.01,{color:pc},12)}
    else{mesher.tube([p.x,p.y,p.z],[p.x,p.y+p.top,p.z],p.rad,p.rad*.62,{color:pc},14);mesher.tube([p.x,p.y,p.z],[p.x,p.y+.5,p.z],p.rad*1.25,p.rad*1.1,{color:pc},14);mesher.tube([p.x,p.y+.5,p.z],[p.x,p.y+.62,p.z],p.rad*1.25,p.rad*1.0,{color:[.2,.2,.2]},14)}
   }
   for(const b of rec.bars)mesher.tube(b.a,b.b,b.r0,b.r1,{color:pc},12)
   // Junction box on each mast and a cable up the pole and along the arm.
   for(const p of rec.poles)if(p.kind==='mast'){
    const F=rec.face,o=p.rad+.13,bx=p.x-F[0]*o,bz=p.z-F[1]*o,cab={color:[.02,.02,.022]}
    mesher.box(bx,p.y+1.55,bz,.30,.62,.20,Math.atan2(-F[0],F[1]),{color:[.30,.31,.31]});mesher.box(bx,p.y+1.55,bz,.31,.05,.205,Math.atan2(-F[0],F[1]),{color:[.2,.2,.2]})
    const arm=rec.bars.find(b=>b.mast&&Math.hypot(b.a[0]-p.x,b.a[2]-p.z)<.5)
    if(arm){const cx=p.x-F[0]*(p.rad*.7),cz=p.z-F[1]*(p.rad*.7);mesher.tube([bx,p.y+1.85,bz],[cx,arm.a[1]-.05,cz],.014,.014,cab,5);mesher.tube([cx,arm.a[1]-.05,cz],[arm.b[0],arm.b[1]-.09,arm.b[2]],.014,.014,cab,5)}
   }
   // heads
   rec.heads.forEach((hd,k)=>{
    const style=hd.kind==='us'?((hd.x*7+hd.z*3|0)%5===0?'usY':'us'):hd.kind
    const kk=kit(style,hd.arm?'arm':'pole'),sp=SPEC[style]
    put(style+'/'+(hd.arm?'arm':'pole'),hd.x,hd.y,hd.z,hd.face)
    const th=atan2(hd.face[0],hd.face[1]),cs=cos(th),sn=sin(th)
    kk.lens.forEach((l,i)=>rows.push({x:hd.x+l.x*cs+l.z*sn,y:hd.y+l.y,z:hd.z-l.x*sn+l.z*cs,face:hd.face,i,j:rec.j,arm:rec.arm,r:sp.r*(hd.lens&&hd.kind==='cn'?hd.lens/.19:1)-.004,kind:'led',dir:sp.dir}))
   })
   for(const pd of rec.peds){
    const style=pd.kind,kk=kit(style,'pole'),sp=SPEC[style]
    put(style+'/pole',pd.x,pd.y,pd.z,pd.face)
    const th=atan2(pd.face[0],pd.face[1]),cs=cos(th),sn=sin(th)
    kk.lens.forEach((l,i)=>rows.push({x:pd.x+l.x*cs+l.z*sn,y:pd.y+l.y,z:pd.z-l.x*sn+l.z*cs,face:pd.face,i,j:rec.j,arm:rec.arm,r:sp.r*1.04,kind:style==='usPed'?'us':'de',walk:true}))
   }
   for(const b of rec.buttons)put('button',b.x,b.y,b.z,b.face)
   for(const c of rec.counts){put('count',c.x,c.y,c.z,c.face);counts.push({...c,j:rec.j,arm:rec.arm})}
  }
  const out=new T.Group();out.frustumCulled=false;out.name='signal group'
  const heads=[]
  const m4=new T.Matrix4(),q=new T.Quaternion(),v=new T.Vector3(),sc=new T.Vector3(),Y=new T.Vector3(0,1,0)
  const matrix=([x,y,z,th,s])=>m4.compose(v.set(x,y,z),q.setFromAxisAngle(Y,th),sc.setScalar(s)).clone()
  for(const [key,list] of insts){
   const geom=key==='count'?(kits.get('count')??(kits.set('count',{geom:countKit()}),kits.get('count'))).geom:key==='button'?(kits.get('button')??(kits.set('button',{geom:buttonKit()}),kits.get('button'))).geom:kit(key.split('/')[0],key.split('/')[1]).geom
   const im=new T.InstancedMesh(geom,plain,list.length);list.forEach((r,i)=>im.setMatrixAt(i,matrix(r)));im.castShadow=false;im.receiveShadow=true;im.frustumCulled=false;im.name='traffic light head';out.add(im);heads.push({im,all:im.instanceMatrix.array.slice()})
  }
  // lenses: round LED lenses, pedestrian figures, halos
  const groups={led:[],stand:[],walk:[],hand:[]}
  for(const r of rows){
   if(r.walk)(r.kind==='us'?(r.i===0?groups.hand:groups.walk):(r.i===0?groups.stand:groups.walk)).push(r)
   else groups.led.push(r)
  }
  const mats={led:ledLens(),stand:ledLens(pictogram('stand')),walk:ledLens(pictogram('walk')),hand:ledLens(pictogram('hand'))}
  const circle=new T.CircleGeometry(1,36),square=new T.PlaneGeometry(1.8,1.8),haloGeo=new T.PlaneGeometry(1,1)
  state={groups:[],halos:null,out,mats,counts:null,heads,around:null,arms:null,told:''}
  for(const key in groups){
   const list=groups[key];if(!list.length)continue
   const im=new T.InstancedMesh(key==='led'?circle:square,mats[key],list.length)
   list.forEach((r,i)=>{const th=atan2(r.face[0],r.face[1]);im.setMatrixAt(i,m4.compose(v.set(r.x,r.y,r.z),q.setFromAxisAngle(Y,th),sc.setScalar(r.r)));im.setColorAt(i,lampOff)})
   im.frustumCulled=false;im.name='traffic light lens';out.add(im);state.groups.push({im,list,key})
  }
  const hl=groups.led.concat(groups.stand,groups.walk,groups.hand),hm=new T.InstancedMesh(haloGeo,halo(),hl.length);hm.renderOrder=3
  hl.forEach((r,i)=>{const th=atan2(r.face[0],r.face[1]);hm.setMatrixAt(i,m4.compose(v.set(r.x+r.face[0]*.03,r.y,r.z+r.face[1]*.03),q.setFromAxisAngle(Y,th),sc.setScalar(r.r*(r.walk?3.4:4.6))));hm.setColorAt(i,new T.Color(0,0,0))})
  hm.frustumCulled=false;out.add(hm);state.halos={im:hm,list:hl}
  if(counts.length){
   const geo=new T.PlaneGeometry(.44,.26),num=new T.InstancedBufferAttribute(new Float32Array(counts.length),1);geo.setAttribute('num',num)
   const atlas=digitAtlas(),mat=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false})
   mat.onBeforeCompile=sh=>{sh.uniforms.uDigits={value:atlas}
    sh.vertexShader='attribute float num;varying float vNum;varying vec2 vUv2;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vNum=num;vUv2=uv;')
    sh.fragmentShader='uniform sampler2D uDigits;varying float vNum;varying vec2 vUv2;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     float tens=floor(vNum/10.+.001),ones=mod(floor(vNum+.5),10.);bool left=vUv2.x<.5;float d=left?tens:ones;float u=fract(vUv2.x*2.);
     float a=texture2D(uDigits,vec2((d+u)/10.,vUv2.y)).r;if(left&&vNum<9.5)a=0.;
     a*=smoothstep(.0,.08,u)*(1.-smoothstep(.92,1.,u));
     diffuseColor.rgb=diffuseColor.rgb*(.015+a);`)}
   const im=new T.InstancedMesh(geo,mat,counts.length),m=new T.Matrix4(),q2=new T.Quaternion()
   counts.forEach((c,i)=>{const th=atan2(c.face[0],c.face[1]);im.setMatrixAt(i,m.compose(v.set(c.x+c.face[0]*.085,c.y,c.z+c.face[1]*.085),q2.setFromAxisAngle(Y,th),sc.setScalar(1)));im.setColorAt(i,lampOff)})
   im.frustumCulled=false;out.add(im);state.counts={im,list:counts,num}
  }
  root.add(out)
  const mesh=mesher.mesh(plain,{x:net.origin.x,y:0,z:net.origin.z});mesh.frustumCulled=false;mesh.name='signal pole';out.add(mesh);state.mesh=mesh
 }
 function dispose(){if(!state)return;state.out.removeFromParent();state.out.traverse(o=>{if(o.isInstancedMesh&&o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();if(o.geometry&&o.isMesh&&!o.isInstancedMesh)o.geometry.dispose()});state=null}
 const c=new T.Color()
 // The heads of the whole map are 0.6 million triangles. Only those within 600 m are drawn, chosen again every 40 m.
 function gather(e){
  const key=Math.floor(e.x/40)+','+Math.floor(e.z/40);if(state.around===key)return;state.around=key
  const x=(Math.floor(e.x/40)+.5)*40,z=(Math.floor(e.z/40)+.5)*40
  for(const {im,all} of state.heads){let n=0;const to=im.instanceMatrix.array;for(let i=0;i<all.length;i+=16)if((all[i+12]-x)**2+(all[i+14]-z)**2<630**2){for(let k=0;k<16;k++)to[n*16+k]=all[i+k];n++}im.count=n;im.visible=n>0;im.instanceMatrix.needsUpdate=true}
 }
 function update(sim,photo,day){
  if(!state)return
  gather(sim.ego)
  const states=new Map(),dark=photo?1-.8*day:.5
  // Lamps change every few seconds: without a change their colours on the graphics card are still right.
  if(!state.arms){const seen=new Map();for(const g of state.groups)for(const r of g.list)seen.set(r.j.id+':'+r.arm,r);state.arms=[...seen]}
  let now=dark+'';for(const [key,r] of state.arms){const s=signal(r.j,r.arm,sim.time);states.set(key,s);now+=s}
  const on=(r,t)=>{
   const key=r.j.id+':'+r.arm;if(!states.has(key))states.set(key,signal(r.j,r.arm,t))
   const s=states.get(key)
   if(r.walk)return r.i===(s==='red'?1:0)?r.i:-1
   return r.i===0?(s==='red'||s==='red-amber'?0:-1):r.i===1?(s==='amber'||s==='red-amber'?1:-1):s==='green'?2:-1
  }
  if(state.counts){const k=state.counts;k.list.forEach((c,i)=>{const sg=signal(c.j,c.arm,sim.time);k.num.setX(i,remaining(c.j,c.arm,sim.time));k.im.setColorAt(i,sg==='green'?lit[2]:sg==='amber'?lit[1]:lit[0])});k.num.needsUpdate=true;k.im.instanceColor.needsUpdate=true}
  if(now===state.told)return;state.told=now
  const light=new Map()
  for(const g of state.groups){
   g.list.forEach((r,i)=>{
    const s=on(r,sim.time);let col=lampOff
    if(s>=0){col=r.walk?(r.kind==='us'?walkLit.us[r.i===0?0:1]:walkLit.de[r.i===0?0:1]):lit[s]}
    g.im.setColorAt(i,col);light.set(r,col)
   })
   g.im.instanceColor.needsUpdate=true
  }
  const h=state.halos
  h.list.forEach((r,i)=>{const col=light.get(r);if(col===lampOff)h.im.setColorAt(i,c.setRGB(0,0,0));else h.im.setColorAt(i,c.copy(col).multiplyScalar(.10+.42*dark))})
  h.im.instanceColor.needsUpdate=true
 }
 return {load,update,dispose}
}
