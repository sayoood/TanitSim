import * as T from 'three'
// Three.js recalculates the place of every object in every picture, hidden ones
// included. Parked spare cars, far level-of-detail parts and other hidden groups
// make up most of the scene. Here a hidden object keeps its own place up to date
// and its children wait until it is shown again. updateMatrixWorld(true) still
// updates everything.
const plain=T.Object3D.prototype.updateMatrixWorld
function own(o,force){
 if(o.matrixAutoUpdate)o.updateMatrix()
 if(!o.matrixWorldNeedsUpdate&&!force)return false
 if(o.matrixWorldAutoUpdate){if(o.parent)o.matrixWorld.multiplyMatrices(o.parent.matrixWorld,o.matrix);else o.matrixWorld.copy(o.matrix)}
 o.matrixWorldNeedsUpdate=false;return true
}
function walk(o,force){
 if(!o.visible){if(own(o,force))o.childrenWait=true;return}
 if(o.childrenWait){force=true;o.childrenWait=false}
 // Cameras, skins and a few others do more than this. They keep their own way.
 if(o.updateMatrixWorld!==plain){o.updateMatrixWorld(force);return}
 if(own(o,force))force=true
 const c=o.children;for(let i=0;i<c.length;i++)walk(c[i],force)
}
export function skipHidden(scene){
 scene.updateMatrixWorld=force=>{
  if(force)return plain.call(scene,true)
  const moved=own(scene,false);for(const c of scene.children)walk(c,moved)
 }
 return scene
}
