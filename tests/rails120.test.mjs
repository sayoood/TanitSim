import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Mesher} from '../src/mesher.js'
// The furniture draws small canvases when it is loaded; here nothing is painted.
const pen=new Proxy({},{get:(o,k)=>k==='measureText'?()=>({width:1}):k==='getImageData'||k==='createImageData'?(a,b,w=1,h=1)=>({data:new Uint8ClampedArray(4*w*h),width:w,height:h}):/Gradient|Pattern/.test(String(k))?()=>({addColorStop(){}}):o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})
globalThis.document??={createElement:()=>({width:1,height:1,style:{},getContext:()=>pen})}
const {furniture}=await import('../src/site-furniture.js')

test('barriers and rails show their outside', () => {
 const f=furniture({illuminance:{affect(){}},adopt(){},lightField:{attach(){}},plain:{},metal:{},wall:{}})
 for(const kind of ['guard','jersey','parapet'])for(const turn of [0,2.1]){
  const extra={},steel=new Mesher(extra),walls=new Mesher(extra),pts=[...Array(12)].map((_,i)=>[i*4*Math.cos(turn),.1*i,i*4*Math.sin(turn)+.02*i*i])
  f.rail({steel,walls},{kind,pts},new T.Group())
  for(const m of [steel,walls]){let n=0;const P=m.p,N=m.n
   for(let i=0;i<m.i.length;i+=3){const [a,b,c]=[0,1,2].map(k=>m.i[i+k]*3),u=[0,1,2].map(k=>P[b+k]-P[a+k]),v=[0,1,2].map(k=>P[c+k]-P[a+k]),q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],d=[0,1,2].reduce((s,k)=>s+q[k]*(N[a+k]+N[b+k]+N[c+k]),0)
    n++;assert.ok(d>-1e-9,kind+' triangle '+i/3+' faces inwards')}
   if(m===steel&&kind!=='jersey'||m===walls&&kind==='jersey')assert.ok(n>50,kind+' has '+n)}
 }
})
