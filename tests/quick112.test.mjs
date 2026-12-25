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
