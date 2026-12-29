// Tools that need the graphics card: look (pictures of a run) and convert (real videos to automotive cameras).
import {existsSync,statSync,writeFileSync} from 'node:fs'
import {basename,extname,join as path} from 'node:path'
import {ToolError} from '../mcp.mjs'
import {fingerprint,folder,repo,version} from '../home.mjs'
import {get,put} from '../store.mjs'
import {closest} from '../schema.mjs'
import {convert as convertVideo,isOpen,pictures} from '../page.mjs'
import {recording} from './library.mjs'
import {long,stackSchema} from './shared.mjs'
import {join,num,pct} from '../say.mjs'
const IM=await import('../../src/convert-imagers.js'),P=await import('../../src/convert-setup.js')
const look={
 name:'look',title:'Look at a run',reads:true,repeatable:true,
 description:'Render 3D pictures (screenshots) of a case, drive or world at given moments. A picture costs about 300 tokens; text answers of the other tools are exact, use this for what numbers do not show.',
 input:{type:'object',additionalProperties:false,required:['id'],properties:{id:{type:'string',description:'A case ("CPNA-25 v=40"), a scenario-, drive- or world- id'},stack:{...stackSchema,default:'assist',description:'For a case: who drives'},t:{type:'array',items:{type:'number',minimum:0,maximum:600},minItems:1,maxItems:4,description:'Seconds, up to 4 moments. Default: the contact, or the middle; a world: now'},view:{type:'string',enum:['drone','front','cabin'],default:'drone'},size:{type:'string',enum:['small','large'],default:'small',description:'640 x 360 or 1280 x 720'},night:{type:'boolean'},rain:{type:'number',minimum:0,maximum:1}}},
 example:{id:'CCFtap v=20',stack:'aeb+elk',t:[3]},
 run:(a,ctx)=>long(ctx,{id:'job-'+fingerprint({t:'look',a,n:get(a.id)?.acts?.length,v:version()}),title:'look at '+a.id,recipe:{tool:'look',...a},work:async c=>{
  if(!isOpen('world'))c?.progress?.(0,1,'starting the 3D page; the first picture on a computer takes one to two minutes, the next ones seconds')
  const r=await recording(a.id,a.stack,ctx),end=r.commands.length/60,times=(a.t??[r.o&&r.name.startsWith('world-')?end:r.contact??end/2]).map(t=>Math.min(t,end)),[width,height]=a.size==='large'?[1280,720]:[640,360]
  const shots=await pictures(r,{times,view:a.view,width,height,weather:{...(a.night?{hour:22}:{hour:13}),...(a.rain?{rain:a.rain,clouds:.8}:{})}})
  return {text:r.title+' · '+a.view+' view at '+shots.map(s=>'t='+s.t+' s ('+(Math.abs(s.ego[3])*3.6).toFixed(0)+' km/h)').join(', '),pictures:shots.map(s=>({data:s.data})),refs:[r.name],data:shots.map(({data,...s})=>s)}
 }})}
const names=(o,k,what)=>{if(o[k])return k;const n=closest(k,Object.keys(o));throw new ToolError('Unknown '+what+' '+k+(n.length?'. Did you mean '+n[0]+'?':'')+' Known: '+Object.keys(o).join(', '))}
const show=(c,colour)=>'Field of view covered '+pct(c.field)+' · sharpness reached '+pct(c.sharpness)+' of the real imager · colour difference ΔE '+num(+colour.toFixed(1))+(colour<2?' (hardly visible)':'')
const convert={
 name:'convert',title:'Convert a real drive',repeatable:true,
 description:'Camera converter: turn a real drive video (smartphone, GoPro, dashcam) into the picture of an automotive imager: resolution, field of view, exposure, colour filter, shutter, noise. Without file: only the prediction what a camera pair can reach, at once. The result stays on this computer.',
 input:{type:'object',additionalProperties:false,required:['source'],properties:{file:{type:'string',description:'Path of the video (.mp4, .mov, .webm) or "example"'},source:{type:'string',description:'Camera of the video: phone, phone73, phoneWide, iphone15, gopro, goproLinear, dashcam4k, dashcam, web, straight'},imager:{type:'string',default:'ox03c10',description:'Target, e.g. ox03c10, imx728, ar0820 (find {"what":"imagers"}); "all" without file compares all'},lens:{type:'string',enum:Object.keys(IM.LENSES),default:'main60',description:'main60 is the usual one'},scene:{type:'string',enum:Object.keys(IM.SCENES),default:'cloud',description:'Light on the street'},pattern:{type:'string',enum:['RGGB','RCCB','RCCG','RYYCy','RCCC','MONO']},shutter:{type:'string',enum:['rolling','global'],default:'rolling'},size:{type:'string',pattern:'^\\d{3,5}x\\d{3,5}$',default:'1920x1080',description:'Prediction only: size of the video, e.g. 3840x2160. It decides the sharpness'},hfov:{type:'number',minimum:15,maximum:170,description:'Field of view of the source in degrees, when it is known'},seconds:{type:'number',minimum:.1,maximum:3600,description:'Convert only the first seconds'},picture:{type:'boolean',default:false,description:'Also return one picture before | after'}}},
 example:{source:'phone',imager:'imx728',lens:'main60'},
 async run(a,ctx){
  names(IM.SOURCES,a.source,'source');if(a.imager!=='all')names(IM.IMAGERS,a.imager,'imager')
  const want={lens:a.lens,scene:a.scene,shutter:a.shutter,...(a.pattern?{pattern:a.pattern}:{})}
  if(!a.file){
   const [width,height]=a.size.split('x').map(Number),src=P.source({...IM.SOURCES[a.source],width,height,...(a.hfov?{hfov:a.hfov}:{})}),one=k=>{const m=IM.IMAGERS[k];if(a.pattern&&!m.patterns.includes(a.pattern)&&a.imager==='all')return null;const cam=P.pair(src,P.target(IM.targetOf(m,want))),shot=P.shoot(cam),{rows,...c}=P.certify(cam,shot);return {k,m,cam,shot,c}}
   if(a.imager==='all'){const l=Object.keys(IM.IMAGERS).map(one).filter(Boolean).sort((x,y)=>y.c.sharpness-x.c.sharpness);return {text:join('Prediction for '+IM.SOURCES[a.source].name+' ('+src.width+' x '+src.height+', '+num(+src.fov.h.toFixed(0))+'°) with lens '+a.lens+' (imager | size | field covered | sharpness reached | colour difference ΔE):',l.map(({k,cam,c})=>'  '+[k,cam.dst.width+'x'+cam.dst.height,pct(c.field),pct(c.sharpness),cam.colour.guess.toFixed(1)].join(' | '))),data:l.map(({k,c})=>({imager:k,...c}))}}
   const {m,cam,shot,c}=one(a.imager);return {text:join('Prediction for a video of '+src.width+' x '+src.height+': '+IM.SOURCES[a.source].name+' → '+m.maker+' '+m.name+', '+cam.dst.width+' x '+cam.dst.height+', '+cam.dst.fov.h.toFixed(0)+'° across (lens '+a.lens+'), '+cam.dst.pattern+', opens '+(shot.t*1000).toFixed(2)+' ms',show(c,cam.colour.guess),'Another video size: "size". With a video: "file"; the numbers then come from the video itself.'),data:c}
  }
  const example=a.file==='example',file=example?path(repo,'public','convert-drive.mp4'):a.file
  if(!/\.(mp4|mov|m4v|webm|mkv)$/i.test(file)||!existsSync(file))throw new ToolError('No video '+a.file+'. Give the full path of an .mp4, .mov or .webm file, or "example".');if(a.imager==='all')throw new ToolError('Choose one imager for a video')
  const st=statSync(file),recipe={tool:'convert',name:example?'example':basename(file),bytes:st.size,source:a.source,imager:a.imager,...want,hfov:a.hfov,seconds:a.seconds}
  return long(ctx,{id:'job-'+fingerprint({...recipe,picture:a.picture}),title:'convert '+recipe.name+' to '+a.imager,recipe,async work(c){
   const id='convert-'+fingerprint(recipe),out=path(folder('exports'),id+'-'+basename(file,extname(file)).replace(/[^A-Za-z0-9_-]+/g,'_').slice(0,40)+'-'+a.imager+'.mp4'),m=IM.IMAGERS[a.imager]
   const r=await convertVideo({file,name:recipe.name,source:a.source,target:{key:a.imager,lens:a.lens,scene:a.scene,pattern:a.pattern??m.pattern,shutter:a.shutter,fps:Math.min(30,m.fps)},by:a.hfov?{hfov:a.hfov}:{},limit:a.seconds?Math.max(1,Math.round(a.seconds*Math.min(30,m.fps))):null,out,picture:a.picture},c)
   writeFileSync(out.replace(/mp4$/,'json'),JSON.stringify({settings:r.settings,certificate:r.numbers},null,1));put('convert',{recipe,file:out,numbers:r.numbers,head:recipe.name+' → '+a.imager},id);const n=r.numbers
   return {refs:[id],pictures:r.data?[{data:r.data}]:[],data:{file:out,numbers:n},text:join('Converted '+r.saved.pictures+' pictures to '+m.maker+' '+m.name+', '+r.saved.width+' x '+r.saved.height+', '+r.saved.fps+' pictures a second ['+id+']','File: '+out+' ('+(r.saved.bytes/1e6).toFixed(1)+' MB), settings beside it as .json','Video: '+r.about.width+' x '+r.about.height+(r.about.study?.sharpened?', sharpened by the camera '+r.about.study.sharpened.toFixed(1)+' x (taken off)':''),show(n,n.colour),'Burnt out in the video: '+pct(1-n.highlights)+(n.steps!=null?' · error of the video about '+num(+n.steps.toFixed(1))+' of 255 steps, noise of this imager '+num(+n.grain.toFixed(1)):''),n.close!=null&&'Areas where the video is as good as this imager (error up to 1.5 x its noise): '+pct(n.close))}
  }})
 }}
export default [look,convert]
