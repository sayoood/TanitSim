import * as T from 'three'
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'
const {PI}=Math
const matCache=new Map()
export function mat(color,roughness=.72,metalness=0){
 const key=[color,roughness,metalness].join()
 if(!matCache.has(key))matCache.set(key,new T.MeshStandardMaterial({color,roughness,metalness}))
 return matCache.get(key)
}
export function mesh(parent,g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){
 let o=new T.Mesh(g,m)
 o.rotation.set(rx,ry,rz,'YXZ');o.position.set(x,y,z);parent.add(o);o.castShadow=o.receiveShadow=true
 return o
}
const cube=new T.BoxGeometry()
export function block(parent,m,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0){
 const g=r?new RoundedBoxGeometry(w,h,d,2,r):cube
 const obj=mesh(parent,g,m,x,y,z,rx,ry,rz)
 if(!r)obj.scale.set(w,h,d)
 return obj
}
export function texture(draw,w=512,h=256){
 const cvs=document.createElement('canvas');cvs.width=w;cvs.height=h
 const ctx=cvs.getContext('2d');draw(ctx,w,h)
 const t=new T.CanvasTexture(cvs);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
 return t
}
const ao=new T.MeshBasicMaterial({transparent:true,opacity:.88,depthWrite:false,map:texture((ctx,w,h)=>{
 const grad=ctx.createRadialGradient(w/2,h/2,12,w/2,h/2,w/2)
 grad.addColorStop(0,'black');grad.addColorStop(.51,'#000d');grad.addColorStop(.82,'#0004');grad.addColorStop(1,'#0000')
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
},128,128)})
export function contact(parent,x,z,w,d){
 let o=mesh(parent,new T.PlaneGeometry(w,d),ao,x,.038,z,-PI/2);o.userData.contactPatch=true;o.castShadow=false;return o
}

