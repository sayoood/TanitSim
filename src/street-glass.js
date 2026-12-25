import * as T from 'three'
import {rearHeader,rearLayer} from './rear-optics.js'
import {lamps,covers,opticHeader,opticLayer,alignFront} from './headlamps.js'
import {alignPlate,alignLamps} from './hatch.js'
import {deposits,filmSize,filmHeader,filmLayer} from './road-film.js'
import {windshields,paneFunctions,panePass} from './windshield.js'
import {axles} from './axles.js'
import {panelNormals,panels,surfaceHeader,surfaceBase,surfaceLayer} from './coachwork.js'
import {vehicles} from './catalog.js'

// Project the real boulevard elevations into two 560 m strips. The
// lower strips contain west and east façades, the upper strips tree proxies.
// The open intersections and sky keep zero opacity.
function elevations(world,stats){
 const c=document.createElement('canvas'),start=performance.now()
 c.width=4096;c.height=512
 const ctx=c.getContext('2d')
 ctx.imageSmoothingQuality='high'
 for(const {x,z,turn,w,h,type} of world.walls){
  if(Math.abs(Math.abs(x)-15.35)>.5||Math.sin(turn)*Math.sign(x)>-.999)continue
  const {image,offset,repeat}=world.faces[type].map
  ctx.save()
  ctx.translate((256-z)*4096/560,x<0?512:384)
  ctx.scale(-Math.sign(x)*4096/560,6.4)
  ctx.drawImage(image,image.width*offset.x,image.height*(1-offset.y-repeat.y),
    image.width*repeat.x,image.height*repeat.y,-w/2,-h-.145,w,h)
  ctx.restore()
  stats.walls++
 }
 const img=world.treeImage
 for(const {x,z,w,h,k} of world.streetTrees){
  ctx.drawImage(img,(k%2)*img.width/2,0,img.width/2,img.height,
    (256-z-w*.62)*4096/560,(x<0?256:128)-h*6.4,w*1.24*4096/560,h*6.4)
 }
 stats.trees=world.streetTrees.length
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace
 stats.bakeMs=performance.now()-start
 for(let w=c.width,h=c.height;;w=Math.max(w>>1,1),h=Math.max(h>>1,1)){
  stats.bytes+=w*h*4
  if(w===1&&h===1)break
 }
 return map
}

// A sky lobe plus a local reflection. Intersect the actual reflected ray
// with the bank of buildings. Clamp the denominator for parallel views,
// and fade before the end of the proxy. Texture filtering blends
// against the transparent border.
const lobe=(separated,projectors)=>`
{
 vec3 wp=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
 float inside=${separated?'localReflections*':''}(1.-smoothstep(10.,14.,abs(wp.x)))*(1.-smoothstep(249.,278.,abs(wp.z+24.)));
 vec3 V=normalize(cameraPosition-wp);
 vec3 N=inverseTransformDirection(normal,viewMatrix);
 vec3 R=reflect(-V,N);
 float east=step(0.,R.x);
 float distanceToWall=(15.35-mix(-wp.x,wp.x,east))/max(.022,abs(R.x));
 vec3 hit=wp+R*distanceToWall;
 vec2 wallUV=vec2((256.-hit.z)/560.,.25*(east+clamp(hit.y/20.,.002,.998)));
 vec4 wall=texture2D(boulevard,wallUV,.42);
 float valid=(1.-smoothstep(57.,109.,distanceToWall))*smoothstep(-.15,.42,hit.y)
            *(1.-smoothstep(17.6,19.8,hit.y))*(1.-smoothstep(272.,280.,abs(hit.z+24.)));
 float day=glossLight.x,haze=glossLight.y,snow=glossLight.z;
 float grazing=pow(1.-clamp(dot(N,V),0.,1.),5.);
 float luma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
 // The scans combine tyres, sheet metal and windows on a single mesh.
 // Use the beltline and dark tints to approximate exposed glazing.
 float band=smoothstep(.83,1.04,wp.y)*smoothstep(.0,.42,.98-N.y);
 float glass=band*(1.-smoothstep(.014,.115,luma));
 float pillar=1.-smoothstep(.049,.10,abs(shell.z-.09));
 glass*=1.-.91*pillar*smoothstep(.48,.78,abs(shell.x));
 float paint=smoothstep(.28,.65,wp.y)*(1.-smoothstep(.59,.79,luma));
 float shiny=max(glass,paint*.36)*(1.-smoothstep(.91,.935,roughnessFactor));
 ${separated?`glass=glazing;
 // A weak clear outer lobe on paint, suppressed on glass and rubber.
 shiny=shellPaint*.123+brightEdge*.135;`:''}
 float upward=smoothstep(-.045,.29,R.y);
 vec3 sky=mix(vec3(.31,.47,.63),vec3(.58,.68,.77),haze)*(.56+.36*upward);
 sky=mix(vec3(.134,.098,.067),sky,day);
 vec3 pavement=mix(vec3(.074,.052,.025),vec3(.145,.148,.156),day)
                 +vec3(.34,.32,.29)*snow*(.39+.61*day);
 if(photoGloss>.5){
  // Panorama of the measured sky, skyline and ground along the real ray.
  sky=textureLod(photoPano,vec2(fract(.5+atan(R.z,R.x)*.15915494),.5+asin(clamp(R.y,-1.,1.))*.31830989),1.4).rgb;
  pavement=sky;
 }
 vec3 env=mix(pavement,sky,upward);
 vec3 facade=mix(vec3(.54,.335,.16)*mix(1.7,.35,smoothstep(2.8,6.,hit.y)),
                 vec3(.79,.76,.72)*(1.-.24*haze),day);
 if(photoGloss>.5)facade=mix(vec3(.30,.205,.125)*mix(1.7,.35,smoothstep(2.8,6.,hit.y)),photoWall,day);
 env=env*(1.-wall.a*valid)+wall.rgb*facade*valid;
 // A second visibility layer intercepts the reflection before the masonry.
 float toTree=(10.5-mix(-wp.x,wp.x,east))/max(.022,abs(R.x));
 vec3 crown=wp+R*toTree;
 vec4 tree=texture2D(boulevard,vec2((256.-crown.z)/560.,.25*(2.+east+clamp(crown.y/20.,.002,.998))),.46);
 float canopy=smoothstep(0.,.4,toTree)*smoothstep(.01,.58,crown.y)*(1.-smoothstep(13.,17.,crown.y))
             *(1.-smoothstep(51.,88.,toTree))*mix(.89,.34,glossLight.w);
 env=env*(1.-canopy*tree.a)+canopy*tree.rgb*mix(vec3(.085,.056,.031),vec3(.41,.44,.49),day);
 // Use the lamps nearest to the ego, including their warm/cool tint.
 vec3 bounce=vec3(0.);
 // The nearest lamps still light the car after it leaves the two wall planes.
 // Only sample sky, pavement and direct lamp lobes outside the original strip.
 float reach=sideLighting*(1.-smoothstep(36.,61.,abs(wp.x)))*
             (1.-smoothstep(249.,278.,abs(wp.z+24.)))*clamp(1.13-1.65*day,0.,1.);
 float outer=max(.0,reach-inside);
 vec3 outside=mix(pavement,sky,upward);
 vec3 deckReflection=vec3(.11);
 #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  if(inDeck>.5)deckReflection=textureCubeUV(envMap,envMapRotation*R,.166).rgb;
 #endif
 if(day<.681 && inside+outer>0.){
  for(int j=0;j<12;j++){
   if(j>=8 && glassCrossLight<.5)break;
   vec4 lamp=glossLamps[j];
   vec3 path=lamp.xyz-wp;
   float d=max(dot(path,path),1.);
   vec3 ray=path*inversesqrt(d);
   float similarity=max(.0,dot(ray,R));
   float power=abs(lamp.w)/d;
   vec3 amber=lamp.w<0.?vec3(.75,.875,1.):vec3(1.13,.633,.175);
   float bloom=pow(similarity,34.)*.22+pow(similarity,276.)*4.45;
   env+=amber*power*bloom*clamp(1.13-1.65*day,0.,1.);
   outside+=amber*power*bloom;
   bounce+=amber*power*(.006+.012*snow)*(.52+.48*max(.0,dot(N,ray)));
  }
  outgoingLight+=bounce*clamp(1.13-1.65*day,0.,1.)*inside*(.3+min(diffuseColor.rgb,vec3(.3)))
   *smoothstep(.02,.17,wp.y)*(1.-smoothstep(.63,.75,luma));
 }
 if(outer>0.){
  // Diffuse bounce from the lit road and a broad skylight lobe.
  float groundView=.5-.5*N.y;
  vec3 reflectedGround=pavement*(.028+.067*groundView);
  vec3 air=sky*(.052+.049*N.y);
  vec3 albedo=mix(diffuseColor.rgb,vec3(.024),glass*.72);
  vec3 surround=(reflectedGround+air+bounce)*(.32+clamp(albedo*2.35,.0,.79));
  outgoingLight+=outer*surround*smoothstep(.03,.25,wp.y);
 }
 vec3 tint=mix(vec3(1.),vec3(.65,.86,.98),glass);
 float reflectance=inside*shiny*(.16+.42*grazing);
 float sideWeight=outer*shiny*(.16+.42*grazing);
 if(outer>0.)outgoingLight=outgoingLight*(1.-reflectance-sideWeight)+tint*(env*reflectance+outside*sideWeight);
 else outgoingLight=mix(outgoingLight,tint*env,reflectance);
 ${separated?`if(photoGloss>.5){
  // Clear lacquer over the pigment: a sharp Fresnel layer and a sun glint.
  float coatP=max(shellPaint,exposed*(1.-max(surround,housing))*(1.-wheel)*smoothstep(.2,.4,y)*.75);
  float coatF=(.042+.958*grazing)*coatP;
  outgoingLight=outgoingLight*(1.-coatF)+mix(outside,env,inside)*coatF;
  #if NUM_DIR_LIGHTS > 0
   vec3 sunL=directLight.direction,halfP=normalize(sunL+normalize(vViewPosition));
   float nhP=clamp(dot(normal,halfP),0.,1.),vhP=clamp(dot(normalize(vViewPosition),halfP),.1,1.);
   float lobeP=nhP*nhP*(.00085-1.)+1.;
   outgoingLight+=directLight.color*coatP*min(70.,.00085/(3.14159265*lobeP*lobeP))*.25/(vhP*vhP)*(.042+.958*pow(1.-vhP,5.))*clamp(dot(normal,sunL)*4.,0.,1.);
  #endif
 }`:''}
 ${separated?surfaceLayer:''}
 ${panePass}
 ${separated?(projectors?opticLayer:'')+rearLayer+filmLayer:''}
}
`
export function streetGlass(world,sky){
 const fittedTrim={value:0},frontOptics={value:0},rearOptics={value:0}
 const residue={value:null},filmLevel={value:0}
 const measured={photoGloss:{value:0},photoPano:{value:null},photoWall:{value:new T.Vector3()}}
 const paneMode={value:0},paneTurn={value:0},inDeck={value:0}
 const cars=new Set(vehicles.map(([id])=>id)),cache=new WeakMap()
 const stats={walls:0,materials:0,bakeMs:0,bytes:0}
 const finishCache=Array.from({length:120},()=>new WeakMap()),localReflections={value:0}
 const sideLighting={value:0},light={value:new T.Vector4()},atlas={value:null}
 let enabled=false,separated=false
 function coated(original,variant,batch){
  const profile=windshields[variant]
  const modern=separated,projectors=frontOptics.value>0
  const pool=modern?finishCache[batch+(projectors?60:0)]:cache
  if(pool.has(original))return pool.get(original)
  const m=original.clone()
  m.glossSource=original;m.separated=modern;m.trimBatch=batch;m.projectors=projectors
  m.rasterSource=original.rasterSource||original
  const key=original.customProgramCacheKey(),prior=original.onBeforeCompile
  m.customProgramCacheKey=()=>key+(projectors?'-front68':modern?'-separated64':'-street-glass')
  m.onBeforeCompile=(shader,renderer)=>{
   prior.call(original,shader,renderer)
   shader.uniforms.paneSky={value:sky}
   shader.uniforms.paneTurn=paneTurn
   shader.uniforms.paneMode=paneMode
   shader.uniforms.inDeck=inDeck
   Object.assign(shader.uniforms,measured)
   const coat=original.userData.coat
   shader.uniforms.coatTint={value:coat?new T.Vector4(...coat,1):new T.Vector4(1,1,1,0)}
   const axle=axles[variant];shader.uniforms.coatAxle={value:new T.Vector3(axle.front,axle.rear,axle.r)}
   shader.uniforms.rimY={value:new T.Vector4(...profile.slice(0,4))}
   shader.uniforms.slopeZ={value:new T.Vector4(...profile.slice(4))}
   shader.uniforms.boulevard=atlas
   shader.uniforms.glossLight=light
   shader.uniforms.sideLighting=sideLighting
   shader.uniforms.glossLamps=world.lampSources
   shader.uniforms.glassCrossLight=world.crossLight
   shader.vertexShader='varying vec3 eyeInCar; varying vec3 shell;\n'+shader.vertexShader.replace('#include <project_vertex>','eyeInCar=(vec4(cameraPosition-modelMatrix[3].xyz,0.)*modelMatrix).xyz; shell=transformed;\n#include <project_vertex>')
   shader.fragmentShader=paneFunctions+'uniform vec4 coatTint; uniform vec3 coatAxle; uniform float inDeck,photoGloss; uniform vec3 photoWall; uniform sampler2D photoPano; uniform sampler2D boulevard; uniform float sideLighting,glassCrossLight; uniform vec4 glossLight; uniform vec4 glossLamps[12]; varying vec3 shell;\n'+
    shader.fragmentShader.replace('#include <opaque_fragment>',lobe(modern,projectors)+'\n#include <opaque_fragment>')
   if(modern){
    if(projectors){
     const [rim,shape]=lamps[variant]
     shader.uniforms.lampEdge={value:new T.Vector4(...rim)}
     shader.uniforms.lampForm={value:new T.Vector4(...shape)}
     shader.uniforms.lampCurve={value:new T.Vector4(...covers[variant][0])}
     shader.uniforms.frontOptics=frontOptics
    }
    shader.uniforms.fittedTrim=fittedTrim
    shader.uniforms.rearOptics=rearOptics
    shader.uniforms.braking={value:Math.floor(batch/5)%2}
    shader.uniforms.blinker={value:[0,1,-1][Math.floor(batch/10)%3]}
    shader.uniforms.runningTail={value:batch>=30?1:0}
    shader.uniforms.residue=residue
    shader.uniforms.filmLevel=filmLevel
    shader.uniforms.depositionSeed={value:new T.Vector2((batch%5)*.419%1,(batch%5)*.713%1)}
    const spec=panels[variant]
    for(const [i,name] of ['rearRim','rearFit','sideRim','tailSpec'].entries())shader.uniforms[name]={value:new T.Vector4(...spec[i])}
    shader.uniforms.localReflections=localReflections
    shader.vertexShader='attribute vec3 panelNormal; varying vec3 carRight, fairN;\n'+shader.vertexShader.replace('#include <project_vertex>','carRight=normalize(modelMatrix[0].xyz);fairN=mat3(modelMatrix)*panelNormal;\n#include <project_vertex>')
    shader.fragmentShader=(projectors?opticHeader:'')+filmHeader+rearHeader+surfaceHeader+shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+surfaceBase)
   }
  }
  pool.set(original,m);stats.materials++
  return m
 }
 function apply(c,braking=false,turn=0,running=false){
  if(!cars.has(c.userData.variant))return
  alignPlate(c,fittedTrim.value>0)
  alignLamps(c,fittedTrim.value>0)
  alignFront(c,frontOptics.value>0)
  const mesh=c.children[0],m=mesh.material
  const g=mesh.geometry
  if(separated&&!g.attributes.panelNormal){
   const n=panelNormals(g.attributes.position.array,g.attributes.normal.array,g.index.array)
   g.setAttribute('panelNormal',new T.BufferAttribute(n,3,true))
   stats.panelBytes=(stats.panelBytes??0)+n.byteLength
  }
  // Share the shader program. Only the small sets of lamp uniforms differ.
  const signals=(braking?5:0)+(turn===1?10:turn===-1?20:0)+(running?30:0)
  const batch=Math.abs(c.userData.finishId??0)%5+(fittedTrim.value?signals:0)
  if(enabled&&(!m.glossSource||m.separated!==separated||separated&&(m.trimBatch!==batch||m.projectors!==(frontOptics.value>0))))mesh.material=coated(m.glossSource||m,c.userData.variant,batch)
  if(!enabled&&m.glossSource)mesh.material=m.glossSource
 }
 return {stats,apply,update(w,day,haze,turn,parking=false,photo=null){
  measured.photoGloss.value=photo?1:0
  if(photo){measured.photoPano.value=photo.pano;measured.photoWall.value.fromArray(photo.wall)}
  inDeck.value=parking?1:0
  paneTurn.value=turn
  paneMode.value=w.windscreen===true?1:0
  separated=w.coachwork===true
  fittedTrim.value=separated&&w.fittedTrim===true?1:0
  rearOptics.value=fittedTrim.value&&w.rearOptics===true?1:0
  frontOptics.value=fittedTrim.value&&w.frontOptics===true?1:0
  filmLevel.value=separated&&w.roadFilm?(w.roadFilm===2?1:.64)*(1-.56*(w.rain??0)):0
  if(filmLevel.value&&!residue.value){
   const t=new T.DataTexture(deposits(),filmSize,filmSize,T.RedFormat)
   t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
   t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
   t.needsUpdate=true;residue.value=t
  }
  localReflections.value=w.streetReflections===true?1:photo?.9:0
  if(world.displays&&!world.displays.reflection.value){
   if(!atlas.value)atlas.value=elevations(world,stats)
   world.displays.reflection.value=atlas.value
  }
  if(!enabled&&!w.streetReflections&&!separated)return
  enabled=w.streetReflections===true||separated
  if(enabled&&!atlas.value)atlas.value=elevations(world,stats)
  sideLighting.value=w.sideLighting===true?1:0
  light.value.set(day,haze,w.snow,w.season==='winter'?1:0)
  for(const {c} of world.parked)apply(c)
 }}
}
