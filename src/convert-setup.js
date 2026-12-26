// Camera converter: puts a source camera and a target camera together into the numbers that the picture engine (convert-gpu.js) and the certificate (convert-core.js) need.
import * as C from './convert-core.js'
import {colourWay,channels,PATTERNS} from './convert-colour.js'

// darker corners: light that is left in the corner of the picture, as a polynomial in the squared radius (1 = corner)
export const fallOf=(corner=1,width,height)=>[4/(width*width+height*height),-(1-corner),0,0]
export const KNOTS=Array.from({length:8},(_,i)=>(i/7)**2)
// noise of a video in light (1 = white) at eight brightnesses. noise8: sigma of the finished picture in steps of 255; every video has at least the rounding to whole steps
export function noiseOfVideo({noise8=1,curve,contrast}){const c=C.curve(curve,contrast);return KNOTS.map(x=>{const v=c.to(x),n=Array.isArray(noise8)?at(noise8,v):noise8;return Math.hypot(n,Math.sqrt(1/12))/255*C.slope(c,v)})}
const at=(list,v)=>{const q=C.clamp(v)*(list.length-1),i=Math.min(list.length-2,Math.floor(q));return list[i]+(list[i+1]-list[i])*(q-i)}

export function source(o){
 const s={width:1920,height:1080,fps:30,lens:{kind:'pinhole'},hfov:69,sigma:.8,edge:null,curve:'bt709',contrast:.15,corner:1,scan:.02,t:.008,noise8:1,noiseSpread:.3,...o};s.f=C.focal(s.lens,s);s.cx=(o.cx??s.width/2);s.cy=(o.cy??s.height/2);s.fall=fallOf(s.corner,s.width,s.height);s.noiseTable=noiseOfVideo(s)
 s.noise=x=>{const q=Math.sqrt(C.clamp(x))*7,i=Math.min(6,Math.floor(q));return s.noiseTable[i]+(s.noiseTable[i+1]-s.noiseTable[i])*(q-i)};s.fov=C.fieldOfView(s.lens,s);return s
}
// target: imager numbers (px, pitch, well, read, db, bits ...), lens (kind, hfov, N, T, corner, sigma) and the way it is used (pattern, fps, bin)
export function target(o){
 const bin=o.bin??1,d={fps:30,pattern:'RGGB',lens:{kind:'pinhole'},hfov:60,N:1.6,T:.9,corner:.75,sigma:.6,edge:null,prnu:.005,dsnu:0,dark:0,bits:12,rawBits:12,wideBits:24,black:168,scan:.025,tMax:.011,gainMax:24,goal:.16,light:'day',lux:10000,...o};
 d.width=o.width??2*Math.floor(o.px[0]/bin/2);d.height=o.height??2*Math.floor(o.px[1]/bin/2);d.pitchOut=d.pitch*bin;d.wellOut=d.well*bin*bin;d.readOut=d.read*bin
 d.f=C.focal(d.lens,d);d.cx=d.width/2;d.cy=d.height/2;d.fall=fallOf(d.corner,d.width,d.height);d.captures=C.capturesOf({well:d.wellOut,read:d.readOut,db:d.db});d.top=C.hdrTop(d.captures);d.fov=C.fieldOfView(d.lens,d)
 d.unit=d.captures.length>1?d.top/2**Math.min(d.wideBits,24):d.top/2**d.bits;d.knees=C.companding(d.captures.length>1?Math.min(d.wideBits,24):d.bits,d.rawBits,d.black);return d
}
// electrons, open time and gain for this light and this mean brightness of the picture (share of white, 0..1)
export function shoot(cam,{mean=.18,lux}={}){
 const D=cam.dst,names=cam.colour.names,main=names[Math.min(1,names.length-1)],per=cam.colour.per[main],e=C.expose({mean,lux:lux??D.lux,N:D.N,T:D.T,pitch:D.pitchOut,per,well:D.wellOut,goal:D.goal,tMax:D.tMax,gainMax:D.gainMax})
 // with a gain the full pixel is reached earlier: numbers behind the converter end at well / gain, and the noise of reading gets smaller against the signal
 const captures=C.capturesOf({well:D.wellOut/e.gain,read:Math.max(D.readLow??D.readOut*.6,D.readOut/Math.sqrt(e.gain)),db:Math.max(20,D.db-e.gainDb)})
 return {...e,captures,white:names.map(n=>e.white*cam.colour.per[n]/per)}
}
export function pair(src,dst){
 const S=src.f?src:source(src),D=dst.f?dst:target(dst),colour=colourWay(D.pattern,D.light),names=channels(D.pattern),sp=(c,s)=>[(c.sigma??0)**2+C.BOX,((s??c.sigma*1.25)??0)**2+C.BOX]
 return {src:S,dst:D,colour,cells:PATTERNS[D.pattern].cells.map(c=>names.indexOf(c)),kind:names.length===3?0:names.length===2?1:2,map:C.radialMap(S,D),spreads:[...sp(D,D.edge),...sp(S,S.edge)],table:C.curveTable(C.curve(S.curve,S.contrast)),fringe:[0,0]}
}
// the pair with one exposure applied: what the engine gets
export function exposed(cam,shot){return {...cam,dst:{...cam.dst,captures:shot.captures,t:shot.t,top:C.hdrTop(shot.captures),unit:C.hdrTop(shot.captures)/2**(shot.captures.length>1?Math.min(cam.dst.wideBits,24):cam.dst.bits)}}}
// for the certificate: the target as an experiment with electrons
export function asExperiment(cam,shot){const main=shot.white[Math.min(1,shot.white.length-1)],c={prnu:cam.dst.prnu,dsnu:cam.dst.dsnu,dark:cam.dst.dark,t:shot.t};return {...cam.dst,t:shot.t,white:main,variance:e=>C.hdrVariance(shot.captures,e,c)}}
export const certify=(cam,shot,o)=>C.certificate(cam.src,asExperiment(cam,shot),o)
