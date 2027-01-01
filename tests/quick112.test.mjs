import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {skipHidden} from '../src/quick-scene.js'

const at=o=>new T.Vector3().setFromMatrixPosition(o.matrixWorld).toArray()
test('a hidden group catches up when it is shown again',()=>{
 const scene=skipHidden(new T.Scene()),car=new T.Group(),wheel=new T.Group(),still=new T.Group();scene.add(car);car.add(wheel);wheel.add(still)
 wheel.position.x=1;still.position.y=2;still.updateMatrix();still.matrixAutoUpdate=false
 scene.updateMatrixWorld();assert.deepEqual(at(still),[1,2,0])
 car.visible=false;car.position.z=5;scene.updateMatrixWorld()
 assert.deepEqual(at(car),[0,0,5],'the hidden object itself stays up to date')
 assert.deepEqual(at(still),[1,2,0],'its parts wait')
 car.visible=true;scene.updateMatrixWorld();assert.deepEqual(at(still),[1,2,5])
})
test('a forced update reaches hidden parts, as the lidar and the top view need it',()=>{
 const scene=skipHidden(new T.Scene()),car=new T.Group(),lamp=new T.Group();scene.add(car);car.add(lamp);car.visible=false;car.position.x=3
 scene.updateMatrixWorld(true);assert.deepEqual(at(lamp),[3,0,0])
})
test('cameras keep their own update',()=>{
 const scene=skipHidden(new T.Scene()),cam=new T.PerspectiveCamera();scene.add(cam);cam.position.z=4;scene.updateMatrixWorld()
 assert.equal(cam.matrixWorldInverse.elements[14],-4)
})
test('the lidar passes update everything and see the colour of photographed leaves',async()=>{
 const src=f=>readFile(new URL('../src/'+f,import.meta.url),'utf8')
 for(const f of ['lidar.js','surround.js'])assert.match(await src(f),/scene\.updateMatrixWorld\(true\)/)
 for(const f of ['photo-trees.js','photo-low.js'])assert.match(await src(f),/discard;diffuseColor\.rgb=\w+D\.rgb/)
})
test('unchanged parts are left alone, and every kind of change still arrives (0.121)',()=>{
 const scene=skipHidden(new T.Scene()),car=new T.Group(),door=new T.Group(),lamp=new T.Object3D(),other=new T.Group();scene.add(car,other);car.add(door);door.add(lamp);lamp.position.set(1,0,0);other.position.set(0,9,0)
 scene.updateMatrixWorld();let count=0;const old=lamp.updateMatrix;lamp.updateMatrix=function(){count++;old.call(this)}
 for(let i=0;i<5;i++)scene.updateMatrixWorld();assert.equal(count,0,'nothing moved')
 car.position.x=4;scene.updateMatrixWorld();assert.deepEqual(at(lamp),[5,0,0]);assert.equal(count,0,'only the place in the world changed')
 door.rotation.y=Math.PI/2;scene.updateMatrixWorld();assert.ok(Math.abs(at(lamp)[2]+1)<1e-9,'turned parent');door.rotation.y=0
 lamp.scale.x=3;door.scale.x=2;scene.updateMatrixWorld();assert.deepEqual(at(lamp),[6,0,0]);assert.equal(lamp.matrixWorld.elements[0],6)
 other.add(lamp);scene.updateMatrixWorld();assert.deepEqual(at(lamp),[1,9,0],'a part that changes its owner')
 lamp.visible=false;other.position.y=2;scene.updateMatrixWorld();lamp.visible=true;scene.updateMatrixWorld();assert.deepEqual(at(lamp),[1,2,0],'a hidden part catches up');lamp.calm=true;other.position.y=3;scene.updateMatrixWorld();assert.deepEqual(at(lamp),[1,3,0],'a fixed part goes with its owner');car.add(lamp);scene.updateMatrixWorld();assert.deepEqual(at(lamp),[5,0,0]);other.add(lamp);lamp.calm=false;other.position.y=2;lamp.position.x=7;scene.updateMatrixWorld();assert.deepEqual(at(lamp),[7,2,0]);scene.updateMatrixWorld(true);assert.deepEqual(at(lamp),[7,2,0])
})
test('a moving tree of parts gives the same places as Three.js itself, to the last bit',()=>{
 let a=7;const r=()=>{a=Math.imul(a^a>>>13,0x5bd1e995)+1|0;return (a>>>0)/4294967296}
 const grow=s=>{const all=[s];for(let i=0;i<120;i++){const o=new T.Object3D();all[i*7%all.length].add(o);all.push(o)}return all},A=grow(skipHidden(new T.Scene())),B=grow(new T.Scene())
 for(let n=0;n<60;n++){
  for(let k=0;k<12;k++){const i=1+Math.floor(r()*120),what=Math.floor(r()*4),v=[r()*9,r()*9,r()*9];for(const L of [A,B]){const o=L[i];if(what===0)o.position.set(...v);else if(what===1)o.rotation.set(...v);else if(what===2)o.scale.set(...v);else o.visible=v[0]>3}}
  A[0].updateMatrixWorld();B[0].updateMatrixWorld()
  for(let i=0;i<A.length;i++){let shown=A[i].visible||A[i].children.length>0;/* a hidden part without children waits until it is shown */for(let o=A[i].parent;o;o=o.parent)shown&&=o.visible;if(shown)assert.deepEqual(A[i].matrixWorld.elements,B[i].matrixWorld.elements)}
 }
})
