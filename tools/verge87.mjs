// Camera stability probe. Freeze dynamics, illumination, wind and time.
// Move the camera longitudinally in 4 mm increments. Track ground patches
// in world coordinates with bilinear luminance sampling, before video coding.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const previous=process.argv.includes('--previous')
const replace=previous?async page=>{
 await page.route('**/src/*.js',r=>r.fulfill({path:'published/src/'+new URL(r.request().url()).pathname.split('/').pop(),contentType:'text/javascript'}))
}:null
const {page,close}=await launch(1280,784,'?test&vehicle=q4',replace)
try{
 const data=await page.evaluate(async()=>{
  const {createSim,at,width,zones}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {entrances,planVillage}=await import('./src/court-layout.js')
  const {build}=await import('./src/build.js')
  const {Vector3}=await import('three')
  const v=lab.view,s=createSim(5,{egoModel:'q4',density:0,walkers:0,shopWalkers:0}),w={...skies,wind:0}
  const gates=entrances(planVillage().houses).filter(g=>g.side>0)
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  const result=[]
  for(const [name,station,lo,hi,offset,depth] of [
   ['drive',gates[1].s-9,.16,2.4,7.53,3],
   ['verge',gates[1].s-9,.45,2.6,13,11],
   ['grass',zones[5].s,.37,2.08,19,23],
   ['edge',416,-.39,.14,10,31],
   ['rural',zones[4].s+15,.33,1.92,16,24]
  ]){
   const pts=[],n=181
   for(let i=0;i<n;i++)for(let j=0;j<68;j++){
    const a=station+offset+depth*i/n,b=width(a)+lo+(hi-lo)*j/68,p=at(a,b)
    pts.push([p.x,b<width(a)?.006:name==='drive'?-.002:-.041,p.z])
   }
   let frames=0,count=0,large=0,sum=0,max=0,last
   for(let k=0;k<15;k++){
    const st=station+.004*k
    Object.assign(s.ego,at(st,1.52),{s:st,d:1.52})
    v.update(s,w);v.show(s,w,'drone',droneDefault)
    const source=v.renderer.domElement
    const W=canvas.width=source.width,H=canvas.height=source.height
    ctx.drawImage(source,0,0)
    const rgb=ctx.getImageData(0,0,W,H).data,p=new Vector3()
    const l=i=>.2126*rgb[4*i]+.7152*rgb[4*i+1]+.0722*rgb[4*i+2]
    const f=pts.map(q=>{
     p.set(...q).project(v.cam)
     const x=(p.x+1)*W*.5-.5,y=(1-p.y)*H*.5-.5
     if(x<0||y<0||x>=W-1||y>=H-1)return NaN
     const i=Math.floor(x)+W*Math.floor(y),a=x%1,b=y%1
     return (1-b)*((1-a)*l(i)+a*l(i+1))+b*((1-a)*l(i+W)+a*l(i+W+1))
    })
    if(last)for(let j=0;j<f.length;j++){
     const d=Math.abs(f[j]-last[j])
     if(!Number.isFinite(d))continue
     count++;large+=d>18;sum+=d;max=Math.max(max,d)
    }
    last=f;frames++
   }
   result.push({name,station,frames,count,large,mean:sum/count,max,ppm:1e6*large/count})
  }
  return {build,result}
 })
 if(previous)assert.equal(data.build,'TaniWorld 0.86.1')
 assert.ok(data.result.every(r=>r.count>60000))
 console.log(data.build,data.result.map(r=>[r.name,r.large,r.mean.toFixed(3)]))
 await writeFile('evidence/road87-'+(previous?'baseline':process.argv.includes('--trial')?'trial':'stability')+'.json',JSON.stringify(data,null,2))
}finally{await close()}
