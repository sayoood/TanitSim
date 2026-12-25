import * as T from 'three'
import {exposedSurface} from './exposure-grid.js'

// Sun, lamps, tone mapping and calibrated sensors all see the same material.
// The snow is a film. No surface displacement or extra geometry is introduced.
export function settledCover(parked,illuminance){
 const amount={value:0},finishes=new Map(),swaps=[]
 let active=false
 const stats={bodies:0,types:0,bytes:0,materials:0}
 function coat(material,body=false){
  stats.materials++
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+(body?'-parkedSnow':'-ledgeSnow')
  material.onBeforeCompile=(shader,renderer)=>{
   prior.call(material,shader,renderer)
   shader.uniforms.streetSnow=amount
   const vars='varying vec3 driftP; varying vec3 driftSlope;\n'
   shader.vertexShader=vars+(body?'attribute float snowSky;\n':'')+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 snowPoint=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     snowPoint=instanceMatrix*snowPoint;
    #endif
    driftP=(modelMatrix*snowPoint).xyz;
    driftSlope=vec3(inverseTransformDirection(normalize(transformedNormal),viewMatrix).y,${body?'snowSky':'1.'},modelMatrix[3].z);
    #include <project_vertex>`)
   shader.fragmentShader=vars+`
    uniform float streetSnow;
    float flake(vec2 p){
     vec3 k=fract(vec3(p.xyx)*vec3(.11369,.13787,.11399));
     k+=dot(k,k.yzx+19.19);
     return fract((k.x+k.y)*k.z);
    }
    float drift(vec2 p){
     vec2 t=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     return mix(mix(flake(t),flake(t+vec2(1.,0.)),f.x),
                mix(flake(t+vec2(0.,1.)),flake(t+vec2(1.,1.)),f.x),f.y);
    }
    `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    if(streetSnow>.0 && driftSlope.x>.04){
     vec2 ground=driftP.xz+driftP.y*vec2(.31,.53);
     float patchiness=drift(ground*3.13);
     float grain=drift(ground*24.15);
     float depth=streetSnow;
     float ready=driftSlope.x+.137*(patchiness-.5)+.058*(grain-.5);
     ${body?`
      // Parked cars have different exposure durations. Keep the tyres clear.
      depth*=.66+.48*flake(vec2(sign(driftP.x),driftSlope.z));
      ready*=smoothstep(.59,.82,driftP.y)*smoothstep(.33,.86,driftSlope.y);
     `:''}
     float threshold=${body?'max(.391,1.077-.717*depth)':'1.04-.9*depth'};
     float cover=smoothstep(threshold-.086,threshold+.143,ready)*smoothstep(.0,.42,depth);
     vec3 powder=vec3(.727,.801,.89)*(.87+patchiness*.135+grain*.08);
     diffuseColor.rgb=mix(diffuseColor.rgb,powder,cover);
     roughnessFactor=mix(roughnessFactor,.939,cover);
     metalnessFactor*=1.-cover;
    }`)
  }
 }
 // Defer cloning until all the daylight hooks have been attached. In the
 // dry case the original material, program and opaque sort order stay intact.
 function add(object,role='ledge'){
  if(!object.material.isMeshStandardMaterial)return
  swaps.push({object,role,original:object.material})
 }
 function finish(original,role){
  const body=role==='parked'
  let cache=finishes.get(original)
  if(!cache){cache=new Map();finishes.set(original,cache)}
  if(cache.has(role))return cache.get(role)
  const material=original.clone()
  // The optical film changes neither geometry nor cutout opacity.
  // Keep the original depth material and its ordering across weather changes.
  material.rasterSource=original
  const prior=original.onBeforeCompile,key=original.customProgramCacheKey()
  if(body&&illuminance){
   illuminance.affect(material,'parked')
   const light=material.onBeforeCompile
   material.onBeforeCompile=(shader,renderer)=>{
    light.call(material,shader,renderer)
    prior.call(original,shader,renderer)
   }
  }else material.onBeforeCompile=prior
  material.customProgramCacheKey=()=>key+'-'+role
  coat(material,body);cache.set(role,material)
  return material
 }
 for(const {c} of parked){
  const body=c.children[0],g=body.geometry
  add(body,'parked')
  if(!g.attributes.snowSky){
   const openness=exposedSurface(g.attributes.position,g.index)
   g.setAttribute('snowSky',new T.BufferAttribute(openness,1,true))
   stats.types++;stats.bytes+=openness.byteLength
  }
  stats.bodies++
 }
 return {add,stats,update(snow){
  amount.value=Math.min(1,Math.max(0,snow||0))
  const covered=amount.value>0
  if(covered===active)return
  active=covered
  for(const {object,role,original} of swaps)object.material=covered?finish(original,role):original
 }}
}
