// Automotive image sensors ("imagers") that a camera of the rig can have. One line per part.
// Published by the maker or a camera maker: px (pixels), pitch (micrometres), dr (brightness range in dB, best mode), lfm (the same while LED flicker is reduced), fps. Sources: docs/notes-118/imagers.md, and docs/notes-convert/imagers.md for the rates of IMX735 and IMX728 and the ranges of IMX390 and OX08D10.
// drEst / pitchEst: not published in what we could read, so estimated or calculated. Electrons, read noise and lens are never published by these makers, except for the IMX490: see electrons().
const part=(maker,name,use,px,pitch,dr,o={})=>({maker,part:name,use,px,pitch,dr,led:true,fps:60,...o})
export const IMAGERS={
 imx735:part('Sony','IMX735','front',[5777,3017],2.1,130,{lfm:106,pitchEst:true,fps:45}),
 imx728:part('Sony','IMX728','front',[3857,2177],2.1,120,{drEst:true,fps:45}),
 imx490:part('Sony','IMX490','front',[2880,1860],3,123.6,{well:120000,read:.54,fpsEst:true}),
 imx390:part('Sony','IMX390','round',[2017,1217],3,120,{lfm:110}),
 ar0823:part('onsemi','AR0823AT','front',[3840,2160],2.1,150),
 ar0820:part('onsemi','AR0820AT','front',[3848,2168],2.1,140,{led:false,fps:40}),
 ar0233:part('onsemi','AR0233AT','round',[2048,1280],3,140,{lfm:120}),
 ar0147:part('onsemi','AR0147AT','near',[1344,968],3,140),
 ox08b40:part('OmniVision','OX08B40','front',[3840,2160],2.1,140,{fps:36}),
 ox08d10:part('OmniVision','OX08D10','front',[3840,2160],2.1,149,{lfm:140,drEst:true,fps:45}),
 ox03c10:part('OmniVision','OX03C10','round',[1920,1280],3,140),
 auto1h1:part('Samsung','ISOCELL Auto 1H1','front',[3840,2160],2.1,120,{drEst:true,fpsEst:true}),
 auto4ac:part('Samsung','ISOCELL Auto 4AC','near',[1280,960],3,120,{fpsEst:true})
}
export const USES={front:'front camera',round:'side, rear and front camera',near:'surround view, parking'}
// typical lens and colour of each use; all estimated. lens as in camera-look.js, corner: light that is left in the corner
const GLASS={front:{lens:.35,corner:.75,blur:.7,sharp:.35},round:{lens:.7,corner:.65,blur:.6,sharp:.35},near:{lens:.9,corner:.55,blur:.8,sharp:.4}}
// Electrons of one exposure. Measured for the IMX490. For the AR0233: 95 dB in one exposure are published, with 1.5 electrons read noise (estimate) that is 84,000. The others get the same per area of a pixel.
export const electrons=m=>m.well?{well:m.well,read:m.read}:{well:Math.round(84000*(m.pitch/3)**2/1000)*1000,read:m.pitch<2.5?2:1.5}
// How far above white a highlight may be before it burns out. One exposure covers 20 log10(well / read noise); what the published range has more is used for bright things. 1: white is the end
export const headroom=(m,led=m.led)=>{const {well,read}=electrons(m),dr=led?m.lfm??m.dr:m.dr;return 2**Math.max(0,(dr-20*Math.log10(well/read))/6.0206)}
const mp=m=>(m.px[0]*m.px[1]/1e6).toFixed(1).replace('.0','')
export function describe(m){
 const known=[`${m.px[0]} × ${m.px[1]} pixels`],est=[];(m.pitchEst?est:known).push(`pixel size ${m.pitch} µm`);(m.drEst?est:known).push(`range ${m.dr} dB${m.lfm&&m.lfm!==m.dr?` (${m.lfm} dB with less LED flicker)`:''}`);if(!m.fpsEst)known.push(`up to ${m.fps} pictures/s`)
 return `${USES[m.use][0].toUpperCase()+USES[m.use].slice(1)}. Published: ${known.join(', ')}. ${m.well?'Noise measured (EMVA 1288). ':''}Estimated: ${[...est,...(m.well?[]:['electrons, noise']),'lens'].join(', ')}.`
}
// the same as a camera look (camera-look.js)
export const looks=()=>Object.fromEntries(Object.entries(IMAGERS).map(([k,m])=>{const e=electrons(m),g=GLASS[m.use];return [k,{name:`${m.maker} ${m.part}, ${mp(m)} MP`,imager:m,width:m.px[0],...e,...g,prnu:m.pitch<2.5?.006:.005,gain:[0,m.use==='front'?m.well?12:18:18],bits:12,fringe:+(1.6/m.pitch).toFixed(2),head:headroom(m),headFull:headroom(m,false),led:m.led,note:describe(m)}]}))
// picture sizes that a camera with this imager can record: every pixel, or 2 x 2, 3 x 3, 4 x 4 pixels together. Sizes are even; the largest is the limit of the recorder (rig.js)
export function sizes(m,max=[5888,3072]){
 const [W,H]=m.px,q=Math.min(1,max[0]/W,max[1]/H),out=[];for(const k of [1,2,3,4]){const f=Math.min(q,1/k),w=2*Math.floor(W*f/2),h=2*Math.floor(H*f/2);if(w>=128&&h>=96&&!out.some(o=>o.width===w))out.push({k,width:w,height:h,full:k===1&&q===1})}
 return out
}
// what the imager sees with this lens: focal length in mm, pixels per degree in the middle, how tall a person of 1.75 m at 100 m is in the recorded picture and on the imager
export function reach(m,{width,fov}){
 const t=2*Math.tan(fov*Math.PI/360),f=width/t,F=m.px[0]/t;return {focal:m.px[0]*m.pitch/1000/t,perDegree:f*Math.PI/180,person:f*1.75/100,personFull:F*1.75/100}
}
// what goes into the description of a recording
export const card=m=>({maker:m.maker,part:m.part,pixels:[...m.px],pixel_um:m.pitch,range_db:m.dr,...(m.lfm?{range_led_db:m.lfm}:{}),estimated:[...(m.pitchEst?['pixel_um']:[]),...(m.drEst?['range_db']:[]),...(m.well?[]:['electrons','read_noise']),'lens']})
