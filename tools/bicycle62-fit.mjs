// Fit the upper edge only. The lower edge and front quarter are occluded.
// Axis-aligned silhouette, not a reconstruction of metric depth.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const input=JSON.parse(await readFile('evidence/bicycle62-profiles.json'))
const photo=input.sources[0]
const [a,b]=photo.objects.filter(o=>o.prompt==='wheel fender'&&o.score>.8)
assert.equal(a.bounds[0],354)
assert.equal(b.bounds[0],150)
function columns(o){
 const width=o.bounds[2]-o.bounds[0]
 const data=o.columns.map(([x,y,z])=>[(x-o.bounds[0])/width,y,z])
 const baselines=data.filter(([u])=>u>=.52&&u<=.82).map(d=>d[2]).sort((a,b)=>a-b)
 const base=baselines[baselines.length>>1]
 const pts=data.filter(([u])=>u>=.26&&u<=.99).map(([u,y])=>[u,(base-y)/width])
 return {base,width,pts}
}
const train=columns(a),check=columns(b)
function fit(pts){
 let result={error:Infinity}
 for(let i=150;i<=360;i+=2)for(let j=40;j<=100;j++){
  const p=i/100,q=j/100
  let xy=0,xx=0,yy=0
  for(const [u,y]of pts){
   const x=(1-Math.abs(2*u-1)**p)**q
   xy+=x*y;xx+=x*x;yy+=y*y
  }
  const height=xy/xx,error=yy-xy*height
  if(error<result.error)result={p,q,height:+height.toFixed(7),error}
 }
 return result
}
const {p,q,height}=fit(train.pts)
const predict=u=>height*(1-Math.abs(2*u-1)**p)**q
// Original 0.61 skirt outline in the same nose-to-tail coordinate.
function original(u){
 const x=-.169-.698*u
 if(x>-.436)return (.476+.211*(-x-.169)/.267-.382)/.698
 const t=(-.148+Math.sqrt(.148**2+4*.283*(x+.867)))/(.566)
 return (.85*t-.545*t*t)/.698
}
function metrics({width,base,pts},fn){
 const errors=pts.map(([u,y])=>(fn(u)-y)*width)
 return {width,base,n:errors.length,rmse_px:Math.sqrt(errors.reduce((a,e)=>a+e*e,0)/errors.length),max_px:Math.max(...errors.map(Math.abs))}
}
const result={source:photo.sha256,checkpoint:input.checkpoint,roi:photo.roi_xyxy,p,q,height,
 train:{score:a.score,old:metrics(train,original),fit:metrics(train,predict)},
 second:{score:b.score,old:metrics(check,original),fit:metrics(check,predict)}}
console.log(result)
assert.ok(result.second.fit.rmse_px<result.second.old.rmse_px)
await writeFile('evidence/bicycle62-fit.json',JSON.stringify(result,null,2))
await writeFile('src/fender-profile.js','// Refit with tools/bicycle62-fit.mjs using the SAM 3 profile.\nexport const fenderHeight=u=>'+height+'*(1-Math.abs(2*u-1)**'+p+')**'+q+'\n')
