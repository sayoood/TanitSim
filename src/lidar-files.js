// Point cloud files. Binary PCD (v0.7), KITTI .bin (x y z intensity float32) and nuScenes .bin (x y z intensity ring float32).
// Pure logic. Clouds are the objects of lidar-models.js assemble(): xyz (vehicle frame), intensity, ring, time, ret, label.
const FIELDS=[['x','F',4],['y','F',4],['z','F',4],['intensity','F',4],['ring','U',2],['time','F',4],['ret','U',1],['label','U',2]]
const enc=new TextEncoder(),dec=new TextDecoder()

export function writePCD(c,{viewpoint=[0,0,0,1,0,0,0]}={}){
 const n=c.n,stride=FIELDS.reduce((s,f)=>s+f[2],0)
 const head='# .PCD v0.7 - Point Cloud Data file format\nVERSION 0.7\nFIELDS '+FIELDS.map(f=>f[0]).join(' ')+'\nSIZE '+FIELDS.map(f=>f[2]).join(' ')+
  '\nTYPE '+FIELDS.map(f=>f[1]).join(' ')+'\nCOUNT '+FIELDS.map(()=>1).join(' ')+'\nWIDTH '+n+'\nHEIGHT 1\nVIEWPOINT '+viewpoint.join(' ')+'\nPOINTS '+n+'\nDATA binary\n'
 const h=enc.encode(head),out=new Uint8Array(h.length+n*stride),dv=new DataView(out.buffer)
 out.set(h)
 let o=h.length
 for(let i=0;i<n;i++){
  dv.setFloat32(o,c.xyz[3*i],true);dv.setFloat32(o+4,c.xyz[3*i+1],true);dv.setFloat32(o+8,c.xyz[3*i+2],true)
  dv.setFloat32(o+12,c.intensity[i],true);dv.setUint16(o+16,c.ring[i],true);dv.setFloat32(o+18,c.time[i],true)
  dv.setUint8(o+22,c.ret[i]);dv.setUint16(o+23,c.label[i],true)
  o+=stride
 }
 return out
}
export function readPCD(bytes){
 bytes=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
 const key='DATA binary\n',probe=dec.decode(bytes.subarray(0,Math.min(bytes.length,2048))),end=probe.indexOf(key)
 if(end<0)throw Error('Not a binary PCD')
 const head=probe.slice(0,end),body=end+key.length
 const get=k=>head.match(new RegExp('^'+k+' (.*)$','m'))?.[1].trim().split(/\s+/)
 const names=get('FIELDS'),sizes=get('SIZE').map(Number),types=get('TYPE'),n=Number(get('POINTS')[0])
 if(!names||!sizes||!types||!Number.isInteger(n)||n<0)throw Error('Invalid PCD header')
 const stride=sizes.reduce((a,b)=>a+b,0)
 if(bytes.length<body+n*stride)throw Error('Truncated PCD')
 const offs=[];let a=0;for(const s of sizes){offs.push(a);a+=s}
 const dv=new DataView(bytes.buffer,bytes.byteOffset+body,n*stride)
 const idx=Object.fromEntries(names.map((k,i)=>[k,i]))
 const read=(k,i)=>{
  const j=idx[k]
  if(j===undefined)return 0
  const o=i*stride+offs[j],sz=sizes[j],t=types[j]
  return t==='F'?(sz===4?dv.getFloat32(o,true):dv.getFloat64(o,true)):t==='U'?(sz===1?dv.getUint8(o):sz===2?dv.getUint16(o,true):dv.getUint32(o,true)):(sz===1?dv.getInt8(o):sz===2?dv.getInt16(o,true):dv.getInt32(o,true))
 }
 const c={n,xyz:new Float32Array(3*n),intensity:new Uint8Array(n),ring:new Uint16Array(n),time:new Float32Array(n),ret:new Uint8Array(n),label:new Uint16Array(n)}
 for(let i=0;i<n;i++){
  c.xyz[3*i]=read('x',i);c.xyz[3*i+1]=read('y',i);c.xyz[3*i+2]=read('z',i)
  c.intensity[i]=Math.round(read('intensity',i));c.ring[i]=read('ring',i);c.time[i]=read('time',i);c.ret[i]=read('ret',i);c.label[i]=read('label',i)
 }
 return c
}
// KITTI: intensity scaled to 0..1 as in the public benchmark.
export function writeKitti(c){
 const f=new Float32Array(4*c.n)
 for(let i=0;i<c.n;i++){f[4*i]=c.xyz[3*i];f[4*i+1]=c.xyz[3*i+1];f[4*i+2]=c.xyz[3*i+2];f[4*i+3]=c.intensity[i]/255}
 return new Uint8Array(f.buffer)
}
export function readKitti(bytes){
 if(bytes.byteLength%16)throw Error('KITTI bin size is not a multiple of 16 bytes')
 const f=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),n=f.length/4
 const c={n,xyz:new Float32Array(3*n),intensity:new Uint8Array(n)}
 for(let i=0;i<n;i++){c.xyz.set(f.subarray(4*i,4*i+3),3*i);c.intensity[i]=Math.round(f[4*i+3]*255)}
 return c
}
// nuScenes LIDAR_TOP .bin: x y z intensity(0..255) ring, float32.
export function writeNuscenes(c){
 const f=new Float32Array(5*c.n)
 for(let i=0;i<c.n;i++){f[5*i]=c.xyz[3*i];f[5*i+1]=c.xyz[3*i+1];f[5*i+2]=c.xyz[3*i+2];f[5*i+3]=c.intensity[i];f[5*i+4]=c.ring[i]}
 return new Uint8Array(f.buffer)
}
export function readNuscenes(bytes){
 if(bytes.byteLength%20)throw Error('nuScenes bin size is not a multiple of 20 bytes')
 const f=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),n=f.length/5
 const c={n,xyz:new Float32Array(3*n),intensity:new Uint8Array(n),ring:new Uint16Array(n)}
 for(let i=0;i<n;i++){c.xyz.set(f.subarray(5*i,5*i+3),3*i);c.intensity[i]=f[5*i+3];c.ring[i]=f[5*i+4]}
 return c
}

// ---- recording extension --------------------------------------------------------------------
// Archive layout (added next to cameras/ and the depth and instance maps):
//   lidar/<sensor>/<tick 9 digits>.pcd        binary PCD, vehicle frame
//   surround/<name>/top/<tick 9 digits>.jpg   stitched top or bowl view
//   surround/<name>/<cam>/<tick 9 digits>.jpg raw fisheye frames (optional)
// manifest.lidar:    [{name,model,mount:{x,y,z,yaw,pitch,roll},hz,mode,startAz,fps,format:'pcd'}]
// manifest.surround: {name,config:{...}, cameras:[{name,pose,fov}], fps, raw:boolean}
// frame.lidar:    {<sensor>:'lidar/<sensor>/<tick>.pcd'}   frame.surround: {<name>:{top:'surround/...',raw:{CAM:'...'}}}
export const lidarPath=(name,tick)=>'lidar/'+name+'/'+String(tick).padStart(9,'0')+'.pcd'
export const surroundPath=(name,cam,tick)=>'surround/'+name+'/'+cam+'/'+String(tick).padStart(9,'0')+'.jpg'
const NAME=/^[a-zA-Z0-9_]{1,48}$/
const num=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
export function readLidarSetup(list){
 if(!Array.isArray(list)||list.length>8)throw Error('Expected 0-8 lidar sensors')
 const names=new Set()
 return list.map(s=>{
  if(typeof s?.name!=='string'||!NAME.test(s.name)||names.has(s.name))throw Error('Invalid or duplicate lidar name')
  names.add(s.name)
  const m=s.mount
  if(typeof s.model!=='string'||!m||!num(m.x,-3,5)||!num(m.y,-1.5,1.5)||!num(m.z,0,3)||!num(m.yaw??0,-180,180)||!num(m.pitch??0,-90,90)||!num(m.roll??0,-180,180))throw Error(s.name+' · Invalid lidar mount')
  if(!num(s.hz,1,60)||!['strongest','last','first','dual'].includes(s.mode))throw Error(s.name+' · Invalid lidar rate or mode')
  return {name:s.name,model:s.model,mount:{x:m.x,y:m.y,z:m.z,yaw:m.yaw??0,pitch:m.pitch??0,roll:m.roll??0},hz:s.hz,mode:s.mode,startAz:s.startAz??180,format:'pcd'}
 })
}
// Called by the lead from validateManifest(meta,files) after the camera loop. Returns the number of files it accounts for.
export function validateSensorFiles(meta,files,knownModels){
 let count=0
 const sensors=meta.lidar?readLidarSetup(meta.lidar):[]
 for(const s of sensors)if(knownModels&&!knownModels.includes(s.model))throw Error(s.name+' · Unknown lidar model')
 const surround=meta.surround
 if(surround!=null&&(typeof surround!=='object'||!NAME.test(surround.name||'')||!Array.isArray(surround.cameras)||surround.cameras.length>8))throw Error('Invalid surround view description')
 for(const f of meta.frames){
  for(const [name,path] of Object.entries(f.lidar||{})){
   if(!sensors.some(s=>s.name===name)||path!==lidarPath(name,f.tick)||!files[path]?.length)throw Error('Wrong lidar file or tick')
   readPCD(files[path]) // header and length are checked
   count++
  }
  for(const [name,p] of Object.entries(f.surround||{})){
   if(!surround||name!==surround.name||p.top!==surroundPath(name,'top',f.tick)||!files[p.top]?.length)throw Error('Wrong surround file or tick')
   count++
   for(const [cam,path] of Object.entries(p.raw||{})){
    if(!surround.raw||!surround.cameras.some(c=>c.name===cam)||path!==surroundPath(name,cam,f.tick)||!files[path]?.length)throw Error('Wrong raw surround frame')
    count++
   }
  }
 }
 return count
}
// Recording.push extension: add the files for this tick and record them in the frame. files: the Recording.files map.
export function pushSensors(rec,tick,{lidar={},surround=null},frame=rec.meta.frames.at(-1)){
 for(const [name,cloud] of Object.entries(lidar)){
  const bytes=cloud instanceof Uint8Array?cloud:writePCD(cloud),key=lidarPath(name,tick)
  rec.files[key]=bytes;rec.bytes+=bytes.length;rec.overhead+=96+2*key.length
  ;(frame.lidar??={})[name]=key
 }
 if(surround){
  const sv={top:surroundPath(surround.name,'top',tick)}
  rec.files[sv.top]=surround.top;rec.bytes+=surround.top.length
  if(surround.raw){sv.raw={};for(const [cam,bytes] of Object.entries(surround.raw)){const k=surroundPath(surround.name,cam,tick);rec.files[k]=bytes;rec.bytes+=bytes.length;sv.raw[cam]=k}}
  ;(frame.surround??={})[surround.name]=sv
 }
}
