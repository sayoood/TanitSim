import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {setClouds,sunLeft,sunCloud,cloudGLSL,DARK} from '../src/cloud-shadow.js'
import {wallsOf,bakePoint,workroom,streetLight} from '../src/street-light.js'
import {widen,NEAR,FAR,farCaster} from '../src/sun-shadow.js'
import {skies} from '../src/skies.js'
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} instead of ${b}`),dir=new T.Vector3(.4,.8,.2).normalize()
test('clouds: none in a clear, grey, wet or foggy sky, and only the share of the weather in between',()=>{
 const left=w=>{setClouds({...skies,...w},0);let n=0,sum=0,lo=1;for(let x=0;x<20000;x+=97)for(let z=0;z<20000;z+=911){const v=sunLeft(x,0,z,dir);sum+=v;n++;lo=Math.min(lo,v)}return [sum/n,lo]}
 for(const w of [{clouds:0},{clouds:1},{clouds:.4,rain:1},{clouds:.3,fog:.7},{clouds:.4,snow:1}])assert.deepEqual(left(w),[1,1],JSON.stringify(w))
 const few=left({clouds:.2}),many=left({clouds:.45});assert.ok(few[0]>many[0]&&many[0]>.4&&few[0]<.99,`${few} ${many}`);near(many[1],1-DARK,.02,'darkest place')
 setClouds(skies,0,false);assert.equal(sunLeft(0,0,0,dir),1)
})
test('clouds drift with the wind, and the same time gives the same shadow',()=>{
 const at=t=>{setClouds({...skies,clouds:.4},t);return [...Array(60)].map((_,i)=>sunLeft(i*60,0,0,dir))}
 const a=at(10),b=at(50);assert.deepEqual(at(10),a);assert.notDeepEqual(a,b)
 // The pattern is the same, moved by wind speed times time.
 setClouds({...skies,clouds:.4},0);const p=[sunCloud.x,sunCloud.y],v=sunLeft(500,0,300,dir);setClouds({...skies,clouds:.4},30);near(sunLeft(500-(sunCloud.x-p[0]),0,300-(sunCloud.y-p[1]),dir),v,1e-3,'moved pattern')
 const speed=Math.hypot(sunCloud.x-p[0],sunCloud.y-p[1])/30;assert.ok(speed>2&&speed<15,String(speed));assert.ok(cloudGLSL.includes('1100.0')&&cloudGLSL.includes('430.0'))
})
test('wall light: an endless wall covers the share of sky that the formula gives',()=>{
 // Level ground, wall of height h in distance d, endless: covered share = (1 - d/sqrt(d²+h²)) / 2.
 const out=new Float64Array(16),room=workroom(),wall={x:0,z:0,nx:1,nz:0,half:4000,h:9,r:1,g:.5,b:.25}
 for(const d of [3,6,12]){bakePoint(d,0,[wall],out,room);const truth=(1-d/Math.hypot(d,9))/2;near(out[3],truth,.03,`wall at ${d} m`);near(out[1]/out[0],.5,1e-9,'colour');assert.equal(out[7]+out[11]+out[15],0)}
 assert.equal(bakePoint(-5,0,[wall],out,room),false,'behind the wall')
 // A second wall behind the first, not higher over the horizon: hidden.
 bakePoint(6,0,[wall],out,room);const one=out[3];bakePoint(6,0,[{...wall,x:-10},wall],out,room);near(out[3],one,1e-9,'hidden wall')
 // Two walls face each other: each gives its own share.
 bakePoint(6,0,[wall,{...wall,x:12,nx:-1}],out,room);near(out[3],one,1e-9,'this side');near(out[7],one,1e-9,'other side')
})
test('wall light: turned walls count for two sides, and every wall faces away from its house',()=>{
 const out=new Float64Array(16),room=workroom(),s=Math.SQRT1_2;bakePoint(6*s,6*s,[{x:0,z:0,nx:s,nz:s,half:4000,h:9,r:1,g:1,b:1}],out,room);near(out[3],out[11],1e-9,'both sides the same')
 for(const h of [0,.7,2.9])for(const a of wallsOf([{x:10,z:-4,h,w:12,l:8,height:7,style:'de',seed:3}])){assert.ok((a.x-10)*a.nx+(a.z+4)*a.nz>3.9);near(Math.hypot(a.nx,a.nz),1,1e-9,'normal');near(Math.hypot(a.x-10,a.z+4)+a.half,10,1e-9,'half width and distance')}
})
test('wall light: the picture of the map is the same from every way to a place',()=>{
 const houses=[...Array(30)].map((_,i)=>({x:i*17%300-150,z:i*53%300-150,h:i*.4,w:12,l:9,height:8,style:'de',seed:i})),a=streetLight(148),b=streetLight(148);a.load(houses);b.load(houses)
 b.update({x:-500,z:300});for(let i=0;i<20;i++)b.update({x:-500,z:300});b.update({x:200,z:0});b.update({x:10,z:10});a.update({x:60,z:100})
 assert.deepEqual(a.frame.toArray(),b.frame.toArray());assert.deepEqual(Buffer.from(a.texture.image.data),Buffer.from(b.texture.image.data));assert.ok(a.texture.image.data.some(v=>v>20))
})
test('far shadows: two maps in one picture, steps of whole texels, and everything as before when switched off',()=>{
 const scene=new T.Scene(),sun=new T.DirectionalLight();sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-48,right:48,top:48,bottom:-48,near:1,far:240});sun.shadow.camera.updateProjectionMatrix()
 const suns=widen(sun,scene),s=sun.shadow,point=new T.Vector3(),seen=(x,z,port)=>{sun.target.position.set(x,0,z);sun.position.set(x+30,70,z+20);sun.updateMatrixWorld();sun.target.updateMatrixWorld();s.updateMatrices(sun,port);return point.set(700,0,-300).applyMatrix4(s.matrix).clone()}
 assert.equal(s.getViewportCount(),1);const plain=seen(690,-290,0)
 suns.set(true,2048);assert.equal(s.getViewportCount(),2);assert.deepEqual(s.getFrameExtents().toArray(),[2,1])
 for(const [x,z] of [[690,-290],[690.013,-290.4],[701.7,-311.2]]){
  seen(x,z,0);assert.equal(Math.round(s.camera.right-s.camera.left),2*FAR);const f=seen(x,z,1);assert.equal(Math.round(s.camera.right-s.camera.left),2*NEAR)
  // A fixed place keeps its place inside a texel while the car moves.
  const t=f.x*2048,u=seen(690,-290,1).x*2048;near(Math.abs(t-u-Math.round(t-u)),0,2e-2,'place in the texel')
 }
 // One camera object each: with a shared one Three.js keeps the far projection for the first things of the near map.
 seen(690,-290,0);const wide=s.camera;seen(690,-290,1);assert.notEqual(s.camera,wide);assert.equal(s.camera,sun.shadow.camera)
 // Copies count with the size that they really have, not with that of their shape.
 const copy=(...size)=>{const m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);m.setMatrixAt(0,new T.Matrix4().makeScale(...size));m.instanceMatrix.needsUpdate=true;return farCaster(m)}
 assert.deepEqual([copy(4,3,6),copy(.2,9,.2),copy(.3,.2,.3),copy(2,.02,2),copy(.1,2.6,3)],[true,false,false,false,true])
 // In the far map every car is one plain body; before the near map its own parts are back.
 const car=new T.Object3D(),gone=new T.Object3D();gone.visible=false;scene.add(car,gone);car.position.set(5,0,7);car.rotation.y=.5;scene.updateMatrixWorld()
 const own=new T.DirectionalLight(),pair=widen(own,scene,()=>[{o:car,l:4.6,w:1.9,h:1.45},{o:gone}]),bodies=()=>scene.children.filter(o=>o.isInstancedMesh&&o.visible)
 pair.set(true,2048);own.shadow.updateMatrices(own,0);assert.equal(car.visible,false);assert.equal(bodies().length,1);assert.equal(bodies()[0].count,1)
 const body=bodies()[0];body.computeBoundingBox();const g=new T.Box3().setFromBufferAttribute(body.geometry.attributes.position),size=g.getSize(new T.Vector3());near(size.x,1,1e-6,'width');near(size.z,1,1e-6,'length');assert.ok(size.y<=1)
 own.shadow.updateMatrices(own,1);assert.equal(car.visible,true);assert.equal(gone.visible,false);assert.equal(bodies().length,0)
 suns.set(false,2048);assert.equal(s.getViewportCount(),1);near(seen(690,-290,0).distanceTo(plain),0,1e-9,'as before')
})
