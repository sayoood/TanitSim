// Hall 4: lets the people of TaniWorld pose for the street around the robots: cyclists who pedal, motorcyclists, walking people.
//   TANI_MODULES=<folder with playwright-core> node gym/model/people-bake.mjs <out folder>
// Chrome runs src/riders.js and src/people.js, sets every phase of the movement and writes the finished surface: positions and normals per phase, one set of triangles, material and picture.
// Axes of the output: x forward, y left, z up, metres. gym/model/people_pack.py makes the file for the page from it.
import {createRequire} from 'node:module'
import {serve} from '../../server.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
const out=process.argv[2],{chromium}=createRequire(path.join(process.env.TANI_MODULES,'x.js'))('playwright-core');mkdirSync(out,{recursive:true})
// kind, id (colour of the frame, helmet, form), person; phases of one turn of the pedals or of two steps
const LIST=[
 {name:'bike0',kind:'bicycle',id:0,person:'male-adult-10',phases:12},{name:'bike1',kind:'bicycle',id:4,person:'female-adult-15',phases:12},{name:'bike2',kind:'bicycle',id:3,person:'sports-male-04',phases:12},{name:'bike3',kind:'bicycle',id:1,person:'female-adult-12',phases:12},
 {name:'moto0',kind:'motorcycle',id:0,phases:1},{name:'moto1',kind:'motorcycle',id:1,phases:1},{name:'moto2',kind:'scooter',id:0,person:'male-adult-04',phases:1},
 ...['male-adult-01','female-adult-02','business-male-01','female-child-01','male-adult-14','female-adult-06'].map((k,i)=>({name:'walk'+i,kind:'walk',id:i,person:k,phases:16}))]
const server=serve(0);await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu']})
try{
 const page=await browser.newPage({bypassCSP:true});page.setDefaultTimeout(0);page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300))});page.on('pageerror',e=>console.log('page error',e.message))
 await page.goto(url+'/look.html?robots=8&quality=low');await page.waitForFunction(()=>globalThis.gym?.ready)
 await page.addScriptTag({type:'module',content:`
 import * as T from 'three';import {rider,people} from '/src/riders.js';import {byKey} from '/src/people-cast.js';import {cycleLength,bodyFor} from '/src/gaits.js'
 const b64=a=>{const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)},TAU=Math.PI*2
 globalThis.bake=async q=>{
  const e=q.person?byKey.get(q.person):undefined,g=q.kind==='walk'?people.person(q.id,e):rider(q.kind,q.id,e?{person:e}:{});await g.userData.ready;for(let i=0;i<40;i++){await new Promise(r=>setTimeout(r,50))}
  const pose=k=>{const a=k/q.phases*TAU;if(q.kind==='walk')g.userData.step({id:q.id,v:1.35,t:0,stride:a,mode:'walk',walk:1,style:'neutral'},0);else g.userData.step({v:5,t:0,pedal:a,wheel:0,lean:0},0);g.updateMatrixWorld(true)}
  pose(0);const parts=[],pics=[];g.traverse(o=>{if(!o.isMesh||!o.visible||o.material.visible===false)return;for(let p=o;p;p=p.parent)if(!p.visible)return;if(o.isSkinnedMesh?o.userData.lod!==0:o.material.transparent&&o.material.map)return;parts.push(o)})
  // the soft shadow under the feet is not a part of the body
  const use=parts.filter(o=>!(o.geometry.boundingBox??(o.geometry.computeBoundingBox(),o.geometry.boundingBox)).isEmpty()&&!(o.material.isMeshBasicMaterial&&!o.isSkinnedMesh)),count=use.reduce((a,o)=>a+o.geometry.attributes.position.count,0),pos=new Float32Array(3*count*q.phases),nor=new Float32Array(3*count*q.phases),uv=new Float32Array(2*count),mat=new Uint8Array(count),idx=[],names=[],v=new T.Vector3(),n=new T.Vector3(),m=new T.Matrix4(),nm=new T.Matrix3()
  let at=0;for(const o of use){const G=o.geometry,P=G.attributes.position,U=G.attributes.uv,I=G.index,M=o.material,key=M.map&&o.isSkinnedMesh?'photo'+(o.userData.hair?'-hair':'')+':'+M.map.uuid:M.name+':'+M.color.getHexString();let k=names.indexOf(key);if(k<0){k=names.push(key)-1;if(M.map&&o.isSkinnedMesh){const i=M.map.image,c=document.createElement('canvas');c.width=c.height=1024;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(i,0,0,1024,1024);pics.push({k,flip:M.map.flipY,png:c.toDataURL('image/png').split(',')[1]})}}
   for(let i=0;i<P.count;i++){mat[at+i]=k;if(U){uv[2*(at+i)]=U.getX(i);uv[2*(at+i)+1]=U.getY(i)}}for(let i=0;i<(I?I.count:P.count);i++)idx.push(at+(I?I.getX(i):i));o.userData.at=at;at+=P.count}
  for(let f=0;f<q.phases;f++){pose(f);for(const o of use){const G=o.geometry,P=G.attributes.position,N=G.attributes.normal,a=o.userData.at+f*count,S=o.isSkinnedMesh;if(S)o.skeleton.update();nm.getNormalMatrix(o.matrixWorld);const si=G.attributes.skinIndex,sw=G.attributes.skinWeight,t=new T.Matrix4(),b=new T.Matrix4(),z=new T.Vector3();
   for(let i=0;i<P.count;i++){if(S){v.fromBufferAttribute(P,i);o.applyBoneTransform(i,v);v.applyMatrix4(o.matrixWorld);n.set(0,0,0);z.fromBufferAttribute(N,i).applyMatrix3(new T.Matrix3().setFromMatrix4(o.bindMatrix));for(let j=0;j<4;j++){const w=sw.getComponent(i,j);if(!w)continue;m.fromArray(o.skeleton.boneMatrices,16*si.getComponent(i,j));const y=z.clone().transformDirection(m);n.addScaledVector(y,w)}n.applyMatrix3(new T.Matrix3().setFromMatrix4(o.bindMatrixInverse)).applyMatrix3(nm).normalize()}else{v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);n.fromBufferAttribute(N,i).applyMatrix3(nm).normalize()}
    const k=3*(a+i);pos[k]=-v.z;pos[k+1]=-v.x;pos[k+2]=v.y;nor[k]=-n.z;nor[k+1]=-n.x;nor[k+2]=n.y}}}
  const veh=g.userData.vehicle,hub=[];if(veh)for(const w of ['wheel_front','wheel_rear']){const o=veh.getObjectByName(w);if(!o)continue;const p=o.getWorldPosition(new T.Vector3()),bb=new T.Box3().setFromObject(o);hub.push([-p.z,p.y,(bb.max.y-bb.min.y)/2]);const inW=new Set();o.traverse(c=>{if(c.isMesh)inW.add(c)});o.userData.set=inW}
  const wheel=new Uint8Array(count);if(veh)['wheel_front','wheel_rear'].forEach((w,j)=>{const o=veh.getObjectByName(w);o?.traverse(c=>{if(c.isMesh&&use.includes(c))wheel.fill(j+1,c.userData.at,c.userData.at+c.geometry.attributes.position.count)})})
  const cycle=q.kind==='walk'?cycleLength(1.35,bodyFor(e.height,e.sex,'neutral')):q.kind==='bicycle'?TAU*2.6*.345:1
  return {name:q.name,count,phases:q.phases,names,hub,cycle,pos:b64(pos),nor:b64(nor),uv:b64(uv),mat:b64(mat),wheel:b64(wheel),idx:b64(new Uint32Array(idx)),pics}}
 globalThis.bakeReady=1`});await page.waitForFunction(()=>globalThis.bakeReady)
 for(const q of LIST){const r=await page.evaluate(q=>bake(q),q);for(const k of ['pos','nor','uv','mat','wheel','idx'])writeFileSync(path.join(out,r.name+'.'+k),Buffer.from(r[k],'base64'));for(const p of r.pics)writeFileSync(path.join(out,r.name+'.'+p.k+'.png'),Buffer.from(p.png,'base64'));writeFileSync(path.join(out,r.name+'.json'),JSON.stringify({name:r.name,kind:q.kind,count:r.count,phases:r.phases,names:r.names,hub:r.hub,cycle:r.cycle,flip:r.pics.map(p=>[p.k,p.flip])}));console.log(r.name,r.count,'corners',r.phases,'phases',r.names.length,'materials, cycle',r.cycle.toFixed(2),'m, hubs',JSON.stringify(r.hub.map(h=>h.map(x=>+x.toFixed(3)))))}
}finally{await browser.close();server.close()}
