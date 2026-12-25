// Pack surface scans into the RGB storage of the existing roughness sampler.
import {execFileSync} from 'node:child_process'
import {relief} from './surface-samples.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const ff=(args,input)=>execFileSync('ffmpeg',['-v','error','-y',...args],{input,windowsHide:true,maxBuffer:16000000})
const chan=id=>ff(['-i','references/materials/'+id+'.jpg','-vf','scale=1024:1024:flags=lanczos','-f','rawvideo','-pix_fmt','gray','pipe:1'])
const asphalt=chan('asphalt_07_Diffuse'),grade=chan('asphalt_01_Diffuse')
const rough=ff(['-i','public/asphalt_02_Rough.jpg','-vf','scale=1024:1024:flags=lanczos','-f','rawvideo','-pix_fmt','gray','pipe:1'])
const worn=relief()
const packed=Buffer.alloc(1024*1024*4)
for(let i=0;i<rough.length;i++){
 packed[4*i]=asphalt[i]
 packed[4*i+1]=rough[i]
 packed[4*i+2]=grade[i]
 packed[4*i+3]=worn[(i>>12)*256+((i%1024)>>2)]
}
ff(['-f','rawvideo','-pix_fmt','rgba','-s','1024x1024','-i','pipe:0','-frames:v','1','-compression_level','7','public/streetRough.png'],packed)
ff(['-i','references/materials/concrete_pavement_Diffuse.jpg','-vf','scale=1024:1024:flags=lanczos','-q:v','2','public/pavers.jpg'])
for(const name of ['streetRough.png','pavers.jpg']){
 const b=readFileSync('public/'+name)
 console.log(name,b.length,createHash('sha256').update(b).digest('hex'))
}
