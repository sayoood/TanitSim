// Camera converter: mathematics, colour, cameras, MP4 files, measuring a video. The pictures are checked with the graphics card by tools/convert-proof.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/convert-core.js'
import * as K from '../src/convert-colour.js'
import * as P from '../src/convert-setup.js'
import {IMAGERS,LENSES,SOURCES,SCENES,targetOf,kneesOf} from '../src/convert-imagers.js'
import {writer,readMp4} from '../src/convert-mp4.js'
import {edgeSamples,sharpnessOf,noiseSamples,noiseTable} from '../src/convert-source.js'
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
