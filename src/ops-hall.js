// The building of the operation center in TaniWorld: solar yard, hall, control room, incident room, scenario room, entrance.
// The model is own work (tools/ops-hall.py). Its light was computed once with all bounces and lies in one picture; displays are
// drawn live by ops-board.js. The inside does not use sun and sky: like in hall 1 its brightness stays the same at any exposure.
// Nothing is loaded while the camera is more than 420 m away.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {people} from './riders.js'
import {byKey} from './people-cast.js'
import {seats,incidentChairs,roundTable,DESK_CHAIR,X0,ROAD,PLAZA} from './ops-plan.js'
import {History,TownMap,drawFleet,drawMap,drawCrew,drawLaw,drawTimeline,drawCauses,drawLibrary,drawReleases,drawReplay,drawTraining,drawDesk,drawIdle,DESK} from './ops-board.js'
import {analyse} from './ops-incident.js'
import {play,cases} from './ops-cases.js'
import {sitting} from './ops-view.js'
import {Mesher,groundAttributes} from './mesher.js'
import {LAYER as COAT} from './site-materials.js'
const {sin,cos,abs,max,min,PI,hypot,floor}=Math
export const ROOM=1.25,LAYER=5,NEAR=420,LIFT=.036 // the floor lies just above the ground that the world draws
const TOP=4
const roomLoop=()=>T.ShaderChunk.lights_fragment_begin.replace(/NUM_(POINT|SPOT|DIR|RECT_AREA|HEMI)_LIGHTS > 0/g,'0 > 0')
// The baked picture gives the diffuse light, the captured room gives the reflections; dark corners reflect less.
const baked=`#if defined( RE_IndirectDiffuse )
 float roomShade=1.;
 #ifdef USE_LIGHTMAP
  vec3 bake=texture2D(lightMap,vLightMapUv).rgb;bake*=bake*${TOP.toFixed(1)}*lightMapIntensity;irradiance+=bake*PI;roomShade=mix(.22,1.,smoothstep(.0,.22,dot(bake,vec3(.3333))));
 #elif defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
  iblIrradiance+=getIBLIrradiance(geometryNormal)*roomFill;
 #endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
 radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*roomShade;
#endif`
export function opsHall(k){
 const gain={value:1},top={value:1e6},fill={value:1.15},env={value:null},mats=new Set(),root=new T.Group(),mirror={tex:{value:null},on:{value:0},size:{value:new T.Vector2(1,1)}};root.name='operation center'
 const start=k.root&&k.hall?.env
 /** A material that sees only the room. */
 const room=(m,o={})=>{
  m.fog=false;mats.add(m);const previous=m.onBeforeCompile,key=m.customProgramCacheKey
  m.onBeforeCompile=(s,r)=>{previous?.call(m,s,r);s.uniforms.roomGain=gain;s.uniforms.roomTop=top;s.uniforms.roomFill=fill;if(o.mirror){s.uniforms.mirrorTex=mirror.tex;s.uniforms.mirrorOn=mirror.on;s.uniforms.mirrorSize=mirror.size}
   s.fragmentShader='uniform float roomGain,roomFill,roomTop;\n'+(o.mirror?'uniform sampler2D mirrorTex;uniform float mirrorOn;uniform vec2 mirrorSize;\n':'')+s.fragmentShader.replace('#include <lights_fragment_begin>',roomLoop()).replace('#include <lights_fragment_maps>',baked)
    .replace('#include <opaque_fragment>',(o.mirror?`{vec2 q=gl_FragCoord.xy/mirrorSize;q.y=1.-q.y;float c=clamp(dot(normal,normalize(vViewPosition)),0.,1.),f=.045+.42*pow(1.-c,4.);vec3 r=textureLod(mirrorTex,q,.5).rgb*.3;vec2 px=1./vec2(textureSize(mirrorTex,0));for(int i=0;i<14;i++){float a=float(i)*2.39996,e=sqrt((float(i)+.5)/14.)*9.;r+=textureLod(mirrorTex,q+vec2(cos(a),sin(a))*e*px,1.7).rgb*.05;}outgoingLight=mix(outgoingLight,totalDiffuse+r*f,mirrorOn);}\n`:'')+'outgoingLight=min(outgoingLight*roomGain,vec3(roomTop));\n#include <opaque_fragment>')}
  m.customProgramCacheKey=()=>'ops-room'+(o.mirror?'-m':'')+(key?key.call(m):'')
  return m
 }
 const layer=o=>o.traverse(m=>{m.layers.enable(LAYER)})
 const me={root,room,gain,state:'off',active:false,quality:'Balanced',live:null,data:{},boards:[],error:null,loads:0}
 let at=null,gen=0,parts=null,last=0,clock=performance.now(),turn=0
 me.load=(parent,w)=>{const was=at;at=w?.ops?.hall??null;me.world=w;if(!at){me.free();return}root.position.set(at.x,at.y,at.z);parent.add(root);way(parent,w);if(was!==at)me.map=null}
 /** The paved footpath from the town to the hall, in the material of the pavements. On the access road and on the plaza the old surface stays. */
 function way(parent,w){
  const o=w.net.origin,P=w.ops.path.map(p=>new T.Vector3(p[0],p[2],p[1])),curve=new T.CatmullRomCurve3(P,false,'centripetal'),n=Math.ceil(curve.getLength()/1.5),q=new T.Vector3(),d=new T.Vector3(),g=new Mesher(groundAttributes);let last=null,s=0,old=null
  for(let i=0;i<=n;i++){curve.getPointAt(i/n,q);curve.getTangentAt(i/n,d);const l=hypot(d.x,d.z)||1,rx=-d.z/l,rz=d.x/l,X=q.x-o.x-X0,Y=o.z-q.z;s+=old?hypot(q.x-old.x,q.z-old.z):0;old=q.clone()
   if(Y>PLAZA.y0-.4&&X<PLAZA.x1-X0||Y>w.ops.edge+3.6&&Y<ROAD.y-2.2&&X>3&&X<6){last=null;continue}
   const half=1.25,y=max(q.y,w.land.height(q.x,q.z)+.035),row=[],put=(t,dy,shade,layer,nx=0,ny=1,nz=0)=>row.push(g.v(q.x+rx*t,y+dy,q.z+rz*t,nx,ny,nz,{metre:[t,s],surf:[0,0,layer,0],cover:[0,0,0,0],shade}))
   put(-half-.1,-.3,.7,COAT.granite,-rx,0,-rz);put(-half-.1,.012,.95,COAT.granite,-rx,0,-rz);put(-half-.1,.012,1,COAT.granite);put(-half,.012,1,COAT.granite);put(-half,.004,.9,COAT.paving);put(0,.012,1,COAT.paving);put(half,.004,.9,COAT.paving);put(half,.012,1,COAT.granite);put(half+.1,.012,1,COAT.granite);put(half+.1,.012,.95,COAT.granite,rx,0,rz);put(half+.1,-.3,.7,COAT.granite,rx,0,rz)
   if(last)for(let k=0;k<row.length-1;k++)g.strip(last[k],last[k+1],row[k],row[k+1]);last=row}
  const m=g.mesh(k.ground,{x:root.position.x,y:0,z:root.position.z},false);m.name='ops footpath';parent.add(m)
 }
 me.setQuality=q=>{me.quality=q}
 me.free=()=>{gen++;root.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose()});root.clear();for(const b of me.boards)b.tex.dispose();me.boards=[];me.desks=[];parts=null;me.state='off'}
 // ---------------------------------------------------------------- outside
 const emissive=[]
 const LAMP={x_led:[3.2,9],x_glow:[1.6,5],x_sign:[1.7,4.2],i_line:[3.2],i_led:[7],i_cool:[9],d_line:[2.6]}
 function outside(o){
  o.traverse(m=>{if(!m.isMesh)return;m.geometry.userData.shared=true;m.castShadow=m.receiveShadow=true;const a=m.material;if(a.userData.ops)return;a.userData.ops=1;const l=LAMP[a.name]
   if(l){const c=a.emissive.clone();a.emissive.copy(c);emissive.push([a,l]);m.castShadow=false}
   if(a.name==='x_glass'){a.transparent=true;a.opacity=.30;a.roughness=.04;a.metalness=.6;a.color.set('#1a2a30');a.envMapIntensity=1.3;a.depthWrite=false;m.castShadow=false;m.renderOrder=4}
   if(a.name==='x_pv'){a.metalness=.35;a.envMapIntensity=1.2}
   k.illuminance?.affect(a,'site-plain');k.adopt?.(a)})
 }
 // ---------------------------------------------------------------- inside
 function inside(o,light){
  o.traverse(m=>{if(!m.isMesh)return;m.geometry.userData.shared=true;m.castShadow=m.receiveShadow=false;const a=m.material,l=LAMP[a.name]
   if(l){const b=room(new T.MeshBasicMaterial({color:a.emissive.clone().multiplyScalar(l[0])}));b.name=a.name;m.material=b;return}
   if(!a.userData.ops){a.userData.ops=1;if(a.name==='i_glass'){a.transparent=true;a.opacity=.12;a.depthWrite=false;a.roughness=.03;a.metalness=.1;a.envMapIntensity=.9;room(a)}
    else{if(light){a.lightMap=light;a.lightMapIntensity=1}room(a,{mirror:a.name==='i_floor'})}}
   if(a.name==='i_glass')m.renderOrder=3
   if(a.name==='i_floor')me.floor=m})
 }
 const canvasOf=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c}
 const texture=c=>{const t=new T.CanvasTexture(c);t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;return t}
 const glow=(tex,v=1.7)=>room(new T.MeshBasicMaterial({map:tex,color:new T.Color(v,v,v)}))
 const size=m=>{const b=new T.Box3().setFromObject(m),s=b.getSize(new T.Vector3());return [max(hypot(s.x,s.z),.01),s.y]}
 /** One display: drawn again after `every` seconds while the camera can see it (zones: control, incident, scenario, lobby, training). */
 function board(name,mesh,W,H,every,zones,draw,v){const c=canvasOf(W,H),tex=texture(c),b={name,W,H,every,zones,draw,c,g:c.getContext('2d'),tex,last:-1e9};mesh.material=glow(tex,v);mesh.castShadow=false;me.boards.push(b);return b}
 me.incident=()=>{const l=me.live?.center?.cases??[],q=me.data.case??l.at(-1);if(!q)return [null,null];if(!q.view_)Object.defineProperty(q,'view_',{value:analyse(q),enumerable:false,configurable:true});return [q,q.view_]}
 me.scene=()=>{const l=me.live?.center?.library??[],q=me.data.scene??l[l.length-1-floor((me.live?.center?.t??0)/14)%max(1,min(10,l.length))];if(!q)return null;if(!q.both_)Object.defineProperty(q,'both_',{value:{own:play(q.scenario,q.p,q.rules,{series:true}),human:play(q.scenario,q.p,q.rules,{who:'driver',series:true})},enumerable:false,configurable:true});return q}
 const idle=(b,t)=>{drawIdle(b.g,b.W,b.H);void t}
 const need=f=>(b,L)=>L?.center?f(b,L):idle(b)
 function displays(o){
  const s={};o.traverse(m=>{if(m.isMesh&&/^s_/.test(m.material.name))s[m.material.name.slice(2)]=m})
  const all=['control'],inc=['incident','control'],sce=['scenario','control']
  board('fleet',s.wall_l,1360,800,1,all,need((b,L)=>drawFleet(b.g,b.W,b.H,L.center,L.history)))
  board('map',s.wall_m,1824,800,.15,all,need((b,L)=>drawMap(b.g,b.W,b.H,L,L.map,me.data.focus)))
  board('crew',s.wall_r,1360,800,.5,all,need((b,L)=>drawCrew(b.g,b.W,b.H,L.center,L.history)))
  board('law',s.law,2048,748,20,['lobby'],need((b,L)=>drawLaw(b.g,b.W,b.H,L.center)))
  board('training',s.train,1160,440,20,['training'],need((b,L)=>drawTraining(b.g,b.W,b.H,L.center)))
  board('timeline',s.incident_a,1760,460,3,inc,need(b=>drawTimeline(b.g,b.W,b.H,...me.incident())))
  board('causes',s.incident_b,1920,460,3,inc,need(b=>drawCauses(b.g,b.W,b.H,...me.incident())))
  board('library',s.scenario_wall,2048,388,6,sce,need((b,L)=>drawLibrary(b.g,b.W,b.H,L.center)))
  board('releases',s.scenario_b,1920,460,8,sce,need((b,L)=>drawReleases(b.g,b.W,b.H,L.center)))
  // the table of the incident room: the contact from above, along the long side of the table
  board('table',s.incident_table,1024,410,.08,inc,need(b=>{const [q,A]=me.incident();b.g.fillStyle='#0b1615';b.g.fillRect(0,0,b.W,b.H);if(q){const e=A.replay.series.at(-1).t+1.6;drawReplay(b.g,b.W,b.H,q,(performance.now()/1000)%e,{play_:A.replay,human:A.human})}}),.9)
  {const m=s.incident_table,p=m.geometry.attributes.position,uv=m.geometry.attributes.uv.clone(),q=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){q[i*2]=(p.getZ(i)+14.1)/6.2;q[i*2+1]=(31.15-p.getX(i))/2.5}void uv;m.geometry.setAttribute('uv',new T.BufferAttribute(q,2))}
  board('round',s.scenario_top,1024,1024,.08,sce,need(b=>{const q=me.scene();b.g.fillStyle='#0b1615';b.g.fillRect(0,0,b.W,b.H);if(!q)return;const R=me.stage(q);drawReplay(b.g,b.W,b.H,q,me.replayTime(q),{play_:q.both_.own,human:q.both_.human,text:false,k:R.k,x0:R.x0})}),.9)
  for(const b of me.boards){b.g.fillStyle='#08110f';b.g.fillRect(0,0,b.W,b.H);idle(b);b.tex.needsUpdate=true}
 }
 me.replayTime=q=>{const e=q.both_.own.series.at(-1).t+1.8;return (performance.now()/1000)%e}
 /** Scale of the round table: the way of the system fits into the disc. */
 me.stage=q=>{const S=q.both_.own.series,far=max(10,...S.map(r=>r.s),...S.flatMap(r=>r.at.map(p=>p?p[0]:0))),k=900/(far+10);return {k,x0:62+7*k}}
 // ---------------------------------------------------------------- desks and people
 function desks(d){
  const kind={};d.traverse(m=>{if(m.isMesh){const n=(m.parent.name||m.name).split('_').slice(0,2).join('_');(kind[/screen/.test(m.material.name)?'screen':/^chair/.test(n)||/^chair/.test(m.name)?'chair':'desk']??=[]).push(m)}})
  const M=new T.Matrix4(),up=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1),q=new T.Quaternion(),list=seats.map(s=>M.clone().compose(new T.Vector3(s.x,s.y,s.z),q.clone().setFromAxisAngle(up,s.a),one)),g=new T.Group();g.name='ops desks'
  const many=(mesh,places)=>{const a=mesh.material;let m=a;if(!a.userData.ops){a.userData.ops=1;if(a.name==='d_top')a.color.set('#6a5a4b');const l=LAMP[a.name];if(l){m=room(new T.MeshBasicMaterial({color:a.emissive.clone().multiplyScalar(l[0])}));a.userData.as=m}else room(a)}else if(a.userData.as)m=a.userData.as;const i=new T.InstancedMesh(mesh.geometry,m,places.length);mesh.geometry.userData.shared=true;places.forEach((p,n)=>i.setMatrixAt(n,p));i.frustumCulled=false;i.castShadow=false;g.add(i)}
  const back=M.clone().makeTranslation(0,0,-DESK_CHAIR);for(const m of kind.desk)many(m,list)
  for(const m of kind.chair)many(m,[...list,...incidentChairs.map(s=>M.clone().compose(new T.Vector3(s.x,0,s.z),q.clone().setFromAxisAngle(up,s.a),one).multiply(back))])
  const off=canvasOf(512,340);drawIdle(off.getContext('2d'),512,340);const idleTex=texture(off),idleMat=glow(idleTex,.8)
  me.desks=seats.map((s,i)=>{const m=new T.Mesh(kind.screen[0].geometry,idleMat);m.position.set(s.x,s.y,s.z);m.rotation.y=s.a;m.userData.seat=s;g.add(m);return {i,s,mesh:m,idle:idleMat,b:null,person:null,last:-1e9}})
  kind.screen[0].geometry.userData.shared=true;return g
 }
 const adults=()=>['female-adult-02','business-male-01','female-adult-15','male-adult-12','business-female-01','male-adult-17','female-adult-06','business-male-04','male-adult-10','female-adult-01','male-adult-09','business-female-02','male-adult-08','male-adult-04','female-adult-08'].map(k=>byKey.get(k))
 /** Clothes and skin of this person see the light of the room. */
 const dress=p=>p.traverse(m=>{if(!m.isMesh||m.userData.room)return;m.userData.room=1;m.castShadow=false;m.receiveShadow=false;if(m.material.isMeshStandardMaterial){const a=m.material.clone();a.onBeforeCompile=m.material.onBeforeCompile;a.customProgramCacheKey=m.material.customProgramCacheKey;a.envMap=env.value;m.material=room(a)}else if(m.material.transparent)m.visible=false})
 function operator(d,n){
  const A=adults(),c=A[(n*7+3)%A.length],p=sitting(61000+n,c,{seat:.50,hands:side=>[(side==='R'?1:-1)*.11,.79,-.50],feet:.26,out:.36,lean:.02,headUp:.02});p.position.set(d.s.x+sin(d.s.a)*DESK_CHAIR,d.s.y,d.s.z+cos(d.s.a)*DESK_CHAIR);p.rotation.y=d.s.a
  p.userData.ready.then(()=>{dress(p);layer(p)}).catch(()=>{});parts.inn.add(p);d.person=p;p.userData.n=n
 }
 function staff(){
  const A=adults(),list=[];const seat=(n,s)=>{const p=sitting(61500+n,A[(n*5+11)%A.length],{seat:.50,hands:side=>[(side==='R'?1:-1)*.16,.79,-.42],out:.34,lean:.04});p.position.set(s.x,0,s.z);p.rotation.y=s.a;p.userData.kind='sit';list.push(p)}
  seat(0,incidentChairs[1]);seat(1,incidentChairs[4]);seat(2,incidentChairs[6])
  const stand=(n,x,z,h)=>{const p=people.person(61600+n,A[(n*3+17)%A.length]);p.position.set(x,0,z);p.rotation.y=-h;p.userData.kind='stand';p.userData.h=h;list.push(p)}
  const t=roundTable;for(const [i,a] of [[0,.4],[1,2.6],[2,4.3]])stand(i,t.x+sin(a)*(t.r+.55),t.z-cos(a)*(t.r+.55),a+PI)
  stand(3,33.6,-17.6,.0);stand(4,-34.6,-6.4,-PI/2)
  for(const p of list){p.userData.ready.then(()=>{dress(p);layer(p)}).catch(()=>{});parts.inn.add(p)}
  me.staff=list
 }
 // small models that play the stored moment above the round table
 async function mini(id){
  const [taxi,bot]=await Promise.all(['ops-taxi-low','ops-bot-low'].map(n=>new GLTFLoader().loadAsync('public/'+n+'.glb').then(g=>g.scene)));if(id!==gen)return
  const g=new T.Group();g.name='ops miniatures';g.position.set(roundTable.x,roundTable.y+.012,roundTable.z)
  const wear=o=>o.traverse(m=>{if(m.isMesh){const a=m.material.clone();a.envMap=env.value;if(/glass/.test(a.name)){a.transparent=true;a.opacity=.5}m.material=room(a);m.castShadow=false}})
  const own={taxi,bot};for(const q of [taxi,bot]){wear(q);const h=new T.Group();h.add(q);g.add(h)}
  const A=adults(),man=people.person(61700,A[4]),robot=people.person(61701,A[9]);for(const p of [man,robot]){p.userData.ready.then(()=>{dress(p);layer(p)}).catch(()=>{});g.add(p)}
  const box=new T.Mesh(new T.BoxGeometry(4.4,1.4,1.8).translate(2.2,.7,0),room(new T.MeshStandardMaterial({color:'#9fb4c8',roughness:.35,metalness:.3,envMap:env.value})));g.add(box)
  me.mini={g,own,man,robot,box};layer(g);parts.inn.add(g)
 }
 function replay(){
  const m=me.mini;if(!m)return;const q=me.scene();m.g.visible=!!q;if(!q)return
  const R=me.stage(q),S=q.both_.own.series,t=min(S.at(-1).t,me.replayTime(q)),dt=S[1].t-S[0].t,i=min(S.length-1,t/dt),f=floor(i),u=i-f,A=S[f],B=S[min(S.length-1,f+1)],s=A.s+(B.s-A.s)*u,sc=cases[q.scenario],scale=R.k/1024*2*roundTable.r,X=v=>((R.x0+v*R.k)/1024-.5)*2*roundTable.r,Z=y=>((1024*.55-y*R.k)/1024-.5)*2*roundTable.r
  const big=max(1,.10/scale),human=sc.who==='humanoid'
  m.own.taxi.parent.visible=sc.who==='taxi';m.own.bot.parent.visible=sc.who==='bot';m.robot.visible=human
  const o=human?m.robot:m.own[sc.who].parent,len=sc.who==='taxi'?2.35:.38,z=sc.who==='taxi'?1:big;o.position.set(X(s-len),0,Z(0));o.scale.setScalar(scale*z);if(human){o.rotation.y=-PI/2;o.userData.step({id:1,v:1.1,walk:1,stride:s*1.4,t,mode:'walk'},0);o.userData.lod(3)}
  const p=A.at[0]&&B.at[0]?A.at[0].map((v,j)=>v+(B.at[0][j]-v)*u):A.at[0],car=sc.victim==='car'||q.scenario==='brake'||q.scenario==='cutin'
  m.man.visible=!!p&&!car;m.box.visible=!!p&&car
  if(p){const e=car?m.box:m.man;e.position.set(X(p[0]),0,Z(p[1]));e.scale.setScalar(scale*(car?1:big));if(!car){const v=B.at[0]?hypot(B.at[0][0]-A.at[0][0],B.at[0][1]-A.at[0][1])/dt:0,h=B.at[0]?Math.atan2(B.at[0][0]-A.at[0][0],B.at[0][1]-A.at[0][1]):0;if(v>.05)e.rotation.y=-h;e.userData.step({id:2,v,walk:min(1,v),stride:t*max(.4,v)*1.4,t,mode:'walk'},0);e.userData.lod(3)}}
  // who is still outside the round table is not shown: nothing small may stand in the air beside it
  const on=(x,z)=>hypot(x,z)<roundTable.r*.96;if(!on(X(s),0))o.visible=false;if(p&&!on(X(p[0]+(car?2.2:0)),Z(p[1])))m[car?'box':'man'].visible=false
 }
 // ---------------------------------------------------------------- start
 async function boot(id){
  const L=new GLTFLoader(),[hall,desk,light]=await Promise.all([L.loadAsync('public/ops-hall.glb'),L.loadAsync('public/ops-desk.glb'),new T.TextureLoader().loadAsync('public/ops-hall-light.webp')]);if(id!==gen)return
  light.flipY=false;light.colorSpace=T.NoColorSpace;light.channel=0;light.anisotropy=4;light.generateMipmaps=false;light.minFilter=T.LinearFilter
  const get=n=>{let q=null;hall.scene.traverse(o=>{if(!q&&(o.name===n||o.name===n.replace(/ /g,'_')))q=o});return q}
  const out=new T.Group(),inn=new T.Group();out.name='ops outside';inn.name='ops inside';for(const n of ['outside','yard','glass front'])out.add(get(n));for(const n of ['inside','glass inside','lights inside'])inn.add(get(n))
  const s=new T.Group();for(const o of [...hall.scene.children])s.add(o);inn.add(s)
  outside(out);inside(inn.children[0],light);inside(inn.children[1]);inside(inn.children[2]);displays(s);inn.add(desks(desk.scene));for(const o of [out,inn])layer(o);me.floor?.layers.disable(LAYER)
  for(const m of mats)if(m.isMeshStandardMaterial&&!m.envMap)m.envMap=env.value
  root.add(out,inn);inn.position.y=LIFT;parts={out,inn};staff();await mini(id);me.state='on';me.fresh=true
 }
 // ---------------------------------------------------------------- once per picture
 me.update=(sim,photo,day=1)=>{
  if(!at)return;const e=sim.ego,d=hypot(e.x-at.x,e.z-at.z),live=sim.ops??me.shown??null;me.sim=sim
  if(live&&!live.map){live.map=new TownMap(sim.world,live.town);live.history=new History();live.sim=sim}
  me.live=live;live?.history?.take(live.center)
  if(me.state==='off'&&d<NEAR){me.state='loading';const id=++gen;me.booted=boot(id).catch(q=>{me.error=String(q.message??q);me.state='error';console.warn('Operation center:',me.error,q)})}
  else if(me.state==='on'&&d>NEAR+120)me.free()
  const night=1-day;for(const [m,[a,b]] of emissive)m.emissiveIntensity=(photo?.10:.4)*a+night*(photo?.10*b:.5*b)
 }
 const zoneOf=p=>{const x=p.x,z=p.z;if(abs(x)>38.5||z>24||z<-21.5)return z>20&&z<70&&abs(x)<45?'front':null;if(z>8.5)return 'lobby';if(abs(x)<22.8)return 'control';if(x>0)return z<-.5?'incident':'training';return z<-.5?'scenario':'service'}
 const local=new T.Vector3(),virtual=new T.PerspectiveCamera();let plate=null
 /** Everything that moves inside: displays, people, reflections. */
 me.frame=(cam,renderer,scene,width,height)=>{if(width)(me.picture??=new T.Vector2()).set(width,height)
  if(me.state!=='on'||!renderer)return
  local.setFromMatrixPosition(cam.matrixWorld);cam.updateMatrixWorld();local.setFromMatrixPosition(cam.matrixWorld).sub(root.position);const zone=me.zone=local.y<12?zoneOf(local):null,now=performance.now()/1000,dt=min(.2,now-clock);clock=now
  parts.inn.visible=!!zone||hypot(local.x,local.z)<120;const people_=!!zone;for(const p of me.staff)p.visible=people_;for(const d of me.desks)if(d.person)d.person.visible=people_;if(me.mini)me.mini.g.visible=zone==='scenario'||zone==='control'
  if(!parts.inn.visible)return
  const L=me.live,crew=L?.center?.crew??[]
  for(const d of me.desks){const on=d.i<crew.length;if(on&&!d.person)operator(d,d.i);if(!on&&d.person){parts.inn.remove(d.person);d.person=null}if(!on&&d.mesh.material!==d.idle){d.mesh.material=d.idle;d.b?.tex.dispose();d.b=null}}
  if(zone){
   // displays: at most three drawings per picture, the most late one first
   const all=me.manual?1e9:me.quality==='Eco'?1:3,slow=me.quality==='Eco'?2.5:me.quality==='Balanced'?1.4:1,see=zone==='front'?['lobby']:[zone]
   const late=[];for(const b of me.boards){if(!b.zones.some(z=>see.includes(z))&&b.last>-1e8)continue;const q=(now-b.last)/(b.every*(b.zones[0]===zone?1:4)*slow);if(q>=1||me.manual)late.push([q*(b.last<-1e8?100:1),b])}
   for(const d of me.desks)if(d.i<crew.length&&zone==='control'){const near=hypot(local.x-d.s.x,local.z-d.s.z,local.y-d.s.y-1.2),fine=near<(me.quality==='Eco'?2.5:4.2);if(!d.b||d.b.fine!==fine){d.b?.tex.dispose();const w=fine?DESK[0]:DESK[0]/2,h=fine?DESK[1]:DESK[1]/2,c=canvasOf(w,h);d.b={fine,c,g:c.getContext('2d'),tex:texture(c),last:-1e9};d.mesh.material=glow(d.b.tex,1.5)}
    const q=(now-d.b.last)/((fine?.16:near<14?.8:2.5)*slow);if(q>=1||me.manual)late.push([q,{draw:()=>{const b=d.b;b.g.setTransform(b.c.width/DESK[0],0,0,b.c.height/DESK[1],0,0);drawDesk(b.g,L.center,d.i,L,L.history)},get tex(){return d.b.tex},set last(v){d.b.last=v}}])}
   late.sort((a,b)=>b[0]-a[0]);for(const [,b] of late.slice(0,all)){try{b.draw(b,L)}catch(e){me.error=String(e.stack??e);if(!b.bad){b.bad=1;console.warn('display',b.name??'desk',e)}}b.tex.needsUpdate=true;b.last=now}
   folk(now,crew,zone);if(zone==='scenario'||zone==='control')replay()
  }
  if(me.fresh||(!me.caught&&me.boards.every(b=>b.last>-1e8||!b.zones.includes('control'))))capture(renderer,scene)
  // the polished floor shows the room
  const want=zone&&zone!=='front'&&me.quality!=='Eco'&&local.y>.05;mirror.on.value=want?1:0
  if(want)reflect(cam,renderer,scene)
  void dt
 }
 /** People: breathing, looking at their displays, hands that work when a request is open. */
 function folk(now,crew,zone){
  turn++;const step=me.quality==='Ultra'||me.manual?1:2
  for(const d of me.desks){const p=d.person;if(!p||zone!=='control'&&zone!=='incident'&&zone!=='scenario')continue;if((d.i+turn)%step)continue;const o=crew[d.i],dist=hypot(local.x-d.s.x,local.z-d.s.z),t=now+d.i*3.7,busy=!!o?.task
   const look=busy?[.0,-.25,.45,.1][floor(t*.55)%4]:[0,.5,-.45,.12,-.1][floor(t*.17)%5],u=p.userData;u.yaw=(u.yaw??0)+(look-(u.yaw??0))*min(1,.12*step);u.hand=(u.hand??0)+((busy?1:0)-(u.hand??0))*.08*step
   if(u.spec){const tap=busy?sin(t*7)*.012:sin(t*2.1)*.003;u.spec.hands=side=>side==='R'?[.11+.40*u.hand,.79+.025*u.hand+max(0,tap),-.50+.0*u.hand]:[-.11,.79+max(0,-tap),-.50];u.spec.lean=.02+.06*u.hand+.008*sin(t*1.3)}
   u.step({id:p.userData.id,v:0,t,mode:'wait',lookYaw:-u.yaw},0);u.lod(dist)}
  const side=zone==='incident'||zone==='scenario'||zone==='control'
  if(side)for(const [i,p] of me.staff.entries()){if((i+turn)%step)continue;p.userData.step({id:p.userData.id,v:0,h:p.userData.h??0,t:now+i*5.3,mode:'wait',lookYaw:.35*sin(now*.31+i)},0);p.userData.lod(hypot(local.x-p.position.x,local.z-p.position.z))}
 }
 let cube=null,lab=null
 /** The room as its own light: one picture in all directions from the middle of the control room. */
 function capture(renderer,scene){
  me.fresh=false;me.caught=me.boards.filter(b=>b.zones.includes('control')).every(b=>b.last>-1e8);lights(scene);const g=gain.value,m=mirror.on.value,auto=renderer.shadowMap.autoUpdate,need=renderer.shadowMap.needsUpdate,rt=renderer.getRenderTarget();gain.value=1;mirror.on.value=0;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false
  cube??=new T.CubeCamera(.1,90,new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}));cube.layers.set(LAYER);cube.position.set(root.position.x,root.position.y+2.6,root.position.z-6);scene.add(cube)
  const hide=[...me.staff,...me.desks.map(d=>d.person)].filter(Boolean),was=hide.map(p=>p.visible);hide.forEach(p=>{p.visible=false});cube.update(renderer,scene);scene.remove(cube);hide.forEach((p,i)=>{p.visible=was[i]})
  lab??=new T.PMREMGenerator(renderer);const old=env.rt;env.rt=lab.fromCubemap(cube.renderTarget.texture);env.value=env.rt.texture;for(const q of mats)if(q.isMeshStandardMaterial){q.envMap=env.value;q.envMapIntensity=q.userData.k??1;if(!old)q.needsUpdate=true}old?.dispose()
  gain.value=g;mirror.on.value=m;renderer.shadowMap.autoUpdate=auto;renderer.shadowMap.needsUpdate=need;renderer.setRenderTarget(rt)
 }
 const lights=scene=>{if(performance.now()-last<3000)return;last=performance.now();scene.traverse(o=>{if(o.isLight)o.layers.enable(LAYER)})}
 const buffer=new T.Vector2()
 function reflect(cam,renderer,scene){
  lights(scene);const rt=renderer.getRenderTarget();if(rt)buffer.set(rt.width,rt.height);else renderer.getDrawingBufferSize(buffer);const s=me.quality==='Ultra'?.6:.42,W=max(64,floor(buffer.x*s)),H=max(36,floor(buffer.y*s))
  if(!plate||plate.width!==W||plate.height!==H){plate?.dispose();plate=new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType,samples:me.quality==='Ultra'?4:2,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});mirror.tex.value=plate.texture}
  mirror.size.value.copy(me.picture??buffer);virtual.fov=cam.fov;virtual.aspect=cam.aspect;virtual.near=cam.near;virtual.far=160;virtual.updateProjectionMatrix();virtual.layers.set(LAYER)
  const plane=root.position.y+LIFT,p=new T.Vector3().setFromMatrixPosition(cam.matrixWorld),e=new T.Euler().setFromRotationMatrix(cam.matrixWorld,'YXZ');virtual.position.set(p.x,2*plane-p.y,p.z);virtual.rotation.set(-e.x,e.y,-e.z,'YXZ');virtual.updateMatrixWorld()
  const auto=renderer.shadowMap.autoUpdate,need=renderer.shadowMap.needsUpdate,g=gain.value,tone=renderer.toneMapping;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;gain.value=1;top.value=2.2;mirror.on.value=0;renderer.toneMapping=T.NoToneMapping
  renderer.setRenderTarget(plate);renderer.clear();renderer.render(scene,virtual);renderer.setRenderTarget(rt);renderer.toneMapping=tone;gain.value=g;top.value=1e6;mirror.on.value=1;renderer.shadowMap.autoUpdate=auto;renderer.shadowMap.needsUpdate=need
 }
 me.expose=E=>{gain.value=ROOM/max(.05,E)}
 /** 0 outside, 1 inside: sun and sky give way for the light of the room. Only for things that stand inside. */
 me.inside=()=>0
 void start;return me
}
