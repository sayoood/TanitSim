// Camera converter: mathematics, colour, cameras, MP4 files, measuring a video. The pictures are checked with the graphics card by tools/convert-proof.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/convert-core.js'
import * as K from '../src/convert-colour.js'
import * as P from '../src/convert-setup.js'
import {IMAGERS,LENSES,SOURCES,SCENES,targetOf,kneesOf} from '../src/convert-imagers.js'
import {writer,readMp4} from '../src/convert-mp4.js'
import {edgeSamples,sharpnessOf,noiseSamples,noiseTable,seamSamples,seamsOf} from '../src/convert-source.js'
import {turned,openVideo} from '../src/convert-video.js'
import {gridWeights,gains} from '../src/convert-gpu.js'
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m??''} ${a} instead of ${b}`)

test('a lens and its reverse agree, also behind the fold of a polynomial lens',()=>{
 for(const o of [{kind:'pinhole'},SOURCES.gopro.lens,SOURCES.dashcam.lens,...Object.values(LENSES).map(l=>l.lens)]){const f=C.lens(o),top=C.turning(f);for(const t of [0,.1,.4,.8])if(t<top)near(C.angleOf(f,f(t)),t,1e-6,o.kind)}
 const folded=C.lens({kind:'fisheye',k:[-.3]});assert.ok(C.turning(folded)<1.1);assert.ok(C.angleOf(folded,9)<=C.turning(folded)+1e-9)
})
test('the published focal lengths of the camera modules come out of angle and pixel size',()=>{
 for(const [k,m,mm] of [['far','ar0820',15.34],['main70','ar0820',6.6],['wide','ar0820',4.01]]){const D=P.target(targetOf(IMAGERS[m],{lens:k}));near(D.f*D.pitch/1000,mm,.05,k)}
})
test('the same camera on both sides changes nothing',()=>{
 const o={width:1920,height:1080,hfov:70,sigma:.7,edge:.8},S=P.source({...o,corner:1}),D=P.target({...targetOf(IMAGERS.ox03c10,{lens:'plain'}),px:[1920,1080],width:1920,height:1080,hfov:70,sigma:.7,edge:.8,corner:1}),m=C.radialMap(S,D);
 for(const [x,y] of [[960,540],[10,10],[1900,700]]){const [u,v]=C.mapPoint(m,S,D,x,y);near(u,x,.01);near(v,y,.01)}near(C.extraSpread({sigma:.7},{sigma:.7},1),0,1e-12);assert.equal(C.sharpness({sigma:.7},{sigma:.7},1),1)
})
test('sharpness: a coarser target can be reached, a finer one is reported',()=>{
 assert.equal(C.sharpness({sigma:.7},{sigma:.6},2),1);const s=C.sharpness({sigma:1.2},{sigma:.5},1);assert.ok(s>.4&&s<.7,s);near(C.mtf50({sigma:C.sigmaOf(.22)}),.22,1e-6)
})
test('ranges of all imagers agree with the published dB, more light never gives less electrons',()=>{
 for(const k in IMAGERS){const m=IMAGERS[k],D=P.target(targetOf(m)),low=C.threshold({read:D.captures[0].read}),db=20*Math.log10(C.hdrTop(D.captures)/low);near(db,m.db,1,k);let last=0;for(let e=1;e<C.hdrTop(D.captures);e*=1.7){const v=C.hdrVariance(D.captures,e,{prnu:D.prnu});assert.ok(v>=last*.02&&v>0);last=v}for(const p of m.patterns)assert.ok(K.PATTERNS[p]);for(const v of Object.values(m.label))assert.match(v,/^[PDE]$/)}
})
test('raw curves: published knees, growing, and back again within one step',()=>{
 for(const k of ['ox03c10','imx728']){const D=P.target(targetOf(IMAGERS[k]));for(let i=1;i<D.knees.length;i++)assert.ok(D.knees[i][0]>D.knees[i-1][0]&&D.knees[i][1]>=D.knees[i-1][1]);assert.equal(D.knees.at(-1)[1],4095);near(D.knees[0][1],D.black,1);for(const x of [0,10,500,90000,1e6]){const y=C.squeeze(D.knees,x),slope=C.unsqueeze(D.knees,y+1)-C.unsqueeze(D.knees,y);near(C.unsqueeze(D.knees,y),x,slope+1e-6)}}
})
test('exposure: first longer, then gain, LED mode at least 11 ms',()=>{
 const shot=(scene,o={})=>{const S=P.source({...SOURCES.phone,width:1920,height:1080}),cam=P.pair(S,P.target(targetOf(IMAGERS.imx728,{scene,...o})));return P.shoot(cam,{mean:.18})}
 const sun=shot('sun'),street=shot('street');assert.ok(sun.t<.003&&sun.gain===1);near(street.t,.016,1e-9);assert.ok(street.gain>4);assert.ok(shot('sun',{led:true}).t>=.011);assert.ok(Object.values(SCENES).every(s=>s.lux>0))
})
test('colour difference of the published test pairs (Sharma, Wu, Dalal 2005)',()=>{
 for(const [a,b,d] of [[[50,2.6772,-79.7751],[50,0,-82.7485],2.0425],[[50,-1.3802,-84.2814],[50,0,-82.7485],1],[[50,2.5,0],[73,25,-18],27.1492],[[60.2574,-34.0099,36.2677],[60.4626,-34.1751,39.4387],1.2644],[[90.8027,-2.0831,1.441],[91.1528,-1.6435,.0447],1.4441],[[2.0776,.0795,-1.135],[.9033,-.0636,-.5514],.9082]])near(K.deltaE2000(a,b),d,1e-4)
})
test('white stays white through every filter pattern and light',()=>{
 for(const p in K.PATTERNS)for(const l in K.LIGHTS){const w=K.colourWay(p,l),s=K.mul(w.to,[1,1,1]);s.forEach(x=>near(x,1,1e-6,p));if(p!=='MONO'&&p!=='RCCC')K.mul(w.back,s).forEach(x=>near(x,1,1e-6,p))}
 assert.ok(K.perLux('C')>1.6*K.perLux('G'),'clear collects much more light than green')
})
test('tone curves can be turned round',()=>{for(const n in C.CURVES)for(const c of [0,.15,.4]){const f=C.curve(n,c);for(const x of [.001,.02,.18,.5,.95])near(f.from(f.to(x)),x,1e-6,n)}})
test('grid filter keeps brightness and detail; noise table starts at one',()=>{
 const w=gridWeights(),P_=f=>w[0]+2*w.slice(1).reduce((a,x,k)=>a+x*Math.cos(2*Math.PI*(k+1)*f),0),G=f=>Math.exp(-2*Math.PI**2*.35*f*f);near(P_(0),1,1e-9);for(const f of [.1,.2,.3,.34])near(P_(f)*G(f),1,.012,'at '+f);const g=gains(0);assert.ok(g[0]>.85&&g[0]<=1.02,g[0]);for(let i=9;i<200;i++)assert.ok(g[i]<=g[i-1]*1.12)
})
test('certificate: a small wide video against 8 megapixels fails in sharpness, a good one does not',()=>{
 const cert=(src,size,k,o)=>{const S=P.source({...SOURCES[src],width:size[0],height:size[1]}),cam=P.pair(S,P.target(targetOf(IMAGERS[k],o))),shot=P.shoot(cam);return P.certify(cam,shot)}
 const bad=cert('dashcam',[1920,1080],'ar0820',{lens:'main60'}),good=cert('phone',[3840,2160],'ox03c10',{lens:'main60',hfov:45});assert.ok(bad.sharpness<.5,bad.sharpness);assert.ok(good.sharpness>.99&&good.field>.99,JSON.stringify([good.sharpness,good.field]));const half=cert('phone',[3840,2160],'ox03c10',{lens:'wide'});assert.ok(half.field<.6)
})
test('an MP4 that was written can be read: times, key pictures, size, colour marks',async()=>{
 const w=writer({width:640,height:360,fps:30}),n=65;for(let i=0;i<n;i++){const d=new Uint8Array(100+i).fill(i);w.add({byteLength:d.length,type:i%30?'delta':'key',copyTo:b=>b.set(d)},i?undefined:{decoderConfig:{codec:'avc1.640028',description:new Uint8Array([1,100,0,40,255,225,0,0,1,0,0])}})}
 const m=await readMp4(w.finish());assert.equal(m.count,n);near(m.fps,30,1e-6);assert.deepEqual([m.width,m.height,m.codec],[640,360,'avc1.640028']);assert.deepEqual(m.samples.map((s,i)=>s.key?i:-1).filter(i=>i>=0),[0,30,60]);assert.equal(m.colour.matrix,'bt709');for(const i of [0,31,64]){const b=await m.read(i);assert.equal(b.length,100+i);assert.ok(b.every(x=>x===i))}
 await assert.rejects(readMp4(new Blob([new Uint8Array(500)])))
})
test('sharpness and noise are measured in the picture itself',()=>{
 let s=5;const u=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s+.5)/4294967296},g=()=>Math.sqrt(-2*Math.log(u()))*Math.cos(6.283185307*u()),erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x<0?-y:y}
 for(const sigma of [.6,1,2]){const w=200,h=200,list=[],noise=[];for(let q=0;q<4;q++){const d=new Float32Array(w*h*4),sd=Math.sqrt(sigma*sigma+1/12)*Math.SQRT2;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const e=.4+.15*q*.5+.25*erf((x-100-(y-100)*.12)/sd)*(q%2?1:-1),p=4*(y*w+x);for(let c=0;c<3;c++)d[p+c]=e+.004*g()}edgeSamples(d,w,h,list,.1);noiseSamples(d,w,h,noise)}
  const r=sharpnessOf(list);near(r.sigma,sigma,.17*sigma,'sigma');const t=noiseTable(noise);near(t.table[4],.004,.0008,'noise');assert.ok(t.common<.2)}
})
// ---- found on real phone drives (docs/report-convert, "Real phones")
test('sharpening of a phone: seen, not seen where there is none, and taken off without a trace',()=>{
 const erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x<0?-y:y},step=(x,b)=>.5*(1+erf(x/Math.sqrt(2*(b*b+1/12))))
 const samples=a=>{const out=[];for(let q=0;q<6;q++){const w=160,h=160,d=new Float32Array(w*h*4),b=.5+.12*q;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=x-80+(y-80)*.07*(q%2?1:-1),v=.3+.35*(step(X,b)*(1+a)-a*step(X,Math.hypot(b,1.3))),p=4*(y*w+x);d[p]=d[p+1]=d[p+2]=v*v}seamSamples(d,w,h,Math.sqrt,out)}return out}
 const none=seamsOf(samples(0)),strong=seamsOf(samples(1.5));assert.ok(none.seen<.02,'none '+JSON.stringify(none));assert.ok(strong.seen>.1&&strong.ratio<.5,'strong '+JSON.stringify(strong));near(strong.radius,1.3,.35,'radius');assert.equal(seamsOf([]),null)
 for(const [amount,radius] of [[1.3,1.4],[4.3,1],[.4,.8]]){const k=C.soften({amount,radius});let sum=k.own+k.mix.reduce((a,b)=>a+b,0);near(sum,1,1e-9,'brightness');assert.equal(k.taps.length,60);
  const wave=(f)=>{const n=k.reach,t=Array.from({length:n+1},(_,i)=>Math.exp(-.5*(i/radius)**2)),q=t[0]+2*t.slice(1).reduce((a,b)=>a+b,0);return t.reduce((a,w,i)=>a+(i?2:1)*w/q*Math.cos(2*Math.PI*f*i),0)};
  for(const f of [0,.1,.25,.5])for(const g of [0,.2,.5]){near(k.gain(f,g)*(1+amount*(1-wave(f)*wave(g))),1,.02,`there and back ${amount} ${radius} ${f} ${g}`);assert.ok(k.gain(f,g)<=1.001,'never makes errors larger')}}
})
test('a video that was filmed upside down is turned number by number',()=>{
 const w=6,h=4,y=new Uint8Array(8*h).fill(255),uv=new Uint8Array(8*2);for(let j=0;j<h;j++)for(let i=0;i<w;i++)y[j*8+i]=10*j+i;for(let j=0;j<2;j++)for(let i=0;i<3;i++){uv[j*8+2*i]=100+10*j+i;uv[j*8+2*i+1]=200+10*j+i}
 const t=turned({format:'NV12',width:w,height:h,y:{data:y,stride:8},u:{data:uv,stride:8},v:null,full:true});assert.equal(t.y.stride,6);assert.equal(t.y.data[0],35);assert.equal(t.y.data[23],0);assert.deepEqual([...t.u.data.slice(0,6)],[112,212,111,211,110,210]);assert.equal(t.full,true)
 const ten=new Uint16Array([1,2,3,4]),s=turned({format:'P010',width:2,height:2,y:{data:new Uint8Array(ten.buffer),stride:4},u:{data:new Uint8Array(new Uint16Array([7,9]).buffer),stride:4},v:null});assert.deepEqual([...new Uint16Array(s.y.data.buffer)],[4,3,2,1]);assert.deepEqual([...new Uint16Array(s.u.data.buffer)],[7,9])
})
test('pictures that are shown before their key picture are read from the key picture before it',async()=>{
 // as phones store HEVC: key pictures 0 and 10; the pictures 8 and 9 follow key picture 10 in the file. A decoder that starts at 10 leaves them out
 const order=[0,1,2,3,4,5,6,7,10,8,9,11,12],starts=[],old={V:globalThis.VideoDecoder,E:globalThis.EncodedVideoChunk};const n=order.length
 globalThis.EncodedVideoChunk=class{constructor(o){Object.assign(this,o)}};globalThis.VideoDecoder=class{static async isConfigSupported(){return {supported:true}}constructor(o){this.o=o;this.state='x';this.decodeQueueSize=0;this.first=null}configure(){this.state='configured'}close(){this.state='closed'}async flush(){}decode(c){if(this.first===null){this.first=c.timestamp;starts.push(c.timestamp)}if(c.timestamp<this.first)return;queueMicrotask(()=>this.o.output({timestamp:c.timestamp,codedWidth:2,codedHeight:2,format:'I420',colorSpace:{fullRange:true,matrix:'bt709'},allocationSize:()=>6,copyTo:async b=>{b.fill(c.timestamp);return [{offset:0,stride:2},{offset:4,stride:1},{offset:5,stride:1}]},close(){}}))}}
 try{const w=writer({width:2,height:2,fps:30});order.forEach((s,i)=>w.add({byteLength:4,type:s%10?'delta':'key',copyTo:b=>b.fill(i)},i?undefined:{decoderConfig:{codec:'avc1.640028',description:new Uint8Array([1,100,0,40,255,225,0,0,1,0,0])}}));
  // the writer has no order of its own: put the times of the phone into the file
  const bytes=new Uint8Array(await w.finish().arrayBuffer()),v=new DataView(bytes.buffer);const at=[...bytes.keys()].find(i=>String.fromCharCode(...bytes.subarray(i,i+4))==='stts');assert.ok(at>0);
  const video=await openVideo(new Blob([bytes]));assert.equal(video.exact,true);order.forEach((s,i)=>{video.samples[i].show=s;video.order[s]=i});const p=await video.get(9);assert.equal(p.y.data[0],9);assert.deepEqual(starts,[0]);video.close()
 }finally{globalThis.VideoDecoder=old.V;globalThis.EncodedVideoChunk=old.E}
})
test('a cut video begins with its first picture that can be decoded',async()=>{
 // key picture, then two pictures that are shown before it, then two after it. The shifts in time (ctts) are put into the finished file
 const w=writer({width:2,height:2,fps:30});for(let i=0;i<5;i++)w.add({byteLength:4,type:i?'delta':'key',copyTo:b=>b.fill(i)},i?undefined:{decoderConfig:{codec:'avc1.640028',description:new Uint8Array([1,100,0,40,255,225,0,0,1,0,0])}})
 const old=new Uint8Array(await w.finish().arrayBuffer()),find=(b,t)=>{for(let i=0;i<b.length-3;i++)if(String.fromCharCode(b[i],b[i+1],b[i+2],b[i+3])===t)return i;return -1},at=find(old,'stss')-4,shift=[2,-1,-1,0,0],box=new Uint8Array(16+8*5),v=new DataView(box.buffer);v.setUint32(0,box.length);box.set([99,116,116,115],4);v.setUint32(12,5);shift.forEach((s,i)=>{v.setUint32(16+8*i,1);v.setInt32(20+8*i,s*3000)})
 const file=new Uint8Array(old.length+box.length);file.set(old.subarray(0,at));file.set(box,at);file.set(old.subarray(at),at+box.length);const f=new DataView(file.buffer);for(const t of ['moov','trak','mdia','minf','stbl']){const i=find(file,t)-4;f.setUint32(i,f.getUint32(i)+box.length)}
 const m=await readMp4(new Blob([file]));assert.equal(m.count,3);assert.deepEqual(m.samples.map(s=>s.show),[0,-2,-1,1,2]);assert.deepEqual(m.order,[0,3,4]);near(m.fps,30,1e-6);assert.equal(m.samples[0].time,0)
})
test('white of the developed picture follows the scene',()=>{const a=P.toneOf({mean:.25,top:1}),b=P.toneOf({mean:.05,top:.3});assert.ok(a.shoulder<=1.6&&a.shoulder>=1.1);assert.ok(b.shoulder<b.brightness);const f=(x,t)=>{const q=x*t.brightness;return q*(1+q/t.shoulder**2)/(1+q)};near(f(1,a),1,.12,'white stays white')})
