// Camera converter: the cameras. Automotive imagers (targets), their lenses, and the ordinary cameras a video comes from (sources).
// Every number has a label: P published, D derived from published numbers, E estimate. Sources and formulas: docs/notes-convert/imagers.md and sources.md. src/imagers.js (camera looks of the simulator) stays as it is.
// caps: exposures and gains of one picture: [light against the longest path, full pixel in electrons, noise of reading in electrons]
const cap=(...a)=>a.map(([share,well,read])=>({share,well,read}))
const I=(maker,name,o)=>({maker,name,fps:30,bits:12,wideBits:24,rawBits:12,black:64,pattern:'RGGB',patterns:['RGGB'],...o})
// 24 bits to 12 bits, read from the registers of public drivers (OX03C10: openpilot; IMX728: Linux patch); 64 of the output are the black level
const PWL={
 ox03c10:[0,0,512,512,1024,767,2048,1023,3072,1279,4096,1535,6144,1663,8192,1791,12288,1919,16384,2047,24576,2175,32768,2303,49152,2431,65536,2559,98304,2687,131072,2815,196608,2943,262144,3071,393216,3135,524288,3199,786432,3263,1048576,3327,1310720,3391,1572864,3455,2097152,3519,2621440,3583,3145728,3647,4194304,3711,5242880,3775,6291456,3839,8388608,3903,10485760,3967,12582912,4031,16777216,4095],
 imx728:[0,0,384,384,858,512,3250,1088,14445,1408,34929,1952,59255,2016,243067,2560,490916,2976,997067,3040,4089990,3264,16777215,4095]
}
// the same with the black level taken out of the input: number of the pixel (without black) -> raw number
export const kneesOf=(list,black)=>{const p=[];for(let i=0;i<list.length;i+=2)p.push([list[i]-black,list[i+1]]);const k=p.findIndex(q=>q[0]>0);return [[0,p[k-1][1]+(0-p[k-1][0])*(p[k][1]-p[k-1][1])/(p[k][0]-p[k-1][0])],...p.slice(k)]}
const ALL=['RGGB','RCCB','RCCG','RYYCy','RCCC','MONO']
export const IMAGERS={
 imx828:I('Sony','IMX828',{px:[3848,2168],pitch:2.1,db:150,lfm:120,fps:45,scan:.0208,caps:cap([1,16000,1.4],[1,50500,46],[1/6.9,58000,60],[1/900,58000,60]),label:{db:'P',fps:'P',scan:'E',caps:'E',pattern:'E'},note:'Newest 8 MP front imager of Sony. Electrons from a Sony paper about a 2.1 µm test chip.'}),
 ar0823:I('onsemi','AR0823AT',{px:[3840,2160],pitch:2.1,db:150,lfm:150,fps:60,scan:.0155,patterns:['RGGB','RCCB','RCCG','RYYCy'],caps:cap([1,1500,1.3],[1,10000,8],[1,600000,120],[1/100,600000,120]),label:{db:'P',fps:'P',scan:'E',caps:'D',pattern:'P'},note:'Overflow capacitor: 110 dB in one exposure, a second short one for 150 dB. Electrons from the maker\'s paper about this pixel family.'}),
 imx735:I('Sony','IMX735',{px:[5777,3017],pitch:2.1,db:130,lfm:106,fps:45,scan:.0205,sideways:true,caps:cap([1,16000,1.4],[1,50500,46],[1/6.9,58000,60],[1/90,58000,60]),label:{db:'P',fps:'P',pitch:'D',scan:'E',caps:'E',pattern:'E'},note:'17 MP. Reads column after column, not row after row.'}),
 imx728:I('Sony','IMX728',{px:[3857,2177],pitch:2.1,db:120,lfm:106,fps:45,scan:.0208,patterns:['RGGB','RCCB'],pwl:PWL.imx728,caps:cap([1,16000,1.4],[1,50500,46.4],[1/6.9,58000,59.6],[1/29,58000,59.6]),label:{db:'E',fps:'P',scan:'E',caps:'D',pattern:'P',pwl:'P'},note:'Electrons from a Sony paper that fits this part. Raw curve from the public Linux driver.'}),
 imx490:I('Sony','IMX490',{px:[2880,1860],pitch:3,db:123.6,lfm:123.6,fps:30,scan:.0253,read:.54,well:120000,label:{db:'P',fps:'D',scan:'E',caps:'P',pattern:'P'},note:'The only part here with a published EMVA 1288 measurement: 120,000 electrons, 0.54 electrons noise, 123.6 dB.'}),
 imx390:I('Sony','IMX390',{px:[2017,1217],pitch:3,db:120,lfm:110,fps:60,scan:.0154,well:84000,read:1.5,label:{db:'P',fps:'P',scan:'D',caps:'E',pattern:'E'},note:'2.5 MP for side, rear and front.'}),
 ar0820:I('onsemi','AR0820AT',{px:[3848,2168],pitch:2.1,db:140,lfm:140,fps:40,scan:.0325,patterns:['RGGB','RCCB','RCCC'],well:12600,read:2,label:{db:'P',fps:'P',scan:'D',caps:'D',pattern:'P'},note:'Up to four exposures one after another; no LED mode. Readout 32.5 ms at 30 pictures per second.',ledMode:false}),
 ar0233:I('onsemi','AR0233AT',{px:[2048,1280],pitch:3,db:140,lfm:120,fps:60,scan:.0155,caps:cap([1,140000,1.98],[1/141,140000,1.98]),label:{db:'P',fps:'P',scan:'E',caps:'D',pattern:'P'},note:'97 dB in one exposure, a second one 126 to 141 times shorter.'}),
 ar0341:I('onsemi','AR0341AT',{px:[1920,1536],pitch:2.1,db:150,lfm:150,fps:60,scan:.0155,caps:cap([1,1500,1.3],[1,10000,8],[1,600000,120],[1/100,600000,120]),label:{db:'P',fps:'P',scan:'E',caps:'E',pattern:'P'},note:'3 MP with the same pixel family as the AR0823AT.'}),
 ar0147:I('onsemi','AR0147AT',{px:[1344,968],pitch:3,db:140,lfm:120,fps:60,scan:.0145,caps:cap([1,20000,1.5],[1,175000,40],[1/107,175000,40]),label:{db:'P',fps:'P',scan:'E',caps:'E',pattern:'E'},note:'1.3 MP for surround view and parking.'}),
 ox12a10:I('OmniVision','OX12A10',{px:[4624,2600],pitch:2.1,db:140,lfm:140,fps:30,scan:.026,caps:cap([1,7900,.83],[1,22000,3.05],[1/11,22000,3],[1/320,22000,3]),label:{db:'E',fps:'P',scan:'E',caps:'E',pattern:'E'},note:'12 MP front imager.'}),
 ox08d10:I('OmniVision','OX08D10',{px:[3840,2160],pitch:2.1,db:149,lfm:140,fps:45,scan:.021,caps:cap([1,7900,.7],[1,22000,3],[1,250000,40],[1/120,250000,40]),label:{db:'D',fps:'P',scan:'E',caps:'E',pattern:'P'},note:'One photodiode with an overflow capacitor (TheiaCel): LED lamps and range from the same exposure.'}),
 ox08b40:I('OmniVision','OX08B40',{px:[3840,2160],pitch:2.1,db:140,lfm:120,fps:36,scan:.0265,caps:cap([1,7900,.83],[1,22000,3.05],[1/11,22000,3],[1/320,22000,3]),label:{db:'P',fps:'P',scan:'E',caps:'D',pattern:'P'},note:'A large and a small photodiode in each pixel, four captures.'}),
 ox03c10:I('OmniVision','OX03C10',{px:[1920,1280],pitch:3,db:140,lfm:140,fps:60,scan:.01557,pwl:PWL.ox03c10,caps:cap([1,14000,.83],[1,50000,3.05],[1/60,50000,3],[1/300,50000,3]),label:{db:'P',fps:'P',scan:'P',caps:'E',pattern:'P',pwl:'P'},note:'2.5 MP, in many cars. Readout time and raw curve from the open driver of a sold product.'}),
 auto1h1:I('Samsung','ISOCELL Auto 1H1',{px:[3840,2160],pitch:2.1,db:120,lfm:120,fps:36,scan:.0265,patterns:['RGGB','RCCB','RCCG','RYYCy'],caps:cap([1,10000,.83],[1/10,10000,1.5],[1/10,210000,30]),label:{db:'D',fps:'D',scan:'E',caps:'D',pattern:'D'},note:'Electrons from the maker\'s paper about a sensor that fits this part.'}),
 auto4ac:I('Samsung','ISOCELL Auto 4AC',{px:[1280,960],pitch:3,db:120,lfm:120,fps:30,scan:.0145,well:84000,read:1.5,label:{db:'P',fps:'E',scan:'E',caps:'E',pattern:'E'},note:'1.2 MP for surround view.'})
}
for(const k in IMAGERS)IMAGERS[k].key=k
export const EXTRA_PATTERNS=ALL
// Lenses of sold camera modules (Leopard, Sensing). k: curve angle -> radius, calculated from the published focal length and field of view: nearly equal steps for equal angles, not a straight-line picture
export const LENSES={
 far:{name:'Far, 30°',hfov:30,N:1.6,lens:{kind:'fisheye',k:[.12]},corner:.75,mm:15.3,label:'D'},
 main60:{name:'Main, 60°',hfov:60,N:1.8,lens:{kind:'fisheye',k:[-.071]},corner:.7,mm:7.87,label:'D'},
 main70:{name:'Main, 70°',hfov:70,N:1.6,lens:{kind:'fisheye',k:[.012]},corner:.68,mm:6.6,label:'D'},
 wide:{name:'Wide, 120°',hfov:120,N:1.6,lens:{kind:'fisheye',k:[-.0325]},corner:.64,mm:4.01,label:'D'},
 plain:{name:'Straight lines, 60°',hfov:60,N:1.6,lens:{kind:'pinhole'},corner:.75,mm:0,label:'E'}
}
// blur of the lens in own pixels (sigma), middle and edge: estimate, no maker publishes it
export const glass=m=>m.pitch<2.5?{sigma:.62,edge:.8}:{sigma:.5,edge:.65}

const equisolid={kind:'fisheye',k:[-1/24,1/1920]},hero={kind:'fisheye',k:[.0342,.0677,-.0741,.0299]}
const S=(name,o)=>({name,curve:'bt709',contrast:.12,corner:.9,noise8:1,t:.004,...o})
// Ordinary cameras. hfov for 16:9; scan: time to read all rows
export const SOURCES={
 phone:S('Phone, main camera',{hfov:62,scan:.008,lens:{kind:'pinhole'},sigma:.7,note:'24 mm lens with the crop of the picture stabiliser. Measured files: 57° to 73°.',label:{hfov:'D',scan:'E'}}),
 phone73:S('Phone, main camera, 73°',{hfov:73.3,scan:.008,lens:{kind:'pinhole'},sigma:.7,note:'Measured with the motion sensors on four real drives of one phone, 1080p, within 1 %.',label:{hfov:'P',scan:'E'}}),
 phoneWide:S('Phone, ultra-wide camera',{hfov:99,scan:.0095,lens:{kind:'pinhole'},sigma:.8,note:'Measured files: 91° to 110°. The phone has straightened the picture.',label:{hfov:'D',scan:'E'}}),
 iphone15:S('iPhone 15 Pro, main camera',{hfov:64,scan:.0053,lens:{kind:'pinhole'},sigma:.7,note:'Readout time measured with a strobe lamp by CineD.',label:{hfov:'D',scan:'P'}}),
 gopro:S('GoPro, "Wide"',{hfov:117,scan:.0085,lens:hero,sigma:.7,corner:.8,note:'Lens curve from public calibration files (CC0). With the stabiliser about 109°.',label:{hfov:'P',scan:'E'}}),
 goproLinear:S('GoPro, "Linear"',{hfov:92,scan:.0085,lens:{kind:'pinhole'},sigma:.8,corner:.85,note:'Straightened in the camera. With the stabiliser about 87°.',label:{hfov:'P',scan:'E'}}),
 dashcam4k:S('Dashcam 4K, 140° over the corner',{hfov:120,scan:.016,lens:equisolid,sigma:.8,corner:.7,t:.006,note:'The angle in adverts goes from corner to corner; 140° are 120° across. Readout time from the driver of the usual chips: 11 to 32 ms.',label:{hfov:'D',scan:'D'}}),
 dashcam:S('Dashcam 1080p, 140° over the corner',{hfov:120,scan:.016,lens:equisolid,sigma:.9,corner:.7,t:.008,note:'As above with a 2 MP chip (IMX291 or IMX307).',label:{hfov:'D',scan:'D'}}),
 web:S('Dashcam from a video site',{hfov:120,scan:.016,lens:equisolid,sigma:1.3,corner:.7,t:.008,noise8:.8,note:'Compressed twice: fine detail and the first noise are gone. Sharpness should be measured in the video itself.',label:{hfov:'E',scan:'D'}}),
 straight:S('Unknown camera, straight lines',{hfov:75,scan:.012,lens:{kind:'pinhole'},sigma:.9,note:'Set the angle by hand.',label:{hfov:'E',scan:'E'}})
}
// light on the street, lux on a horizontal white surface
export const SCENES={sun:{name:'Sun',lux:60000,light:'day'},cloud:{name:'Clouds',lux:10000,light:'day'},shade:{name:'Shade, rain',lux:2500,light:'shade'},dusk:{name:'Dusk',lux:120,light:'low'},street:{name:'Street lamps',lux:15,light:'led'},dark:{name:'Country road, own lamps',lux:3,light:'led'}}
export const megapixels=m=>(m.px[0]*m.px[1]/1e6).toFixed(1).replace('.0','')
// the target for convert-setup.js: imager, lens, way of use
export function targetOf(m,{lens='main60',hfov,pattern,fps,bin=1,shutter='rolling',led=false,scene='cloud',lux,light,...more}={}){
 const L=LENSES[lens]??LENSES.main60,sc=SCENES[scene]??SCENES.cloud,rate=Math.min(m.fps,fps??30)
 return {key:m.key,px:m.px,pitch:m.pitch,db:led?m.lfm:m.db,well:m.well??Math.max(...m.caps.filter(c=>c.share===1).map(c=>c.well)),read:m.read??m.caps[0].read,caps:m.caps,bits:m.bits,wideBits:m.wideBits,rawBits:m.rawBits,black:m.black,pwl:m.pwl,pattern:pattern??m.pattern,fps:rate,scan:shutter==='global'?0:m.scan,sideways:!!m.sideways,bin,lens:L.lens,hfov:hfov??L.hfov,N:L.N,corner:L.corner,...glass(m),prnu:m.pitch<2.5?.006:.005,led,light:light??sc.light,lux:lux??sc.lux,...more}
}
