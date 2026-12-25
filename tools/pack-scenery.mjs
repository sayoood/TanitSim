// Pack the selected CC0 GLBs at their projected display size.
// Geometry, UV, tangent, metallic/roughness channel conventions stay intact.
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const sites=["mini-excavator","land-surveyor","female-construction-worker","city-transit-bus","european-house","italian-stone-farmhouse","red-brick-cottage","old-farmhouse"]
const people=['walking-pedestrian-man','walking-pedestrian-woman','cyclist-riding-road-bike']
const cars=["realistic-modern-car","black-car","luxury-station-wagon","white-delivery-van","cream-hatchback-car","brown-hatchback-car"]
function run(args,data){
 return execFileSync('ffmpeg',['-v','error','-y',...args],{windowsHide:true,input:data,maxBuffer:16000000})
}
function pad(buf,n=0){
 const out=Buffer.alloc(Math.ceil(buf.length/4)*4,n);out.set(buf);return out
}
for(const key of [...sites,...people,...cars]){
 const file=readFileSync('references/mint/'+key+'.glb')
 const n=file.readUInt32LE(12),doc=JSON.parse(file.subarray(20,20+n))
 const body=file.subarray(28+n),blocks=[]
 let length=0
 const dims=[cars.includes(key)||key.includes('house')||key.includes('cottage')?2048:1024,512,1024]
 for(const [i,v] of doc.bufferViews.entries()){
  let data=body.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)
  const index=doc.images.findIndex(image=>image.bufferView===i)
  if(index>=0&&dims[index]<2048){
   if(doc.images[index].mimeType!=='image/jpeg')throw Error('Expected JPEG material')
   data=run(['-i','pipe:0','-vf','scale='+dims[index]+':-1:flags=lanczos','-q:v','3','-f','mjpeg','pipe:1'],data)
  }
  v.byteOffset=length;v.byteLength=data.length
  const block=pad(data);blocks.push(block);length+=block.length
 }
 doc.buffers[0].byteLength=length
 const json=pad(Buffer.from(JSON.stringify(doc)),32)
 const header=file.subarray(0,20),chunk=file.subarray(20+n,28+n)
 header.writeUInt32LE(json.length+28+length,8);header.writeUInt32LE(json.length,12);chunk.writeUInt32LE(length,0)
 const result=Buffer.concat([header,json,chunk,...blocks])
 writeFileSync('public/'+(sites.includes(key)?'site_':'')+key+'.glb',result)
 console.log(key,file.length,result.length)
}
for(const [name,size] of [['stone_wall_Diffuse',1024],['stone_wall_nor_gl',1024],['aerial_grass_rock_Diffuse',1024],['worn_asphalt_Diffuse',1024],['asphalt_02_nor_gl',1024],['asphalt_02_Rough',1024]]){
 run(['-i','references/materials/'+name+'.jpg','-vf','scale='+size+':-1:flags=lanczos','-q:v','3','public/'+name+'.jpg'])
}
