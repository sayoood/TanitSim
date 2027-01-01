// Shadows of the sun in two steps, build 0.121. Until 0.120 they ended 48 m
// beside the car. Now a second, coarser map reaches 192 m.
//
// Both maps lie side by side in one picture. So no material needs another
// texture (the ground of the large map uses nearly all that a graphics card
// allows), and the place in the far map follows from the place in the near one.
// Both grids stand still in the world: they move in steps of one far texel, so
// edges do not creep while the car drives.
//
// Three.js calls updateMatrices once per viewport: first far, then near, so the
// matrix that the materials get is the near one, as before.
import * as T from 'three'
import {cloudGLSL,sunCloud} from './cloud-shadow.js'
export const NEAR=48,RATIO=4,FAR=NEAR*RATIO
const nearDepth=[1,240],farDepth=[-260,520]
const f=v=>v.toFixed(6)
// The ordinary soft filter of Three.js, on a part of the picture. All places are read with a fixed level of
// detail: only then may a graphics card leave out the branch that is not needed (without, it works out both).
const functions=`
 float sunSees( sampler2D map, vec2 uv, float z ) { return step( z, unpackRGBAToDepth( textureLod( map, uv, 0. ) ) ); }
 float sunTap( sampler2D map, vec2 p, vec2 base, float size, float z, float rim ) {
  vec2 all = vec2( textureSize( map, 0 ) );
  vec2 q = clamp( p * size + .5, vec2( rim ), vec2( size - rim ) );
  vec2 f = fract( q ), uv = ( base + q - f - .5 ) / all, d = 1. / all;
  #define SUN( x, y ) sunSees( map, uv + d * vec2( x, y ), z )
  float s = ( SUN( 0., 0. ) + SUN( 1., 0. ) + SUN( 0., 1. ) + SUN( 1., 1. )
   + mix( SUN( -1., 0. ), SUN( 2., 0. ), f.x ) + mix( SUN( -1., 1. ), SUN( 2., 1. ), f.x )
   + mix( SUN( 0., -1. ), SUN( 0., 2. ), f.y ) + mix( SUN( 1., -1. ), SUN( 1., 2. ), f.y )
   + mix( mix( SUN( -1., -1. ), SUN( 2., -1. ), f.x ), mix( SUN( -1., 2. ), SUN( 2., 2. ), f.x ), f.y ) ) / 9.;
  #undef SUN
  return s;
 }
 // Four places instead of sixteen: from 48 m on that is as fine as a picture shows it.
 float sunFarTap( sampler2D map, vec2 p, vec2 base, float size, float z ) {
  vec2 all = vec2( textureSize( map, 0 ) ), q = clamp( p * size - .5, vec2( 1. ), vec2( size - 2. ) ), f = fract( q ), uv = ( base + q - f + .5 ) / all, d = 1. / all;
  return mix( mix( sunSees( map, uv, z ), sunSees( map, uv + vec2( d.x, 0. ), z ), f.x ), mix( sunSees( map, uv + vec2( 0., d.y ), z ), sunSees( map, uv + d, z ), f.x ), f.y );
 }
 // slope: tangent of the angle between the surface and the light, for the coarse map.
 float getSunShadow( sampler2D map, vec2 mapSize, float intensity, float bias, float radius, vec4 coord, float slope ) {
  float wide = float( textureSize( map, 0 ).x ) - mapSize.x, sunlit = 1.;
  #ifndef SHADOWMAP_TYPE_PCF_SOFT
  return getShadow( map, mapSize, intensity, bias, radius, coord );   // another renderer with another filter
  #else
  vec2 away = abs( coord.xy - .5 );float rim = max( away.x, away.y );
  if ( wide < 2. ) { if ( rim <= .5 && coord.z + bias <= 1. ) sunlit = mix( 1., sunTap( map, coord.xy, vec2( 0. ), mapSize.x, coord.z + bias, -1. ), intensity ); }
  else {
  float near = 1., far = 1., part = smoothstep( .455, .495, rim );
  if ( part < 1. && coord.z <= 1. ) near = sunTap( map, coord.xy, vec2( 0. ), mapSize.x, coord.z + bias, 2. );
  if ( part > 0. && rim < ${f(RATIO/2)} ) {
   vec2 p = .5 + ( coord.xy - .5 ) / ${f(RATIO)};
   float z = ( ${f(nearDepth[0]-farDepth[0])} + coord.z * ${f(nearDepth[1]-nearDepth[0])} - ${f(2*FAR)} / wide * 1.7 * min( slope, 7. ) - .06 ) / ${f(farDepth[1]-farDepth[0])};
   if ( z < 1. ) far = mix( sunFarTap( map, p, vec2( mapSize.x, 0. ), wide, z ), 1., smoothstep( ${f(RATIO*.455)}, ${f(RATIO*.495)}, rim ) );
  }
  sunlit = mix( 1., mix( near, far, part ), intensity );
  }
  return sunlit;
  #endif
 }
`
const plainCall='getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )'
{
 const C=T.ShaderChunk,begin=C.lights_fragment_begin
 if(!begin.includes(plainCall))throw Error('Three.js changed its sun shadow')
 C.lights_fragment_begin=begin.replace(plainCall,'getSunShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ], sqrt( max( 0., 1. - sunSlope * sunSlope ) ) / max( .05, sunSlope ) )')
  .replace('getDirectionalLightInfo( directionalLight, directLight );',`getDirectionalLightInfo( directionalLight, directLight );
  float sunSlope = abs( dot( geometryNormal, directLight.direction ) );
  #if UNROLLED_LOOP_INDEX == 0
   if ( sunCloud.w > 0. ) sunShare = sunLeft( cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz, inverseTransformDirection( directLight.direction, viewMatrix ) );
   directLight.color *= sunShare;
  #endif`)
 // Inside the guard of the shadow functions, behind getShadow.
 const pars=C.shadowmap_pars_fragment,at=pars.lastIndexOf('#endif');C.shadowmap_pars_fragment=pars.slice(0,at)+functions+pars.slice(at)
 C.lights_pars_begin+=cloudGLSL
 // A plain object is shared by all copies of a material's values, so one change reaches every material.
 for(const k of ['lambert','phong','standard','physical','toon'])T.ShaderLib[k].uniforms.sunCloud={value:sunCloud}
}
/** GLSL: turns a place in the near map (0..1) into one in the shared picture. */
export const nearInAtlas='directionalLightShadows[0].shadowMapSize/vec2(textureSize(directionalShadowMap[0],0))'

// Road users in the far map. One texel there is 19 cm wide, and a car of the library has up to twenty parts:
// one plain body per car, all in two draw calls, throws the same shadow.
const outline=points=>{   // side view, z and y as shares of length and height, front at -z, closed around; one unit wide
 const p=[],put=(x,[z,y])=>p.push(x,y,z),n=points.length
 for(let i=0;i<n;i++){const a=points[i],b=points[(i+1)%n];put(-.5,a);put(-.5,b);put(.5,b);put(-.5,a);put(.5,b);put(.5,a);if(i>0&&i<n-1){put(.5,points[0]);put(.5,a);put(.5,b);put(-.5,points[0]);put(-.5,b);put(-.5,a)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));return g
}
const BODY=[[0,.14],[-.5,.14],[-.5,.50],[-.24,.60],[-.08,.97],[.02,1],[.30,.98],[.46,.66],[.5,.56],[.5,.14]],BLOCK=[[0,.12],[-.5,.12],[-.5,1],[.5,1],[.5,.12]]
function plainCars(scene,most=600){
 const make=points=>{const m=new T.InstancedMesh(outline(points),new T.MeshBasicMaterial({side:T.DoubleSide}),most);m.castShadow=true;m.frustumCulled=m.visible=m.matrixAutoUpdate=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m);return m}
 const car=make(BODY),block=make(BLOCK),size=new T.Matrix4(),place=new T.Matrix4(),away=[]
 return {
  show(list){
   car.count=block.count=0
   for(const {o,l,w,h} of list){
    if(l){const m=w<1.2||h>1.95?block:car;if(m.count>=most)continue;m.setMatrixAt(m.count++,place.multiplyMatrices(o.matrixWorld,size.makeScale(w<1.2?.45:w,h,l)))}
    if(o.visible){o.visible=false;away.push(o)}}
   for(const m of [car,block]){m.visible=m.count>0;m.instanceMatrix.needsUpdate=true}
  },
  hide(){for(const o of away)o.visible=true;away.length=0;car.visible=block.visible=false}
 }
}

/** Is copy i of a shape 1.8 m long, 45 cm wide and 15 cm high? */
function isLarge(o,i){
 const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox()
 const e=o.instanceMatrix.array,{min:a,max:b}=g.boundingBox,d=[b.x-a.x,b.y-a.y,b.z-a.z];i*=16
 const s=[0,1,2].map(k=>Math.hypot(e[i+k*4],e[i+k*4+1],e[i+k*4+2])*d[k]).sort((p,q)=>p-q)
 return s[2]>=1.8&&s[1]>=.45&&Math.abs(e[i+1])*d[0]+Math.abs(e[i+5])*d[1]+Math.abs(e[i+9])*d[2]>=.15
}
/** Is one of the copies large? Worked out again only when the copies change. */
const copies=new WeakMap()
function largeCopy(o){
 const v=o.instanceMatrix.version,was=copies.get(o);if(was&&was.v===v&&was.n===o.count)return was.yes
 let yes=false;for(let i=0;i<o.count&&!yes;i++)yes=isLarge(o,i)
 copies.set(o,{v,n:o.count,yes});return yes
}
/** Outlines for the far map of the first town. Each block there has dozens of simple shapes with many copies: together
 *  they are one shape, made when the block is first needed, and again when one of its parts is switched on or off. */
export function blockOutlines(){
 const known=new Map(),material=new T.MeshBasicMaterial({side:T.DoubleSide}),M=new T.Matrix4(),P=new T.Vector3()
 const simple=o=>o.isInstancedMesh&&o.castShadow&&!o.customDepthMaterial&&!o.geometry.userData.range&&(o.geometry.index??o.geometry.attributes.position).count<=180
 return function*(blocks){
  for(const block of blocks){
   if(!block.visible)continue
   let b=known.get(block);if(!b){known.set(block,b={parts:block.children.filter(simple),key:null,mesh:null});for(const o of b.parts)o.userData.fine=true}
   const key=b.parts.map(o=>o.visible?o.count+'.'+o.instanceMatrix.version:'').join()
   if(key!==b.key){
    b.key=key;if(b.mesh){b.mesh.removeFromParent();b.mesh.geometry.dispose();b.mesh=null}
    const p=[]
    for(const o of b.parts)if(o.visible){
     const at=o.geometry.attributes.position,ix=o.geometry.index,n=(ix??at).count;o.updateMatrix()
     for(let i=0;i<o.count;i++)if(isLarge(o,i)){o.getMatrixAt(i,M);M.premultiply(o.matrix);for(let k=0;k<n;k++){P.fromBufferAttribute(at,ix?ix.getX(k):k).applyMatrix4(M);p.push(P.x,P.y,P.z)}}
    }
    if(p.length){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));const m=b.mesh=new T.Mesh(g,material);m.castShadow=true;m.visible=m.matrixAutoUpdate=false;m.name='far shadow';block.add(m);m.updateMatrixWorld(true)}
   }
   if(b.mesh)yield b.mesh
  }
 }
}
/** Only what is large enough for the coarse map goes into it: no wheels, no people, no thin posts, nothing flat on the ground. */
export function farCaster(o){
 const g=o.geometry;if(o.userData.fine||o.isSkinnedMesh)return false;if(!g.boundingSphere)g.computeBoundingSphere()
 return o.isInstancedMesh?largeCopy(o):g.boundingSphere.radius*o.matrixWorld.getMaxScaleOnAxis()>=1.4
}
/** Gives a sun its second map. road: the road users that are there as {o,l,w,h}; without l they are too small for the far map. rough: hidden outlines for the far map only, in place of everything marked userData.fine. */
export function widen(sun,scene,road=()=>[],rough=()=>[]){
 const s=sun.shadow,plain=s.updateMatrices,state={on:false,near:0,farSize:2048},cars=plainCars(scene),lent=[]
 // A camera of its own for each map. Three.js sends a projection to the card only when the program or the camera object
 // changes: with one camera for both, the first things of the near map were drawn with the projection of the far one.
 const nearCamera=s.camera,farCamera=nearCamera.clone()
 const frame=(half,[near,far],dx,dy)=>{Object.assign(s.camera,{left:-half+dx,right:half+dx,bottom:-half+dy,top:half+dy,near,far});s.camera.updateProjectionMatrix()}
 const wide=new T.Frustum();wide.intersectsObject=function(o){
  return farCaster(o)&&T.Frustum.prototype.intersectsObject.call(this,o)
 }
 const single=[new T.Vector4(0,0,1,1)],own=s._frustum
 s.updateMatrices=function(light,port=0){
  const coarse=state.on&&port===0;s.camera=coarse?farCamera:nearCamera
  if(!state.on){plain.call(s,light);state.beforeNear?.();return}
  // Steps of one far texel, counted from the middle of the world.
  frame(1,nearDepth,0,0);s._frustum=own;plain.call(s,light)
  const step=2*FAR/state.farSize,e=s.camera.matrixWorldInverse.elements,fit=v=>-v-Math.floor(-v/step)*step
  const dx=fit(-e[12]),dy=fit(-e[13])
  frame(coarse?FAR:NEAR,coarse?farDepth:nearDepth,dx,dy);if(coarse)s._frustum=wide
  plain.call(s,light)
  if(coarse){state.beforeFar?.();cars.show(road());for(const o of rough()){o.visible=true;lent.push(o)}}else{cars.hide();for(const o of lent)o.visible=false;lent.length=0;state.beforeNear?.()}
 }
 /** mapSize: side of the near map. Without a far map everything is as in 0.120. */
 return {state,set(on,mapSize){
  const side=Math.min(2048,mapSize||2048);if(state.on===on&&state.near===mapSize&&s.mapSize.x===mapSize)return
  state.on=on;state.near=mapSize;state.farSize=side;s.mapSize.set(mapSize,mapSize)
  const k=side/(mapSize||1);s._viewports=on?[new T.Vector4(1,0,k,k),new T.Vector4(0,0,1,1)]:single;s._viewportCount=s._viewports.length;s._frameExtents.set(on?1+k:1,1)
  if(!on){s._frustum=own;frame(NEAR,nearDepth,0,0)}
  s.map?.dispose();s.map=null
 }}
}
