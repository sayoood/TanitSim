import {buildIndex} from './timeline.js'
self.onmessage=async({data:blobs})=>{
 try{
  const result=await buildIndex(blobs,(i,n)=>self.postMessage({progress:[i,n]}))
  const whole=result.files?.['manifest.json']?.buffer
  self.postMessage({result},whole?[whole]:[])
 }catch(err){self.postMessage({error:err.message})}
}
