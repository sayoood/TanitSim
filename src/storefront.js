import * as T from 'three'
import {hasPendants,globeY,detailBand,cut,height,span,upperPlane,trades,palette,storefront,panes} from './display-case.js'
import {texture} from './models.js'

function enamel(){
 return texture((c,w,h)=>{
  const W=w/2,H=h/12
  for(const [k,names] of trades.entries())for(const [j,label] of names.entries()){
   const i=k*3+j
   c.save();c.translate(i%2*W,Math.floor(i/2)*H)
   c.fillStyle='#'+palette[k].toString(16).padStart(6,'0')
   c.fillRect(0,0,W,H)
   c.fillStyle=k===7?'#104f37':k===6?'#ebede4':'#f1deb2'
   c.font='bold 72px '+([1,5,6].includes(k)?'Arial':'Georgia')
   c.textAlign='center'
   c.fillText(label,W/2,88,W-142)
   for(const x of [36,W-36]){
    c.beginPath();c.arc(x,H/2,6,0,Math.PI*2);c.fill()
   }
   c.restore()
  }
 },2048,1536)
}

function carpentry(atlas,day){
 const m=new T.MeshStandardMaterial({vertexColors:true,map:atlas})
 const names={value:enamel()}
 m.customProgramCacheKey=()=> 'joinery74'
 m.onBeforeCompile=shader=>{
  shader.uniforms.shops=names
  shader.uniforms.shopDay=day
  const common='varying vec4 stock; varying float signSlot; varying vec3 shopPos;\n'
  shader.vertexShader=common+'attribute vec4 finish;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   stock=finish;
   shopPos=position;
   #ifdef USE_INSTANCING
    float address=dot(instanceMatrix[3].xz,vec2(.2931,.6493));
    signSlot=floor(fract(address)*3.);
   #else
    signSlot=0.;
   #endif
   #include <begin_vertex>`)
  shader.fragmentShader=common+'uniform sampler2D shops;uniform float shopDay;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    if(stock.x>15.5){
     float panel=3.*floor(stock.x-15.5)+floor(signSlot+.5);
     vec2 cell=vec2(mod(panel,2.),11.-floor(panel*.5));
     diffuseColor*=texture2D(shops,(cell+.02+vMapUv*.96)/vec2(2.,12.));
    }else if(stock.x>-.5){
     diffuseColor*=texture2D(map,vMapUv);
    }else if(stock.x< -1.5){
     // Tooling on each actual spine, faded below pixel resolution.
     float u=vMapUv.x,b=vMapUv.y;
     float width=max(.002,fwidth(b));
     float dy=min(abs(b-.12),abs(b-.81));
     float band=1.-smoothstep(.012,.012+width,dy);
     float stamp=(1.-smoothstep(.018,.018+width,abs(b-.67)))*step(abs(u-.5),.31);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.56,.201),
            max(stamp,band)*(1.-smoothstep(.04,.16,width)));
     diffuseColor.rgb*=.59+.41*smoothstep(.0,.115,min(u,1.-u));
    }`)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=stock.y;')
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=stock.z;')
   .replace('#include <opaque_fragment>',`
    float room=1.-smoothstep(-.48,.06,shopPos.z);
    float x=abs(shopPos.x);
    float y=shopPos.y;
    float dx=min(min(abs(x-1.73),abs(x-3.54)),abs(x-4.91));
    float pool=1./(1.+dx*dx*4.);
    float night=1.-shopDay;
    float lux=stock.w;
    // Local wash under the pendant row, then the narrow shelf strips.
    // These face-local light terms avoid hundreds of scene lights.
    float inside=1.-smoothstep(-.15,.045,shopPos.z);
    float strip=fract((y-.823)/.405);
    float lit=inside*(.095+night*.49)*(.42+pool);
    float shelf=inside*step(.81,y)*step(y,2.85)*step(.96,x)*step(shopPos.z,-.69);
    lit+=shelf*mix(.09,.54,night)*strip*strip;
    vec3 fill=mix(vec3(1.,.823,.598),vec3(1.,.634,.319),night);
    vec3 warm=diffuseColor.rgb*fill*(lux*(1.+night*1.35)+lit);
    warm+=inside*night*vec3(.118,.05,.016)*(.12+pool*pool)*smoothstep(.3,2.7,y);
    if(stock.x>15.5)warm+=diffuseColor.rgb*fill*night*.415;
    if(lux>1.)warm=diffuseColor.rgb*lux*(1.+night*1.9);
    outgoingLight=outgoingLight*(1.-room*.69)+warm;
    #include <opaque_fragment>`)
 }
 return m
}

function glass(reflection,day){
 const m=new T.MeshBasicMaterial({transparent:true,opacity:.22,depthWrite:false})
 m.userData.noShadow=true
 m.customProgramCacheKey=()=> 'retail-glass74'
 m.onBeforeCompile=shader=>{
  shader.uniforms.shopStreet=reflection;shader.uniforms.shopDay=day
  const vary='varying vec3 wp,wallNormal,shopRay;varying vec4 pane;\n'
  shader.vertexShader=vary+'attribute vec4 finish;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 X=instanceMatrix[0].xyz,Y=instanceMatrix[1].xyz;
   wallNormal=instanceMatrix[2].xyz;
   wp=(instanceMatrix*vec4(position,1.)).xyz;
   vec3 ray=wp-cameraPosition;
   shopRay=vec3(dot(ray,X)/dot(X,X),dot(ray,Y)/dot(Y,Y),dot(ray,wallNormal));
   pane=vec4(position,finish.x);`)
  shader.fragmentShader=vary+'uniform sampler2D shopStreet;uniform float shopDay;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 N=normalize(wallNormal);
   vec3 V=normalize(cameraPosition-wp);
   vec3 R=reflect(-V,N);
   float graze=pow(1.-clamp(dot(N,V),0.,1.),5.);
   float east=step(0.,R.x);
   float t=(15.35-mix(-wp.x,wp.x,east))/max(.02,abs(R.x));
   vec3 hit=wp+R*t;
   vec2 lookup=vec2((256.-hit.z)/560.,.25*(east+clamp(hit.y/20.,.002,.998)));
   vec4 wall=texture2D(shopStreet,lookup,.5);
   float valid=(1.-smoothstep(65.,132.,t))*smoothstep(-.16,.36,hit.y)
        *(1.-smoothstep(17.,20.,hit.y))*(1.-smoothstep(270.,280.,abs(hit.z+24.)));
   float local=(1.-smoothstep(.1,.4,abs(N.z)))*step(.01,t);
   vec3 outside=mix(vec3(.096,.115,.126),vec3(.39,.5,.61),smoothstep(.005,.45,R.y));
   outside=mix(outside,wall.rgb*.92,wall.a*local*valid);
   // Near-side street trees move faster in the reflection than the far wall.
   float treeT=(abs(wp.x)-10.5)/max(.02,abs(R.x));
   vec3 leaf=wp+treeT*R;
   vec4 tree=texture2D(shopStreet,vec2((256.-leaf.z)/560.,.25*(3.-east+clamp(leaf.y/20.,.002,.998))),.23);
   float canopy=local*(1.-smoothstep(16.,18.,abs(wp.x)))*smoothstep(.1,.6,treeT)
     *smoothstep(.03,.38,leaf.y)*(1.-smoothstep(14.,17.,leaf.y))*(1.-smoothstep(29.,50.,treeT));
   outside=mix(outside,tree.rgb*vec3(.51,.61,.57),tree.a*canopy);
   outgoingLight=outside*vec3(.86,.95,1.)*mix(.032,1.,shopDay);
   diffuseColor.a=.198+.57*graze;
   // Light scattering on the glass. Intersect the actual sightline with
   // the pendant plane in bay space. Applies only to lamp-equipped bays.
   vec2 p=pane.xy+shopRay.xy*((.354+pane.z)/max(.001,-shopRay.z));
   vec2 d=vec2(min(abs(abs(p.x)-1.82),abs(abs(p.x)-4.37)),p.y-${globeY});
   float spread=1./(1.+24.*dot(d,d));
   float halo=step(.5,pane.w)*step(.0,pane.z)*spread*mix(.78,.076,shopDay);
   outgoingLight+=vec3(1.,.51,.116)*halo;
   diffuseColor.a=clamp(diffuseColor.a+halo*.37,0.,.9);
   #include <opaque_fragment>`)
 }
 return m
}

export function displays(geom,put,atlas){
 const reflection={value:null},day={value:1}
 const solid=carpentry(atlas,day),windows=glass(reflection,day)
 geom.shopWindows=panes()
 geom.shopGlobes=panes(true)
 const types=new Map(),tiers=[],stats={shops:0,types:Array(8).fill(0),triangles:0,vertices:0,meshBytes:0}
 for(let i=0;i<8;i++){
  geom['upper'+i]=upperPlane(i)
  const source=geom['shop'+i]=storefront(i)
  types.set(source,[source,storefront(i,1),storefront(i,2)])
  for(const g of types.get(source)){
   stats.vertices+=g.attributes.position.count
   stats.triangles+=g.index.count/3
   stats.meshBytes+=g.index.array.byteLength+Object.values(g.attributes).reduce((a,v)=>a+v.array.byteLength,0)
  }
 }
 function bay(type,x,z,turn,w,h){
  const high=h*cut[type]
  put('shop'+type,solid,x,.145,z,w/span,high/height,1,turn)
  put(hasPendants(type)?'shopGlobes':'shopWindows',windows,x,.145,z,w/span,high/height,1,turn)
  stats.shops++;stats.types[type]++
  return high
 }
 // Keep each chunk's visibility rules. All cameras and the depth pass use
 // the same deterministic detail band based on the ego pose for this tick.
 function attach(group,geo,m,data){
  if(m!==solid)return false
  const bands=types.get(geo).map((g,level)=>{
   const mesh=new T.InstancedMesh(g,m,data.length)
   mesh.castShadow=level<2;mesh.receiveShadow=true
   mesh.count=0;mesh.visible=false
   group.add(mesh)
   return mesh
  })
  tiers.push({group,bands,data,levels:new Int8Array(data.length).fill(-1)})
  return true
 }
 function update(ego){
  for(const {group,bands,data,levels} of tiers){
   if(!group.visible)continue
   let dirty=false
   for(let i=0;i<data.length;i++){
    const a=data[i].elements
    const d2=(ego.x-a[12])**2+(ego.z-a[14])**2
    const level=detailBand(d2)
    if(levels[i]!==level){levels[i]=level;dirty=true}
   }
   if(!dirty)continue
   for(const mesh of bands)mesh.count=0
   for(let i=0;i<data.length;i++){
    const mesh=bands[levels[i]]
    mesh.setMatrixAt(mesh.count++,data[i])
   }
   for(const mesh of bands){
    mesh.visible=mesh.count>0
    if(!mesh.visible)continue
    mesh.instanceMatrix.needsUpdate=true
    mesh.computeBoundingSphere()
   }
  }
 }
 return {stats,bay,day,reflection,attach,update}
}

