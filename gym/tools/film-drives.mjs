// Films for the monitors of TanitRLGym: the recorded drives seen from the driver's place, drawn by TaniWorld itself.
//   node gym/tools/film-drives.mjs <drives-list.json> <out folder> [--only=0,1] [--secs=60]
// The simulation is repeated in the page from the same start, seed and options as in record-drives.mjs. 20 pictures per second, AV1.
import {open} from '../../tools/lab111.mjs'
import {spawn} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {SECS,WARM,options} from './record-drives.mjs'
export const films=[ // [place, seed, weather]
 [25,11,{hour:14.6,clouds:.35}],[26,11,{hour:16.4,clouds:.2}],[30,11,{hour:11,clouds:.45}],[31,11,{hour:15.2,clouds:.3}],
 [1,11,{hour:10.4,clouds:.3}],[9,11,{hour:17.3,clouds:.25}],[11,11,{hour:12.5,clouds:.4}],[19,11,{hour:14,clouds:.5}]]
const [,,listFile,out]=process.argv,arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d
if(out&&import.meta.url===pathToFileURL(process.argv[1]).href){
 mkdirSync(out,{recursive:true});const list=JSON.parse(readFileSync(listFile)).list,only=arg('only',''),secs=+arg('secs',SECS),W=1024,H=428,fps=20
 const names=films.map(([z,s],i)=>({file:'gym-drive'+i+'.webm',trace:list.findLastIndex(d=>d.zone===z&&d.seed===s),name:list.find(d=>d.zone===z).name}))
 writeFileSync(out+'/films.json',JSON.stringify(names,null,1));if(names.some(n=>n.trace<0))throw Error('drive not in the list')
 for(let i=0;i<films.length;i++){
  if(only&&!only.split(',').includes(String(i)))continue
  const [zone,seed,weather]=films[i],t0=Date.now();let session;for(let k=0;!session;k++)try{session=await open({tree:'.',width:W,height:H})}catch(e){if(k>4)throw e}   // a busy computer may need a second try
  const enc=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-framerate',String(fps),'-i','-','-c:v','libsvtav1','-preset','6','-crf','46','-g','40','-pix_fmt','yuv420p',out+'/'+names[i].file],{stdio:['pipe','inherit','inherit']})
  try{
   await session.page.evaluate(async({zone,o,weather,warm})=>{
    const S=await import('./src/sim.js'),V=await import('./src/view.js'),s=S.createSim(zone,o),v=lab.view;lab.setQuality?.('Ultra')
    for(let i=0;i<warm*60;i++)S.step(s,S.pilot(s));await v.prepareSite?.(s);const w={...V.skies,...weather};v.update(s,w);v.show(s,w,'front',V.droneDefault);await v.actors.ready()
    const c=new OffscreenCanvas(1024,428),g=c.getContext('2d',{alpha:false});g.imageSmoothingQuality='high'
    globalThis.__film=async n=>{const r=[];for(let k=0;k<n;k++){v.update(s,w);v.show(s,w,'front',V.droneDefault);const d=v.renderer.domElement;g.drawImage(d,0,0,d.width,d.height,0,0,1024,428);const b=new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality:.95})).arrayBuffer());let t='';for(let i=0;i<b.length;i+=32768)t+=String.fromCharCode(...b.subarray(i,i+32768));r.push(btoa(t));for(let q=0;q<3;q++)S.step(s,S.pilot(s))}return {r,x:s.ego.x,z:s.ego.z,v:s.ego.v}}
   },{zone,o:options(seed,32),weather,warm:WARM})
   let last;for(let k=0;k<secs*fps;k+=20){last=await session.page.evaluate(n=>__film(n),20);for(const b of last.r)if(!enc.stdin.write(Buffer.from(b,'base64')))await new Promise(r=>enc.stdin.once('drain',r))}
   console.log(i,names[i].name,'trace',names[i].trace,((Date.now()-t0)/1000).toFixed(0)+' s, end position',last.x.toFixed(2),last.z.toFixed(2))
  }catch(e){console.log(i,'FAILED',String(e).slice(0,600))}
  finally{enc.stdin.end();await new Promise(r=>enc.on('exit',r));await session.close()}
 }
}
