// Finish of the cabin of the main simulator: the steering wheel with the TaniWorld symbol (model: gym/model/cabin_fine.py, the same as in hall 4), seams with contrast thread, a leather insert and a light line.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {icons} from './look-cabin.js'
import {physical,cord,tex,trimGrain} from './a6-shapes.js'
import {mesh} from './models.js'
export const TAN=0x8a4a26,MINT=0x35cfae
export const tan=trimGrain(TAN),thread=physical(0xb9b2a6,.7,.02)
// a seam: short stitches along the curve at(0..1). length: of the curve in metres
export function seam(parent,at,length,{step=.0062,r=.00062,from=0,to=1}={}){
 const n=Math.max(1,Math.round(length*(to-from)/step));for(let i=0;i<n;i++){const a=from+(to-from)*i/n,b=from+(to-from)*(i+.66)/n;cord(parent,thread,[at(a),at((a+b)/2),at(b)],r,2,4)}
}
// the word TaniWorld as raised metal letters on a surface: at(u,v) gives places with u, v from 0 to 1
export function lettering(parent,at,name='TaniWorld lettering'){
 const m=tex((g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#e4e7ea';g.font='600 92px "Segoe UI Variable Display","Segoe UI",Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('TaniWorld',w/2,h/2+4,w-12)},512,128);m.transparent=true;m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-2;m.polygonOffsetUnits=-2
 const p=[],uv=[],ix=[],N=8;for(let i=0;i<=N;i++)for(const v of [0,1]){p.push(...at(i/N,v));uv.push(i/N,v)}for(let i=0;i<N;i++){const a=2*i;ix.push(a,a+2,a+1,a+1,a+2,a+3)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();const q=mesh(parent,g,m);q.name=name;return q
}
let model
// The model of the wheel is round, as the robots need it in hall 4. Here the rim gets the shape of the real car: flat above and below, soft corners. Parts near the middle stay as they are
const flat=(x,y)=>{const r=Math.hypot(x,y);if(r<.09)return [x,y];const c=Math.abs(x/r),s=Math.abs(y/r),b=y>0?.915:.865,n=2.75,f=Math.pow(Math.pow(c/1.02,n)+Math.pow(s/b,n),-1/n),t=Math.min(1,(r-.09)/.065),k=1+(f-1)*t*t*(3-2*t);return [x*k,y*k]}
function squircle(g){
 const p=g.attributes.position,n=g.attributes.normal,P=new Float32Array(p.count*3),N=new Float32Array(p.count*3),h=1e-4
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),q=flat(x,y),a=flat(x+h,y),b=flat(x,y+h),xx=(a[0]-q[0])/h,yx=(a[1]-q[1])/h,xy=(b[0]-q[0])/h,yy=(b[1]-q[1])/h,d=xx*yy-xy*yx,u=n.getX(i),v=n.getY(i),w=n.getZ(i),nx=(yy*u-yx*v)/d,ny=(xx*v-xy*u)/d,l=Math.hypot(nx,ny,w)||1;P.set([q[0],q[1],p.getZ(i)],i*3);N.set([nx/l,ny/l,w/l],i*3)}
 g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.computeBoundingBox();g.computeBoundingSphere()
}
const grain=()=>new T.TextureLoader().loadAsync('public/a6-grain.png').then(t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.NoColorSpace;t.anisotropy=8;return t})
// fine holes in the leather of the rim, as a repeating picture of height: 8 x 8 holes in 32 x 27 mm
function holes(){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,256,256);g.fillStyle='#000';for(let i=0;i<8;i++)for(let j=0;j<8;j++){g.beginPath();g.arc(16+i*32,8+j*32+(i%2)*16,6.4,0,7);g.fill()}const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
// puts the wheel into hub, instead of what is there. Until it is loaded, and without network, the simple wheel stays
export async function fineWheel(hub){
 const [gltf,skin]=await (model??=Promise.all([new GLTFLoader().loadAsync('public/cabin-wheel.glb').then(g=>{g.scene.traverse(o=>o.isMesh&&squircle(o.geometry));return g}),grain()]))
 const leather=(color,more={})=>{const t=skin.clone();t.repeat.set(11,11);t.needsUpdate=true;return physical(color,.62,.02,{vertexColors:true,bumpMap:t,bumpScale:1.1,...more})},hole=holes();hole.repeat.set(1/.041,1/.0345)
 const M={rimskin:leather(0x303236,{map:hole}),skin:leather(0x26272b),marker:leather(0x12705d),stitch:physical(0xb9b2a6,.7,.02,{vertexColors:true}),black:physical(0x101113,.55,.02,{vertexColors:true}),plastic:physical(0x1b1c1f,.62,.02,{vertexColors:true}),piano:physical(0x050608,.09,.05,{vertexColors:true}),alu:physical(0xa9adb1,.36,.9,{vertexColors:true}),chrome:physical(0xd4d7da,.14,1,{vertexColors:true}),logo:physical(0x8af4d8,.25,.75,{emissive:0x0e5f4c,emissiveIntensity:.5})}
 const pic=icons();pic.flipY=false;pic.needsUpdate=true;M.icon=physical(0xffffff,.5,0,{alphaMap:pic,transparent:true,depthWrite:false,emissive:0xdfe6ea,emissiveIntensity:.55,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 const parts=[];gltf.scene.traverse(o=>{if(o.isMesh&&M[o.name]){const q=new T.Mesh(o.geometry,M[o.name]);q.name='TaniWorld wheel '+o.name;q.castShadow=false;q.receiveShadow=true;q.scale.setScalar(.92);const m=q.material;if(m.emissive.getHex()===0){m.emissive.copy(m.color);m.emissiveIntensity=.16}parts.push(q)}})
 hub.clear();hub.add(...parts);return hub
}
