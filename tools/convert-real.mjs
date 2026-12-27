// Camera converter on real drives: how much does the phone sharpen, what does taking it off bring? There is no truth for a real drive, so three things are measured that need none:
// the seams at edges before and after, the difference of neighbouring pictures laid on top of each other (error of the video, F.agree), and the sharpness against the target.
//   node tools/convert-real.mjs <folder with name.mp4 files> <result.json> name:camera [name:camera ...]      camera: key of SOURCES
// Real drives are private. The result holds numbers only; no picture is written.
import {lab} from './convert-lab.mjs'
import {writeFileSync} from 'node:fs'
const [dir,file,...jobs]=process.argv.slice(2),l=await lab({files:{data:dir}}),all={}
for(const j of jobs){const [name,key]=j.split(':');all[name]=await l.page.evaluate(async([name,key])=>{
 const {runner}=await import('/src/convert-run.js'),{openVideo}=await import('/src/convert-video.js'),P=await import('/src/convert-setup.js'),C=await import('/src/convert-core.js'),M=await import('/src/convert-imagers.js'),Q=await import('/src/convert-source.js')
 globalThis.R??=runner(new OffscreenCanvas(64,64).getContext('webgl2'));const v=await openVideo(await (await fetch('/data/'+name+'.mp4')).blob()),base={...M.SOURCES[key],width:v.width,height:v.height,fps:v.fps},D=P.target(M.targetOf(M.IMAGERS.ox03c10,{lens:'main60'})),out={width:v.width,exact:v.exact,mbit:v.bitrate/1e6,camera:key}
 for(const way of ['before','now']){R.set(P.source(base),D,v);const s=await R.study(P.source(base),way==='before'?{seam:null}:{}),S=P.source({...base,...(s.sharp?{sigma:s.sharp.sigma,edge:s.sharp.edge}:{}),noiseCommon:s.common,seam:s.seam});S.noiseTable=s.noise;R.set(S,D,v);const steps=[],error=[],seams=[];let c=null
  for(let i=0;i<5;i++){const r=await R.picture(Math.floor((i+.5)/5*Math.floor(v.count*30/v.fps)),{noise:false});c=R.certificate(r);steps.push(c.steps);error.push(c.error);const t=R.e.read('lens','f32'),w=320,h=320,to=C.curve(S.curve,S.contrast).to;for(let y=0;y<3;y++)for(let x=0;x<4;x++){const X=Math.floor((t.width-w)*x/3),Y=Math.floor((t.height-h)*y/2),d=new Float32Array(w*h*4);for(let q=0;q<h;q++)d.set(t.data.subarray(4*((Y+q)*t.width+X),4*((Y+q)*t.width+X+w)),4*q*w);for(let q=3;q<d.length;q+=4)d[q]=0;Q.seamSamples(d,w,h,to,seams)}}
  const f=Q.seamsOf(seams),mid=a=>[...a].sort((x,y)=>x-y)[a.length>>1];out[way]={seam:s.seam,found:s.found,clean:s.clean,sigma:s.sharp?.sigma,edge:s.sharp?.edge,steps:mid(steps),error:mid(error),sharpness:c.sharpness,after:f&&{seen:f.seen,ratio:f.ratio,count:f.count}}}
 v.close();return out},[name,key]);console.log(name,JSON.stringify(all[name],(q,x)=>typeof x==='number'?+x.toPrecision(3):x))}
writeFileSync(file,JSON.stringify(all,null,1));if(l.errors.length)console.log('errors',l.errors);await l.close()
