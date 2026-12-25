// Diagnostic statistics only. The shots are different locations. Never
// compare scene content pixel by pixel or infer driving quality from this.
import {execFileSync} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
const width=810,height=384
function features(name){
 const image=execFileSync('ffmpeg',['-v','error','-i',name,'-vf','scale=810:384:flags=lanczos','-f','rawvideo','-pix_fmt','rgb24','-'],{windowsHide:true,maxBuffer:1600000})
 const yAt=i=>.2126*image[3*i]+.7152*image[3*i+1]+.0722*image[3*i+2]
 function region(inBounds){
  const values=[]
  let total=0,saturation=0,gradient=0,edges=0
  for(let y=1;y<height;y++)for(let x=1;x<width;x++){
   if(x<222&&y<39||x>319&&x<550&&y>168||!inBounds(x,y))continue
   const i=y*width+x,luma=yAt(i)
   const high=Math.max(image[i*3],image[i*3+1],image[i*3+2])
   const low=Math.min(image[i*3],image[i*3+1],image[i*3+2])
   const edge=Math.hypot(luma-yAt(i-1),luma-yAt(i-width))
   values.push(luma);total+=luma;gradient+=edge;saturation+=(high-low)/Math.max(high,1)
   if(edge>18)edges++
  }
  values.sort((a,b)=>a-b)
  const n=values.length,p=q=>values[Math.floor(q*n)],round=x=>Number(x.toFixed(3))
  return {pixels:n,mean:round(total/n),p05:round(p(.05)),p50:round(p(.5)),p95:round(p(.95)),meanGradient:round(gradient/n),edgeFraction:round(edges/n),meanSaturation:round(saturation/n)}
 }
 return {frame:region(()=>true),roadPatch:region((x,y)=>x>156&&x<316&&y>296),upper:region((x,y)=>y<161)}
}
const inputs={'reference-7s':'references/road7.jpg','reference-105s':'references/road105.jpg','simulator-bridge':'pinhole-bridge.jpg','simulator-wide':'pinhole-wide.jpg','simulator-bus':'pinhole-bus.jpg'}
const lens=process.argv.includes('--lens')
if(lens)for(const mode of ['bridge','wide','bus'])inputs['optical-'+mode]='optical-'+mode+'.jpg'
const measured=Object.fromEntries(Object.entries(inputs).map(([id,path])=>[id,features(path)]))
const result={method:'Resize to 810 × 384. Exclude top-left camera label and lower middle overlay from both sets. Y prime = .2126 R + .7152 G + .0722 B on 8-bit RGB. Gradients use Euclidean backward differences. Edge cutoff 18. Road patch x 157..315, y 297..383. Results depend on content, time and codec.',measured}
console.table(Object.fromEntries(Object.entries(measured).map(([id,f])=>[id,{...f.frame,road:f.roadPatch.mean,roadGradient:f.roadPatch.meanGradient}])))
await writeFile(process.argv.includes('--road')?'evidence/road-response.json':lens?'evidence/response.json':'evidence/appearance.json',JSON.stringify(result,null,2))

