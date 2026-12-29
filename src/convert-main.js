// Camera converter, the page. The work is done by convert-run.js; here are only the controls, the player and saving.
import {runner} from './convert-run.js'
import {openVideo} from './convert-video.js'
import {writer} from './convert-mp4.js'
import {IMAGERS,LENSES,SOURCES,SCENES,targetOf,megapixels} from './convert-imagers.js'
import * as P from './convert-setup.js'
import * as C from './convert-core.js'
const $=id=>document.getElementById(id),{min,max,round,floor,abs}=Math
const canvas=$('view'),stage=$('stage'),gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true})
const say=(t,bad=false,html=false)=>{const m=$('message');m.hidden=!t;m.classList.toggle('bad',bad);html?m.innerHTML=t:m.textContent=t}
let R=null;try{if(!gl)throw Error('This page needs a browser with WebGL 2.');R=runner(gl)}catch(e){say(e.message,true);$('drop').innerHTML='<strong>This browser cannot show the converter</strong><span></span>';$('drop').lastChild.textContent=e.message}

// ---- what is set
const names={RGGB:'RGGB, colour',RCCB:'RCCB, clear',RCCG:'RCCG, clear',RYYCy:'RYYCy, yellow',RCCC:'RCCC, red only',MONO:'No filter'}
const from={key:'phone',hand:{}},to={key:'ox03c10',lens:'main60',hfov:null,pattern:'RGGB',fps:30,shutter:'rolling',bin:1,led:false,scene:'cloud',auto:true,open:.008,gain:0}
let video=null,study=null,shown=null,view='wipe',split=.5,at={x:.5,y:.5,zoom:1},k=0,playing=false,mouse=null,loupe=false,job=0,saving=null
const lensOf={pinhole:{kind:'pinhole'},dashcam:SOURCES.dashcam.lens,hero:SOURCES.gopro.lens},lensName=l=>Object.keys(lensOf).find(n=>JSON.stringify(lensOf[n])===JSON.stringify(l))??'pinhole'
function sourceNow(){const base=SOURCES[from.key],h=from.hand,s={...base,width:video?.width??1920,height:video?.height??1080,fps:video?.fps??30};if(video?.colour?.transfer==='hlg')s.curve='hlg'
 if(study){if(study.sharp){s.sigma=study.sharp.sigma;s.edge=study.sharp.edge}s.noiseCommon=study.common;s.seam=study.seam}Object.assign(s,h);if(h.sigma)s.edge=null;const o=P.source(s);if(study&&h.noise8===undefined){o.noiseTable=study.noise;o.measured=true}return o}
const targetNow=()=>{const m=IMAGERS[to.key];return P.target(targetOf(m,{lens:to.lens,hfov:to.hfov??undefined,pattern:to.pattern,fps:to.fps,shutter:to.shutter,bin:to.bin,led:to.led,scene:to.scene}))}
const pictures=()=>video?max(1,floor(video.count/video.fps*R.cam.dst.fps+1e-6)):0
const step=()=>1

// ---- lists
const option=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o},group=(l,list)=>{const g=document.createElement('optgroup');g.label=l;g.append(...list);return g}
$('sKey').append(...Object.entries(SOURCES).map(([i,s])=>option(i,s.name)))
{const by={};for(const m of Object.values(IMAGERS))(by[m.maker]??=[]).push(option(m.key,`${m.name} · ${megapixels(m)} MP`));$('tKey').append(...Object.entries(by).map(([n,l])=>group(n,l)))}
$('tLens').append(...Object.entries(LENSES).map(([i,l])=>option(i,l.name)));$('tScene').append(...Object.entries(SCENES).map(([i,s])=>option(i,`${s.name} · ${s.lux.toLocaleString('en')} lux`)))
const LABEL={P:'published by the maker or measured in public',D:'calculated from published numbers',E:'estimate of this project'}
const ms=t=>t>=.01?(t*1e3).toFixed(0)+' ms':t>=.001?(t*1e3).toFixed(1)+' ms':(t*1e6).toFixed(0)+' µs'
function showControls(){
 const S=R?.cam?.src??sourceNow(),D=R?.cam?.dst??targetNow(),m=IMAGERS[to.key],set=(id,v)=>{const e=$(id);if(document.activeElement!==e||e.type!=='range')e.value=v}
 set('sKey',from.key);$('sNote').textContent=SOURCES[from.key].note;set('sFov',S.hfov);$('sFovV').textContent=round(S.hfov)+'°';set('sLens',lensName(S.lens));set('sCurve',S.curve);set('sContrast',S.contrast);$('sContrastV').textContent=round(S.contrast*100)+' %';set('sScan',S.scan*1e3);$('sScanV').textContent=ms(S.scan);set('sOpen',S.t*1e3);$('sOpenV').textContent=ms(S.t);set('sSigma',S.sigma);$('sSigmaV').textContent=S.sigma.toFixed(2)+' px';const n8=from.hand.noise8??noise8();set('sNoise',n8);$('sNoiseV').textContent=n8.toFixed(1)+' of 255'
 const seam=S.seam?.amount??0;set('sSeam',seam);$('sSeamV').textContent=seam?seam.toFixed(1)+' ×':'none';$('mSeam').textContent=!study?'–':!study.seam?'no':(study.seam.amount<1?'a little':study.seam.amount<2.5?'clearly':'strongly')+(study.seam.amount?', taken off':'');$('mSharp').textContent=study?.sharp?`blur ${study.sharp.sigma.toFixed(2)} px, edge ${study.sharp.edge.toFixed(2)} px`:study?'too few clear edges':'–';$('mNoise').textContent=study?noise8().toFixed(1)+' steps of 255':'–';$('mClip').textContent=shown?(shown.clipped*100).toFixed(shown.clipped<.01?1:0)+' % of the picture':'–'
 set('tKey',to.key);const l=m.label,mark=(k,t)=>`<abbr title="${LABEL[l[k]??'P']}">${t}</abbr>`;$('spec').innerHTML=[[`${D.width} × ${D.height}`,'pixels'],[`${(D.pitchOut).toFixed(1)} µm`,mark('pitch','pixel size')],[`${to.led?m.lfm:m.db} dB`,mark('db','brightness range')],[to.shutter==='global'?'at once':ms(m.scan),mark('scan',m.sideways?'to read all columns':'to read all rows')]].map(([a,b])=>`<div><strong>${a}</strong><span>${b}</span></div>`).join('');$('tNote').textContent=m.note
 set('tLens',to.lens);set('tFov',D.hfov);$('tFovV').textContent=round(D.hfov)+'°';set('tScene',to.scene);for(const b of document.querySelectorAll('[data-exposure]'))b.classList.toggle('on',(b.dataset.exposure==='auto')===to.auto);$('hand').hidden=to.auto;set('tOpen',Math.log2(to.open));$('tOpenV').textContent=ms(to.open);set('tGain',to.gain);$('tGainV').textContent=to.gain+' dB'
 $('tLed').checked=to.led;$('tLed').disabled=m.ledMode===false;set('tShutter',to.shutter);set('tBin',to.bin)
 const pat=$('tPattern');pat.replaceChildren(group('Sold with this chip',m.patterns.map(p=>option(p,names[p]))),group('For comparison',Object.keys(names).filter(p=>!m.patterns.includes(p)).map(p=>option(p,names[p]))));pat.value=to.pattern
 const fps=$('tFps');fps.replaceChildren(...[10,15,20,25,30,36,40,45,60].filter(f=>f<=m.fps).map(f=>option(f,f)));fps.value=min(to.fps,m.fps)
 if(shown){const e=shown.shot;$('exposureNow').textContent=`Open ${ms(e.t)}, gain ${round(e.gainDb??0)} dB, ${e.captures.length} exposure${e.captures.length>1?'s':''} per picture`}
 for(const b of document.querySelectorAll('[data-view]'))b.classList.toggle('on',b.dataset.view===view);$('loupe').setAttribute('aria-pressed',loupe);$('playIcon').setAttribute('d',playing?'M4 3h3v10H4zM9 3h3v10H9z':'M4 2.5v11l9-5.5z')
}
// noise in steps of the finished picture at middle brightness
const noise8=()=>{const S=R?.cam?.src??sourceNow(),c=C.curve(S.curve,S.contrast),v=c.to(.18);return S.noise(.18)*255/C.slope(c,v)}

// ---- drawing on the screen
const tint={r:[1,.36,.3],g:[.4,1,.45],b:[.35,.55,1],c:[.92,.92,.92],y:[1,.9,.25],cy:[.3,.95,1]}
function tints(){const list=R.cam.colour.names.map(n=>{const q=String(n).toLowerCase();return tint[q]??tint[q[0]]??tint.c});while(list.length<4)list.push(tint.c);return list.flat()}
function fitArea(w,h,W,H){const s=min(W/w,H/h);return [(W-w*s)/2,(H-h*s)/2,w*s,h*s]}
let boxes_=null
function draw(){
 if(!R||!shown)return;const dpr=min(2,devicePixelRatio||1),W=max(2,round(stage.clientWidth*dpr)),H=max(2,round(stage.clientHeight*dpr));if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.clearColor(.02,.03,.04,1);gl.clear(gl.COLOR_BUFFER_BIT)
 const e=R.e,{w,h}=e.size,D=R.cam.dst,part=(w,h)=>{const z=1/at.zoom;return [w*(at.x-z/2),h*(at.y-z/2),w*z,h*z]},base={view:[W,H],sizeB:[w,h],cells:R.cam.cells,'tints':tints(),top:shown.shot.white[min(1,shown.shot.white.length-1)]*(D.width/w)**2*1.1}
 const paint=(a,b,area,pa,pb,split,mode,near)=>e.pass('show',{a,b,raw:'chip',info:'info',judge:e.tex.judge?'judge':'none'},{...base,area,partA:pa,partB:pb,split,mode,smoothA:near?0:1,smoothB:near?0:1},null,W,H),close=area=>area[2]/(w/at.zoom)>3
 if(view==='pair'){const v=e.tex.video,half=W/2-4*dpr,a=fitArea(v.W,v.H,half,H),b=fitArea(w,h,half,H);b[0]+=W/2+4*dpr;boxes_={a,b};paint('video','video',a,part(v.W,v.H),part(v.W,v.H),1,0,false);paint('out','out',b,part(w,h),part(w,h),0,0,close(b))}
 else{const area=fitArea(w,h,W,H);boxes_={b:area};const mode=view==='raw'?1:view==='weak'?2:0;paint('same','out',area,part(w,h),part(w,h),view==='wipe'?split:0,mode,close(area)||view==='raw'&&area[2]/(w/at.zoom)>1.5)}
 if(loupe&&mouse&&boxes_.b){const b=mouse[0]>boxes_.b[0]||!boxes_.a?boxes_.b:boxes_.a,u=(mouse[0]*dpr-b[0])/b[2],v=(mouse[1]*dpr-b[1])/b[3];if(u>0&&v>0&&u<1&&v<1){const p=part(w,h),n=24,cx=p[0]+u*p[2],cy=p[1]+v*p[3],s=min(W,H)*.42,x=min(max(mouse[0]*dpr-s,6),W-2*s-6),y=mouse[1]*dpr>H/2?8*dpr:H-s-8*dpr,q=[cx-n/2,cy-n/2,n,n];gl.enable(gl.SCISSOR_TEST);gl.scissor(floor(x-2),floor(H-y-s-2),round(2*s+5),round(s+4));gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);paint('same','same',[x,y,s-1,s],q,q,1,0,true);paint('out','out',[x+s+1,y,s-1,s],q,q,0,view==='raw'?1:0,true)}}
 $('tagA').textContent=view==='pair'?'Video':view==='wipe'?'Video, same view':view==='weak'?'Orange: less sharp. Blue: errors of the video. Stripes: both. Pink: burnt out':'';const m=IMAGERS[to.key];$('tagB').textContent=(view==='raw'?'Raw pixels of the ':view==='weak'?'Weak spots of the ':'')+m.maker+' '+m.name
 $('bar').hidden=view!=='wipe'||loupe&&!!mouse;if(view==='wipe'){const a=boxes_.b;$('bar').style.left=(a[0]+split*a[2])/dpr+'px';$('bar').setAttribute('aria-valuenow',round(split*100))}
}

// ---- the meters
function meters(){
 if(!shown)return;const c=R.certificate(shown),D=R.cam.dst,S=R.cam.src,pc=x=>(x>=.995?100:x<.1?(x*100).toFixed(1):floor(x*100))+' %',list=[
  ['Field of view',c.field,pc(c.field),c.field>.995?'The video fills the whole picture':'The black part was never filmed'],
  ['Sharpness',c.sharpness,pc(c.sharpness),c.sharpness>.95?'As sharp as this camera':'The video has less detail than this camera'],
  c.close===null?['Noise',c.noise,pc(c.noise),c.noise>.95?'Noise of the chip is right everywhere':'In the rest, the noise of the video is stronger']:['Accuracy',c.error<=1.5?1:1.5/c.error,`about ${c.steps.toFixed(1)} of 255`,`Error of the video, estimated. Noise of this camera: ${c.grain.toFixed(1)}`],
  ['Movement',S.fps>=D.fps-.05?(c.blur<.98?max(.6,c.blur):1):c.pictures,S.fps>=D.fps-.05?(c.blur<.98?'softer':'real'):`${round(S.fps)} of ${D.fps}`,S.fps>=D.fps-.05?(c.blur<.98?'Fast things: open longer than this camera':'Every picture was filmed'):'The pictures between are calculated'],
  ['Highlights',c.highlights,pc(c.highlights),c.highlights>.995?'Nothing important is burnt out':'Burnt out in the video, stays white'],
  ['Colour',max(0,1-c.colour/10),`ΔE ${c.colour.toFixed(1)}`,c.colour<2?'Hardly visible difference':'Visible difference for some colours']]
 $('meters').innerHTML=list.map(([n,v,t,s])=>`<div class="${v>=.95||n==='Colour'&&c.colour<2?'':v>=.6?'part':'low'}"><div class="top"><span>${n}</span><b>${t}</b></div><div class="line"><i style="width:${(100*min(1,v)).toFixed(1)}%"></i></div><small>${s}</small></div>`).join('')
 const weak=list.filter(([n,v])=>!(v>=.95||n==='Colour'&&c.colour<2)).map(x=>x[0].toLowerCase());if(shown.errors){const q=shown.errors,a=new Float32Array(4*q.data.length);q.data.forEach((v,i)=>a[4*i]=v);R.e.fill('judge',q.width,q.height,'rgba32',a)}else if(R.e.tex.judge)R.e.fill('judge',1,1,'rgba32',new Float32Array(4));$('verdict').textContent=weak.length?`Falls short of the camera in: ${weak.join(', ')}`:'Reaches the camera in every part';if(view==='weak')draw();return c
}

// ---- one picture
async function make(n,{quick=false}={}){
 const D=R.cam.dst,scale=quick?max(1,min(4,floor(min(D.width/max(480,canvas.width*(view==='pair'?.5:1)),D.height/max(320,canvas.height))+.35))):1
 const r=await R.picture(n,{scale,smooth:playing||!!saving,exposure:to.auto?null:{t:to.open,gainDb:to.gain}});const tone=P.toneOf(r.toned);R.e.develop({white:r.shot.white,...tone});r.tone=tone;return r
}
let busy=Promise.resolve(),again_=false,lastMeters=0
function render(quick=false){if(!R||!video)return busy;const my=++job;return busy=busy.catch(()=>{}).then(async()=>{if(my!==job||saving)return;shown=await make(k,{quick});R.e.same();draw();showControls();clock();meters()}).catch(e=>{say(e.message,true);console.error(e)})}
function apply(quick=false){if(!R)return;to.fps=min(to.fps,IMAGERS[to.key].fps);R.set(sourceNow(),targetNow(),video);if(video){const n=pictures();$('seek').max=n-1;k=min(k,n-1)}showControls();if(!playing)render(quick)}
const clock=()=>{$('clock').textContent=`${(k/R.cam.dst.fps).toFixed(2)} s`;if(document.activeElement!==$('seek')||playing)$('seek').value=k}
async function play(on){
 if(on===playing||!video)return;playing=on;showControls();if(!on){render();return}if(k>=pictures()-1)k=0;let t=performance.now(),n=0,t0=t
 while(playing){const fps=R.cam.dst.fps,my=++job;await (busy=busy.catch(()=>{}).then(async()=>{shown=await make(k,{quick:true});R.e.same();gl.finish();draw();clock();const now=performance.now();if(now-lastMeters>700){meters();showControls();lastMeters=now}}).catch(e=>{playing=false;say(e.message,true)}));n++;const now=performance.now(),wait=t+1000/fps-now;t=max(t+1000/fps,now);if(now-t0>1000){const s=n*1000/(now-t0)/fps;$('work').textContent=s>.95?'':`Playing at ${round(s*100)} % speed`;n=0;t0=now}await new Promise(r=>wait>2?setTimeout(r,wait):requestAnimationFrame(r));if(!playing)break;k++;if(k>=pictures())k=0}
 $('work').textContent=''
}

// ---- a new video
async function open(file,name=file.name,key){
 if(!R)return;await play(false);say('');$('drop').hidden=true;$('work').textContent='Opening the video…'
 try{const v=await openVideo(file);video?.close();video=v;study=null;shown=null;from.hand={};k=0;at={x:.5,y:.5,zoom:1}
  const guess=key??(/gopro/i.test(v.notes.make??v.notes.model??'')?'gopro':/iphone 15 pro/i.test(v.notes.model??'')?'iphone15':v.notes.make?'phone':from.key);from.key=guess;const f=+v.notes.focal35;if(f>10&&f<90)from.hand.hfov=round(2*Math.atan(17.307/(f*1.12))*180/Math.PI)
  $('fileInfo').textContent=`${name} · ${v.width} × ${v.height} · ${round(v.fps*100)/100} pictures/s · ${v.duration.toFixed(1)} s · ${(v.bitrate/1e6).toFixed(1)} Mbit/s${v.exact?'':' · read through the browser, picture numbers can be off by one'}`
  to.hfov=null;R.set(sourceNow(),targetNow(),video);fitView();if(to.hfov>=LENSES[to.lens].hfov)to.hfov=null;apply(true);await busy;await measure()
 }catch(e){say(e.message,true);console.error(e);if(!video)$('drop').hidden=false}$('work').textContent=''
}
async function measure(seam){if(!video)return;$('work').textContent='Measuring sharpening, sharpness and noise…';await new Promise(r=>setTimeout(r));busy=busy.then(async()=>{const s=await R.study({...sourceNow(),seam:null},{seam});study={...s,found:s.found??study?.found}});await busy;apply();$('work').textContent=''}
async function example(){$('work').textContent='Loading the example…';try{const r=await fetch('public/convert-drive.mp4');if(!r.ok)throw Error('The example is missing on this server.');await open(await r.blob(),'Example drive in TaniWorld','phone')}catch(e){say(e.message,true);$('work').textContent=''}}

// ---- saving
const give=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)},stamp=()=>`${to.key}-${round(R.cam.dst.hfov)}deg`
export function settings(){const {src:S,dst:D}=R.cam,clean=o=>JSON.parse(JSON.stringify(o,(k,v)=>typeof v==='function'?undefined:v instanceof Float32Array?[...v]:v));return {program:'TaniWorld camera converter',video:clean({camera:from.key,width:S.width,height:S.height,fps:S.fps,lens:S.lens,hfov:S.hfov,focalPixels:S.f,sigma:S.sigma,edge:S.edge,sharpeningTakenOff:S.seam??null,rowsSeconds:S.scan,openSeconds:S.t,curve:S.curve,contrast:S.contrast,noise:S.noiseTable}),camera:clean({imager:to.key,name:IMAGERS[to.key].maker+' '+IMAGERS[to.key].name,width:D.width,height:D.height,pixelMicrometres:D.pitchOut,lens:D.lens,hfov:D.hfov,focalPixels:D.f,centre:[D.cx,D.cy],pattern:D.pattern,fps:D.fps,rowsSeconds:D.scan,readsColumns:D.sideways,rangeDb:D.db,lux:D.lux,blackLevel:D.black,rawBits:D.rawBits,knees:D.knees,labels:IMAGERS[to.key].label}),certificate:shown?(({rows,...c})=>clean(c))(R.certificate(shown)):null}}
// limit: at most so many pictures. The answer is for programs that save without a person (agent/page.mjs)
async function saveVideo({limit=Infinity}={}){let answer=null
 if(!video)return say('Open a video first.',true);if(saving){saving.stop=true;return}if(!globalThis.VideoEncoder)return say('This browser cannot write videos. Chrome or Edge can.',true);await play(false);await busy;saving={stop:false};const b=$('saveVideo');b.textContent='Stop';b.classList.add('stop')
 try{const {width:w,height:h,fps}=R.cam.dst,n=min(limit,pictures()),rate=min(90e6,max(8e6,w*h*fps*.18));let codec=null;for(const c of ['avc1.640028','avc1.640033','avc1.64003C','hvc1.1.6.L153.B0','av01.0.12M.08'])try{if((await VideoEncoder.isConfigSupported({codec:c,width:w,height:h,framerate:fps,bitrate:rate})).supported){codec=c;break}}catch{}
  if(!codec)throw Error(`This computer cannot write a video with ${w} × ${h} pixels. Put 2 × 2 pixels together and try again.`);const out=writer({width:w,height:h,fps});let failed=null;const enc=new VideoEncoder({output:(c,m)=>out.add(c,m),error:e=>failed=e});enc.configure({codec,width:w,height:h,framerate:fps,bitrate:rate,latencyMode:'quality',...(codec.startsWith('avc')?{avc:{format:'avc'}}:codec.startsWith('hvc')?{hevc:{format:'hevc'}}:{})});const t0=performance.now()
  for(let i=0;i<n&&!saving.stop;i++){k=i;shown=await make(i);const d=R.e.read('out');const f=new VideoFrame(d.data,{format:'RGBX',codedWidth:w,codedHeight:h,timestamp:round(i*1e6/fps),duration:round(1e6/fps),colorSpace:{primaries:'bt709',transfer:'iec61966-2-1',matrix:'rgb',fullRange:true}});enc.encode(f,{keyFrame:i%round(fps)===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,5));if(failed)throw failed;if(i%5===0){R.e.same();draw();clock();const left=(performance.now()-t0)/(i+1)*(n-i-1)/1000;say(`Picture ${i+1} of ${n}, about ${left<90?round(left)+' s':round(left/60)+' min'} left<progress max="${n}" value="${i+1}"></progress>`,false,true);await new Promise(r=>setTimeout(r))}}
  await enc.flush();enc.close();if(failed)throw failed;if(out.count){answer={pictures:out.count,bytes:out.size,width:w,height:h,fps,codec};give(out.finish(),`converted-${stamp()}.mp4`);say(`Saved ${out.count} pictures, ${(out.size/1e6).toFixed(1)} MB.`)}else say('Stopped.')
 }catch(e){answer={error:e.message};say(e.message,true);console.error(e)}saving=null;b.textContent='Save converted video';b.classList.remove('stop');render();return answer
}
async function saveRaw(){if(!video)return say('Open a video first.',true);await play(false);await busy;shown=await make(k);const r=R.e.raw(),{w,h}=R.e.size,o=settings();o.raw={file:`raw-${stamp()}-${k}.raw`,picture:k,width:w,height:h,format:'16 bit, low byte first, row by row',cells:R.cam.cells.map(c=>R.cam.colour.names[c]),electronsPerStep:R.cam.dst.unit,openSeconds:shown.shot.t,gainDb:shown.shot.gainDb};give(new Blob([r]),o.raw.file);give(new Blob([JSON.stringify(o,null,1)],{type:'application/json'}),o.raw.file.replace('.raw','.json'));say(`Saved ${w} × ${h} raw numbers and their description.`);render()}

// ---- controls
const on=(id,ev,f)=>$(id).addEventListener(ev,f),slide=(id,f)=>{on(id,'input',e=>{f(+e.target.value);apply(true)});on(id,'change',()=>apply())},pick=(id,f)=>on(id,'change',e=>{f(e.target.value);apply()})
for(const id of ['open','open2'])on(id,'click',()=>$('file').click());for(const id of ['example','example2'])on(id,'click',example);on('file','change',e=>{const f=e.target.files[0];if(f)open(f);e.target.value=''})
pick('sKey',v=>{from.key=v;from.hand={}});slide('sFov',v=>from.hand.hfov=v);pick('sLens',v=>from.hand.lens=lensOf[v]);pick('sCurve',v=>from.hand.curve=v);slide('sContrast',v=>from.hand.contrast=v);slide('sScan',v=>from.hand.scan=v/1e3);slide('sOpen',v=>from.hand.t=v/1e3);slide('sSigma',v=>from.hand.sigma=v);slide('sNoise',v=>from.hand.noise8=v)
// another sharpening changes what is left as blur and noise: both are measured again
on('sSeam','input',e=>$('sSeamV').textContent=+e.target.value?(+e.target.value).toFixed(1)+' ×':'none');on('sSeam','change',e=>{const v=+e.target.value;from.hand.seam=v?{amount:v,radius:study?.found?.radius??1.2}:null;measure(from.hand.seam)})
on('again','click',()=>{const {hfov}=from.hand;from.hand=hfov?{hfov}:{};apply()})
pick('tKey',v=>{const m=IMAGERS[v];to.key=v;if(!m.patterns.includes(to.pattern))to.pattern=m.pattern;to.fps=30;if(m.ledMode===false)to.led=false});pick('tLens',v=>{to.lens=v;to.hfov=null});slide('tFov',v=>to.hfov=v);pick('tScene',v=>to.scene=v);pick('tPattern',v=>to.pattern=v);pick('tFps',v=>{const t=k/R.cam.dst.fps;to.fps=+v;k=round(t*to.fps)});pick('tShutter',v=>to.shutter=v);pick('tBin',v=>to.bin=+v);on('tLed','change',e=>{to.led=e.target.checked;apply()})
for(const b of document.querySelectorAll('[data-exposure]'))b.onclick=()=>{const hand=b.dataset.exposure==='hand';if(hand&&to.auto&&shown){to.open=shown.shot.t;to.gain=round(shown.shot.gainDb??0)}to.auto=!hand;apply()}
slide('tOpen',v=>to.open=2**v);slide('tGain',v=>to.gain=v)
// the widest angle at which the video still fills the picture
function fitView(){const S=R.cam.src;let a=10,b=150;const full=h=>{const D=P.target({...targetOf(IMAGERS[to.key],{lens:to.lens,hfov:h,bin:to.bin})}),m=C.radialMap(S,D,256);return [[0,0],[D.cx,0],[0,D.cy]].every(([x,y])=>{const [u,v]=C.mapPoint(m,S,D,x+.5,y+.5);return u>=0&&v>=0&&u<=S.width&&v<=S.height})};for(let i=0;i<12;i++){const h=(a+b)/2;full(h)?a=h:b=h}to.hfov=floor(a)}
on('fit','click',()=>{fitView();apply()})
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{view=b.dataset.view;if(view==='raw'&&at.zoom===1)at={...at,zoom:12};else if(at.zoom===12&&view!=='raw')at={x:.5,y:.5,zoom:1};showControls();draw();if(!playing)render()}
on('loupe','click',()=>{loupe=!loupe;showControls();draw()});on('play','click',()=>play(!playing));const move=d=>{if(!video)return;play(false);k=max(0,min(pictures()-1,k+d));render()};on('back','click',()=>move(-1));on('next','click',()=>move(1));on('seek','input',e=>{k=+e.target.value;if(!playing)render(true)});on('seek','change',()=>{if(!playing)render()})
on('saveVideo','click',()=>saveVideo());on('saveRaw','click',saveRaw);on('saveSettings','click',()=>video?give(new Blob([JSON.stringify(settings(),null,1)],{type:'application/json'}),`settings-${stamp()}.json`):say('Open a video first.',true))
addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!=='range'||e.ctrlKey||e.metaKey)return;const bar=e.target===$('bar');if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();play(!playing)}else if(bar&&/Arrow(Left|Right)/.test(e.key)){split=min(1,max(0,split+(e.key==='ArrowLeft'?-.02:.02)));draw()}else if(e.key==='ArrowLeft'&&e.target.type!=='range')move(-1);else if(e.key==='ArrowRight'&&e.target.type!=='range')move(1);else if(e.key==='m'){loupe=!loupe;showControls();draw()}else if(e.key==='0'){at={x:.5,y:.5,zoom:1};draw()}})
// drag the line, move the picture, enlarge with the wheel
{let drag=null;const box=()=>{const b=boxes_?.b,d=min(2,devicePixelRatio||1);return b&&b.map(x=>x/d)},line=e=>{const b=box(),r=stage.getBoundingClientRect();if(b){split=min(1,max(0,(e.clientX-r.left-b[0])/b[2]));draw()}}
 $('bar').addEventListener('pointerdown',e=>{drag='bar';$('bar').setPointerCapture(e.pointerId);e.stopPropagation()});$('bar').addEventListener('pointermove',e=>{if(drag==='bar')line(e)});$('bar').addEventListener('pointerup',()=>drag=null)
 canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,at:{...at}};canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('pointerleave',()=>{mouse=null;if(loupe)draw()})
 canvas.addEventListener('pointermove',e=>{const r=stage.getBoundingClientRect();mouse=[e.clientX-r.left,e.clientY-r.top];if(drag&&drag!=='bar'){const b=box();if(b){at.x=drag.at.x-(e.clientX-drag.x)/b[2]/at.zoom;at.y=drag.at.y-(e.clientY-drag.y)/b[3]/at.zoom;keep();draw()}}else if(loupe)draw()})
 const keep=()=>{const z=.5/at.zoom;at.x=min(1-z,max(z,at.x));at.y=min(1-z,max(z,at.y))}
 canvas.addEventListener('wheel',e=>{e.preventDefault();const b=box();if(!b)return;const r=stage.getBoundingClientRect(),u=(e.clientX-r.left-b[0])/b[2]-.5,v=(e.clientY-r.top-b[1])/b[3]-.5,z=min(60,max(1,at.zoom*2**(-e.deltaY/300)));at.x+=u*(1/at.zoom-1/z);at.y+=v*(1/at.zoom-1/z);at.zoom=z;keep();draw()},{passive:false});canvas.addEventListener('dblclick',()=>{at={x:.5,y:.5,zoom:1};draw()})}
addEventListener('dragover',e=>{e.preventDefault();stage.classList.add('over')});addEventListener('dragleave',()=>stage.classList.remove('over'));addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('over');const f=e.dataTransfer.files[0];if(f)open(f)})
new ResizeObserver(()=>draw()).observe(stage)
if(R){apply()}
// for tests and for the film
globalThis.converterPage={R:()=>R,save:saveVideo,stop(){if(saving)saving.stop=true},get at(){return k},pictures,from,to,open,render,draw,make,settings,set:(o={})=>{if(o.view)view=o.view;if(o.split!==undefined)split=o.split;if(o.at)at=o.at;if(o.k!==undefined)k=o.k;if(o.to)Object.assign(to,o.to);if(o.from){if(o.from.key)from.key=o.from.key;Object.assign(from.hand,o.from.hand??{})}apply();return busy},get shown(){return shown},get study(){return study},get video(){return video}}
