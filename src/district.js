import * as T from 'three'
import {curbCourse} from './curb-course.js'
import {concrete} from './expressway.js'
import {markWear} from './pavement.js'
import {palms} from './palms.js'
import {mat,mesh,texture} from './models.js'
import {random} from './sim.js'
import {boulevard,span,divider,halfWidth,inArc,spread} from './promenade.js'

const {PI,max,min,sin,cos,abs}=Math
function placard(title,line,background,foreground='#f8efd9',vertical=false){
 const map=texture((c,w,h)=>{
  const g=c.createLinearGradient(0,0,w,h)
  g.addColorStop(0,background);g.addColorStop(.67,background);g.addColorStop(1,'#141715')
  c.fillStyle=g;c.fillRect(0,0,w,h)
  c.textAlign='center'
  c.fillStyle=foreground;c.strokeStyle=foreground;c.lineWidth=3
  if(vertical){
   c.lineWidth=1.6
   for(let i=0;i<45;i++){
    c.beginPath();c.ellipse(255,539,92+i*3,180+i*2.08,.122*i,0,PI*2);c.stroke()
   }
   c.font='bold 72px Georgia';c.fillText(title,256,156,433)
   c.font='38px Arial';c.fillText(line,256,928,462)
  }else{
   c.font='bold 133px Georgia';c.fillText(title,w/2,h*.544,w*.91)
   c.font='45px Arial';c.fillText(line,w/2,h*.835,w*.91)
  }
 },vertical?512:1024,vertical?1024:298)
 return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xfff3e7,emissiveIntensity:.3,roughness:.36})
}
export function towerGlass(type,dark){
 // Repeated window bays in local metres. Vary interior curtains, mullions,
 // reflected sky and room lights independently for each cell.
 const m=new T.MeshStandardMaterial({color:[0x8294a0,0x65594f,0x879a9d,0x384051][type],metalness:.61,roughness:.234})
 m.customProgramCacheKey=()=> 'roomWall'
 m.onBeforeCompile=shader=>{
  shader.uniforms.roomNight=dark
  shader.vertexShader='varying vec2 wallUV; varying vec2 cellId;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   wallUV=(uv-.5)*vec2(abs(normal.x)>.5?size.z:size.x,size.y)+.5*size.yy;
   cellId=instanceMatrix[3].xz;
   #include <project_vertex>`)
  shader.fragmentShader='varying vec2 wallUV; varying vec2 cellId; uniform float roomNight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 win=wallUV/vec2(2.06,3.33);
   vec2 id=floor(win);
   vec2 f=fract(win);
   vec3 seed=fract(vec3(id.xyx+cellId.xyx)*vec3(.1031,.1030,.0973));
   seed+=dot(seed,seed.yzx+33.33);
   float occ=fract((seed.x+seed.y)*seed.z);
   float mask=step(.024,f.x)*step(f.x,.978)*step(.218,f.y)*step(f.y,.984);
   float fabric=.141*step(.8,occ)*step(f.x,.43+.31*occ);
   diffuseColor.rgb*=mix(vec3(.246+.324*step(.102,f.y)),vec3(.53+.5*occ+fabric),mask);
   diffuseColor.rgb+=vec3(.096,.093,.083)*step(f.y,.056);
  `).replace('#include <opaque_fragment>',`
   float on=step(.706,occ)*mask;
   outgoingLight+=roomNight*on*mix(vec3(1.,.52,.244),vec3(.6,.81,1.),step(.95,occ))*(.82+.24*sin(f.x*9.))*(.12+occ*.63)*smoothstep(.2,.8,f.y);
   #include <opaque_fragment>`)
 }
 return m
}
export function makeDistrict({kit,A,scene,roads,road,paving,geom,put,illuminance,tile,beam,cellAt}){
 const r=random(3662),tree=palms(A,geom),night={value:0}
 const curb=mat(0xb9b5a7),sand=mat(0xdacdb6),rail=mat(0x484645,.43,.65),steel=mat(0x797875,.43,.43)
 const zinc=mat(0x9b9792,.5,.49),shadow=mat(0x202126),soil=mat(0x4c4531),brass=mat(0xb18a54,.369,.66)
 const faded=mat(0xa6a49b,.93),paint=mat(0xddd8c9,.84)
 const rubber=mat(0x25282b,.59),tileRoof=mat(0x58463a),window=mat(0x47606d,.14,.62)
 const lit=new T.MeshStandardMaterial({color:0xf8f2d2,emissive:0xffdaa1})
 const tube=new T.MeshStandardMaterial({color:0xfee8c2,emissive:0xffbb72})
 const glass=new T.MeshPhysicalMaterial({color:0x769ea8,transparent:true,opacity:.414,roughness:.241,side:T.DoubleSide,depthWrite:false})
 const facades=Array.from({length:4},(_,i)=>{
  const map=tile(A.resort,i%2,i>>1,2,2)
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffe6c6,emissiveIntensity:.008,roughness:.57})
 })
 markWear(paint,A,illuminance)
 for(const m of [curb,sand,rail,faded,steel,brass,...facades])illuminance.affect(m)
 const resorts=[['SOLERA','GRAND HÔTEL','#211f20'],['LUMIÈRE','THÉÂTRE   •   CABARET','#5e1915'],['ATRIUM','ART CONTEMPORAIN','#1a3935'],['MIRAGE','HÔTEL  &  SPA','#19253b']]
 const marquee=resorts.map(v=>placard(...v))
 const banners=[placard('OPÉRA','SAISON  26 / 27','#9b3527','#ffe3ad',true),placard('NUIT','FESTIVAL DE JAZZ','#18213a','#e8a96e',true),placard('OCÉAN','EXPOSITION','#1d544f','#e3eabe',true)]
 const highrise=[0,1,2,3].map(i=>towerGlass(i,night))
 function obj(u,d,y,w,h,l,m,shape='box',rot=0,tilt=0,lean=0){
  cellAt(u)
  const p=boulevard(u,d)
  put(shape,m,p.x,y,p.z,w,h,l,-p.h+rot,tilt,lean)
 }
 const post=(u,d,y,r,h,m)=>obj(u,d,y,r,h,r,m,'cyl')
 const placardAt=(u,d,y,w,h,m,rot)=>obj(u,d,y,w,h,1,m,'plane',rot)
 function prop(name,u,d,y,w,h=w,l=w,rot=0){
  for(const [index,part] of A.fleet[name].entries()){
   const key=name+index
   geom[key]=part.geometry
   obj(u,d,y,w,h,l,part.material,key,rot)
  }
 }
 function seat(u,d){
  const p=boulevard(u,d);cellAt(u)
  kit.bench(p.x,.15,p.z,-p.h-Math.sign(d)*PI/2)
 }
 function palm(u,d,y,h){
  const a=r()*PI*2,k=.75+r()*.45
  ao(u,d,y+.024,k*3.52,k*3.54)
  obj(u,d,y,k,h,k,tree.bark,'trunk',a)
  const p=boulevard(u,d)
  cellAt(u)
  put('crown',tree.canopy,p.x+.391*k*cos(a-p.h),y+h-.15,p.z-.391*k*sin(a-p.h),k,.81+r()*.39,k,a)
 }
 function strip(start,end,left,right,y,m,scale,parent,side=0){
  const n=Math.ceil((end-start)/1.45),pos=[],uv=[],coords=[],ix=[]
  for(let i=0;i<=n;i++){
   const u=start+(end-start)*i/n
   for(const fn of [left,right]){
    const d=fn(u),p=boulevard(u,d)
    pos.push(p.x,y,p.z);uv.push((d+.52*sin(.032*u))/scale,u/scale)
    coords.push(d-side*divider(u),u+10000,divider(u)-halfWidth(u))
   }
   if(i){const k=i*2;ix.push(k-2,k-1,k,k,k-1,k+1)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('surfaceCoord',new T.Float32BufferAttribute(coords,3))
  g.setIndex(ix);g.computeVertexNormals()
  const b=mesh(parent,g,m)
  b.castShadow=false
 }
 // Impervious material from curb to curb. A continuous road surface shares
 // the wet and snowy pavement shader with the main loop.
 const stone=new T.MeshStandardMaterial({map:A.forms,vertexColors:true,roughness:.88,color:0xdfdcd5,side:T.DoubleSide})
 illuminance.affect(stone)
 for(let u=60.5;u<span-60.51;u+=98){
  const end=min(u+98,span-60.5)
  // Use a seam beneath the refuge so lateral wheel paths keep their
  // true spacing, including while the central divider widens.
  strip(u,end,t=>-halfWidth(t),()=>0,.009,road,6.6,roads,-1)
  strip(u,end,()=>0,halfWidth,.009,road,6.6,roads,1)
  for(const side of [-1,1]){
   const o=mesh(scene,curbCourse(u,end,side),stone)
   o.castShadow=false
   const lo=max(89,u),hi=min(span-89,end)
   if(hi>lo)mesh(scene,curbCourse(lo,hi,side,true),stone).castShadow=false
  }
  strip(u,end,t=>-halfWidth(t)-17,t=>-halfWidth(t),.145,paving,3.28,scene)
  strip(u,end,halfWidth,t=>halfWidth(t)+17,.145,paving,3.28,scene)
 }
 const shadowPatch=new T.MeshBasicMaterial({map:texture((c,w,h)=>{
   const g=c.createRadialGradient(w/2,h/2,.01,w/2,h/2,w/2)
   for(const [d,a] of [[0,.78],[.125,.61],[.42,.253],[.75,.081],[1,0]])g.addColorStop(d,'rgba(14,11,8,'+a+')')
   c.fillStyle=g;c.fillRect(0,0,w,h)
 },96,96),transparent:true,opacity:.8,depthWrite:false})
 shadowPatch.userData.noShadow=true
 function ao(u,d,y,w,h){obj(u,d,y,w,h,1,shadowPatch,'plane',0,-PI/2)}
 const brush=Array.from({length:4},(_,i)=>{
  const t=A.planting.clone()
  t.offset.set((i%2)*.49+.008,i<2?.588:.071)
  t.repeat.set(i===3?.48:.481,i<2?.345:.457)
  if(i===2)t.repeat.x=.451
  const m=new T.MeshLambertMaterial({map:t,color:0xd9d3b8,alphaTest:.441,alphaToCoverage:true,side:T.DoubleSide})
  return m
 })
 function bush(u,d,y,w,h,i){
  const twist=sin(u*38.3+d*6.4)
  ao(u,d,y+.009,w*1.5,w*1.55)
  for(let j=0;j<3;j++)obj(u,d,y+.48*h,w,h,1,brush[i],'plane',twist+j*PI/3)
 }
 const pitch=(span-121)/Math.round((span-121)/1.82)
 for(let i=0,u=60.5+pitch*.5;u<span-60.5;i++,u+=pitch){
  const m=divider(u),w=halfWidth(u),ramp=spread(u)
  if(m>.09)obj(u,0,.071,max(.01,m*2-.31),.117,pitch+.03,curb)
  if(m>.29)obj(u,0,.167,2*m-.38,.031,pitch+.038,soil)
  for(const side of [-1,1]){

   if(i%6===0){
    obj(u,(w-.41)*side,.027,.41,.013,.73,rail)
    for(let j=-4;j<=4;j++)obj(u+j*.075,(w-.41)*side,.036,.34,.007,.024,zinc)
   }
   if(ramp>.86){
    // Raised marker groups in pairs, plus short sections of the old stripe.
    for(const lane of [3.7,7.4]){
     const d=(lane+m)*side
     if(i%4===0){
      for(const row of [-1,1])for(const x of [-1,1]){
       obj(u+row*.18,d+.092*x,.029,.094,.035,.114,r()<.25?faded:paint)
      }
     }
     if(i%6===1&&r()<.72)obj(u,d,.019,.081,.008,.614+r()*.73,faded)
    }
   }
  }
 }


 // Landscaped centre refuge and paths with alternating street trees, luminaires
 // and bollards. Space the fixtures in metres, independent of resolution.
 for(let u=140;u<span-140;u+=13.92){
  if(abs(u-253)<4||abs(u-962)<4)continue
  palm(u,(r()-.5)*.81,.16,6.32+r()*4.18)
 }
 for(let u=133;u<span-132;u+=1.74){
  const k=1.38+r()*.94,off=.73*(r()-.5)
  bush(u,off,.185,k,k*.488,Math.floor(u/8)%4)
  for(const s of [-1,1])bush(u+.49,s*(.976+.21*sin(u)),.185,1.02+.31*cos(u*.16),.584+.18*sin(u*3.2),Math.floor(u/16+s+1)%4)
 }
 for(let u=141;u<span-140;u+=33){
  const shaft=11.54
  post(u,-.28,shaft*.5,.108,shaft,steel)
  post(u,-.28,1.3,.201,2.6,rail)
  for(const side of [-1,1]){
   obj(u,side*1.79-.28,shaft+.45,3.98,.128,.093,steel,'box',0,0,.256*side)
   const d=side*4.29-.28
   obj(u,d,shaft+.942,1.46,.162,.477,rail)
   obj(u,d,shaft+.847,1.34,.039,.41,lit)
   const p=boulevard(u,d);illuminance.add(p.x,shaft+.754,p.z,-318)
  }
 }
 const stops=[274,567,941,span-274,span-567,span-941]
 for(const side of [-1,1]){
  for(let u=121;u<span-116;u+=1.68){
   const w=halfWidth(u),d=side*(w+.498)
   if(stops.some(s=>abs(s-u)<9))continue
   ao(u,d,.152,1.02,1.14)
   post(u,d,.662,.117,1.08,rubber)
   post(u,d,.241,.15,.197,rail)
   post(u,d,1.212,.127,.042,steel)
   post(u,d,1.121,.122,.043,paint);post(u,d,1.046,.122,.028,paint)
  }
  for(let u=125;u<span-129;u+=10.14+r()*7.68){
   const d=halfWidth(u)+5.91
   if(abs(u-253)<8||abs(u-962)<8||stops.some(s=>abs(s-u)<7))continue
   palm(u,side*d,.23,7.44+r()*5.13)
   post(u,side*d,.356,1.08,.451,curb)
   post(u,side*d,.598,.981,.039,soil)
   ao(u,side*d,.15,4.27,4.12)
   for(let j=0;j<5;j++)bush(u+.597*cos(j*PI*.4),side*d+.597*sin(j*PI*.4),.62,.92,.6,j%3)
   if(r()<.262)seat(u-4,side*(d+.311))
  }
  for(const u of [198,323,406,522,629,778,889,1018,1141]){
   const d=(halfWidth(u)+5.15)*side
   post(u,d,5.25,.134,10.5,shadow)
   for(const j of [-1,1]){
    const b=banners[Math.floor(r()*3)]
    const x=d+j*.99
    obj(u,x,7.93,1.81,3.756,.067,rubber)
    placardAt(u-.046,x,7.93,1.79,3.727,b,0)
    placardAt(u+.046,x,7.93,1.79,3.727,b,PI)
    for(const y of [6.018,9.832])obj(u,x,y,2.012,.075,.09,rail)
   }
  }
  for(const s of [274,567,941]){
   const u=side===1?s:span-s,d=(halfWidth(u)+5.66)*side
   obj(u,d,1.61,.043,2.89,6.86,glass)
   obj(u,d-side*.91,3.06,2.18,.15,7.04,rail)
   obj(u,d-side*.96,2.973,1.42,.022,6.47,lit)
   for(const a of [-3.34,0,3.34])post(u+a,d,1.54,.071,3.07,zinc)
   seat(u,d-side*.43)
   post(u+side*5,side*(halfWidth(u)+.83),1.69,.062,3.35,rail)
   const station=placard('07','PROMENADE','#213c47')
   placardAt(u+side*4.97,side*(halfWidth(u)+.83),2.95,1.23,.64,station,side>0?0:PI)
  }
 }
 // Tower massing behind low podiums. The arc on the inside is shorter, so
 // adapt both the shop footprint and its pitch to the local path curvature.
 function tower(u,d,w,h,l,type){
  obj(u,d,.5*h,w,h,l,highrise[type])
  obj(u,d,h+.46,w+.85,.91,l+.72,sand)
  obj(u,d,h+1.71,w*.73,2.12,l*.61,rail)
  obj(u,d,h+3.606,w*.46,1.73,l*.47,steel)
  for(let y=3.33;y<h;y+=type===2?3.33:9.99){
   obj(u,d,y,w+.44,type===2?.496:.267,l+.44,type===2?sand:zinc)
  }
  for(const a of [-1,1]){
   for(const j of [-1,0,1])obj(u+j*l*.356,d+a*w*.49,h*.5,1.16,h+.4,.68,type%2===0?sand:brass)
   for(const j of [-1,1])obj(u+a*l*.489,d+j*w*.49,h*.5,1.19,h,.84,type%2===0?sand:steel)
  }
 }
 function block(u,side,count,type,id){
  const d=24.26+(id%4)*1.76
  const factor=inArc(u)?1+side*d/69:1
  const w=count*13.72*factor,h=[13.21,14.11,12.7,13.07][type],wall=type===3?rail:sand
  obj(u,side*(d+8.5),h*.5,16.9,h,w,wall)
  obj(u,side*(d+8.5),h+.086,18,.62,w+.52,wall)
  obj(u,side*(d+8.5),h+.46,17.74,.19,w+.38,tileRoof)
  obj(u,side*(d+8.5),h+1.37,11,1.86,w*.65,steel)
  const p=boulevard(u,side*d)
  cellAt(u)
  function local(a,b,y,w,h,l,m,shape='box',rot=0){
   const x=p.x+cos(p.h)*b+sin(p.h)*a,z=p.z+sin(p.h)*b-cos(p.h)*a
   put(shape,m,x,y,z,w,h,l,-p.h+rot)
  }
  for(let i=0;i<count;i++){
   const k=w/count,s=(i+.5)*k-w*.5
   local(s,0,h*.5+.145,k-.043,h,1,facades[type],'plane',-side*PI/2)
   for(const edge of [-1,1]){
    local(s+edge*(k*.5-.163),-.1*side,h*.5,.36,h,.321,wall)
    local(s+edge*(k*.5-.163),-.27*side,h*.37,.12,h*.656,.068,type===3?brass:curb)
   }
   if(type===1||type===3){
    local(s,-side*1.206,4.114,2.5,.257,k-.52,rail)
    local(s,-side*2.444,4.131,.162,.091,k-.53,tube)
   }
   local(s,-side*.19,h*.527,.388,.168,k-.03,type===3?brass:wall)
  }
  for(const edge of [-1,1]){
   local(edge*(w*.5+.041),side*8.46,h*.5+.14,16.86,h,1,facades[type],'plane',edge>0?PI:0)
  }
  if(id%3===0){
   local(0,-side*.27,h+2.151,.42,4.55,17.46,shadow)
   local(0,-side*.521,h+2.151,17.21,4.32,1,marquee[type],'plane',-side*PI/2)
  }
 }
 for(const side of [-1,1]){
  let id=side+4
  for(let u=139;u<span-126;){
   const count=inArc(u)?2:2+Math.floor(2.62*r())
   const centre=u+count*6.86,type=(id+Math.floor(r()*2))%4
   block(centre,side,count,type,id)
   if(!inArc(centre)&&((centre<441||centre>879)||side>0)){
    const h=32+r()*71,w=18+r()*19
    tower(centre,side*(55+.5*w),w,h,20+15*r(),type)
    if(id%3===0){
     const x=side*39.261
     obj(centre,x,14.41,3.634,28.82,1.734,rail)
     placardAt(centre-side*.91,x,21,6.91,13.861,banners[id%2],side>0?0:PI)
    }
   }
   id++
   u+=count*13.72+3.4+r()*5.9
  }
  for(const u of [481,832]){
   if(side>0)tower(u,side*87,35,111+23*r(),43,2)
  }
 }


 // Elevated pedestrian galleries, with a clear span and a sheltered landing
 // at each end. All horizontal dimensions here are in metres.
 const cast=concrete(A.forms,0xe4ddca),washed=concrete(A.viaduct,0xeee1cb)
 for(const m of [cast,washed])illuminance.affect(m,'structural')
 const transitPanel=placard('PASSERELLE','GALERIES   ·   THÉÂTRE   ›','#174040','#f9efce')
 function skywalk(u,type){
  obj(u,0,6.41,47.87,.91,4.36,cast)
  obj(u,0,5.91,46.94,.131,3.98,washed)
  // Recesses, bearing plates, drains, conduit, expansion joints and soffit ribs.
  for(let i=-1;i<=1;i++)obj(u+1.55*i,0,5.781,31.38,.139,.11,rail)
  for(let i=-8;i<=8;i++){
   obj(u,1.734*i,5.803,.134,.114,3.908,cast)
   obj(u,1.734*i+.09,5.836,.046,.054,3.859,rail)
  }
  for(const a of [-1,1]){
   obj(u+1.758*a,0,5.818,30.77,.081,.078,zinc)
   for(let j=-13;j<=13;j++){
    const d=j*1.72
    obj(u+2.189*a,d,6.38,.036,.802,.019,rail)
    if(j%2===0)continue
    obj(u+2.149*a,d,7.36,2.411,.771,.052,washed)
    obj(u+2.186*a,d,7.729,2.489,.067,.127,cast)
    obj(u+2.186*a,d,7.01,2.489,.106,.106,cast)
    for(const k of [-1,1])obj(u+2.187*a,d+k*1.208,7.378,.07,.698,.12,cast)
   }
  }
  for(const a of [-1,1]){
   obj(u+2.01*a,0,7.18,47.82,1.52,.244,cast)
   obj(u+2.01*a,0,7.987,47.986,.118,.374,brass)
   obj(u+2.152*a,0,6.83,47.82,.149,.062,curb)
   obj(u+2.152*a,0,6.645,47.82,.047,.062,tube)
   obj(u+2.01*a,0,8.48,47.78,.086,.102,rail)
   for(let j=-13;j<=13;j++){
    obj(u+2.01*a,j*1.72,8.232,.057,.48,.08,rail)
    if(j%2===0){
     obj(u+2.01*a,j*1.72,7.79,.663,2.1,.38,washed)
     obj(u+2.01*a,j*1.72,8.88,.772,.21,.53,curb)
    }
   }
   for(const side of [-1,1]){
    const x=side*18.864
    if(a===1)obj(u,x,4.87,2.82,9.74,4.69,cast)
    if(a===1)obj(u,x,9.96,3.24,.41,5,curb)
    if(a===1)obj(u,x,10.272,3.46,.24,5.14,brass)
    obj(u+a*2.381,x,5.92,2.47,6.44,.111,shadow)
    placardAt(u+a*2.449,x,5.92,2.42,6.34,banners[(type+(side===1?1:0))%3],a===1?PI:0)
    if(a===1)obj(u,side*22.16,4.18,3.49,8.36,5.112,window)
    if(a===1)obj(u,side*22.16,8.49,3.72,.24,5.262,sand)
   }
  }
  for(const side of [-1,1]){
   const d=side*15.794
   obj(u,d,3.05,.683,6.1,3.344,cast)
   obj(u,d,.476,.864,.731,3.612,washed)
   obj(u,d,.895,.886,.129,3.621,steel)
   obj(u,d,4.043,.711,.123,3.394,rail)
   for(const a of [-1,1]){
    post(u+1.456*a,d-side*.409,2.97,.053,4.037,zinc)
    for(let i=0;i<5;i++)post(u+1.456*a,d-side*.409,1.29+i*.79,.072,.062,rail)
    obj(u+1.696*a,d,3.03,.451,3.662,.074,washed)
    obj(u+1.741*a,d,2.237,.343,.882,.071,rail)
    for(const e of [-1,1])obj(u+1.79*a,d+e*.072,2.193,.046,.501,.04,brass)
    if(a===1)placardAt(u,d-side*.365,3.117,2.317,.964,transitPanel,-side*PI/2)
   }
   ao(u,d,.152,3.68,6.92)
   obj(u,side*15.794,5.42,1.18,1.07,3.683,washed)
   obj(u,side*15.794,5.791,3.77,.411,3.89,cast)
  }
  for(let j=-3;j<=3;j++){
   obj(u,j*4.25,5.687,.482,.149,2.859,rail)
   obj(u,j*4.25,5.609,.382,.022,2.77,lit)
  }
 }
 skywalk(253,0);skywalk(962,1)
 return {update(sim,w){
  tree.update(sim,w)
  const dusk=night.value=max(0,min(1,.64-4.3*sin((w.hour-6)*PI/12)))
  lit.emissiveIntensity=dusk*5
  tube.emissiveIntensity=dusk*2.56
  for(const m of [...marquee,...banners])m.emissiveIntensity=.33+dusk*1.63
  for(const m of facades)m.emissiveIntensity=.018+dusk*.271
 }}
}
