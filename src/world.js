import {districtScan} from './campus.js'
import {worksite} from './worksite.js'
import * as T from 'three'
import {planVillage,entrances,driveway,first,last} from './court-layout.js'
import {installOrchard} from './orchard-homes.js'
import {buildCourts} from './courts.js'
import {railYard} from './rail-yard.js'
import {bikeDocks} from './bike-share.js'
import {paintHeader,paintLayer,crossingBars} from './carriageway.js'
import {flowPaint} from './promenade-paint.js'
import {curvedSurface,curvedRoughness,meadowRime} from './round-wear.js'
import {granularTexture,snowbanks} from './snowbank.js'
import {weatherSurface,wetMirror,wetRoughness} from './road-weather.js'
import {treadTexture,slushPass} from './slush.js'
import {roadHalf,endX,streetEnd} from './side-streets.js'
import {cornerMesh,infill as underlay} from './corner.js'
import {mounts,buildCastings} from './sign-mounts.js'
import {lens,hardware} from './signal-head.js'
import {patina} from './patina.js'
import {parisStreet} from './paris-street.js'
import {markWear,utilities,fissures,surfacePass,roughPass,hardscape} from './pavement.js'
import {plaza,south,north} from './plaza.js'
import {motorwayDetail} from './expressway.js'
import {crossings} from './spans.js'
import {vignoble} from './vineyard.js'
import {parcel,bends} from './parcels.js'
import {landscape,bed} from './verge.js'
import {guidepost} from './guidepost.js'
import {kerbside} from './kerbside.js'
import {streetKit} from './furniture.js'
import {displays as makeDisplays} from './storefront.js'
import {storefronts,frontage,crossBlocks} from './frontage.js'
import {grove} from './orchard.js'
import {settledCover} from './settled-cover.js'
import {surfaceUniforms,roadHeader,roadAlbedo,roadRoughness,roadNormal,roadMirror} from './photo-surface.js'
import {lampStation} from './plane-trees.js'
import {fallenLeaves} from './leaf-fall.js'
import {reliefFront,townscape} from './paris.js'
import {makeDistrict,towerGlass} from './district.js'
import {boulevard} from './promenade.js'
import {lighting} from './lighting.js'
import {HDRLoader} from '../vendor/HDRLoader.js'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {fleetAssets,vehicle} from './fleet.js'
import {mat,mesh,block,texture,contact} from './models.js'
import {at,length,norm,width,town,motorway,narrow,crosses,signal,sideSignal,random,delta,rad,zones,speedSigns as limits} from './sim.js'
const {cos,sin,PI,abs,max,min}=Math
// The public repository leaves this texture out (docs/repository.md). Without it a plain grey stands in, so that a fresh clone has a 3D picture.
const PLAIN={'streetRough.png':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAFklEQVR4nGP0ORI0nwEPYMInOXwUAAAVKAIRu+mJ/gAAAABJRU5ErkJggg=='}
export async function assets(){
 const load=async path=>{
  const t=await new T.TextureLoader().loadAsync('public/'+path).catch(()=>{if(!PLAIN[path])throw Error('The picture public/'+path+' could not be loaded');console.warn('public/'+path+' is not here, a plain grey stands in');return new T.TextureLoader().loadAsync(PLAIN[path])})
  t.colorSpace=/nor_gl|Rough|palmN|repairs/.test(path)?T.NoColorSpace:T.SRGBColorSpace;t.anisotropy=8;t.wrapS=t.wrapT=T.RepeatWrapping
  return t
 }
 const [snowMap,facades,atelier,verger,vines,trees,road,grass,paving,rock,stone,stoneN,wear,roadN,roadR,resort,palm,palmN,planting,wood,crown,meadow,bank,shoulder,viaduct,forms,litter,repairs,zinc,enamel,goods,cour,toits,sky,fleet,hero,utility,scan]=await Promise.all([
  ...['granular-snow.png','facades.png','atelier.png','verger.png','vines.png','trees.png','asphalt_02.jpg','grass_path_3.jpg','pavers.jpg','aerial_grass_rock_Diffuse.jpg','stone_wall_Diffuse.jpg','stone_wall_nor_gl.jpg','worn_asphalt_Diffuse.jpg','asphalt_02_nor_gl.jpg','streetRough.png','resort.png','palm.jpg','palmN.jpg','planting.png','wood.jpg','crown.png','meadow.jpg','bank.jpg','shoulder.jpg','viaduct.jpg','forms.jpg','litter.jpg','repairs.png','zinc.png','enamel71.png','comptoir74.png','cour78.png','toits78.png'].map(load),
  new HDRLoader().loadAsync('public/sky.hdr'),fleetAssets(),new GLTFLoader().loadAsync('public/concept.glb'),new GLTFLoader().loadAsync('public/utility.glb'),districtScan().catch(err=>{console.warn('3DGS City unavailable',err.message);return null})
 ])
 sky.mapping=T.EquirectangularReflectionMapping
 return {scan,snowGrain:granularTexture(snowMap.image),facades,atelier,verger,vines,trees,road,grass,paving,rock,stone,stoneN,wear,roadN,roadR,resort,palm,palmN,planting,wood,crown,meadow,bank,shoulder,viaduct,forms,litter,repairs,zinc,enamel,goods,cour,toits,utility:utility.scene,sky,fleet,hero:hero.scene}
}
const metal=mat(0x62686c,.43,.48),pole=mat(0x404446,.5,.5),cement=mat(0xbab5a8),white=mat(0xe4e0ce),black=mat(0x222427),red=mat(0xb73521),orange=mat(0xf87219)
const geom={box:new T.BoxGeometry(),cyl:new T.CylinderGeometry(1,1,1,10),cone:new T.CylinderGeometry(.2,1,1,12),plane:new T.PlaneGeometry(),hill:new T.SphereGeometry(1,16,12)}
const canvasMat=(draw,w=512,h=256)=>new T.MeshStandardMaterial({map:texture(draw,w,h),roughness:.72})
function sign(str,sub,color='#105845'){
 return canvasMat((c,w,h)=>{
  c.fillStyle=color;c.fillRect(0,0,w,h);c.lineWidth=7;c.strokeStyle='#f6faf3';c.beginPath();c.roundRect(7,7,w-14,h-14,16);c.stroke()
  c.fillStyle='white';c.font='bold 56px Arial';c.fillText(str,28,92,437)
  c.fillRect(22,125,w-44,3);c.font='bold 47px Arial';c.fillText(sub,28,198,431)
 })
}
import {enamel} from './wayfinding.js'
function speedMat(k){
 const map=texture((c)=>{
  c.scale(2,2);c.fillStyle='#bd1b13';c.beginPath();c.arc(128,128,126.5,0,PI*2);c.fill()
  c.fillStyle='#fffef5';c.beginPath();c.arc(128,128,98,0,PI*2);c.fill()
  c.fillStyle='#141419';c.textAlign='center';c.font='bold 121px Arial';c.fillText(k,128,170,176)
 },512,512)
 return new T.MeshStandardMaterial({map,alphaTest:.5})
}
const sunlit=new T.MeshStandardMaterial({emissive:0xffe6bf,emissiveIntensity:1})
function tile(src,x,y,n,m){
 const t=src.clone();t.repeat.set(.994/n,.996/m);t.offset.set((x+.003)/n,(y+.002)/m);return t
}
export function buildWorld(scene,A){
 const illuminance=lighting(scene)
 const rng=random(992),pick=a=>a[Math.floor(rng()*a.length)]
 const chunks=new Map(),lights=[],parked=[],signs=[]
 const {houses,farms,rng:siteRng}=planVillage(),gates=entrances(houses)
 const decor=[],campusProps=[],orchardEditions=[],legacyEdges=[],homes=[]
 let cell=0,edition=0
 function reserve(legacy,build){
  const before=edition
  if(legacy)edition=-1
  build()
  edition=before
 }
 function put(shape,m,x,y,z,w,h,d,ry=0,rx=0,rz=0){
  if(!chunks.has(cell))chunks.set(cell,new Map())
  const group=chunks.get(cell)
  const inset=z< -437&&z> -477&&abs(x)<15.8&&!(abs(z+450)<.15&&x>4.9&&x<5.4)
  const k=shape+'-'+m.id+'-'+edition+(inset?'-campus':'')
  if(!group.has(k))group.set(k,{geo:geom[shape],m,data:[],edition,shape,inset})
  const matrix=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(w,h,d))
  group.get(k).data.push(matrix)
 }
 const bx=(m,...v)=>put('box',m,...v)
 const stick=(m,x,y,z,r,h)=>put('cyl',m,x,y,z,r,h,r)
 function ob(s,d,y,w,h,l,m,shape='box',rot=0,tilt=0){
  cell=Math.floor(norm(s)/120)
  const p=at(s,d);put(shape,m,p.x,y,p.z,w,h,l,-p.h+rot,tilt)
 }
 const hillMap=A.rock.clone();hillMap.repeat.set(22,22)
 A.stone.repeat.set(1,.407);A.stoneN.repeat.set(1,.407)
 const masonry=new T.MeshStandardMaterial({map:A.stone,normalMap:A.stoneN,roughness:.89})
 geom.terrain=new T.PlaneGeometry(2,2,38,38).rotateX(-PI/2)
 const hills=geom.terrain.attributes.position
 for(let i=0;i<hills.count;i++){
  const x=hills.getX(i),z=hills.getZ(i)
  const radial=max(0,1-x*x-z*z)
  hills.setY(i,radial**1.42*(.84+.13*sin(5*x+3*z)+.1*cos(7*z-3*x)+.03*cos(22*x+16*z)+.016*sin(53*x+14*z)))
 }
 geom.terrain.computeVertexNormals()
 const hillMats=[0x83945c,0xa9a565,0x728958].map(color=>new T.MeshStandardMaterial({map:hillMap,color}))
 for(const m of hillMats)m.userData.turf=2
 const upland=random(2719)
 function woodedHill(m,p,rx,rise,rz){
  put('terrain',m,p.x,-.54,p.z,rx,rise,rz)
  for(let i=0;i<(p.z> -300?145:83);i++){
   const k=Math.floor(upland()*hills.count),dx=hills.getX(k),dz=hills.getZ(k)
   if(dx*dx+dz*dz>.88||sin(7*dx+5*dz+p.x)+.62*cos(2*dx-4*dz+p.z)<(p.z> -300?-.72:-.32))continue
   const x=p.x+dx*rx,z=p.z+dz*rz,base=-.54+hills.getY(k)*rise
   const height=7.6+upland()*12,width=height*(.73+.42*upland())
   const top=base+height*.37,m=leaf[Number(upland()>.48)],angle=upland()*PI
   for(let j=0;j<2;j++)put('plane',m,x,top,z,width,height,1,angle+j*PI/2)
   orchard.hill?.(x,base-height*.13,z,width,height,angle)
  }
 }
 const road=new T.MeshStandardMaterial({map:A.road,normalMap:A.roadN,normalScale:new T.Vector2(.154,.154),roughnessMap:A.roadR,roughness:.91,color:0x9d9a98,side:T.DoubleSide})
 const verge=new T.MeshStandardMaterial({map:A.meadow,roughness:1,color:0xbeb99a,side:T.DoubleSide})
 verge.userData.turf=1
 const {paving,kerb}=hardscape(A,illuminance)
 const shades=hardware(geom,put,illuminance),casting=buildCastings(geom,put,illuminance,A)
 const zinc=mounts(geom,A,illuminance)
 const visor=(x,y,z,ry=0,scale=1)=>{casting(x,y,z,ry,scale);shades(x,y,z,ry,scale)}
 const faces=storefronts(A,tile)
 const leaf=[0,1].map(i=>new T.MeshLambertMaterial({map:tile(A.trees,i,0,2,1),alphaTest:.41,side:T.DoubleSide}))
 const distantSeason={value:new T.Vector2()}
 for(const m of leaf)m.onBeforeCompile=shader=>{
  shader.uniforms.distantSeason=distantSeason
  shader.fragmentShader='uniform vec2 distantSeason;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float grey=dot(diffuseColor.rgb,vec3(.24,.63,.13));
   float rime=distantSeason.x;
   float dormant=distantSeason.y;
   vec3 timber=mix(vec3(.69,.592,.51),vec3(.97,.817,.67),smoothstep(.019,.28,grey));
   diffuseColor.rgb=mix(diffuseColor.rgb,grey*timber,dormant);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.752,.807,.869),rime*smoothstep(.011,.119,grey+.014));
  `)
 }
 const pedestrianBar=mat(0xdedbcf,.89),stripe=mat(0xd8d5c9,.91),yellow=mat(0xeebb28),track=mat(0x323336)
 geom.guidepost=guidepost()
 const post=new T.MeshStandardMaterial({vertexColors:true,roughness:.65}),wall=mat(0xbcaf98),roof=mat(0x53504d)
 const slab=mat(0xb0a897),green=mat(0x536236),roomLights={value:0},skyglass=[0,1,2,3].map(i=>towerGlass(i,roomLights))
 // Names for the semantic pictures (semantic-classes.js reads them); nothing else uses them.
 pedestrianBar.name='zebra marking';stripe.name='lane marking';pole.name='steel pole';roof.name='roof tiles';wall.name='house wall';for(const m of skyglass)m.name='tower glass facade'
 geom.box.setAttribute('surfaceCoord',new T.Float32BufferAttribute(new Float32Array(2*geom.box.attributes.position.count),2))
 const ground=mesh(scene,new T.PlaneGeometry(6500,6500),verge,500,-.128,-150,-PI/2)
 const groundPos=ground.geometry.attributes.position
 for(let i=0;i<groundPos.count;i++)ground.geometry.attributes.uv.setXY(i,(groundPos.getX(i)+500)*.132,(-groundPos.getY(i)-150)*.132)
 verge.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec4 baseGrass=texture2D(map,vMapUv*1.52);
   float mass=texture2D(map,vMapUv*.109).g;
   float shade=.697+.157*sin(vMapUv.x*.69+vMapUv.y*.53)+1.55*mass;
   diffuseColor.rgb*=baseGrass.rgb*shade;
   ${meadowRime}
  `)
 }
 ground.castShadow=false
 const roads=new T.Group();scene.add(roads)
 const treads=treadTexture()
 const snowCover=snowbanks(roads,gates,A.snowGrain)
 const wetUniforms={campusActive:{value:0},oneLane:{value:-500},bareLane:{value:0},snowGrain:{value:A.snowGrain},roadWeather:{value:0},...treads.uniforms,lastMotorway:{value:zones[4].s-90},distress:{value:A.repairs},faults:{value:fissures()},wear:{value:A.wear},snowAmount:{value:0},reflection:{value:null},resolution:{value:new T.Vector2()},wet:{value:0}}
 road.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,wetUniforms,surfaceUniforms)
  shader.vertexShader='attribute vec3 surfaceCoord; varying vec2 roadCoords; varying float stripSpan;\n'+shader.vertexShader
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroadCoords=surfaceCoord.xy; stripSpan=surfaceCoord.z;')
  shader.fragmentShader=paintHeader+'varying vec2 roadCoords; uniform sampler2D wheelMap; uniform sampler2D snowGrain; uniform float roadWeather; uniform vec3 wheelOrigin; uniform float lastMotorway; uniform sampler2D distress; uniform sampler2D faults; uniform sampler2D wear; uniform sampler2D reflection; uniform vec2 resolution; uniform float wet; uniform float snowAmount;\n'+roadHeader+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float sector=texture2D(wear,vMapUv*vec2(.781,.432)+vec2(.63,.52)).r;
   vec2 second=mat2(.882,.471,-.471,.882)*vMapUv*1.656;
   float subgrade=texture2D(map,second,2.38).g;
   float stain=texture2D(wear,vMapUv*vec2(.15,.093)).r;
   float lane=abs(mod(abs(roadCoords.x),3.7)-1.85);
   float path=abs(lane-.816-.088*sin(roadCoords.y*.16));
   float tire=(1.-smoothstep(.038,.521,path))*(1.-smoothstep(11.9,13.2,abs(roadCoords.x)));
   float repaired=smoothstep(.04,.137,texture2D(wear,roadCoords*vec2(.085,.021)).r);
   float coverage=.55+.211*sin(roadCoords.y*.144+sector*1.93)+.168*repaired;
   // A shallow second layer softens unresolvable high-contrast grains.
   // Keep the larger aggregate, oxide and wheel tracks in road metres.
   vec3 grains=texture2D(map,vMapUv,.33).rgb;
   float bed=texture2D(wear,worldP.xz*vec2(.036,.024)+vec2(.175,.862),1.3).r;
   float heavy=smoothstep(.058,.15,bed);
   float darkSegment=smoothstep(.09,.125,stain);
   vec3 minerals=mix(grains,vec3(subgrade),min(.86,coverage));
   diffuseColor.rgb=diffuse*mix(minerals,vec3(.098,.101,.111),.708-.125*heavy);
   diffuseColor.rgb*=clamp(.912+.224*sector+.68*stain-.051*darkSegment+.069*heavy,.887,1.105);
   diffuseColor.rgb*=1.-tire*.117;
   diffuseColor.rgb*=1.-.09*smoothstep(6.8,7.8,abs(roadCoords.x));
   ${surfacePass}
   ${roadAlbedo}
   ${curvedSurface}
   ${weatherSurface}
   // Higher diffuse albedo for sun-bleached motorway and weathered city asphalt.
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.284,1.406,1.147),highwayP*(1.-wet)*(1.-photoSurface));
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.314,1.528,1.341),city*(1.-wet)*(1.-dark)*(1.-photoSurface));
   ${paintLayer}
   ${slushPass}
  `)
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=roughness;
   #ifdef USE_ROUGHNESSMAP
    float textureR=streetPack.g;
    roughnessFactor*=mix(.82,textureR,.19+.51*wet);
    ${roughPass}
    ${curvedRoughness}
    ${wetRoughness}
    ${roadRoughness}
   #endif
  `)
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+roadNormal)
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   if(wet>0.001){
    vec2 uv=gl_FragCoord.xy/resolution;
    ${roadMirror}${wetMirror}{
    float grain=texture2D(map,vMapUv*3.0).r;
    float puddle=smoothstep(.023,.16,texture2D(map,vMapUv*.35).r+.13*damageP-.067*newP+.11*crackP);
    vec2 jitter=vec2(grain-.075,grain-.052)*.07;
    vec3 mirrored=texture2D(reflection,vec2(uv.x,1.0-uv.y)+jitter).rgb;
    float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
    outgoingLight=mix(outgoingLight,mirrored,wet*(.082+.376*fresnel)*(.46+.54*puddle));
    }
   }
   #include <opaque_fragment>`)
 }
 illuminance.affect(road,'road')
 illuminance.affect(black,'housing')
 function lightWalker(obj){
  for(const part of obj.children){
   const m=part.material
   if(m?.isMeshStandardMaterial&&m.depthWrite)illuminance.affect(m,'walker')
  }
 }
 const worn=stripe.clone(),standard=white.clone(),flowMarks=[],oldMarks=[]
 markWear(worn,A,illuminance)
 illuminance.affect(standard)
 standard.userData.noShadow=true
 const paintExit=flowPaint(T,geom,put,standard,worn)
 markWear(stripe,A,illuminance);markWear(pedestrianBar,A,illuminance)
 for(const m of [paving,white,metal,cement,slab,masonry,pole,wall,post])illuminance.affect(m)
 for(const [m,o] of [[metal,{layer:'zinc'}],[pole,{}],[white,{strength:.7}],[post,{strength:.8}]])patina(m,o)
 faces.forEach((m,i)=>{illuminance.affect(m,'window',i);if(A.flora)reliefFront(m,i)})
 illuminance.affect(verge,'field')
 function strip(start,end,l,r,y,m,scale=5,mirror=false){
  const pos=[],uv=[],coords=[],ix=[],N=Math.ceil((end-start)/2)
  for(let i=0;i<=N;i++){
   let s=start+(end-start)*i/N
   for(const f of [l,r]){
    const d=f(s),p=at(s,d)
    coords.push(d,s,abs(d));pos.push(mirror?-p.x:p.x,y,p.z);uv.push((d+.85*sin(s*.035))/scale,s/scale)
   }
   if(i){const a=2*i;ix.push(a-2,a-1,a,a,a-1,a+1)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('surfaceCoord',new T.Float32BufferAttribute(coords,3))
  g.setIndex(ix);g.computeVertexNormals()
  const o=mesh(roads,g,m);o.castShadow=false
 }
 for(let s=0;s<length;s+=100){
  const end=min(s+100,length)
  if(s<south)strip(s,min(south,end),t=>-width(t),t=>width(t),.006,road,6.6)
  if(end>north)strip(max(s,north),end,t=>-width(t),t=>width(t),.006,road,6.6)
 }

 const streetTrees=[]
 const orchard=grove(A,geom,put,illuminance)
 const leafFall=fallenLeaves(geom,put,illuminance,s=>{cell=Math.floor(norm(s)/120)})
 const decks=crossings.map(s=>at(s))
 function nearDeck(p,rx,rz){
  return decks.some(c=>{
   const dx=p.x-c.x,dz=p.z-c.z,ac=cos(c.h),as=sin(c.h)
   return abs(dx*ac+dz*as)<rx&&abs(-dx*as+dz*ac)<rz
  })
 }
 function tree(s,d,h,base=.1){
  const p=at(s,d),m=pick(leaf),a=rng()*PI,w=h*(.68+rng()*.22)
  if(parcel(s,Math.sign(d),3.7)&&abs(d)<width(s)+39)return
  if(nearDeck(p,110,6.35+h*.35)||abs(p.x)<217&&abs(p.z+546)<37)return
  cell=Math.floor(norm(s)/120)
  if(abs(d)<width(s)+18){
   const k=Math.floor(abs(s*1.47+d*8.01))%3
   const country=s>2500&&s<4480
   const variety=country?.953+.314*sin(.121*s+d*.19)+.208*cos(s*.037):1
   // Compact trees leave clearance for the gantry and corner buildings.
   const avenue=s>=-224&&s<290&&abs(d)<13
   const compact=avenue&&((d>0&&abs(s-33)<10)||intersection(s,19))
   if(avenue)streetTrees.push({x:p.x,z:p.z,w:compact?4.21:w*.86,h:compact?7.68:h,k})
   const drive=(abs(d)<8.7&&driveway(gates,s,Math.sign(d),.43))||houses.some(a=>abs(a.s-s)<7.8&&abs(a.d-d)<5.7)
   reserve(drive,()=>orchard.plant(k,p.x,base,p.z,compact?4.21:w*(town(s)?.86:1.04)*variety,compact?7.68:h*(country?1.164-.19*variety:1),a,town(s),avenue&&!compact))
   return
  }
  for(let j=0;j<3;j++)put('plane',m,p.x,base+h/2,p.z,w,h,1,a+j*PI/3)
  orchard.wood?.(p.x,base,p.z,w,h,a)
  stick(mat(0x514636),p.x,base+h*.154,p.z,h*.019,h*.313)
 }
 const intersection=(s,r=9)=>crosses.some(c=>abs(delta(s,c))<r)
 for(let s=0;s<length;s+=2){
  const w=width(s),urban=town(s)
  for(const side of [-1,1]){
   if(urban&&!intersection(s,8)){
    ob(s,side*(w+1.09),.002,2.21,.008,2.04,road)
    if(!intersection(s,11.1)){
     ob(s,side*(w+2.235),.086,.25,.17,2,kerb)
     ob(s,side*(w+5.23),.06,5.78,.185,2.035,paving)
    }
    if(s%6===0&&!intersection(s,13.3))ob(s,side*(w+1.023),.017,1.97,.012,.09,pedestrianBar)
   }else if(!urban&&!motorway(s)&&!(side>0&&s>295&&s<411)&&(s%22===0)&&!(s>485&&s<614)&&!bends.some(b=>abs(s-b.s)<76)){
    if(!driveway(gates,s,side,.24))ob(s,side*(w+.68),bed(s,.68,side),1,1,1,post,'guidepost',side===1?0:PI)
   }
  }
 }
 // Cross streets, signal heads, markings and curb furniture
 for(const s of crosses){
  const z=at(s).z;cell=Math.floor(s/120)
  const repeaterCell={s}
  const connects=s!==60,streetLength=streetEnd(z)+endX,midX=(streetEnd(z)-endX)*.5
  const approach=new T.PlaneGeometry(streetLength,2*roadHalf)
  const uv=approach.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(streetLength/6.6),uv.getY(i)*2.27)
  const streetCoords=[]
  for(let i=0;i<uv.count;i++)streetCoords.push(-approach.attributes.position.getY(i),approach.attributes.position.getX(i)+midX)
  approach.setAttribute('surfaceCoord',new T.Float32BufferAttribute(streetCoords,2))
  const surface=mesh(roads,approach,road,midX,.009,z,-PI/2)
  surface.castShadow=false
  // Fill the exact gap left by the two-metre parking tiles. Keep the extra
  // asphalt under the side road and the parking bay to prevent z-fighting.
  for(const a of [-1,1])for(const b of [-1,1]){
   const width=underlay.right-underlay.left
   const g=new T.PlaneGeometry(width,3.8)
   const uv=g.attributes.uv
   for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*width/6.6,uv.getY(j)*3.8/6.6)
   g.setAttribute('surfaceCoord',new T.Float32BufferAttribute(new Float32Array(2*uv.count).fill(.01),2))
   const infill=mesh(roads,g,road,(underlay.left+width*.5)*a,.001,z+8.54*b,-PI/2);infill.castShadow=false
   const name='corner'+a+'_'+b
   if(!geom[name]){
    const {pos,uv,ix}=cornerMesh(a,b)
    const shape=geom[name]=new T.BufferGeometry()
    shape.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    shape.setIndex(ix);shape.computeVertexNormals()
   }
   put(name,paving,0,0,z,1,1,1)
  }
  for(let side of [-1,1]){
   for(const x of crossingBars)bx(pedestrianBar,x,.018,z+side*9,.5,.006,2.86)
   bx(pedestrianBar,side*3.81,.027,z+side*12.69,7.36,.015,.39)
   const extension=connects&&side>0
   const lastX=extension?60.5:128.5
   for(const a of [-1,1])bx(paving,side*(lastX+14.2)/2,.026,z+a*9.39,lastX-14.2,.23,3.8)
   if(extension)paintExit(z)
   else for(let j=0;j<10;j++){
    const x=side*(18+j*10)
    bx(stripe,x,.018,z,4,.009,.144)
    if(connects)for(const a of [-1,1])bx(stripe,x,.018,z+3.705*a,3.32,.009,.135)
   }
   // The transverse car stream stops before the sidewalk crossing.
   const crossX=side*16.65,crossZ=z-side*8.013
   bx(pedestrianBar,side*15.0,.021,z-side*3.68,.37,.017,7.13)
   for(const dz of crossingBars)bx(pedestrianBar,side*11.74,.018,z+dz,2.52,.006,.50)
   stick(pole,crossX,1.58,crossZ,.077,3.16)

   visor(crossX+side*.218,2.98,crossZ,side*PI/2,.872)
   stick(metal,crossX,1.12,crossZ,.087,.082)
   stick(metal,crossX,.136,crossZ,.14,.254)
   for(let i=0;i<3;i++){
    const lamp=lens()
    const lampBody=mesh(scene,new T.CylinderGeometry(.137,.137,.108,16),lamp,crossX+side*.215,3.366-i*.385,crossZ,0,0,PI/2)
    lampBody.castShadow=false;lights.push({lamp,s,i,mesh:lampBody,turn:side*PI/2,sideHead:true})
   }
   // A narrow-angle camera at the line can no longer see the near signal.
   // Duplicate the side phase on a far mast that spans both receiving lanes.
   if(connects){
    const fx=-side*13.53,fz=z-side*8.478
    stick(pole,fx,3.187,fz,.087,6.374)
    bx(pole,fx,6.31,z-side*5.36,.137,.129,6.61)
    for(const lane of [2.41,5.75]){
     const lz=z-side*lane
     bx(pole,fx-side*.23,5.864,lz,.112,.864,.101)
     bx(pole,fx-side*.105,6.273,lz,.298,.092,.102)
     for(const dy of [-.51,.51])bx(metal,fx-side*.198,5.55+dy,lz,.119,.086,.173)

     visor(fx+side*.241,5.55,lz,side*PI/2,1.046)
     for(let i=0;i<3;i++){
      const lamp=lens()
      const b=mesh(scene,new T.CylinderGeometry(.169,.169,.092,20),lamp,fx+side*.254,6.01-i*.46,lz,0,0,PI/2)
      b.castShadow=false;lights.push({lamp,s,i,mesh:b,turn:side*PI/2,sideHead:true})

     }
    }
   }
   // Additional main-road signal pair, beyond the crosswalk. The primary
   // and repeater use one signal clock. No phase enters the policy input.
   const restoreCell=cell
   cell=repeaterCell
   const farZ=z-side*13.84,pillar=side*9.42,face=side<0?PI:0
   stick(pole,pillar,3.206,farZ,.094,6.412)
   stick(metal,pillar,.182,farZ,.164,.364)
   bx(pole,side*5.48,6.325,farZ,8.15,.146,.142)
   bx(pole,side*8.46,6.05,farZ,1.96,.081,.082,0,0,-side*.275)
   for(const lane of [1.85,5.55]){
    const lx=side*lane
    bx(pole,lx,5.793,farZ,.097,1.21,.084)
    for(const dy of [-.49,.49])bx(metal,lx,5.62+dy,farZ+side*.048,.202,.083,.167)
    visor(lx,5.62,farZ+side*.513,face)
    for(let i=0;i<3;i++){
     const lamp=lens(),head=mesh(scene,new T.CylinderGeometry(.164,.164,.1,18),lamp,lx,6.059-i*.438,farZ+side*.524,PI/2)
     head.castShadow=false;head.name='Main repeater '+s+' '+side+' '+lane+' '+i
     lights.push({lamp,s,i,mesh:head,turn:face,repeater:true})
    }
   }
   cell=restoreCell
   const x=side*9.98,sz=z+side*10.91
   // A French signal stands free beside the lane: main head on top, a small
   // repeater at the eye height of a driver who waits at the line.
   stick(pole,x,1.86,sz,.074,3.72);stick(pole,x,.46,sz,.125,.92);stick(pole,x,3.74,sz,.082,.05)
   for(const atY of [.93,2.14,3.54])stick(metal,x,atY,sz,.092,.06)
   bx(metal,x,.20,sz,.423,.127,.416)
   for(const shift of [-.15,.15])for(const offset of [-.15,.15])stick(black,x+shift,.28,sz+offset,.028,.074)
   for(const [sx,y,k] of [[side*9.80,1.52,.46],[side*9.74,2.81,1]]){

    visor(sx,y,sz+side*.212*k,side<0?PI:0,k)
    if(k<1)for(const dy of [-.17,.17])bx(pole,(sx+x)/2,y+dy,sz+side*.02,.2,.035,.05)
    else for(const dy of [-.51,.51]){
     bx(pole,sx,y+dy,sz-side*.242,.258,.108,.13)
     bx(metal,sx,y+dy,sz-side*.31,.136,.096,.014)
    }
    // Keep the ventilated casing exposed behind the separate door sections.
    // The top bracket clamps to the overhead beam, the low one to the mast.
    if(k===1){
     for(const dy of [-.51,.51]){
      bx(pole,(sx+x)/2,y+dy,sz-side*.251,.306,.087,.094)
      bx(pole,x,y+dy,sz-side*.122,.103,.096,.28)
      stick(metal,x,y+dy,sz,.114,.074)
     }
    }
    for(let i=0;i<3;i++){
     let lamp=lens()
     const b=mesh(scene,new T.CylinderGeometry(.164*k,.164*k,.1*k,18),lamp,sx,y+(.439-i*.438)*k,sz+side*.223*k,PI/2)
     b.castShadow=false;lights.push({lamp,s,i,mesh:b,turn:side<0?PI:0})

    }
   }
  }
 }
 function streetlamp(s,side){
  const x=side*10.38,z=at(s).z
  stick(pole,x,4.27,z,.084,8.52);stick(pole,x,.91,z,.143,1.8)
  bx(pole,x-side*.87,8.5,z,1.89,.089,.092,0,0,-.09*side)
  bx(black,x-side*2.03,8.61,z,1.06,.134,.37)
  bx(sunlit,x-side*2.03,8.524,z,.871,.033,.33)
  illuminance.add(x-side*2.03,8.47,z,197)
 }
 const primers=new T.Group();primers.visible=false;scene.add(primers)
 const kit=streetKit({A,geom,put,illuminance}),paris=parisStreet({geom,put,illuminance,decals:A.decals})
 const curbProps=kerbside({geom,put,illuminance,kit})
 const finish=A.forms.clone();finish.repeat.set(2.31,2.18)
 const render=new T.MeshStandardMaterial({map:finish,color:new T.Color(2.215,2.067,1.936),roughness:.899})
 illuminance.affect(render)
 const displays=makeDisplays(geom,put,A.goods)
 const town110=A.flora?townscape({geom,put,illuminance}):null
 const front=frontage({geom,put,faces,displays,illuminance,cement,metal,pole,wall,roof,primers})
 function building(x,z,w,h,type,side,variant,i,count){
  const d=15.4,edge=x-side*d/2
  bx(render,x,h*.715+.131,z,d,h*.57,w)
  bx(render,x+side*.69,h*.215+.131,z,d-1.38,h*.43,w-2.76)
  front.bay({x:edge,z,w,h,type,turn:-side*PI/2,variant})
  for(const a of [-1,1]){
   const corner=i===0&&a===1||i===count-1&&a===-1
   const other=(type+3+(a===1?2:0))%6
   if(corner)front.bay({x,z:z+a*w*.5,w:d,h,type:other,turn:a>0?0:PI,variant,corner:true})
   else put('plane',faces[other],x,h*.5+.131,z+a*(w*.5+.014),d,h,1,a>0?0:PI)
  }
  bx(cement,x,h+.19,z,d+.58,.291,w+.38)
  bx(roof,x,h+.575,z,d-.47,.62,w-.45)
  bx(pole,x+side*3,h+1.23,z-2,2,1.25,2)
  front.chimney(x,z,d,h+.34,w)
  town110?.crown({x,z,turn:-side*PI/2,w,d,y:h+.335,type,corners:[...(i===0?[side]:[]),...(i===count-1?[-side]:[])]})
 }
 // Dense blocks aligned to the local north–south city grid
 for(const side of [-1,1]){
  for(const [start,end] of [[-247,-102],[-81,50],[70,176],[196,298]]){
   const count=Math.round((end-start)/17)
   for(let i=0;i<count;i++){
    const w=(end-start)/count,s=start+(i+.5)*w
    cell=Math.floor(norm(s)/120)
    const x=side*(22.62+rng()*.86),h=12.65+rng()*4.52,seed=Math.floor(rng()*4)
    const id=Math.round((s+240)/17)+(side<0?5:0),type=[0,5,2,1,6,3,4,7][id%8]
    building(x,-s,w-.052,type>5?9.73+h*.091:h,type,side,seed,i,count)
   }
  }
  for(let s=-224;s<290;s+=15){
   cell=Math.floor(norm(s)/120)
   if(intersection(s,12))continue
   tree(s,side*(intersection(s,19)?11.8+rng()*.34:11.2+rng()*.78),8.9+rng()*4,.135)
   ob(s,side*(intersection(s,19)?11.97:11.45),.162,1.68,.04,1.68,green)
   if((s+224)%30===0){
    const lamp=lampStation(s,side)
    streetlamp(lamp,side);curbProps.post(s,side,at(lamp).z)
   }
   else{
    if(!intersection(s-1.8,11.1))
     curbProps.bins(s,side,at(s-1.8).z,!intersection(s-3.23,11.1)&&(s+224+side*15)%60===0)
   }
  }
  for(let s=-225;s<292;s+=6){
   if(intersection(s,15))continue
   const gap=rng()<.35,van=s===129&&side===1
   if((gap&&!van)||s===135)continue
   let c=vehicle(A.fleet,2000+parked.length,true,van?5:undefined)
   c.position.set(side*8.74,.01,-s);c.rotation.y=side<0?PI:0
   scene.add(c);parked.push({c,s:norm(s),id:2000+parked.length})
  }
  for(let i=0;i<40;i++){
   const x=side*(43+49*rng()),z=-410+rng()*730
   if(intersection(-z,18))continue
   cell=Math.floor(norm(-z)/120)
   const h=21+rng()*56,w=15+rng()*12
   if(intersection(-z,w*.5+31))continue
   bx(skyglass[i%4],x,h/2,z,w,h,w)
   for(let y=.46;y<h;y+=(i%3===0?6.66:3.33))bx(i%4===2?cement:metal,x,y,z,w+.28,i%2===0?.391:.218,w+.28)
   for(let j=-2;j<=2;j++)bx(slab,x+j*w*.21,h/2,z,.33,h,w+.23)
   bx(pole,x,h+.74,z,w*.63,1.48,w*.52)
  }
 }
 // The western approaches run below a rail viaduct. The darker portal
 // and arcade screen the end of the modelled traffic segment from the east.
 const siding=mat(0x65655f),tunnel=mat(0x1e1e1d,.96),underpass=sign('↑  Gare centrale','P    République','#234478')
 for(const s of crosses){
  const z=at(s).z
  cell=Math.floor(s/120)
  for(const a of [-1,1]){
   const x=-119.35
   bx(siding,x,3.8,z+a*8.14,36.1,7.63,1.26)
   bx(slab,-102,3.66,z+a*9.49,2.4,7.39,4.14)
   for(let j=0;j<12;j++)bx(white,-102.3-2.78*j,1.2,z+a*7.485,.217,.34,.06)
   for(let j=0;j<4;j++)bx(sunlit,-104.3-7.42*j,5.363,z+a*4.68,1.52,.025,.32)
   for(let j=0;j<4;j++){
    const bx0=-110.3-13.25*j
    const h=12+((j*178+Math.round(s))%7)*.81
    bx(wall,bx0,h*.5,z+a*19.56,13.18,h,13.27)
    put('plane',faces[(j+1)%4],bx0,h*.5,z+a*12.89,13.22,h,1,a>0?PI:0)
    bx(cement,bx0,h+.152,z+a*19.56,13.5,.32,13.6)
   }
  }
  bx(tunnel,-137,3.8,z,1.81,8.35,17.1)
  bx(siding,-119.42,6.83,z,36.4,2.67,22.94)
  bx(pole,-100.979,7.255,z,.354,1.24,23.44)
  bx(metal,-100.79,7.733,z,.145,.116,23.6)
  put('plane',underpass,-100.636,7.293,z-2.65,5.7,2.15,1,PI/2)
  for(let j=-13;j<=13;j++){
   bx(pole,-102,8.81,z+j*.827,.106,1.342,.116)
   if(j%6===0)bx(pole,-102.67,10.19,z+j*.827,.153,4.08,.184)
  }
  for(const y of [8.44,9.43,11.85])bx(pole,-102.03,y,z,.114,.092,23.1)
  for(let i=0;i<5;i++){
   const h=23+4*i
   bx(skyglass[(i+2)%4],-168-i*8,h/2+12,z+21*(i-2),21,h+24,20.72)
   for(let y=2;y<h+24;y+=3.21)bx(metal,-168-i*8,y,z+21*(i-2),21.39,.45,21.02)
  }
  for(const a of [-1,1])for(let x=-35;x> -99;x-=13){
   const q=z+a*9.14
   stick(pole,x,3.734,q,.083,7.46)
   bx(pole,x,7.39,q-a*.84,.081,.088,1.71)
   bx(sunlit,x,7.322,q-a*1.75,.243,.067,1.046)
   illuminance.add(x,7.22,q-a*1.75,149)
  }
 }
 // The four short arms terminate at the actual asphalt ends. Fixed
 // construction gates and approach signs keep the limit legible in 3D.
 const closure=sign('Impasse','Demi-tour','#18567a'),chevron=mat(0xbb2422)
 for(const s of crosses)for(const d of [-1,1]){
  if(d===1&&s!==60)continue
  const z=at(s).z
  cell={s,arm:true}
  for(const a of [-1,1]){
   const x=d*86.7,off=z+a*8.46
   stick(metal,x,1.66,off,.061,3.32)
   bx(metal,x,2.833,off,.083,1.21,2.34)
   put('plane',closure,x-d*.049,2.833,off,2.29,1.15,1,-d*PI/2)
  }
  for(let i=-3;i<=3;i++){
   const x=d*(endX+.23),q=z+i*2.15
   bx(slab,x,.345,q,.46,.69,2.14)
   bx(white,x,.913,q,.221,.441,2.13)
   for(let k=-1;k<=1;k++)bx(chevron,x-d*.118,.913,q+k*.703,.019,.45,.32,0,-.322)
   bx(pole,x,1.224,q,.121,.214,.143)
   stick(yellow,x,1.37,q,.104,.186)
   stick(sunlit,x,1.396,q,.105,.055)
  }
 }
 const yard=railYard({A,put,illuminance,sunlit,paint:white,sign,cellAt:(s,d,detail)=>{cell={s,arm:true,rail:{x:d*104,z:at(s).z,detail}}}})
 for(const s of crosses)for(const d of [-1,1])if(d<0||s===60)yard(s,d,at(s).z)
 const speedSigns=new Map()
 for(const [s,k] of [[21,50],[450,30],...limits]){
  const x=width(s)+(town(s)?2.72:1.04)
  if(!speedSigns.has(k))speedSigns.set(k,speedMat(k))
  ob(s,x,1.55,.049,3.1,.049,metal,'cyl')
  const p=at(s,x)
  put('speedMount',zinc,p.x,2.884,p.z,1,1,1,-p.h)
  put('speedFace',speedSigns.get(k),p.x-.102*sin(p.h),2.884,p.z+.102*cos(p.h),1,1,1,-p.h)
  signs.push({s,k,x})
 }
 const dir=sign('↑  Centre-ville','A6   Lyon    ↗','#12634d')
 const hwy=sign('↑   A6    LYON','CENTRE     ↗','#1d4782')
 for(const s of [33]){
  const city=town(s),x=city?10.16:9.23
  ob(s,x,3.63,.143,7.26,.143,metal,'cyl')
  ob(s+.32,(x+2.45)/2,7.085,x-2.45,.245,.28,metal)
  ob(s,5.31,6.32,5.788,2.58,.13,metal)
  ob(s-.08,5.31,6.32,5.72,2.52,1,city?dir:hwy,'plane')
 }
 const workSign=worksite({geom,ob,A,illuminance,orange,black,metal,white,yellow,sign})
 cell=4
 const roadSigns=[dir,hwy,workSign,closure,underpass,...speedSigns.values()]
 for(const m of roadSigns){enamel(m.map);m.emissiveMap=m.map;illuminance.affect(m,'reflector')}
 const rotary=plaza({A,scene,roads,geom,put,road,verge,paving,orchard,illuminance,primers,legacyEdge:build=>{
  const before=edition
  edition=-3;build();edition=before
 },collectHome:(plot,legacy)=>{
  homes.push(plot)
  const before=edition
  edition=-2;legacy();edition=before
 }})
 // Overpasses, light masts, cuttings and windbreaks
 for(let s=682;s<zones[4].s-100;s+=52){
  if(crossings.some(x=>abs(x-s)<8)||[744,903,1511,2170].some(x=>abs(x-s)<2))continue
  ob(s,0,5.8,.079,11.62,.079,metal,'cyl')
  ob(s,0,11.64,5.3,.113,.14,metal)
  for(const side of [-1,1]){
   ob(s,side*2.56,11.53,1.34,.181,.41,sunlit)
   const p=at(s,side*2.56);illuminance.add(p.x,11.41,p.z,-271)
  }
 }
 for(let s=294;s<length-246;s+=6+rng()*11){
  if(s>480&&s<600)continue
  for(const side of [-1,1]){
   if(s<420&&side===1)continue
   tree(s,side*(width(s)+2.36+rng()*12),6.2+rng()*10,0)
   if(rng()<.41)tree(s,side*(width(s)+21+rng()*21),10+rng()*10,0)
   if(rng()<.22){
    const p=at(s,side*(103+rng()*87))
    const hill=pick(hillMats),rx=74+rng()*22,rise=18+rng()*37,rz=73+rng()*23
    if(!nearDeck(p,173,79)&&(abs(p.x)>310||abs(p.z+546)>rz+39))woodedHill(hill,p,rx,rise,rz)
   }
  }
 }
 // Real-scale, low-poly street assets and grass are instanced by road section.
 function detail(name,s,d,height,scale=1,angle=0,stretch=1){
  for(const [index,part] of A.fleet[name].entries()){
   const key=name+index
   geom[key]=part.geometry
   const p=at(s,d)
   cell=Math.floor(norm(s)/120)
   const through=s>first&&s<last&&abs(d)<8.45&&(
    name==='hedge'||name==='rock'||name==='grass'&&driveway(gates,s,Math.sign(d),.87))
   reserve(through,()=>put(key,part.material,p.x,height,p.z,scale*stretch,scale,scale,angle-p.h))
  }
 }
 for(const side of [-1,1]){
  for(let s=-224;s<289;s+=15){
   if(intersection(s,12))continue
   const a=side*PI/2
   if(!intersection(s+4,10.4))detail('lamp',s+4,side*14.64,3.8,1,a)
   if(intersection(s-4,9.7))continue
   // The two sides of the boulevard differ: on the right every second planter
   // gives way to a menu board and a parked bicycle.
   const pad=at(s-4,side*13.53),board=side>0&&(s+224)%30===15
   if(board){
    const q=at(s-4.6,13.3),b=at(s-2.6,9.72);paris.board(q.x,.152,q.z,.35-q.h,(s+224)/30|0);paris.bike(b.x,.152,b.z,PI/2+.05-b.h);paris.bollard(b.x-.02,.152,b.z+.52);kit.shadow(b.x,b.z,.5,1.8,0,.166);kit.shadow(q.x,q.z,.9,.6,.35,.166)
    for(let j=0;j<7;j++)rng()
    continue
   }
   detail('planter',s-4,side*13.53,.152,1.18,a)
   kit.shadow(pad.x,pad.z,3.27,1.61,a,.163)
   kit.shadow(pad.x,pad.z,2.51,.973,a,.166)
   for(let j=0;j<7;j++)detail('hedge',s-4.58+j*.189,side*(13.54+.074*sin(j*9)),.582,1.26+rng()*.51,a+j)
   if((s+224)%60===0){
    {const q=at(s-2,side*10.3);paris.bin(q.x,.152,q.z);kit.shadow(q.x,q.z,.62,.62,0,.166)}
    if(!intersection(s+5.9,11.44))kit.bench(side*13.689,.153,at(s+5.9).z,-a)
   }
  }
  for(const s of crosses)detail('cabinet',s+side*15.3,side*11.25,.148,1.85,-side*PI/2)
  for(const s of crosses)for(const k of [-1,1])for(let j=0;j<5;j++){
   const p=at(s+k*(14.9+j*1.45),side*9.72);if(abs(abs(p.x)-9.98)<.2&&j<0)continue
   cell=Math.floor(norm(s)/120);paris.bollard(p.x,.152,p.z);kit.shadow(p.x,p.z,.3,.3,0,.166)
  }
 }
 // Street names on the stone of the corner houses, as in Paris: the name of
 // the street that the wall belongs to, above the reach of a hand.
 const streetNames=['RUE|DES LILAS','RUE|DU CANAL','RUE|DU MARCHÉ']
 for(const q of [...front.walls]){
  const j=crosses.findIndex(s=>abs(-q.z-s)<14);if(j<0||abs(q.x)>24||!town(crosses[j]))continue
  const side=Math.sign(q.x),face=cos(q.turn)>0?1:-1,quarter=j===2?'4e Arrt':'12e Arrt';cell=Math.floor(norm(crosses[j])/120)
  if(q.corner)paris.plaque(side*(abs(q.x)-q.w/2+.66),3.12,q.z+face*.19,q.turn,streetNames[j],quarter)
  else if(abs(abs(q.z+crosses[j])-q.w/2)<10.6&&abs(sin(q.turn))>.9){const e=Math.sign(-crosses[j]-q.z);paris.plaque(q.x-side*.10,4.42,q.z+e*(q.w/2-.62),q.turn,'BOULEVARD|CENTRAL',quarter)}
 }
 // Covers, trench repairs and remains of old paint in the carriageway.
 for(const s of crosses)if(town(s)){
  cell=Math.floor(norm(s)/120)
  const o=(kind,ds,d,ry,sx,sz)=>{const p=at(s+ds,d);paris.decal(kind,p.x,.0125,p.z,ry-p.h,sx,sz)}
  o('cover',-1.2,-4.1,.06);o('chamber',.2,-1.7,PI/2+.03);o('patch',-3.4,-2.2,.05,1.1,1.25);o('fleck',-2.6,-5.3,.5);o('fleck',5.3,2.9,2.2);o('cover',4.4,4.6,1.6);o('chamber',22.3,2.1,.02);o('patch',31,-2.4,1.62,1,1);o('cover',-21.5,1.9,.4);o('patch',-34,2.2,.02,.9,1.3)
 }
 for(let s=-205;s<284;s+=41){if(intersection(s,16))continue;cell=Math.floor(norm(s)/120);const p=at(s,s%2?1.9:-1.9);paris.decal('cover',p.x,.0125,p.z,s)}
 for(let s=333;s<405;s+=1.59)detail('barrier',s,4.52,.006,1,PI/2)
 for(let s=337;s<397;s+=3.48)detail('fence',s,8.2,.03,1,PI/2,3.72)
 const ruralStart=zones[4].s-90
 for(let s=ruralStart;s<length-330;s+=37){
  const d=-width(s)-1.9
  detail('power',s,d,-.12,1.46,PI/2)
 }
 for(let s=312;s<length-255;s+=3.3+rng()*3.5){
  if(s<431||s>480&&s<610)continue
  for(const side of [-1,1]){
   const d=width(s)+.74
   for(let j=0;j<4;j++)detail('grass',s+j*1.05,side*(d+rng()*1.04),-.061,.68+rng()*.91,rng()*PI)
   if(rng()<.5){const x=d+rng()*2,h=1.53+rng()*3.7,a=rng()*PI;if(!parcel(s,side))detail('hedge',s+1.6,side*x,-.13,h,a)}
   if(rng()<.17){const x=d+3+rng()*4,h=1.2+rng()*4,a=rng()*PI;if(!parcel(s,side))detail('rock',s,side*x,-.131,h,a)}
  }
 }
 // Rural stone courses with masonry caps. Use shorter segments through bends.
 const wallCap=mat(0x95836e,.765)
 for(const side of [-1,1]){
  const start=first
  edition=-1
  for(let j=0,s=start;s<length-321;s+=3.08,j++){
   if((j+side*7+18)%11===0)continue
   ob(s,side*5.09,.49,.32,1.1,3.126,masonry)
   ob(s,side*5.09,1.083,.372,.113,3.112,wallCap)
   if(j%4===0){
    ob(s,side*5.09,.617,.476,1.26,.472,masonry)
    ob(s,side*5.09,1.24,.55,.13,.55,wallCap)
   }
  }
  edition=0
  for(const a of houses.filter(h=>h.side===side)){
   reserve(true,()=>detail(a.variant,a.s,a.d,-.07,a.scale,a.angle))
   for(const hedge of a.hedges)detail('hedge',...hedge)
   if(a.treeH)tree(a.s+7,side*7.52,a.treeH,-.05)
  }
  for(const {s,off,variant,trees} of farms.filter(f=>f.side===side)){
   detail(variant,s,side*off,-.055,1.123,side*PI/2)
   for(const t of trees)tree(...t)
   for(let j=-22;j<=22;j+=2.6){
    ob(s+j,side*8.01,.538,.108,1.21,.11,wallCap)
    for(const y of [.51,.982])ob(s+j,side*8.02,y,.071,.106,2.7,roof)
   }
  }
 }
 function beam(m,a,b,r=.04){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz)
  put('box',m,(a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,r,r,l+.006,Math.atan2(dx,dz),-Math.asin(dy/l))
 }
 // Sagging cables between the pole insulators. Avoid stretching over tight turns.
 const cable=mat(0x25231d)
 for(let s=ruralStart;s+37<length-330;s+=37){
  cell=Math.floor(norm(s)/120)
  for(const ds of [-.835,0,.835]){
   const a=at(s,-width(s)-1.9+ds),b=at(s+37,-width(s+37)-1.9+ds)
   const position=t=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:8.33-4*t*(1-t)*.798})
   for(let j=0;j<7;j++)beam(cable,position(j/7),position((j+1)/7),.027)
  }
 }
 // Worksite plant is kept behind the occupied lane and real-scale barrier.
 detail('mini-excavator',335.2,6.83,.015,1,.17)
 detail('mini-excavator',396.76,6.14,.015,.97,2.91)
 for(let s=339;s<395;s+=6){
  const h=3+siteRng()*2.2
  for(let j=0;j<2;j++)ob(s+j*.68,7.19,.355,.266,.69,.266,siteRng()>.5?orange:yellow,'cyl')
  for(let j=0;j<3;j++)ob(s-1.6,7.25,.078+.15*j,1.48,.143,.85,wallCap)
  if(siteRng()<.56)detail('rock',s,10.15,-.13,h,2)
 }
 cell=3
 const point=(s,x,y)=>({x,y,z:-s})
 for(let i=0;i<17;i++){
  const y=1+i*1.9
  for(const z of [381.1,382.9]){
   for(const x of [8.52,10.32])beam(yellow,point(z,x,y-.95),point(z,x,y+.95),.11)
   beam(yellow,point(z,8.52,y-.95),point(z,10.32,y+.95),.081)
   beam(yellow,point(z,10.32,y-.95),point(z,8.52,y+.95),.081)
  }
  for(const x of [8.52,10.32]){
   beam(yellow,point(381.1,x,y-.95),point(382.9,x,y+.95),.082)
   beam(yellow,point(382.9,x,y-.95),point(381.1,x,y+.95),.082)
  }
 }
 for(const x of [8.64,10.2]){
  beam(yellow,point(345,x,32.4),point(397,x,32.4),.15)
  for(let s=345;s<397;s+=1.992){
   beam(yellow,point(s,x,32.4),point(s+.996,9.42,33.94),.082)
   beam(yellow,point(s+1.992,x,32.4),point(s+.996,9.42,33.94),.082)
  }
 }
 beam(yellow,point(345,9.42,33.94),point(397,9.42,33.94),.16)
 beam(yellow,point(382,9.42,33.24),point(382,9.42,39),.221)
 for(const s of [349,363,396])beam(cable,point(382,9.42,39),point(s,9.42,33.88),.063)
 for(let i=0;i<5;i++)ob(395-i*.6,9.42,31.61,1.87,1.62,.52,cement)
 const forestRng=random(12)
 for(let s=432;s<length-328;s+=4+forestRng()*6){
  if(s>502&&s<591)continue
  for(const side of [-1,1]){
   const off=width(s)+46+forestRng()*32
   tree(s,side*off,12+forestRng()*14,-.095)
   if(forestRng()<.37)tree(s+3,side*(off+9),14+forestRng()*17,-.095)
  }
 }
 crossBlocks({paris,kit,front,crown:town110?.crown,wall:render,geom,put,cellAt:s=>{cell=Math.floor(norm(s)/120)},A,paving,orchard,illuminance,cement,pole,metal,roof,sunlit,beam})
 const highway=motorwayDetail({A,zinc,geom,put,cellAt:s=>{cell=Math.floor(norm(s)/120)},illuminance})
 const plots=vignoble({A,geom,put,cellAt:s=>{cell=Math.floor(norm(s)/120)},beam})
 const cellAt=s=>{cell=Math.floor(norm(s)/120)}
 edition=1
 const courts=buildCourts({gates,houses,A,illuminance,put,geom,cellAt})
 edition=2;cell=4
 courts.stats.orchard=installOrchard(homes,courts.facade,put)
 edition=0
 const grow=landscape({scene,A,verge,gates})
 const district=makeDistrict({kit,A,scene,roads,road,paving,geom,put,illuminance,tile,beam,cellAt:u=>{cell=-1-Math.floor(u/100)}})
 utilities({A,geom,put,illuminance,cellAt:s=>{cell=Math.floor(norm(s)/120)},linkAt:u=>{cell=-1-Math.floor(u/100)}})
 const dockVisibility=bikeDocks(scene,illuminance)
 const depthPasses=new Map()
 const snowFilm=settledCover(parked,illuminance)
 const snowMeshes=new Set([geom.benchSlats,geom.hopper0,geom.hopper1,geom.hopper2])

 const groups=[],levels=[]
 for(let [k,chunk] of chunks){
  const group=new T.Group(),ranged=[]
  for(let {geo,m,data,edition:version,shape,inset} of chunk.values()){

   if(displays.attach(group,geo,m,data))continue
   const inst=m.userData.picture?m.userData.picture(shape,data):new T.InstancedMesh(geo,m,data.length)
   if(inset)campusProps.push(inst)
   if(geo.userData.range)ranged.push(inst)
   if(version===-3){
    legacyEdges.push(inst);inst.name='Orchard original edges'
   }else if(Math.abs(version)===2){
    orchardEditions.push([inst,version>0]);inst.name=(version>0?'Orchard ':'Old orchard ')+shape
   }else if(version){decor.push([inst,version>0]);inst.name=(version>0?'Village ':'Legacy ')+shape}
   if(m.userData.ledge||snowMeshes.has(geo)||m===roof||m===cement||m===green)snowFilm.add(inst)
   if(!m.userData.picture)data.forEach((v,i)=>inst.setMatrixAt(i,v))
   if(m===worn){flowMarks.push(inst);inst.name="Promenade directional paint"}
   if(m===standard){oldMarks.push(inst);inst.name="Promenade dashed paint"}
   inst.castShadow=!m.userData.noShadow&&m!==road&&m!==paving&&m!==stripe&&m!==white
   if(m.userData.shadowFoliage){
    if(!depthPasses.has(m)){
     const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.map,alphaTest:m.alphaTest,side:T.DoubleSide})
     depth.onBeforeCompile=m.onBeforeCompile
     depth.customProgramCacheKey=()=>m.userData.shadowFoliage+'-depth'
     depthPasses.set(m,depth)
    }
    inst.customDepthMaterial=depthPasses.get(m)
   }
   inst.receiveShadow=true;if(m===road||m.userData.embedded)inst.layers.set(1);group.add(inst)
  }
  scene.add(group)
  if(ranged.length)levels.push([group,ranged])
  if(typeof k==='object')groups.push([k.s,group,null,!k.arm,k.arm,k.rail])
  else groups.push([k*120+60,group,k<0?boulevard((-1-k)*100+50):null])
  group.userData.at=typeof k==='object'?{s:k.s}:{s:k*120+60,point:k<0?boulevard((-1-k)*100+50):null}
 }
 for(const signal of lights)signal.halo=illuminance.signalGlow(signal.mesh,signal.turn)
 const tint={summer:0xffffff,spring:0xdfffad,autumn:0xffab5f,winter:0xc2c5bd}
 return {blocks:groups.map(g=>g[1]),treeKit:orchard.arbor?{geom,leaves:orchard.arbor.leaves,bark:orchard.arbor.bark,update:orchard.arbor.update}:null,illuminance,meadowStats:grow.stats,courts,displays,lightWalker,crossLight:illuminance.crossLight,streetTrees,lampSources:illuminance.sources,treeImage:A.trees.image,snowStats:snowFilm.stats,vineStats:plots.stats,walls:front.walls,faces,road,roads,ground,wetUniforms,parked,signs,primers,update(sim,weather,far){
  dockVisibility(sim.cfg?.cycleDocks??sim.cycleDocks??false,sim.ego,!!sim.cfg||sim.cycleProfile===1)
  for(const [inst,current] of decor)inst.visible=(sim.courtyards===true)===current
  for(const inst of legacyEdges)inst.visible=sim.orchardDetails!==true
  for(const [inst,current] of orchardEditions)inst.visible=(sim.orchardFronts===true)===current
  const scanned=A.scan&&(sim.cfg?.cityScan??sim.cityScan)===true
  for(const inst of campusProps)inst.visible=!scanned
  wetUniforms.campusActive.value=scanned?1:0
  casting.finish(weather.amberSignals);paris.update(weather)
  wetUniforms.oneLane.value=sim.encounter?.type==='passage'?sim.encounter.station:-500
  wetUniforms.bareLane.value=weather.unmarked?1:0
  const flow=sim.cfg?.flowPaint??sim.flowPaint??false
  for(const band of flowMarks)band.visible=flow
  for(const band of oldMarks)band.visible=!flow
  snowFilm.update(weather.snow)
  district.update(sim,weather);orchard.update(sim,weather);leafFall(weather);plots.update(sim,weather)
  const showFar=sim.cfg?.repeaters??sim.repeaters??false
  for(const [s,g,pt,repeater,arm,rail] of groups){
   if(repeater&&!showFar||arm&&!sim.streetEnds){g.visible=false;continue}
   if(rail){
    const dist2=(rail.x-sim.ego.x)**2+(rail.z-sim.ego.z)**2
    g.visible=!!sim.railYards&&dist2<(rail.detail?67:far+25)**2
    continue
   }
   g.visible=pt?(pt.x-sim.ego.x)**2+(pt.z-sim.ego.z)**2<(far+119)**2:abs(delta(s,sim.ego.s))<far+120&&(sim.ego.u==null||sim.ego.x<far+90)
  }
  // Trees change their level of detail with the distance of the section.
  for(const [group,list] of levels){
   if(!group.visible)continue
   const pt=group.userData.at,near=pt.point?Math.hypot(pt.point.x-sim.ego.x,pt.point.z-sim.ego.z):abs(delta(pt.s,sim.ego.s))
   for(const inst of list){const [from,to]=inst.geometry.userData.range;inst.visible=near>=from&&near<to}
  }
  for(const {c,s} of parked)c.visible=(c.position.x-sim.ego.x)**2+(c.position.z-sim.ego.z)**2<min(132,far)**2
  const lightDay=max(0,min(1,(sin((weather.hour-6)*PI/12)+.14)*3.1))
  for(const {s,i,lamp,sideHead,halo,mesh,repeater} of lights){
   if(repeater){
    mesh.visible=showFar&&abs(delta(s,sim.ego.s))<far+120&&(sim.ego.u==null||sim.ego.x<far+90)
    if(!mesh.visible){halo.visible=false;continue}
   }
   const on=(sideHead?sideSignal:signal)(s,sim.time)===['red','amber','green'][i]
   lamp.color.set(on?[0xff2510,0xff9f0a,0x10ff7d][i]:0x151518)
   // Signal LEDs outshine a sunlit wall. The camera curve keeps the hue.
   if(on&&surfaceUniforms.photoSurface.value)lamp.color.multiplyScalar(2.1+1.7*lightDay)
   halo.visible=on&&lightDay<.94
   if(halo.visible){
    halo.scale.setScalar(1.92+weather.fog*.94+weather.rain*.43)
    halo.material.opacity=(1-lightDay)*(.68+weather.fog*.32)*(surfaceUniforms.photoSurface.value?.09:1)
    halo.material.color.copy(lamp.color)
   }
  }
  roomLights.value=1-lightDay
  front.update(lightDay,surfaceUniforms.photoSurface.value>.5)
  town110?.update(surfaceUniforms.photoSurface.value>.5,weather)
  displays.update(sim.ego)
  highway(lightDay)
  rotary(sim,weather,far,lightDay)
  illuminance.update(sim.ego,weather,lightDay,sim.cars,sim.railYards)
  sunlit.emissiveIntensity=(1-lightDay)*8
  for(const m of roadSigns){
   m.emissiveMap=m.map;m.emissive.set(0xd8efff);m.emissiveIntensity=(1-lightDay)*.084
  }
  for(const m of faces){m.emissiveMap=m.map;m.emissive.set(0xffdca9);m.emissiveIntensity=(1-lightDay)*.023+.008}
  distantSeason.value.set(weather.snow,weather.season==='winter'?1:0)
  if(orchard.arbor)for(const m of leaf)m.visible=surfaceUniforms.photoSurface.value<.5
  for(const m of leaf)m.color.set(tint[weather.season]).lerp(rgbWhite,weather.snow*.58)
  for(const m of hillMats){m.userData.natural??=m.color.clone();m.color.copy(m.userData.natural).lerp(rgbSnow,weather.snow*.79)}
  grow.update(sim,weather,far,scanned)
  treads.update(sim,weather.snow)
  snowCover(weather)
  wetUniforms.roadWeather.value=weather.roadWeather===true?1:0
  wetUniforms.snowAmount.value=weather.snow
  road.roughness=.967-weather.rain*.703
  road.color.set(0x9d9a98).multiplyScalar(1-.46*weather.rain).lerp(rgbSnow,weather.snow*.6)
 }}
}
const rgbWhite=new T.Color(0xffffff),rgbSnow=new T.Color(3.2,3.36,3.5)


