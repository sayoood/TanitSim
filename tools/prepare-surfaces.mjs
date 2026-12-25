// Prepare the licensed CC0 geometry and surface scans for the browser.
// Run from the project root after acquire-surfaces.ps1. Requires FFmpeg.
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
const input='references/surfaces/'
const ff=(args,b)=>execFileSync('ffmpeg',['-v','error',...args],{input:b,maxBuffer:32*1024*1024,windowsHide:true})
const jpg=(name,w)=>ff(['-i',input+name+'.jpg','-vf','scale='+w+':'+w+':flags=lanczos','-q:v','3','-frames:v','1','-f','mjpeg','pipe:1'])
const j=JSON.parse(read(input+'water_manhole_cover_1k.gltf'))
const body=[read(input+'water_manhole_cover.bin')]
let offset=body[0].length
assert.equal(offset,j.buffers[0].byteLength)
assert.equal(j.images.length,3)
for(const [i,t] of j.images.entries()){
 const name=['nor_gl','Diffuse','arm'][i],bytes=jpg('water_manhole_cover_'+name,i===0?512:384)
 const pad=Buffer.alloc((4-bytes.length%4)%4)
 t.bufferView=j.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1
 delete t.uri
 body.push(bytes,pad)
 offset+=bytes.length+pad.length
}
j.buffers=[{byteLength:offset}]
j.asset.copyright='CC0 / Poly Haven'
const str=Buffer.from(JSON.stringify(j))
const json=Buffer.alloc(Math.ceil(str.length/4)*4,32)
json.set(str)
const header=Buffer.alloc(20),chunk=Buffer.alloc(8)
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+offset+json.length,8)
header.writeUInt32LE(json.length,12);header.write('JSON',16)
chunk.writeUInt32LE(offset);chunk.write('BIN\0',4)
write('public/utility.glb',Buffer.concat([header,json,chunk,...body]))
// The low-frequency masks share one fetch. R retains irregular pavement loss,
// G stores exposed aggregate intensity, B carries the red-brown patch texture.
const pixels=1024**2
const bits=Buffer.alloc(3*pixels)
for(const [k,name] of ['damage_Opacity','damage_Color','road_damaged_clean_Diffuse'].entries()){
 const f=ff(['-i',input+name+'.jpg','-vf','scale=1024:1024:flags=area','-pix_fmt','gray','-f','rawvideo','pipe:1'])
 assert.equal(f.length,pixels)
 for(let i=0;i<pixels;i++)bits[3*i+k]=f[i]
 let sum=0,sq=0
 for(const x of f){sum+=x;sq+=x*x}
 console.log(name,sum/pixels,Math.sqrt(sq/pixels-(sum/pixels)**2))
}
ff(['-f','rawvideo','-pix_fmt','rgb24','-s','1024x1024','-i','pipe:0','-frames:v','1','-compression_level','8','-y','public/repairs.png'],bits)

