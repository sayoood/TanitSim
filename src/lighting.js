import * as T from 'three'
import {bayGrid} from './frontage.js'
import {texture} from './models.js'
import {rearIntensity} from './road-response.js'
import {lampWeight} from './lamp-fade.js'
import {clamp} from './sim.js'

// Shape the headlamp cutoff in world space for every material using the stock chunk.
const getSpot='getSpotLightInfo( spotLight, geometryPosition, directLight );'
T.ShaderChunk.lights_fragment_begin=T.ShaderChunk.lights_fragment_begin.replace(getSpot,getSpot+
 // Suppress rays immediately underneath the bumper. The projection is
 // evaluated in world space so the falloff follows the car on every camera.
 ' { float elev=inverseTransformDirection(directLight.direction,viewMatrix).y; float nearRay=max(0.,elev-.023); directLight.color *= (.024+.976*smoothstep(-.032,.026,elev))/(1.+182.*nearRay*nearRay); }')
const glow=texture((c,w,h)=>{
 const falloff=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
 for(const [r,a] of [[0,1],[.009,1],[.016,.972],[.037,.648],[.083,.372],[.18,.214],[.36,.119],[.65,.033],[1,0]])falloff.addColorStop(r,'rgba(255,255,255,'+a+')')
 c.fillStyle=falloff;c.fillRect(0,0,w,h)
},128,128)

export function lighting(scene){
 const lamps=[],materials=new Set()
 let site=null,pool=[]
 const uniforms={
  lampOrigin:{value:new T.Vector4()},
  movers:{value:Array.from({length:6},()=>new T.Vector4())},
  // Lamps from the middle: ahead or behind, to the side. A motorcycle has one in its middle, an articulated lorry is long.
  moverForm:{value:Array.from({length:6},()=>new T.Vector2(2.03,.68))},
  sources:{value:Array.from({length:12},()=>new T.Vector4(0,0,0,0))},
  crossLight:{value:0},dark:{value:0},damp:{value:0},settledSnow:{value:0},orchardWear:{value:0},
  // The photographic mode replaces these three by measured lamp light.
  lampWarm:{value:new T.Vector3(1.13,.633,.175)},lampCold:{value:new T.Vector3(.75,.875,1.)},lampPower:{value:1},photoLit:{value:0}
 }
 const burning=new T.SpriteMaterial({map:glow,transparent:true,opacity:.8,color:0xffb64f,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
 const cold=burning.clone();cold.color.set(0xd0e5ff)
 function add(x,y,z,power=1,rail=false){
  const light=new T.Vector4(x,y,z,power)
  const flare=new T.Sprite(power<0?cold:burning)
  flare.position.set(x,y-.038,z);flare.visible=false;flare.scale.setScalar(4.62)
  scene.add(flare);lamps.push({light,flare,dist:0,rail})
 }
 // A separate, depth-tested optical halo faces the approach. Its light
 // follows the exact same signal material as the lens, even on a seek.
 const signalPlanes=new T.PlaneGeometry(1,1)
 function signalGlow(lamp,turn){
  const m=new T.MeshBasicMaterial({map:glow,transparent:true,opacity:.65,color:0xffffff,
   depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  const obj=new T.Mesh(signalPlanes,m)
  obj.position.copy(lamp.position)
  obj.rotation.y=turn
  obj.translateZ(.079)
  obj.visible=false
  scene.add(obj)
  return obj
 }
 function affect(m,type='ordinary',facade=0){
  if(materials.has(m))return
  materials.add(m)
  const previous=m.onBeforeCompile
  const receiver=type==='walker'||type==='housing'
  const cache=receiver?m.customProgramCacheKey():''
  m.customProgramCacheKey=()=>type+facade+'-lit4'+cache
  m.onBeforeCompile=(shader,renderer)=>{
   previous.call(m,shader,renderer)
   Object.assign(shader.uniforms,uniforms)
   const common='varying vec3 worldP; varying vec2 faceUV; varying vec2 cellXZ;\n'
   shader.vertexShader=common+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 worldV=vec4(transformed,1.);
    cellXZ=modelMatrix[3].xz;
    #ifdef USE_INSTANCING
     worldV=instanceMatrix*worldV;
     cellXZ=instanceMatrix[3].xz;
    #endif
    faceUV=uv;
    worldP=(modelMatrix*worldV).xyz;
    #include <project_vertex>`)
   shader.fragmentShader=common+`
    uniform vec4 sources[12];
    uniform vec4 movers[6];uniform vec2 moverForm[6];
    uniform vec4 lampOrigin;
    uniform float dark,crossLight,lampPower,photoLit;
    uniform vec3 lampWarm,lampCold;
    uniform float damp,settledSnow,orchardWear;
    float pickLight(vec2 cell){
     vec3 k=fract(vec3(cell.xyx)*vec3(.11369,.13787,.11399));
     k+=dot(k,k.yzx+19.19);
     return fract((k.x+k.y)*k.z);
    }
    `+shader.fragmentShader
   const architecture=type==='window'?windowEmission(facade):''
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(dark>.003${receiver?' && crossLight>.5':''}){
     vec3 streetRadiance=vec3(0.);
     vec3 nDir=inverseTransformDirection(normal,viewMatrix);
     vec3 eyeDir=normalize(cameraPosition-worldP);
     ${type==='reflector'?`
      // The return lobe peaks toward the actual ego headlamps. Cab and
      // rear sensors see different illumination from an overhead viewer.
      vec2 relative=worldP.xz-lampOrigin.xy;
      float lead=dot(relative,lampOrigin.zw);
      float lateral=abs(dot(relative,vec2(-lampOrigin.w,lampOrigin.z)));
      vec3 r=vec3(lampOrigin.x,.69,lampOrigin.y)-worldP;
      vec3 toward=normalize(r);
      float backscatter=pow(clamp(dot(toward,eyeDir),0.,1.),54.);
      float grazing=smoothstep(.04,.77,dot(nDir,toward));
      float range=smoothstep(0.,3.2,lead)/(1.+dot(r,r)*.00057);
      float beam=(1.-smoothstep(1.7+.17*abs(lead),4.4+.55*abs(lead),lateral))*
          (1.-smoothstep(.85+.07*abs(lead),3.7+.20*abs(lead),worldP.y-.69));
      // Black print and black film send nothing back.
      streetRadiance+=vec3(.95,.98,1.)*diffuseColor.rgb*smoothstep(.012,.075,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)))*(2.5*backscatter+.12)*grazing*range*beam;
     `:''}
     for(int i=0;i<12;i++){
      vec4 source=sources[i];
      if(source.w==0.)break;
      vec3 deltaL=source.xyz-worldP;
      float d2=dot(deltaL,deltaL);
      if(d2>1375.||deltaL.y<0.)continue;
      vec3 lightDir=deltaL*inversesqrt(max(d2,.001));
      float cone=smoothstep(.116,.72,lightDir.y);
      ${type==='trunk'?'cone=max(cone,.32);':''}
      float atten=abs(source.w)*cone/(d2+1.);
      ${type==='trunk'?'atten=min(atten,mix(2.38,1.15,photoLit));':''}
      float cosI=max(0.,dot(nDir,lightDir));
      vec3 lambert=diffuseColor.rgb*cosI;
      ${receiver?`
       // The traffic signal body and clothed silhouette receive direct
       // warm light above and a soft contribution from the pavement below.
       float up=max(0.,nDir.y);
       float bounce=mix(.062,.211,settledSnow)*(.81-.52*nDir.y);
       lambert=diffuseColor.rgb*(.56*cosI+bounce)+vec3(.0019+.003*up);
       atten=min(atten,2.1);
      `:''}
      vec3 color=(source.w<0.?lampCold:lampWarm)*lampPower;
      ${type==='road'?`
       vec3 halfVector=normalize(eyeDir+lightDir);
       float nh=clamp(dot(nDir,halfVector),0.,1.);
       float f=.024+.976*pow(1.-clamp(dot(eyeDir,halfVector),0.,1.),5.);
       float wetGlint=9.*pow(nh,87.)+46.*pow(nh,521.);
       lambert+=vec3(cosI*f*mix(.196*pow(nh,9.),wetGlint,damp));
      `:''}
      streetRadiance+=color*lambert*atten;
     }
     ${type==='road'||type==='mark'||receiver?`
     ${type==='road'?'':'if(crossLight>.5)'}
     for(int j=0;j<6;j++){
      vec4 vehicle=movers[j];
      if(vehicle.w<.1)break;
      vec2 axis=vec2(sin(vehicle.z),-cos(vehicle.z));
      vec2 local=worldP.xz-vehicle.xy;
      float u=dot(axis,local),v=dot(vec2(-axis.y,axis.x),local);
      vec2 form=moverForm[j];
      if(u>46.+form.x||u< -9.97-form.x||abs(v)>18.)continue;
      float facing=step(0.,u);
      float lead=abs(u)-form.x;
      float lampX=abs(v)-form.y;
      float arc=max(.03,lead*mix(.83,.37,facing));
      float shape=smoothstep(-.4,.08,lead)*(1.-smoothstep(.2*arc,arc+.7,abs(lampX)));
      vec3 tint=mix(vec3(.8,.041,.013)*vehicle.w,vec3(.785,.9,1.),facing);
      // The light fades out. Until 0.119 it ended in a straight line on the road 31 m ahead.
      float rangeAtten=(1.-smoothstep(mix(5.,24.,facing),mix(9.97,46.,facing),lead))/(1.+lead*lead*.042+lampX*lampX*.16);
      vec3 incident=normalize(vec3(-sign(u)*axis.x*lead+axis.y*sign(v)*lampX,.686,-sign(u)*axis.y*lead-axis.x*sign(v)*lampX));
      vec3 hv=normalize(incident+eyeDir);
      float glossy=pow(clamp(dot(nDir,hv),0.,1.),42.);
      ${receiver?`
       // Approximate vertical dipped-beam falloff and a broader reflected
       // lobe from the ground. Keep upper bodies below headlight intensity.
       float height=worldP.y-.686;
       float cut=1.-smoothstep(-.095,.13,height/max(.5,lead));
       vec3 towards=normalize(vec3(incident.x,-height/max(.5,lead),incident.z));
       float lit=max(0.,dot(nDir,towards));
       float wrap=(.04+.18*settledSnow)*(.7-.42*nDir.y);
       streetRadiance+=tint*shape*rangeAtten*diffuseColor.rgb*mix(.35,2.15,facing)*(lit*cut+wrap);
      `:`
       streetRadiance+=tint*shape*rangeAtten*(diffuseColor.rgb*mix(.28,2.4,facing)+glossy*damp*1.6);
      `}
     }`:''}
     ${receiver?`
      // The ground-facing side of the material receives more of this fill.
      streetRadiance+=diffuseColor.rgb*mix(vec3(.067,.043,.028),vec3(.226,.194,.165),settledSnow)*(.86-.34*nDir.y);
     `:''}
     outgoingLight+=streetRadiance*dark${type==='parked'?'*mix(smoothstep(.0,.32,settledSnow),1.,photoLit)':''};
     ${architecture}
    }
    #include <opaque_fragment>
   `)
  }
 }
 function photographic(on,sodium=false){
  uniforms.photoLit.value=on?1:0;uniforms.lampPower.value=on?.34:1
  // Mixed neutral-white LED and residual sodium, as a camera balances it.
  if(on&&sodium){uniforms.lampWarm.value.set(1.42,.615,.085);uniforms.lampCold.value.set(1.36,.62,.10)}
  else if(on){uniforms.lampWarm.value.set(1.02,.70,.37);uniforms.lampCold.value.set(.93,.90,.80)}
  else{uniforms.lampWarm.value.set(1.13,.633,.175);uniforms.lampCold.value.set(.75,.875,1.)}
 }
 // Lamps of a second world: [x,y,z,power]. Null returns to the first one.
 function useSite(list){
  if(!list){site=null;for(const p of pool)p.visible=false;return}
  site=list.map(l=>({light:new T.Vector4(...l),dist:0}))
  while(pool.length<28){const f=new T.Sprite(burning);f.visible=false;scene.add(f);pool.push(f)}
  for(const l of lamps)l.flare.visible=false
 }
 function update(e,w,day,cars,railYards){
  const photo=uniforms.photoLit.value
  const darkness=clamp(1.13-day*1.65+.18*w.rain,0,1)
  uniforms.lampOrigin.value.set(e.x+2.2*Math.sin(e.h),e.z-2.2*Math.cos(e.h),Math.sin(e.h),-Math.cos(e.h))
  // In the second world the lamps always reach people, not only on request.
  uniforms.crossLight.value=w.crossLight===true||site?1:0
  uniforms.orchardWear.value=w.orchardWear===true?1:0
  uniforms.dark.value=darkness;uniforms.damp.value=w.rain;uniforms.settledSnow.value=w.snow
  if(darkness<.003){
   for(const lamp of lamps)lamp.flare.visible=false
   for(const p of pool)p.visible=false
   return
  }
  const moving=cars.map(a=>[a,(a.x-e.x)**2+(a.z-e.z)**2]).filter(a=>a[1]<85**2).sort((a,b)=>a[1]-b[1])
  uniforms.movers.value.forEach((v,i)=>{
   const a=moving[i]?.[0]
   if(a)v.set(a.x,a.z,a.h,rearIntensity(a,w)*(a.vehicle?.3:1)),uniforms.moverForm.value[i].set(...(a.rig?[8.2,.92]:a.vehicle?[.95,0]:[2.03,.68]))
   else v.w=0
  })
  burning.opacity=darkness*(photo?.02+.16*w.fog+.04*w.rain:.973+.21*w.rain+.55*w.fog)
  cold.opacity=darkness*(photo?.02+.13*w.fog+.03*w.rain:.757+.17*w.rain+.31*w.fog)
  if(site){
   for(const l of site)l.dist=(l.light.x-e.x)**2+(l.light.z-e.z)**2+(l.light.y-(e.body?.y??0)-7)**2
   site.sort((a,b)=>a.dist-b.dist)
   pool.forEach((f,i)=>{const l=site[i];f.visible=l?.dist<32000;if(!f.visible)return;f.material=l.light.w<0?cold:burning;f.position.set(l.light.x,l.light.y-.06,l.light.z);const s=photo?(.9+2.6*w.fog+.7*w.rain)*(1+Math.sqrt(l.dist)*.012):Math.min(17,7.35+Math.sqrt(l.dist)*.078)*(1+.36*w.fog);f.scale.set(s,s*1.12,1)})
   uniforms.sources.value.forEach((v,i)=>{const l=site[i];if(l?.dist<16900){v.copy(l.light);v.w*=lampWeight(l.dist,site[11]?.dist??16900)}else v.w=0})
   return
  }
  for(const entry of lamps){
   const {light,flare}=entry
   if(entry.rail&&!railYards){entry.dist=Infinity;flare.visible=false;continue}
   entry.dist=(light.x-e.x)**2+(light.z-e.z)**2
   flare.visible=entry.dist<32000
   const size=photo?(.9+2.6*w.fog+.7*w.rain)*(1+Math.sqrt(entry.dist)*.012):Math.min(17,7.35+Math.sqrt(entry.dist)*.078)*(1+.36*w.fog)
   flare.scale.set(size,size*1.12,1)
   if(entry.rail)flare.scale.multiplyScalar(.35)
  }
  lamps.sort((a,b)=>a.dist-b.dist)
  uniforms.sources.value.forEach((v,i)=>{
   const l=lamps[i]
   if(l?.dist<16900){
    v.copy(l.light)
    if(w.crossLight)v.w*=lampWeight(l.dist,lamps[11]?.dist??16900)
   }
   else v.w=0
  })
 }
 return {add,affect,update,useSite,signalGlow,photographic,uniforms,has:m=>materials.has(m),sources:uniforms.sources,crossLight:uniforms.crossLight}
}

function windowEmission(type){
 const [first,step,wide,count,base,dy,high,floors]=bayGrid[type]
 return `
  vec2 pane=(faceUV-vec2(${first},${base}))/vec2(${step},${dy});
  vec2 id=floor(pane+.5);
  vec2 uv=abs(pane-id);
  float unit=pickLight(id+.4*floor(cellXZ));
  float windowMask=(1.-smoothstep(${wide/step-.02},${wide/step+.02},uv.x))*
   (1.-smoothstep(${high/dy-.018},${high/dy+.018},uv.y));
  windowMask*=step(0.,id.x)*step(id.x,${count-1}.0)*step(0.,id.y)*step(id.y,${floors-1}.0);
  windowMask*=smoothstep(.007,.03,uv.x)*(1.-.7*smoothstep(.25,.36,uv.y));
  vec3 bulb=mix(vec3(1.,.51,.17),vec3(.65,.798,1.),smoothstep(.83,.94,unit));
  float luma=dot(diffuseColor.rgb,vec3(.23,.66,.11));
  float interior=windowMask*step(.795,unit)*(.079+1.12*luma)*(.37+unit);
  outgoingLight+=bulb*dark*interior;
  float shop=smoothstep(.048,.066,faceUV.y)*(1.-smoothstep(.238,.256,faceUV.y));
  shop*=smoothstep(.045,.1,faceUV.x)*(1.-smoothstep(.896,.966,faceUV.x));
  outgoingLight+=shop*dark*vec3(1.,.684,.46)*(.01+diffuseColor.rgb*1.18);
 `
}
