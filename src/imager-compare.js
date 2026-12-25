// The same moment, taken by several imagers: the whole picture and, in its corner, a small part of the horizon with every pixel that was recorded.
import {IMAGERS,sizes,reach} from './imagers.js'
import {LOOK_PRESETS,cameraSettings,readLook} from './camera-look.js'
export const COMPARE=['imx735','ar0823','imx490','ar0233','auto4ac','dash']
// the camera c with another imager, with all its pixels (also the 17 megapixels of the largest)
export function withImager(c,preset,base){
 const m=IMAGERS[preset],size=m?sizes(m)[0]:preset==='dash'?{width:1920,height:1080}:{width:c.width,height:c.height},look=readLook({preset,amounts:c.look?.amounts}),out={...c,...(c.sigma!=null?{}:base),...size,optics:true,auto:true};delete out.maps;delete out.profile;delete out.look
 if(look.preset!=='off'){const {limited,...o}=cameraSettings(look,out);Object.assign(out,o)}return out
}
// part that is shown large: 8 degrees wide, straight ahead at the horizon, the same for all
const PART=8*Math.PI/180
// shot(camera) gives a picture (address of an image). Returns [{preset, name, whole, part, person}] with canvases
export async function compare(c,{shot,base,list=COMPARE,W=960,at=[0,Math.tan((c.pitch??0)*Math.PI/180)]}){
 // all pictures first, without a pause, so that nothing moves between them
 const out=[],all=list.map(preset=>{const k=withImager({...c,name:'compare_'+preset},preset,base);return {preset,k,url:shot(k)}});for(const {preset,k,url} of all){
  const img=new Image();img.src=url;await img.decode()
  const H=Math.round(W*9/16),make=(w,h)=>{const e=document.createElement('canvas');e.width=w;e.height=h;return e},whole=make(W,H),part=make(Math.round(W/2),Math.round(W/4)),g=whole.getContext('2d'),q=part.getContext('2d'),s=Math.max(W/k.width,H/k.height)
  const m=IMAGERS[preset];g.imageSmoothingQuality='high';g.drawImage(img,(W-k.width*s)/2,(H-k.height*s)/2,k.width*s,k.height*s)
  const f=k.width/(2*Math.tan(k.fov*Math.PI/360)),pw=2*f*Math.tan(PART/2),ph=pw*part.height/part.width;q.imageSmoothingEnabled=pw>part.width;q.imageSmoothingQuality='high';q.drawImage(img,k.width/2+at[0]*f-pw/2,k.height/2+at[1]*f-ph/2,pw,ph,0,0,part.width,part.height)
  const x=k.width/2*s+at[0]*f*s+(W-k.width*s)/2,y=k.height/2*s+at[1]*f*s+(H-k.height*s)/2;g.strokeStyle='#5ff0d0';g.lineWidth=2;g.strokeRect(x-pw*s/2,y-ph*s/2,pw*s,ph*s)
  out.push({preset,name:LOOK_PRESETS[preset].name,whole,part,size:[k.width,k.height],person:m?reach(m,k).person:f*1.75/100})
 }return out
}
export async function comparePanel(c,{shot,base,done=()=>{}}){
 const box=document.createElement('div');box.id='imagerCompare';box.setAttribute('role','dialog');box.setAttribute('aria-label','Compare imagers');box.innerHTML='<header><h2>One moment, six imagers</h2><button type="button">Close</button></header><p>Camera '+c.name+'. The window in each picture shows the marked part, 8° wide, pixel by pixel.</p><div class="tiles"></div>'
 const end=()=>{box.remove();removeEventListener('keydown',key,true)},key=e=>{if(e.key==='Escape'){e.stopPropagation();end()}};box.querySelector('button').onclick=end;addEventListener('keydown',key,true);document.body.append(box);box.querySelector('button').focus()
 try{for(const r of await compare(c,{shot,base})){const f=document.createElement('figure'),t=document.createElement('figcaption'),b=document.createElement('b');b.textContent=r.name;t.append(b,` ${r.size[0]} × ${r.size[1]}. A person 100 m away is ${Math.round(r.person)} pixels tall.`);const s=document.createElement('div');s.className='shot';r.part.className='part';s.append(r.whole,r.part);f.append(s,t);box.querySelector('.tiles').append(f)}}catch(e){box.querySelector('p').textContent='The comparison did not work: '+e.message}finally{done()}
}
