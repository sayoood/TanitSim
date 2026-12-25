// Photo pass of the local server. Takes one JPEG of the simulator, asks
// Nano Banana 3 for a photograph of the same scene and returns it. Runs only
// on a click in the app. The key is read from Keys.txt for that one request,
// goes to Google as a header and never reaches the browser or a log.
import {readFile} from 'node:fs/promises'
const MODEL='gemini-nano-banana-3',HOST='https://generativelanguage.googleapis.com/v1beta/interactions'
export const sizes={'1K':.034,'2K':.05,'4K':.113}
// The same words as in tools/photo112.py.
export const request='This is a frame of a driving simulator. Edit it into an authentic, unretouched documentary photograph of exactly this place. Camera: full-frame camera behind the windscreen height of a car, 24 mm lens at f/8, handheld, natural colour science with slightly muted greens, subtle fine sensor grain, slight softness toward the far edges of the frame, trace chromatic aberration where thin branches or cables meet the bright sky, realistic dynamic range with bright highlights on car roofs and chrome and deep natural shadows, no HDR look, no smoothing. Surfaces: asphalt with embedded stones, tarred cracks, faint oil streaks, tyre scuffs, slightly chipped faded road paint, sparse grit along the kerbs; weathered stone, plaster and brick; car paint with real clear-coat reflections, crisp panel seams, windscreen glare and faint silhouettes of drivers; glass that reflects sky and street over irregular detailed interiors; real human skin, hair and creased everyday clothes; real leaves with dappled shadows. Light: contact shadows directly under cars, kerbs, feet and foliage. Keep the time of day, the sun direction and the weather of the frame. Strict geometry: keep the camera position, the perspective and every object exactly where it is, with the same outline and size: the same vehicles, the same people with the same pose, the same signs with the same text, the same traffic light states, the same lane markings, the same buildings, windows, trees and shadows. Every surface keeps its material: a light paved median stays a light paved median, grass stays grass, asphalt stays asphalt. Signal masts, signal heads, lamps and cables keep their number, place, shape and colour. Do not add, remove, move or replace any object. No new text, no borders.'
async function key(){
 const lines=(await readFile(new URL('./Keys.txt',import.meta.url),'utf8').catch(()=>'')).split(/\r?\n/)
 for(const [i,l] of lines.entries())if(/google/i.test(l)&&/paid/i.test(l)){const v=lines.slice(i+1).find(q=>q.trim());if(v)return v.trim()}
 return null
}
const picture=o=>{let best=null;const stack=[o];while(stack.length){const x=stack.pop();if(x&&typeof x==='object'){if(typeof x.data==='string'&&x.data.length>2000&&(!best||x.data.length>best.length))best=x.data;stack.push(...Object.values(x))}}return best}
const answer=(res,code,o)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(o))}
let busy=false
export async function photoPass(req,res){
 // Only the page of this server may ask: same host, local names only.
 const host=req.headers.host??'',from=req.headers.origin??''
 if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)||from!=='http://'+host||req.headers['content-type']!=='image/jpeg')return answer(res,403,{error:'Only the simulator page may use the photo pass'})
 if(busy)return answer(res,429,{error:'A photo is already in work'})
 const q=new URL(req.url,'http://'+host).searchParams,size=q.get('size')??'2K';if(!(size in sizes))return answer(res,400,{error:'Unknown size'})
 busy=true
 try{
  const parts=[];let n=0;for await(const c of req){n+=c.length;if(n>12e6)return answer(res,413,{error:'The picture is too large'});parts.push(c)}
  const k=await key();if(!k)return answer(res,503,{error:'No paid Google key in Keys.txt'})
  const r=await fetch(HOST,{method:'POST',signal:AbortSignal.timeout(240000),headers:{'Content-Type':'application/json','x-goog-api-key':k,'Api-Revision':'2026-05-20'},body:JSON.stringify({model:MODEL,input:[{type:'text',text:request},{type:'image',mime_type:'image/jpeg',data:Buffer.concat(parts).toString('base64')}],response_format:{type:'image',aspect_ratio:'16:9',image_size:size,mime_type:'image/jpeg'}})})
  if(!r.ok)return answer(res,502,{error:'Google answered with status '+r.status})
  const d=picture(await r.json());if(!d)return answer(res,502,{error:'No picture in the answer'})
  res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Generator':MODEL}).end(Buffer.from(d,'base64'))
 }catch(e){if(!res.headersSent)answer(res,502,{error:e.name==='TimeoutError'?'Google did not answer in time':'Google cannot be reached'})}
 finally{busy=false}
}
