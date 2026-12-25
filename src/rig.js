import {isCalibrated,matchesCalibrated} from './calibrated.js'
import {lensModel} from './projection.js'
import {readLook,known} from './camera-look.js'
const settings={
 width:[128,5888,true],height:[96,3072,true],fps:[1,60,true],fov:[25,150],
 exposure:[.1,4],right:[-4,4],up:[.1,6],forward:[-4,4],yaw:[-180,180],pitch:[-90,90],roll:[-180,180]
}
const lens={middleGray:[.05,.42],slew:[.5,12],cornerK:[-.12,.2],sigma:[0,2],vignette:[0,2],veil:[0,.05],noise:[0,2]}
export function readRig(doc){
 if(doc?.schema!=='tani.rig/1'&&doc?.schema!=='taniworld/1')throw Error('Use a TaniWorld rig or manifest')
 if(!Array.isArray(doc.rig)||!doc.rig.length||doc.rig.length>128)throw Error('Expected 1–128 cameras')
 const names=new Set()
 return doc.rig.map((input,i)=>{
  const name=input?.name
  if(typeof name!=='string'||!/^[a-zA-Z0-9_]{1,48}$/.test(name)||Object.hasOwn(Object.prototype,name)||names.has(name))throw Error('Invalid or duplicate name at camera '+(i+1))
  names.add(name)
  const out={name}
  const numbers=list=>{
   for(const [key,[min,max,integer]] of Object.entries(list)){
    const x=input[key]
    if(!Number.isFinite(x)||integer&&!Number.isInteger(x)||x<min||x>max)throw Error(name+' · Invalid '+key)
    out[key]=x
   }
  }
  numbers(settings)
  if('maps' in input){if(typeof input.maps!=='boolean')throw Error('Invalid map flag');out.maps=input.maps}
  if('optics' in input){
   if(typeof input.optics!=='boolean')throw Error(name+' · Invalid optical profile')
   out.optics=input.optics
   if(input.optics||'auto' in input){
    if(typeof input.auto!=='boolean')throw Error(name+' · Invalid exposure mode')
    out.auto=input.auto;numbers(lens)
   }
  }
  if(input.look!=null){
   const {preset,amounts}=input.look
   if(!known(preset)||amounts!=null&&Object.values(amounts).some(x=>!Number.isFinite(x)))throw Error(name+' · Unknown imager')
   const look=readLook(input.look);if(look.preset!=='off')out.look=look
  }
  if(input.profile!=null){
   out.profile=input.profile
   if(!isCalibrated(out)||!matchesCalibrated(out))throw Error(name+' · Invalid calibrated camera')
  }
  return out
 })
}
export function rigProfile(rig){
 const profile={schema:'tani.rig/1',rig}
 return JSON.stringify({...profile,rig:readRig(profile)},null,2)
}
export function rigCost(rig){
 let W=0,H=0,tick=0,rate=0,meshW=0,meshH=0,warpW=0,warpH=0
 for(const c of rig){
  tick+=c.width*c.height*(c.maps?8:4)
  rate+=c.width*c.height*c.fps*(c.maps?2:1)
  if(c.maps){
   const f=c.optics?lensModel(c).cover:1
   meshW=Math.max(meshW,Math.ceil(c.width*f));meshH=Math.max(meshH,Math.ceil(c.height*f))
   if(c.optics){warpW=Math.max(warpW,c.width);warpH=Math.max(warpH,c.height)}
  }
  if(c.optics){
   const {cover}=lensModel(c)
   W=Math.max(W,Math.ceil(c.width*cover));H=Math.max(H,Math.ceil(c.height*cover))
  }
 }
 return {width:W,height:H,mapMiB:(meshW*meshH*8+warpW*warpH*4)/1048576,rayMiB:rig.some(isCalibrated)?3.75:0,tickMiB:tick/1048576,scratchMiB:W*H*12/1048576,mpPerSecond:rate/1e6}
}
