// Summarize small interior sample windows. No reference images are copied into the scene.
import {execFileSync} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
const poses=['autumn','market','central','clear','pass','avenue','crossing','bridge','powder','snow']
const inputs=process.argv.slice(2)
if(![0,10].includes(inputs.length))throw Error('Provide ten ordered reference frames or no inputs')
function sample(p){
 const data=execFileSync('ffmpeg',['-v','error','-i',p,'-vf','scale=400:224','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-'],{windowsHide:true})
 function patch(x0,x1,y0,y1){
  const rgb=[0,0,0],ys=[]
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const k=3*(y*400+x)
   for(let c=0;c<3;c++)rgb[c]+=data[k+c]
   ys.push(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2])
  }
  ys.sort((a,b)=>a-b)
  return {rgb:rgb.map(c=>Math.round(c/ys.length)),luma:[.05,.5,.95].map(f=>Math.round(ys[Math.floor(f*ys.length)]))}
 }
 return {far:patch(160,240,26,70),near:patch(155,245,168,188),frame:patch(17,383,26,188)}
}
const report={}
for(const [i,key] of poses.entries()){
 const row=report[key]={}
 if(inputs.length)row.reference=sample(inputs[i])
 for(const v of inputs.length?[26]:[26,28])row[v]=sample('evidence/light-'+v+'-'+key+'.jpg')
 console.log(key,...Object.values(row).map(a=>a.near.rgb.join('/')+' '+a.frame.luma.join('/')))
}
await writeFile('evidence/'+(inputs.length?'reference-tones':'render-tones')+'.json',JSON.stringify(report,null,2))
