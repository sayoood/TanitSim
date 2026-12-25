// The cabin of the A6: shapes after photographs of the real car. Nothing may stand in front of a display.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
// the modules paint small pictures when they load; here a canvas that accepts everything is enough
const ctx=new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:10}):k in t?t[k]:()=>ctx,set:(t,k,v)=>(t[k]=v,true)})
globalThis.document??={createElement:()=>({width:1,height:1,style:{},getContext:()=>ctx,addEventListener(){}}),createElementNS:()=>({style:{},addEventListener(){},removeEventListener(){},set src(v){}})}
globalThis.Path2D??=class{}
const {PANEL,panelBox,MIDDLE,L,at}=await import('../src/a6-front.js'),{cabin}=await import('../src/a6-cabin.js')
const car=new T.Group(),made=cabin(car);car.updateMatrixWorld(true)
const meshes=[];made.root.traverse(o=>o.isMesh&&meshes.push(o))
const eye=new T.Vector3(-.361,1.198,-.011),named=n=>meshes.find(o=>o.name===n)
// share of the points of a display that the eye sees directly
function free(screen,from,skip=()=>false){
 const p=screen.geometry.attributes.position,v=new T.Vector3(),rc=new T.Raycaster(),list=meshes.filter(o=>!skip(o));let n=0,ok=0
 for(let i=0;i<p.count;i+=7){v.fromBufferAttribute(p,i).applyMatrix4(screen.matrixWorld);const d=v.distanceTo(from);rc.set(from,v.clone().sub(from).normalize());rc.near=.02;rc.far=d-.0015;n++;if(!rc.intersectObjects(list,false).some(h=>h.object!==screen))ok++}
 return ok/n
}
test('the outline of the panel is one smooth curve with its widest place in the middle',()=>{
 let worst=0;for(let i=0;i<PANEL.length;i++){const a=PANEL[i],b=PANEL[(i+1)%PANEL.length],c=PANEL[(i+2)%PANEL.length],t=Math.atan2(c[1]-b[1],c[0]-b[0])-Math.atan2(b[1]-a[1],b[0]-a[0]);worst=Math.max(worst,Math.abs(Math.atan2(Math.sin(t),Math.cos(t))))}
 assert.ok(worst<14*Math.PI/180,'sharpest corner '+(worst*57.3).toFixed(1)+' degrees')
 const [x0,x1,y0,y1]=panelBox,left=PANEL.find(p=>p[0]===x0),right=PANEL.find(p=>p[0]===x1);for(const p of [left,right])assert.ok(p[1]>y0+.05&&p[1]<y1-.02)
 assert.ok(x1-x0>.82&&x1-x0<.88);assert.ok(MIDDLE+y1<1.03)
})
test('nothing stands in front of the mirror screens (a tube ran through the left one before)',()=>{
 for(const [i,m] of made.mirrors.slice(1).entries())assert.ok(free(m.face,eye)>.985,(i?'right':'left')+' '+free(m.face,eye))
})
test('the driver sees the instruments above the wheel, and the screen of the passenger',()=>{
 assert.ok(free(named('Panoramic instrument display'),eye)>.93,'panel '+free(named('Panoramic instrument display'),eye))
 const wheel=o=>{for(let p=o;p;p=p.parent)if(p===made.hub)return true;return false}
 assert.ok(free(named('Passenger display'),new T.Vector3(.361,1.17,.05),wheel)>.97)
})
test('dashboard and doors follow one line that is the same on both sides',()=>{
 for(const s of [.1,.5,.7,.9,1.2]){const a=at(s,.02,.8),b=at(-s,.02,.8);assert.ok(Math.abs(a[0]+b[0])<2e-3&&Math.abs(a[2]-b[2])<2e-3)}
 assert.ok(L>1.5&&L<2.1);let turn=0;for(let s=-L+.03;s<L-.03;s+=.01){const a=at(s-.01,0,0),b=at(s,0,0),c=at(s+.01,0,0),t=Math.atan2(c[2]-b[2],c[0]-b[0])-Math.atan2(b[2]-a[2],b[0]-a[0]);turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(t),Math.cos(t))))}assert.ok(turn<8*Math.PI/180,'sharpest bend '+(turn*57.3).toFixed(1))
})
test('at night the cabin gives less light of its own',()=>{
 const sum=()=>meshes.reduce((a,o)=>a+(o.material.emissiveIntensity<=.3?o.material.emissiveIntensity:0),0);made.dim(0);const day=sum();made.dim(1);assert.ok(sum()<day*.5);made.dim(0);assert.ok(Math.abs(sum()-day)<1e-6)
})
