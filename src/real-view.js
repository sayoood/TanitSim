// The picture of a filmed street: world of Gaussians, sky, looks (weather, light, season), real road users, reflections for added cars.
// Everything is drawn with camera colours. Meshes of TaniWorld are lit by the filmed street itself: a small cube picture of it is taken while driving.
import * as T from 'three'
import {readWorld,realSplats} from './real-splats.js'
import {cleanShare,floorFor,covered,glowAt,recorded,filmed,unfilmed,aloft,astray,turned,parting,aside,atTime,bring} from './real-world.js'
import {realSolid} from './real-solid.js'
import {parseDetail,passing,realDetail,realPlate} from './real-detail.js'
import {realLight} from './real-light.js'
import {loadHouses} from './real-houses.js'
const {sin,cos,abs,min,max,hypot,exp,ceil,PI}=Math,clamp=(v,l,h)=>max(l,min(h,v))
// How much of the film's fine structure fits to a look (1 = all).
const FINE={snow:.6}
// look: [colour set and sky, wet road, snow on ground, haze, haze colour, lamps on, falling rain, falling snow, sunlight]
const SKYLIGHT=new T.Vector3(.6,.8,.95)
export const LOOKS={
 filmed:{name:'As filmed'},clear:{name:'Clear winter day',sun:1,clouds:.7,at:[60,21,.8]},gold:{name:'Low sun',sun:1,clouds:.8,at:[240,7,.62]},sun:{name:'Summer noon',style:'sun',sun:1,clouds:1,at:[60,44,.85]},evening:{name:'Evening',style:'evening',stones:.8},night:{name:'Night',style:'night',stones:1.2,lamps:1,dark:1},
 rain:{name:'Heavy rain',style:'rain',stones:1.2,wet:1,haze:.0022,hazeHue:[.47,.49,.53],rain:.85,dim:.6},snow:{name:'Snow',style:'snow',haze:.0028,hazeHue:[.88,.9,.93],snow:.7,cover:.92},
 fog:{name:'Dense fog',haze:.045,hazeHue:[.76,.78,.80]},autumn:{name:'Autumn',style:'autumn'}
}
const load=url=>new T.TextureLoader().loadAsync(url).then(t=>{t.colorSpace=T.NoColorSpace;t.wrapS=T.RepeatWrapping;t.minFilter=T.LinearFilter;t.generateMipmaps=false;return t})
const valueAt=({t,v},x)=>{let a=0,b=t.length-1;if(x<=t[0])return v[0];if(x>=t[b])return v[b];while(b-a>1){const m=(a+b)>>1;t[m]<=x?a=m:b=m}return v[a]+(v[b]-v[a])*(x-t[a])/((t[b]-t[a])||1)}
// Outside the filmed seconds the filmed movement goes on, forwards and backwards.
const again=(q,t)=>{const a=q[0],L=q[q.length-1]-a;if(L<.2)return a;const m=(((t-a)%(2*L))+2*L)%(2*L);return a+(m>L?2*L-m:m)}
export function realStage(renderer,scene){
 let grainPicture=null;new T.TextureLoader().loadAsync(new URL('../public/road-grain.jpg',import.meta.url).href).then(t=>{t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=renderer.capabilities.getMaxAnisotropy();grainPicture=t},()=>{})
 const root=new T.Group();root.name='real';root.visible=false;scene.add(root)
 const bones=realSolid(scene)
 let film=null,filming=false,detail=null,houses=null,parts={},othersReady=Promise.resolve() // parts: what of the street has arrived
 let id=null,splat=null,data=null,loading=null,skies={},exact=false,shots=0
 const black=new T.DataTexture(new Uint8Array([140,150,160,255]),1,1);black.needsUpdate=true
 // ---- sky: two maps that can be mixed, always around the eye
 const dome=new T.Mesh(new T.SphereGeometry(1200,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,toneMapped:false,fog:false,uniforms:{a:{value:black},b:{value:black},k:{value:0},gain:{value:new T.Vector3(1,1,1)},lift:{value:new T.Vector3},haze:{value:new T.Vector4(0,0,0,0)},linear:{value:0}},
  vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
  fragmentShader:`uniform sampler2D a,b;uniform float k,linear;uniform vec3 gain,lift;uniform vec4 haze;varying vec3 d;
void main(){vec3 e=normalize(d);float u=atan(e.x,-e.z)/6.2831853+.5,v=.5+asin(clamp(e.y,-1.,1.))/3.14159265;vec3 c=mix(textureLod(a,vec2(u,v),0.).rgb,textureLod(b,vec2(u,v),0.).rgb,k);c=max(c*gain+lift,0.);c=mix(c,haze.rgb,clamp(haze.w*exp(-max(e.y,0.)*2.2),0.,1.));if(linear>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));gl_FragColor=vec4(c,1.);}`}))
 dome.frustumCulled=false;dome.renderOrder=-10;root.add(dome);dome.onBeforeRender=r=>{dome.material.uniforms.linear.value=r.getRenderTarget()&&!splat?.mesh.userData.encoded?1:0;dome.material.uniformsNeedUpdate=true}
 // ---- changed light: the filmed picture is drawn aside, then every pixel gets the new light (real-light.js)
 const relight=realLight(renderer);root.add(relight.quad);let rules=null,lampPlate=null,lampScene=null,filmPlate=null,changed=false,casting=null
 /** Reads looks.bin: rules of 12 numbers for every look. */
 function readRules(buf){const h=new Uint32Array(buf,0,2);if(h[0]!==0x534b4f4c)throw Error('No looks');const head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,h[1])));return {...head,at:8+h[1],buf,tables:new Map()}}
 function table(look){
  if(!rules?.looks.includes(look))return null;let t=rules.tables.get(look);if(t)return t;const n=rules.count,wd=1536,ht=ceil(n/512),a=new Uint16Array(wd*ht*4);a.set(new Uint16Array(rules.buf,rules.at+rules.looks.indexOf(look)*n*24,n*12));t=new T.DataTexture(a,wd,ht,T.RGBAFormat,T.HalfFloatType);t.internalFormat='RGBA16F';t.minFilter=t.magFilter=T.NearestFilter;t.needsUpdate=true;while(rules.tables.size>1){const [k,o]=rules.tables.entries().next().value;o.dispose();rules.tables.delete(k)}rules.tables.set(look,t);return t
 }
 // Two looks at once (evening into night, by the clock): rules and sky are mixed on the graphics card, only when the share changes.
 const half={rules:null,sky:null},mixer=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{a:{value:null},b:{value:null},f:{value:0},none:{value:false}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D a,b;uniform float f;uniform bool none;void main(){ivec2 p=ivec2(gl_FragCoord.xy);gl_FragColor=mix(none?vec4(1.,0.,0.,0.):texelFetch(a,p,0),texelFetch(b,p,0),f);}'})
 const mixScene=new T.Scene();{const q=new T.Mesh(new T.PlaneGeometry(2,2),mixer);q.frustumCulled=false;mixScene.add(q)}const mixEye=new T.Camera()
 // a: null = the rule that changes nothing.
 function between(what,none,b,f,type,format){
  const a=none??b,wd=a.image.width,ht=a.image.height,key=[none?.uuid,b.uuid,f].join();let t=half[what];if(t&&(t.width!==wd||t.height!==ht)){t.dispose();t=null}
  if(!t){t=half[what]=new T.WebGLRenderTarget(wd,ht,{type,depthBuffer:false,generateMipmaps:false,minFilter:a.minFilter,magFilter:a.magFilter});if(format)t.texture.internalFormat=format;t.texture.colorSpace=T.NoColorSpace;t.texture.wrapS=a.wrapS;t.texture.wrapT=a.wrapT;t.key=''}
  if(t.key!==key){t.key=key;mixer.uniforms.a.value=a;mixer.uniforms.b.value=b;mixer.uniforms.f.value=f;mixer.uniforms.none.value=!none;const old=renderer.getRenderTarget(),tone=renderer.toneMapping;renderer.toneMapping=T.NoToneMapping;renderer.setRenderTarget(t);renderer.render(mixScene,mixEye);renderer.setRenderTarget(old);renderer.toneMapping=tone}
  return t.texture
 }
 const skyOf=L=>L.to&&skies[L.style]&&skies[L.to]?between('sky',skies[L.style],skies[L.to],L.f,T.UnsignedByteType):skies[L.style]??skies.filmed
 /** The look with everything the clock adds: two looks, lamps, sun. */
 function lookOf(R){
  const L=LOOKS[R.look]??LOOKS.filmed;if(!R.follow)return L
  const o={...L},n=LOOKS[R.to];if(n?.style&&R.f>0&&rules?.looks.includes(n.style)){Object.assign(o,{to:n.style,f:R.f,dark:R.f>.4?1:0,stones:(L.stones??1)+((n.stones??1)-(L.stones??1))*R.f})}
  if(R.dusk>0&&rules?.looks.includes('evening'))Object.assign(o,{style:'evening',dusk:R.dusk,stones:(L.stones??1)+(.8-(L.stones??1))*R.dusk});else if(o.style&&o.at&&R.part<1)o.part=R.part
  if(R.lamps)o.lamps=1;o.glow=R.lamps?.3+.7*(R.f??0):0;return o
 }
 const target=(t,w,h,o)=>{if(t&&t.width===w&&t.height===h)return t;t?.dispose();return new T.WebGLRenderTarget(w,h,o)}
 /** What is drawn next: 'plain' the street with its look, 'film' only as filmed (for the light pass), 'pass' the finished picture. */
 function show(what){
  const D=dome.material.uniforms,on=what==='pass';splat.mesh.visible=!on;if(houses)houses.mesh.visible=!on&&api.bodies;dome.visible=!on;relight.quad.visible=on;if(on&&detail)detail.group.visible=false;splat.mesh.userData.encoded=what==='film';if(detail)detail.group.userData.encoded=what==='film';D.k.value=what==='film'||!changed?0:now.k;heads.visible=what!=='film'&&headsOn;for(const g of [glows])g.visible=what!=='film'
  let m=what!=='film'&&changed&&now.style?rules?.whole[now.style]:null;if(m&&now.to)m=m.map((v,i)=>v+(rules.whole[now.to][i]-v)*now.f);const share=now.dusk??now.part;if(m&&share!=null)m=m.map((v,i)=>(i%4?0:1)*(i<9?1:0)+(v-(i%4?0:1)*(i<9?1:0))*share);splat.rule(m,now.k)
 }
 let headsOn=false;const glows=new T.Group();root.add(glows)
 // ---- burning lamps: street lamps, head lamps and tail lamps, with the glow a camera sees around them
 // blending adds in the coded colours of the screen, so the picture of the glow has its own colours: nearly white inside, coloured outside
 const ring=(core,inside,glow)=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64),s=(o,q,a)=>r.addColorStop(o,`rgba(${q},${a})`);s(0,inside,1);s(core,inside,1);s(core*1.5,glow,.52);s(core*2.6,glow,.20);s(.55,glow,.05);s(1,glow,0);g.fillStyle=r;g.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
 const glowMat=[[.06,'255,226,176','255,150,58'],[.09,'255,252,242','225,228,255'],[.13,'255,70,48','255,26,16'],[.17,'255,120,96','255,30,20']].map(q=>new T.SpriteMaterial({map:ring(...q),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false})),bulbs=[]
 function shine(sim,on,e){
  let n=0;const eye={x:e.x,y:(e.body?.y??0)+1.4,z:e.z},own=eyeAt.y>-1e5?eyeAt:eye,put=(x,y,z,size,m,near=0)=>{let s=bulbs[n];if(!s){s=new T.Sprite(glowMat[0]);s.renderOrder=2;bulbs.push(s);glows.add(s)}s.material=glowMat[m];const f=near?near/max(near,hypot(own.x-x,own.y-y,own.z-z)):0,g=near?{x:x+(own.x-x)*f,y:y+(own.y-y)*f,z:z+(own.z-z)*f,size:1}:glowAt({x,y,z},eye);s.position.set(g.x,g.y,g.z);s.scale.setScalar(size*g.size);s.visible=true;n++}
  // a lamp shines to one side: seen from beside or behind the car there is no glow (0 to 1)
  const own_=(x,y,z)=>({x:own.x-x,y:own.y-y,z:own.z-z}),facing=(v,dx,dz)=>{const q=max(0,min(1,((v.x*dx+v.z*dz)/max(.3,hypot(v.x,v.y,v.z))-.12)/.35));return q*q*(3-2*q)}
  if(on){for(const s of data.scene.lamps??[])if(hypot(s.x-e.x,s.z-e.z)<180)put(s.x,s.y,s.z,4.2,0)
   for(const u of sim.cars){if(u.kind==='cyclist'||u.parked||u.still||u.hidden||u.realId==null||hypot(u.x-e.x,u.z-e.z)>120)continue;const own=natural(u),a=own?u:{l:u.l,w:u.w,brake:u.brake,...(eased(sim,u)??{x:u.x,z:u.z,h:u.h,ground:u.ground})},sn=sin(a.h),c=cos(a.h),l=(a.l??4.5)/2,w=(a.w??1.8)/2-.22,y=a.ground??0,to=(own?e.x-a.x:eyeAt.y>-1e5?eyeAt.x-a.x:e.x-a.x)*sn-(own?e.z-a.z:eyeAt.y>-1e5?eyeAt.z-a.z:e.z-a.z)*c,spots=own?null:api.lampsOf?.(u);if(spots){for(const p of to>0?spots.front:spots.rear){const x=a.x+p[0]*c-p[2]*sn,z=a.z+p[0]*sn+p[2]*c,f=facing(own_(x,y+p[1],z),to>0?sn:-sn,to>0?-c:c);if(f>0)put(x,y+p[1],z,(to>0?1.6:a.brake?1.05:.8)*f,to>0?1:a.brake?3:2,.3)}continue}for(const s of [-1,1])to>0?put(a.x+(l+.05)*sn+s*w*c,y+.68,a.z-(l+.05)*c+s*w*sn,own?2.6:1.9,1):put(a.x-(l+.05)*sn+s*w*c,y+.86,a.z+(l+.05)*c+s*w*sn,(a.brake?1.7:1.4)*(own?1:.62),a.brake?3:2)}}
  for(let i=n;i<bulbs.length;i++)bulbs[i].visible=false
 }
 // ---- light for meshes: the street around the car, one side per picture
 const cube=new T.WebGLCubeRenderTarget(96,{type:T.HalfFloatType,generateMipmaps:false}),sides=new T.CubeCamera(.4,1500,cube),pmrem=new T.PMREMGenerator(renderer);let env=null,side=0,envAt=new T.Vector3(1e9,0,0),envLook=''
 // The camera cut the bright sky off at white, so as a lamp it is too weak and not blue enough: it gets its strength back before it lights the meshes. A grey sky was not cut off and stays.
 // SKYLIGHT: from filmed cars against their models in the same views (real/README.md)
 const bright=new T.WebGLCubeRenderTarget(96,{type:T.HalfFloatType,generateMipmaps:false}),lens=new T.OrthographicCamera(-1,1,1,-1,0,1),lift=new T.ShaderMaterial({uniforms:{from:{value:null},face:{value:new T.Matrix3},more:{value:SKYLIGHT}},depthTest:false,depthWrite:false,toneMapped:false,vertexShader:'varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform samplerCube from;uniform mat3 face;uniform vec3 more;varying vec2 u;void main(){vec3 d=face*vec3(u,1.);vec3 c=textureCube(from,d).rgb;float m=max(c.r,max(c.g,c.b)),up=normalize(d).y;gl_FragColor=vec4(c*(1.+more*smoothstep(.62,.95,m)*smoothstep(.02,.12,up)),1.);}'}),quad=new T.Mesh(new T.PlaneGeometry(2,2),lift);quad.frustumCulled=false
 const FACES=[[0,0,-1,0,-1,0,1,0,0],[0,0,1,0,-1,0,-1,0,0],[1,0,0,0,0,1,0,1,0],[1,0,0,0,0,-1,0,-1,0],[1,0,0,0,-1,0,0,0,1],[-1,0,0,0,-1,0,0,0,-1]] // right, up and forward of the six sides as WebGL stores them
 const under=new T.Vector3,upright=new T.Vector3(0,1,0),axes=[new T.Vector3,new T.Vector3,new T.Vector3],turned2=new T.Matrix4 // the road below our car and the direction away from it: this plane mirrors when it is wet
 // the camera as the wet road mirrors it. Its picture stands on its head: the road reads it from below (1.-y in the shaders)
 const mirrored=cam=>{mirrorCam.copy(cam);const p=mirrorCam.position.setFromMatrixPosition(cam.matrixWorld);p.addScaledVector(upright,-2*v.copy(p).sub(under).dot(upright));axes.forEach((a,i)=>{a.setFromMatrixColumn(cam.matrixWorld,i);a.addScaledVector(upright,-2*a.dot(upright));if(i===1)a.negate()});mirrorCam.quaternion.setFromRotationMatrix(turned2.makeBasis(...axes));mirrorCam.updateMatrixWorld()}
 const wetPlate=new T.WebGLRenderTarget(960,540,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),mirrorCam=new T.PerspectiveCamera()
 function takeSide(p,all=false){
  sides.position.copy(p);sides.updateMatrixWorld(true)
  if(sides.coordinateSystem!==renderer.coordinateSystem){sides.coordinateSystem=renderer.coordinateSystem;sides.updateCoordinateSystem()}
  const old=renderer.getRenderTarget(),keep=splat.mesh.geometry.instanceCount,fine=detail?.group.visible;show('plain');if(detail)detail.group.visible=false
  for(let i=all?0:side;i<(all?6:side+1);i++){renderer.setRenderTarget(cube,i);renderer.clear();renderer.render(root,sides.children[i])}
  renderer.setRenderTarget(old);splat.mesh.geometry.instanceCount=keep;if(detail)detail.group.visible=fine;side=all?0:(side+1)%6
  if(side===0){lift.uniforms.from.value=cube.texture;FACES.forEach((f,i)=>{lift.uniforms.face.value.fromArray(f);renderer.setRenderTarget(bright,i);renderer.render(quad,lens)});renderer.setRenderTarget(old);const next=pmrem.fromCubemap(bright.texture);env?.dispose();env=next;envAt.copy(p)}
 }
 /** Load the pictures of a drive. */
 function prepare(sim,progress){
  const real=sim.world.real;if(id===real.id&&splat)return Promise.resolve(true);if(loading?.id===real.id)return loading.task
  const base=new URL('../public/real/'+real.id+'/',import.meta.url).href
  const task=Promise.all([readWorld(base+'world.tsr',progress),load(base+'sky.jpg')]).then(async([world,sky])=>{
   if(detail){root.remove(detail.group);detail.dispose();detail=null}if(splat){root.remove(splat.mesh);splat.dispose()}for(const t of Object.values(skies))t.dispose();skies={filmed:sky};id=real.id;data=real;data.actorOf=new Map(real.scene.actors.filter(a=>a.n).map(a=>[a.n,a]));splat=realSplats(world,renderer);root.add(splat.mesh);relight.more(null);houses?.dispose();houses=null;parts={};api.housesReady=loadHouses(renderer,base,splat.uniforms,()=>!!splat.mesh.userData.encoded).then(h=>{if(!h||id!==real.id){h?.dispose();return false}houses=h;parts.houses=true;root.add(h.mesh);if(h.clean){const land=sim.world.land,o=sim.world.net.origin;const boards=h.street.head.signs??[];const h0=h.street.head,walls=[];for(const w of h0.walls??[])for(let i=1;i<w.p.length;i++){const a=w.p[i-1],b=w.p[i];walls.push([a[0],a[1],b[0]-a[0],b[1]-a[1],max(w.top[i-1],w.top[i])+.2,w.thick+(w.thick>.3?.7:.15)])}const parked=sim.world.real.scene.actors.filter(a=>a.still&&a.kind!=='person').map(a=>[a.x,a.y,a.z,sin(a.h),cos(a.h),a.size[0]/2+.35,a.size[1]/2+.45,a.size[2]+.35]);api.floor=splat.grounded((x,y,z,s)=>{for(const [X,Z,u,v,t,k] of walls){if(y>t||y<t-2.2)continue;const f=max(0,min(1,((x-X)*u+(z-Z)*v)/(u*u+v*v)));if(hypot(x-X-f*u,z-Z-f*v)<k)return true}for(const [X,Y,Z,s,c,w,l,t] of parked){const a=x-X,b=z-Z;if(a*a+b*b<l*l+w*w&&y>Y+.05&&y<Y+t&&abs(a*s-b*c)<l&&abs(a*c+b*s)<w)return true}for(const s of boards){const a=x-s.p[0],b=y-s.p[1],c=z-s.p[2];if(a*a+b*b+c*c<1.2&&abs(a*s.n[0]+c*s.n[2])<.22&&hypot(a*s.n[2]-c*s.n[0],b)<.60*max(s.w,s.h)+.03)return true}const X=x+o.x,Z=z+o.z,h=y-land.height(X,Z);for(const [x0,z0,x1,z1,low,top] of h0.air??[])if(x>x0&&x<x1&&z>z0&&z<z1&&h>low&&h<top)return true;if(s>.6&&h<4.6&&h>-9){let on=land.kind(X,Z)===1;if(!on&&s>1)for(let a=0;a<8&&!on;a++)on=land.kind(X+s*cos(a*.785),Z+s*sin(a*.785))===1;if(on)return true}/* a wide point over the road is the trace of a queue */if(land.kind(X,Z)!==1){if(h<-.9||h>.17)return false;let a=1e9,b=-1e9;for(const [i,j] of [[0,0],[.6,0],[-.6,0],[0,.6],[0,-.6]]){const q=land.height(X+i,Z+j);a=min(a,q);b=max(b,q)}return b-a<.32||h>-.12&&b-a<.6}return h>-.9&&h<(land.kind(X+.7,Z)===1&&land.kind(X-.7,Z)===1&&land.kind(X,Z+.7)===1&&land.kind(X,Z-.7)===1?2.9:.3)})}/* nothing stands on the carriageway: what the points show there are traces of cars */lampScene?.add(h.lamp);relight.more(h.shadow);if(detail)detail.bodies=h.plate;envAt.set(1e9,0,0);return true}).catch(e=>{console.warn('No bodies of the houses',e);return false});film=null;const others=[Promise.all([bring(base+'film.json').then(r=>r.json()),load(base+'glass.jpg'),load(base+'glass-dark.jpg')]).then(([a,g,d])=>{film={...a,glass:g,dark:d};parts.film=true}).catch(e=>console.warn('No glass',e))];api.detailReady=bring(base+'detail.bin').then(r=>r?.arrayBuffer()).then(b=>{if(!b||id!==real.id)return false;detail=realDetail(renderer,splat,data,parseDetail(b),sim.world.net.origin);if(houses)detail.bodies=houses.plate;root.add(detail.group);relight.uniforms.road.value=detail.uniforms.road.value;relight.uniforms.field.value.copy(detail.uniforms.field.value);parts.detail=true;return true}).catch(e=>{console.warn('No fine detail',e);return false});others.push(bring(base+'caster.bin').then(r=>r?.arrayBuffer()??null).then(b=>{if(id===real.id){relight.load(b);parts.caster=!!b}}).catch(e=>console.warn('No shadows',e)),bring(base+'shell.bin').then(r=>r?.arrayBuffer()??null).then(b=>{if(id===real.id){bones.load(real.id,b);parts.shell=!!b}}).catch(e=>console.warn('No solid surface',e)));othersReady=Promise.all(others);envAt.set(1e9,0,0)
   rules?.tables.forEach(t=>t.dispose());rules=await bring(base+'looks.bin').then(r=>r?.arrayBuffer()).then(b=>{parts.looks=!!b;return b?readRules(b):null}).catch(e=>{console.warn('No looks',e);return null});if(lampScene){lampScene.children[0].material.dispose();lampScene=null}
   await Promise.all([...(rules?.looks??[]).map(s=>load(base+'sky-'+s+'.jpg').then(t=>{skies[s]=t},()=>{})),load(base+'clouds.jpg').then(t=>{skies.clouds=t},()=>{})])
   loading=null;return true
  }).catch(e=>{loading=null;throw e})
  loading={id:real.id,task};return task
 }
 const m=new T.Matrix4,q=new T.Quaternion,E=new T.Euler(0,0,0,'YXZ'),one=new T.Vector3(1,1,1),v=new T.Vector3,seen=new Set()
 /** True when this road user is drawn from the film and not as a model. */
 const natural=a=>(a.real>0||a.still&&a.realId!=null)&&!a.swap&&!a.loose&&!a.fall&&!strange(a)
 /** How far the eye has left the filmed way: the clean models take over earlier then. [angle taken off every limit, metres within which only models show] */
 const looking=(sim,c)=>{if(!c?.isPerspectiveCamera)return 0;const m=c.matrixWorld.elements;return aside(sim.world.real.scene.ego,{x:m[12],z:m[14]},Math.atan2(-m[8],m[10]),Math.atan(Math.tan(c.fov*Math.PI/360)*c.aspect))}
 const leaving=(sim,at,side=0)=>{if(!houses||!api.bodies||at.y<-1e5)return [0,0];const h=at.y-sim.world.land.height(at.x,at.z);const free=!sim.site.real.replay,ego=sim.world.real.scene.ego,p=free?parting(ego,at,sim.ego.h):0;return [max(.3*p,.35*side),max(max(aloft(h),!free?0:houses.clean?max(astray(ego,at,1.1,2.8),turned(ego,at,sim.ego.h)):astray(ego,at),1-(1-p)**3)*api.around,80*side,free&&houses.clean?api.close:0)]} // with a clean street (real-street.js) the models are the better picture as soon as the eye leaves the filmed line
 // sides.after: from this second on only sides that the film never saw were in its picture (real/ends.py)
 // In the exact replay such a car is carried from 1.4 s before, and every oncoming vehicle in its last metres: its film pixels travel on its simple shape (real-detail.js), and neither points nor a model are drawn
 let moment=0,carrying=false,me=null
 const carried=a=>carrying&&filming&&data?.follows&&!a.paint&&a.real>0&&(moment>a.sides?.after-1.4||passing(a,me))
 let novel=0,tidy=0,air=0; // share of the clean street in this picture, and what the chosen weather alone asks for
 const eyeAt=new T.Vector3(0,-1e6,0),strange=a=>!carried(a)&&api.models!==false&&unseen(a)&&(!api.standing||a.sides?.none||api.standing(a)),unseen=a=>api.asFilmed&&filming&&!a.still?moment>a.sides?.after||eyeAt.y>-1e5&&unfilmed(a,eyeAt):(!(filming&&data?.follows)||moment>a.sides?.after||!(filming&&data?.follows)&&eyeAt.y>-1e5&&unfilmed(a,eyeAt,splat?.uniforms.leave.value.y>0))
 /** Does a model that should stand in for a filmed vehicle still load? Its film points show until then; a recording waits. Farther away than `reach` no model is made, so nothing is lacking there. */
 const lacking=sim=>api.models!==false&&!!api.standing&&sim.cars.some(a=>a.real>0&&(a.x-sim.ego.x)**2+(a.z-sim.ego.z)**2<api.reach**2&&!carried(a)&&!a.sides?.none&&unseen(a)&&!api.standing(a))
 let now={...LOOKS.filmed,k:0}
 // ---- lamps in front of the filmed traffic lights; they show only while the user has chosen another state
 const heads=new T.Group();heads.visible=false;root.add(heads);let headsOf=null
 const glowing=[[1,.12,.08],[1,.62,.08],[.10,1,.55]],box=new T.MeshBasicMaterial({color:0x0b0c0d}),off=new T.MeshBasicMaterial({color:0x17191a}),lit=glowing.map(c=>new T.MeshBasicMaterial({color:new T.Color().setRGB(...c.map(v=>v*1.5),T.LinearSRGBColorSpace),toneMapped:false})),halo=glowing.map(c=>new T.SpriteMaterial({color:new T.Color().setRGB(...c,T.LinearSRGBColorSpace),map:(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'rgba(255,255,255,.75)');r.addColorStop(.35,'rgba(255,255,255,.18)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)})(),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
 // The light pass repaints a wall or mast 1.5 % and 4 cm nearer than it is (real-light.js), so a mast hid the signal in front of it. Seen from its front a signal therefore counts as a little nearer still
 const ahead=(m,by)=>{m.onBeforeCompile=q=>{q.vertexShader=q.vertexShader.replace('#include <logdepthbuf_vertex>',`#include <logdepthbuf_vertex>
if(dot(cameraPosition-modelMatrix[3].xyz,modelMatrix[2].xyz)>0.){vec4 near=projectionMatrix*vec4(mvPosition.xyz*(1.-${by.toFixed(3)}-min(.5,${(by*2.4).toFixed(3)}/max(.1,-mvPosition.z))),1.);gl_Position.z=near.z/near.w*gl_Position.w;}`)};m.customProgramCacheKey=()=>'ahead'+by}
 ahead(box,.025);for(const m of [off,...lit])ahead(m,.026);for(const m of halo)ahead(m,.03)
 // a light without a crossing stands on its own mast: post, arm and the plates behind the lamps
 const steel=new T.MeshStandardMaterial({color:0x8d9294,roughness:.55,metalness:.5})
 function mast({mast:[x,z,y,reach,high],heads:H,...s}){const g=new T.Group(),h=H[0].h,post=new T.Mesh(new T.CylinderGeometry(.055,.085,high,14),steel),arm=new T.Mesh(new T.CylinderGeometry(.04,.055,reach,12),steel);g.userData={s:data.scene.signals.find(q=>q.line===s.line)};g.position.set(x,y,z);g.rotation.y=-h;post.position.y=high/2;arm.rotation.z=Math.PI/2;arm.position.set(-reach/2,high-.12,0);g.add(post,arm);return g}
 function signals(sim){
  const S=data.scene.signals??[],pick=sim.site.real.edits.lights;const own=!!pick&&pick!=='film'||splat.uniforms.leave.value.y>0,line=!(filming&&data.follows)&&S.some(s=>s.line);heads.visible=(own||line)&&S.length>0;if(!heads.visible)return
  if(headsOf!==data){headsOf=data;heads.clear();for(const s of S)if(s.mast)heads.add(mast(s));for(const s of S)for(const h of s.heads??[]){const g=new T.Group(),k=h.size??1;g.position.set(h.x,h.y,h.z);g.rotation.y=-h.h;g.userData={s,arm:h.arm,lamps:[]}
   const back=new T.Mesh(new T.BoxGeometry(.33*k,.98*k,.05),box);g.add(back);for(let i=0;i<3;i++){const d=new T.Mesh(new T.CircleGeometry(.105*k,28),off);d.position.set(0,(.30-.30*i)*k,.032);g.add(d);const sp=new T.Sprite(halo[i]);sp.scale.setScalar(.95*k);sp.position.set(0,(.30-.30*i)*k,.08);g.add(sp);g.userData.lamps.push([d,sp])}heads.add(g)}}
  for(const g of heads.children){g.visible=g.userData.s.line?line:own;if(!g.userData.lamps)continue;const j=sim.world.net.junctions.find(j=>j.name===g.userData.s.junction),st=g.userData.s.line?g.userData.s.now:j?.dark?null:j?.now?.[g.userData.arm],on=[st==='red'||st==='red-amber',st==='amber'||st==='red-amber',st==='green'];g.userData.lamps.forEach(([d,sp],i)=>{d.material=on[i]?lit[i]:off;sp.visible=on[i]})}
 }
 /** Places, looks, lights and shadows for one moment. */
 function update(sim,w,far,eyes){
  if(!splat||id!==sim.world.real.id)return null
  if(eyes)eyeAt.setFromMatrixPosition(eyes.matrixWorld);const side=looking(sim,eyes);splat.uniforms.leave.value.set(...(api.leave??leaving(sim,eyeAt,side)));{const R=sim.site.real,q=R.replay?atTime(sim.world.real.scene.ego,R.t):null;moment=R.t;const W=w.real??{},on=!!q&&!R.apart&&side<.5&&hypot(sim.ego.x-q.x,sim.ego.z-q.z)<.6;air=houses?.clean&&W.look&&W.look!=='filmed'&&LOOKS[W.look]?clamp(clamp(W.mix??1,0,1)*3-1,0,1):0;novel=on?air:0;if(houses?.clean&&!api.leave&&LOOKS[W.look]?.sun){const v=splat.uniforms.leave.value;v.y=max(v.y,clamp(clamp(W.mix??1,0,1)*3-1,0,1)*api.around)}/* a hard sun needs exact walls: film points beside the road get ragged shadows, so the models lead */data.follows=on&&novel<.5/* another weather on the filmed way: ground and road users of that weather are drawn, the film has only its own */} // the exact replay shows filmed road users only; not so a camera at the side of the car (R.apart, real/data.mjs)
  // the ground: as filmed through the lens of the film, clean for every other eye; after taking the wheel it changes within a second
  tidy=0;if(houses?.clean){const F=sim.site.real;tidy=api.ground??cleanShare(filming&&(data.follows||novel>0),air,F);houses.clean(tidy);houses.back=tidy>.5&&filming}relight.uniforms.neat.value=houses&&tidy>.5?1:0;
  splat.still=null;if(houses)splat.still=houses.still=filming&&data.follows&&eyes?{cam:eyes,up:data.scene.camera.up,frame:data.frame??=new T.Vector2(data.scene.camera.cx??960,data.scene.camera.cy??540).divideScalar(data.scene.camera.f)}:null
  const U=splat.uniforms,R=w.real??{},L=lookOf(R),k=clamp(R.mix??1,0,1),e=sim.ego,pure=!!sim.site.real.replay&&!Object.values(sim.site.real.edits?.actors??{}).some(e=>e&&(e.hide||e.swap||e.kind));me=e;carrying=filming&&data.follows&&pure&&(!L.style&&!L.at&&!L.haze||k<=0)&&(R.neutral||!!detail&&R.detail!==false);now={...L,k};seen.clear();const actorsNow=new Map();for(const a of sim.cars)if(a.realId!=null)actorsNow.set(a.realId,a)
  for(const a of [...sim.cars,...sim.people]){if(!natural(a)||!(a.real>0)||carried(a))continue;E.set(a.pitch??0,-a.h,0);m.compose(v.set(a.x,a.ground,a.z),q.setFromEuler(E),one);splat.place(a.real,m);splat.paint(a.real,a.paint??null,a.paint?[a.l,a.w,a.height]:undefined,a.tone);const o=data.actorOf?.get(a.real),g=o?.lit,s=o?.swing,t=sim.site.real.t,x=s?again(s.t,t):0;splat.lit(a.real,g?valueAt(g,t):0,s?valueAt({t:s.t,v:s.a},x):0,s?valueAt({t:s.t,v:s.b},x):0);seen.add(a.real)}
  for(const a of data.scene.actors){if(a.n&&!seen.has(a.n))splat.place(a.n,null)
   // clean road where a parked vehicle stood
   if(a.patch){const c=actorsNow.get(a.id),gone=!c||c.swap||c.loose||c.fall||hypot(c.x-a.x,c.z-a.z)>.25||strange(c);if(gone&&!(houses&&api.bodies&&(U.leave.value.y>0||c&&strange(c)))){E.set(a.p??0,-a.h,0);m.compose(v.set(a.x,a.y,a.z),q.setFromEuler(E),one);splat.place(a.patch,m)}else splat.place(a.patch,null)}}
  // the same for the road below a car that every picture of the film shows covered
  {let n=0;if(houses&&api.bodies)for(const a of data.scene.actors){const ways=covered(a,data.scene.ego);if(!ways.length)continue;const c=actorsNow.get(a.id),was=c&&recorded(a,sim.site.real.t);if(c&&was&&!c.swap&&!strange(c)&&hypot(c.x-was.x,c.z-was.z)<1)continue;for(const [x,z,X,Z,y,w] of ways){if(n>11)break;U.bare.value[n].set(x,z,X,Z);U.bareAt.value[n++].set(y,w)}}U.bares.value=n}
  const list=[];api.users=list;for(const a of [...sim.cars,...sim.people]){if(!natural(a)||!(a.real>0))continue;const actor=data.actorOf?.get(a.real);if(actor)list.push({n:a.real,x:a.x,y:a.ground,z:a.z,h:a.h,pitch:a.pitch??0,actor,size:actor.size,plain:/person|bike/.test(actor.kind),painted:a.paint?{paint:a.paint,was:a.tone??[.4,.4,.4]}:null,soft:!!actor.swing,carry:carried(a),soon:carrying&&!a.paint&&(moment>a.sides?.after-1.7||passing(a,me,7))})}
  if(detail){detail.set({actors:list,t:min(sim.site.real.t,data.scene.duration),replay:!!sim.site.real.replay,pure:pure&&filming&&data.follows,style:0});detail.uniforms.amount.value=R.detail===false?0:1+((FINE[R.look]??1)-1)*k;detail.uniforms.calm.value=R.glass===false?1:L.style||L.at?k:0}
  bones.follow([...sim.cars,...sim.people].filter(natural));
  const D=dome.material.uniforms;D.a.value=skies.filmed;D.b.value=L.at?relight.skyLook:skyOf(L)
  // light of the camera: brighter or darker, warmer or cooler
  const ev=2**(R.light??0),warm=R.warm??0;for(const u of [U,D]){u.gain.value.set(ev*(1+.16*warm),ev,ev*(1-.18*warm));u.lift.value.set(0,0,0)}
  // exposure and white balance of the phone at this moment of the film; they fade out when somebody else drives, because the camera then looks at something else
  const F=sim.site.real,own=(L.style||L.at?1-k:1)*(F.replay?1:max(0,1-(F.t-(F.taken??-9))/2));if(filming&&film&&!R.neutral&&own>0){const t=F.t,g=[0,1,2,3,4,5].map(i=>own*valueAt({t:film.t,v:film.look.map(r=>r[i])},t));for(const u of [U,D]){u.gain.value.multiply(v.set(exp(g[0]),exp(g[1]),exp(g[2])));u.lift.value.set(g[3],g[4],g[5])}}
  const haze=(L.haze??0)*k+(w.fog??0)*(R.follow?.05:0)+(R.haze??0)*.05,hue=R.follow&&R.hue||L.hazeHue||(L.dark?[.06,.07,.09]:[.74,.77,.80]);U.haze.value.set(...hue,haze);D.haze.value.set(...hue,1-exp(-haze*160))
  U.wetness.value=clamp((L.wet??0)*k+(R.wet??0),0,1);U.snow.value=clamp((R.snow??0),0,1);U.rime.value=1-k*({sun:1,autumn:.8,rain:1}[L.style]??0);U.lying.value=max(U.snow.value,clamp((L.cover??0)*k,0,1));U.ripple.value=R.follow?R.rain??0:(L.rain??0)*k+(R.rain??0)
  // dark places below everything that stands on the road
  let n=0;const floorOf=a=>tidy>.5&&a.stand2&&a.still?a.stand2[0]:tidy>.5&&a.kind==='person'&&a.realId!=null?floorFor(sim.world,a,true):a.ground??0,shade=(L.sun?.62:L.dark?.35:.5),poseOf=a=>{const g=a.realId!=null?eased(sim,a):null,q=g?{...g,floor:g.ground}:{x:a.x,z:a.z,h:a.h??0,l:a.l,w:a.w,floor:floorOf(a)},m=tidy>.5&&a.kind==='car'?api.lampsOf?.(a):null;if(m){const f=-m.front[0][2],b=m.rear[0][2];q.l=f+b+.15;q.x+=(f-b)/2*sin(q.h);q.z-=(f-b)/2*cos(q.h)}return q} /* as long as the model, not as its class */,add=(a,wd,ln,y)=>{if(n>=32||hypot(a.x-e.x,a.z-e.z)>far)return;U.cars.value[n].set(a.x,a.z,sin(a.h),cos(a.h));U.carSize.value[n].set(wd/2+.05,ln/2+.05,y,shade);n++}
  {under.set(e.x,e.body?.y??0,e.z);const land=sim.world.land,g=land?[12,-12].map(d=>land.height(e.x+sin(e.h)*d,e.z-cos(e.h)*d)):[],k=g.every(Number.isFinite)&&g.length?clamp((g[0]-g[1])/24,-.15,.15):0;upright.set(-k*sin(e.h),1,k*cos(e.h)).normalize()}if(api.ownShade)add(e,1.85,4.6,e.body?.y??0);for(const a of sim.cars.filter(a=>(!natural(a)||api.asFilmed&&tidy>.5&&!a.still)&&!a.sides?.none).sort((a,b)=>hypot(a.x-e.x,a.z-e.z)-hypot(b.x-e.x,b.z-e.z))){const q=poseOf(a);add(q,q.w??1.8,q.l??4.5,q.floor)}if(tidy>.5)for(const a of sim.people)if(!natural(a)&&!a.hidden){const q=poseOf(a);add(q,.34,.34,q.floor)}U.carCount.value=n
  // lamps: own head lights, head lights of the others, street lamps
  let l=0;const lamp=(x,y,z,reach,dx,dy,dz,cone,r,g,b)=>{if(l>=24)return;const s=1/(hypot(dx,dy,dz)||1);U.lights.value[l].set(x,y,z,reach);U.lightDir.value[l].set(dx*s,dy*s,dz*s,cone);U.lightHue.value[l].set(r,g,b);l++}
  if(R.lamps??(L.lamps?k>.4:false)){
   const front=(a,y,f,p)=>{for(const s of [-1,1]){const x=a.x+f*sin(a.h)+s*.62*cos(a.h),z=a.z-f*cos(a.h)+s*.62*sin(a.h);lamp(x,y+.68,z,62,sin(a.h)+s*.03*cos(a.h),-.055,-cos(a.h)+s*.03*sin(a.h),.86,p,p*.93,p*.80)}}
   front(e,e.body?.y??0,2.9,4.5);const way=s=>hypot(s.x-e.x,s.z-e.z);for(const s of data.scene.lamps.filter(s=>way(s)<75).sort((a,b)=>way(a)-way(b)).slice(0,8)){const g=L.glow??1;lamp(s.x,s.y,s.z,30,0,-1,0,.12,20*g,12*g,5*g)}
   for(const a of sim.cars)if(a.kind!=='cyclist'&&!a.parked&&hypot(a.x-e.x,a.z-e.z)<70)front(a,a.ground??0,(a.l??4.5)/2+.6,9)
  }
  shine(sim,(R.lamps??!!L.lamps)&&k>.4,e);api.dark=(R.lamps??!!L.lamps)&&k>.4?.5:0;api.burning=(R.lamps??!!L.lamps)&&k>.4||k>.4&&(/^(evening|rain|snow)$/.test(L.style??'')||L.haze>.01) // modelled cars switch their own lamps on (view.js)
  U.lightCount.value=l;signals(sim);headsOn=heads.visible
  // ---- which light: a look with rules, a sun, or lamps
  const P=relight.uniforms,at=L.at?[R.sunTurn??L.at[0],R.sunHigh??L.at[1],L.at[2]]:null,rule=L.style&&rules?.looks.includes(L.style),fresh=grainPicture&&R.look!=='fog'?R.stones?1:F.replay?0:clamp((F.t-(F.taken??-9))/1.5,0,1):0; // stones: a virtual camera, which is sharper than the phone, shows them in the replay too (real/data.mjs)
  changed=k>0&&(!!rule||!!at||fresh>0&&(R.grain??1)>0)&&!!splat.world.styles._light
  now.fog=U.haze.value.clone();now.sunDir=null
  if(changed){
   P.haze.value.copy(U.haze.value);U.haze.value.w=0;D.haze.value.w=0;P.wet.value=U.wetness.value;U.wetness.value=0;P.lightCount.value=l;for(const q of ['lights','lightDir','lightHue'])P[q].value=U[q].value;U.lightCount.value=0;P.time.value=sim.time??0
   P.gain.value=D.gain.value;P.lift.value=D.lift.value;P.skyA.value=skies.filmed;P.skyB.value=skyOf(L);P.cloudy.value=skies.clouds&&!P.wet.value?L.clouds??0:0;if(P.cloudy.value)P.mirror.value=skies.clouds;P.rough.value=grainPicture?.38*(R.grain??1)*(L.stones??1)*(rule||at?1:fresh):0;P.mild.value=R.mild??.15;P.crisp.value=(R.crisp??.5)*(rule||at?1:fresh);if(grainPicture)P.grain.value=grainPicture;P.snow.value=L.cover??0;U.glowing.value=L.lamps?1:0;P.mode.value.set(rule?1:0,at?1:0,k,L.dusk?1:rule&&at?1-.38*(L.part??1):1);P.dusk.value=at&&rule&&L.dusk||0;U.hasRule.value=rule?1:0;if(rule)U.rules.value=L.part!=null&&L.part<1&&!L.dusk?between('rules',null,table(L.style),L.part,T.HalfFloatType,'RGBA16F'):L.to?between('rules',table(L.style),table(L.to),L.f,T.HalfFloatType,'RGBA16F'):table(L.style)
   if(at){const s=relight.sun(at[0],at[1],at[2],tidy>.5);now.sunDir=s.sun;now.sunHue=s.light.map((v,i)=>v*s.wb[i]*s.e*PI*.6);}
   {let c=0;const long=now.sunDir?hypot(now.sunDir[0],now.sunDir[2])/max(.05,now.sunDir[1]):0,cast=(x,z,h,wd,ln,y,tall,who)=>{if(c>=32)return;P.cars.value[c].set(x,z,sin(h),cos(h));P.box.value[c].set(wd/2,ln/2,y,ln/2+1+tall*long);P.tall.value[c]=tall;P.who.value[c]=who;c++}
    cast(e.x,e.z,e.h,1.85,4.6,e.body?.y??0,1.5,api.ownShade?0:-1);for(const [,o] of [...sim.cars,...sim.people].map(a=>[hypot(a.x-e.x,a.z-e.z),a]).filter(a=>a[0]<min(far,130)).sort((a,b)=>a[0]-b[0]).slice(0,31)){const man=o.label==='person'||sim.people.includes(o);const q=poseOf(o);cast(q.x,q.z,q.h,man?.45:q.w??1.8,man?.35:q.l??4.5,q.floor,o.height??(man?1.75:1.5),natural(o)&&o.real>0?o.real:0)}P.count.value=c}
  }
  show('plain')
  return now
 }
 /** Just before a camera draws. keep: the picture is stored, so the order must be exact. */
 function before(cam,w,width,height,keep=false){
  if(!splat||!root.visible)return
  cam.updateMatrixWorld();v.setFromMatrixPosition(cam.matrixWorld);dome.position.set(0,0,0);if(keep||exact)splat.sortExact(v);else splat.sort(v)
  if(detail)detail.group.visible=false
  if(!keepOut)splat.uniforms.coarse.value=detail?0:1
  if(changed&&!keepOut){light1(cam,width,height,keep||exact);return}
  const wet=splat.uniforms.wetness.value
  if(wet>.02&&!keepOut){keepOut=true
   // the street upside down, for the wet road
   mirrored(cam);v.setFromMatrixPosition(cam.matrixWorld)
   const old=renderer.getRenderTarget(),vp=renderer.getViewport(new T.Vector4),u=splat.uniforms;u.wetness.value=0;u.only.value=2;u.coarse.value=1;renderer.setRenderTarget(wetPlate);renderer.clear();renderer.render(scene,mirrorCam);renderer.setRenderTarget(old);renderer.setViewport(vp);u.wetness.value=wet;u.only.value=-1;u.coarse.value=detail?0:1;u.mirror.value=wetPlate.texture;keepOut=false}
  if(detail&&!keepOut)detail.before(cam,width,height,keep||exact)
 }
 let keepOut=false
 /** The filmed picture aside, what the light must know next to it, then the pass that puts the new light on every pixel. */
 function light1(cam,W,H,fine){
  const K=fine?1:api.fineness,P=relight.uniforms,w=max(2,Math.round(W*K)),h=max(2,Math.round(H*K)),half={type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter}
  if(!lampScene){lampScene=new T.Scene;lampScene.add(splat.twin(true));if(houses)lampScene.add(houses.lamp)}
  lampPlate=target(lampPlate,w,h,{...half,count:8});const clear=renderer.getClearColor(new T.Color),alpha=renderer.getClearAlpha();renderer.setClearColor(0,0);relight.into(lampPlate,lampScene,cam);renderer.setClearColor(clear,alpha)
  relight.before(cam,w,h);show('film');if(detail)detail.before(cam,W,H,fine,lampPlate);filmPlate=target(filmPlate,W,H,half);const models=[];for(const o of root.children)if(o!==dome&&o!==splat.mesh&&o!==houses?.mesh&&o!==detail?.group&&o.visible){models.push(o);o.visible=false}
  relight.into(filmPlate,root,cam);for(const o of models)o.visible=true
  if(P.wet.value>.02){keepOut=true;show('plain');mirrored(cam);const u=splat.uniforms,sh=u.shine.value;u.only.value=2;u.shine.value=0;u.coarse.value=1;relight.into(wetPlate,scene,mirrorCam);u.only.value=-1;u.coarse.value=detail?0:1;u.shine.value=sh;P.mirror.value=wetPlate.texture;P.pond.value.set(upright.x,upright.y,upright.z,-upright.dot(under));keepOut=false}
  const t=lampPlate.textures,e=cam.projectionMatrix.elements;P.film.value=filmPlate.texture;P.plate.value=t[1];P.rule0.value=t[2];P.rule1.value=t[3];P.rule2.value=t[4];P.rule3.value=t[5];P.turn.value=t[6];P.sees.value=t[7];P.toWorld.value.copy(cam.matrixWorld);P.open.value.set(1/e[0],1/e[5]);P.clip.value.set(e[14],-e[10]);show('pass')
 }
 /** Light for the meshes near the car. */
 function light(sim,look,keep=false){
  if(!splat||!root.visible)return null
  const e=sim.ego;v.set(e.x,(e.body?.y??0)+1.1,e.z);const far=envAt.distanceTo(v);if(!splat.ready&&!keep)return env?.texture??null
  if(!env||far>25||envLook!==look)splat.sortExact(v),takeSide(v,true);else if(far>1.5||side)takeSide(v);envLook=look;return env.texture
 }
 // ---- the eye of the phone: same place, same lens, same moment, and the reflections in the windscreen
 const pane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,toneMapped:false,uniforms:{glass:{value:black},dark:{value:black},add:{value:0},move:{value:new T.Vector3(0,0,1)}},vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform sampler2D glass,dark;uniform float add;uniform vec3 move;varying vec2 p;void main(){vec2 q=p-move.xy;gl_FragColor=add>.5?vec4(textureLod(glass,q,0.).rgb*move.z,1.):vec4(vec3(1.-textureLod(dark,q,0.).r*.25*move.z),1.);}'})),flat=new T.OrthographicCamera(-1,1,1,-1,0,1),front=new T.Scene();pane.frustumCulled=false;front.add(pane)
 /** Puts the camera where the phone was; after leaving the filmed way it stays fixed to the car. */
 function eye(cam,sim,aspect){
  paneTime=sim.site.real.t
  const R=sim.site.real,f=filmed(data,min(R.t,data.scene.duration)),e=sim.ego,A=new T.Matrix4().fromArray(f.a),B=new T.Matrix4().fromArray(f.b),pa=new T.Vector3,pb=new T.Vector3,qa=new T.Quaternion,qb=new T.Quaternion;A.decompose(pa,qa,one.clone());B.decompose(pb,qb,one.clone())
  if(R.replay){cam.position.lerpVectors(pa,pb,f.u);cam.quaternion.slerpQuaternions(qa,qb,f.u)}
  else{const c=data.scene.camera;E.set(e.body?.pitch??0,-e.h,e.body?.roll??0);q.setFromEuler(E);cam.position.set(0,c.up,-c.forward).applyQuaternion(q).add(v.set(e.x,e.body?.y??0,e.z));cam.quaternion.copy(q).multiply(new T.Quaternion().setFromEuler(new T.Euler(c.pitch*PI/180,-c.yaw*PI/180,0,'YXZ')))}
  cam.fov=2*Math.atan(f.h/2/f.f)*180/PI;cam.aspect=aspect;cam.near=.05;cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 let paneTime=0
 function windscreen(){
  // it mirrors the dashboard in the light of the film, so it goes when the light changes
  const own=now&&(now.style||now.at)?1-now.k:1;if(!film||own<=0)return;const m=pane.material,auto=renderer.autoClear;renderer.autoClear=false;m.uniforms.glass.value=film.glass;m.uniforms.dark.value=film.dark
  // the phone steadies its picture, so the reflection wanders a little (real/pattern.py)
  if(film.pane){const t=data&&min(paneTime,data.scene.duration),a=[0,1,2].map(i=>valueAt({t:film.t,v:film.pane.map(r=>r[i])},t));m.uniforms.move.value.set(a[0]/1920,-a[1]/1080,own)}else m.uniforms.move.value.set(0,0,own)
  m.blending=T.CustomBlending;m.blendEquation=T.AddEquation;m.blendSrc=T.ZeroFactor;m.blendDst=T.SrcColorFactor;m.uniforms.add.value=0;m.needsUpdate=true;renderer.render(front,flat);m.blendSrc=T.OneFactor;m.blendDst=T.OneFactor;m.uniforms.add.value=1;m.uniformsNeedUpdate=true;renderer.render(front,flat);renderer.autoClear=auto
 }
 /** Solid surfaces instead of the picture, for sensors that measure distances. */
 const solid=on=>{if(!splat||id===null)return;if(on&&!root.visible)return;bones.show(on)}
 let plates=null
 /** Filmed colour, distance and road user for an eye (used to make detail.bin). */
 const plateOf=(cam,W,H)=>{plates??=realPlate(renderer,splat);if(houses&&api.bodies)plates.bodies=houses.plate;const p=plates.draw(cam,W,H);if(houses){plates.bodies=null;if(detail)detail.bodies=houses.plate}return p}
 /** The names of the parts of this street that did not arrive. Every tool that takes pictures asks first: a street without its ground or houses looks whole at first sight. */
 const whole=async()=>{await Promise.all([api.housesReady,api.detailReady,othersReady]);return ['houses','detail','looks','film','caster','shell'].filter(k=>!parts[k])}
 /** On the filmed way in another weather the models are drawn; they follow the calm way of the road user (real/calm.py), not the measured one with its small jumps. */
 const eased=(sim,a)=>{const R=sim.site.real;if(novel<.5||!R.replay||a.realId==null||a.changed||a.late||a.still)return null;const o=(easy.of===data?easy:(easy.of=data,easy.map=new Map(data.scene.actors.map(q=>[q.id,q.easy])),easy)).map.get(a.realId),q=o&&recorded(o,R.t);return q?{x:q.x,z:q.z,h:q.h,pitch:q.pitch??0,ground:q.y,realId:a.realId,l:o.size[0],w:o.size[1]}:null},easy={of:null,map:null}
 const api={get tidy(){return tidy},asFilmed:false/* true: moving road users are drawn from the film also on the drawn ground, where the eye sees a side that the film saw. For cameras close to the place of the film, in its light (real/data.mjs) */,reach:300/* metres around our car in which models are made (src/view.js, by picture setting) */,ownShade:true/* false for a camera on our own car that does not draw this car (real/data.mjs): the dark place below it would lie in the picture without a car */,eased,whole,eyeAt,close:4,fineness:.42,around:400,leave:null,bodies:true,models:true,modelsReady:false,standing:null,housesReady:Promise.resolve(false),get houses(){return houses},root,bones,solid,plateOf,get detail(){return detail},detailReady:Promise.resolve(false),eye,windscreen,get mirrored(){return cube},get filming(){return filming},set filming(x){filming=!!x},prepare,update,before,light,natural,lacking,get now(){return now},get looks(){return [...(rules?.looks??[]),...(splat?.world.styles._light?['sun-anywhere']:[])]},lamp:relight,get splat(){return splat},get data(){return data},get ready(){return !!splat},set exact(x){exact=x;if(splat)splat.exact=x},filmed:t=>filmed(data,t)}
 return api
}
