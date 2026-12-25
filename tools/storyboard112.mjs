// The long 0.112 film: the stories of the 0.110 and 0.111 films, every scene
// drawn again in the graphics of 0.112, and the new features.
//   node tools/film111.mjs --board=storyboard112 --out=folder
// Needs: interface recordings in folder/ui110, ui111 and ui112 (film110-ui,
// film111-ui, film112-ui), pairs from pairs112.mjs and photo112.py, and the
// augmentation pairs from augment112.mjs.
import {storyboard as first} from './storyboard110.mjs'
import {storyboard as second} from './storyboard111.mjs'
export const chapters={a:'TaniWorld 0.112',b:'A photographic world',c:'Closer to real',d:'Signals and signs',e:'Unscripted streets',f:'Random drives',g:'One world, many situations',h:'A second world',i:'People and robots',j:'Cars and riders',k:'Physics',l:'Parking',m:'Sensors',n:'NCAP City',o:'Scenario editor',p:'Reinforcement learning',q:'Data augmentation',r:'Working with the simulator',s:'Photo pass',t:'Results'}
// Energy of the music, loudness of the street, share of the music that stays.
export const sound={a:[.7,.34,1],b:[.58,.36,1],c:[.72,.40,1],d:[.6,.40,1],e:[1,.62,.7],f:[.9,.44,1],g:[.8,.50,.85],h:[.85,.40,1],i:[.58,.44,1],j:[.7,.40,1],k:[1,.66,.7],l:[.55,.42,1],m:[.62,.32,1],n:[.9,.52,.85],o:[.5,.3,1],p:[.8,.44,1],q:[.6,.3,1],r:[.55,.3,1],s:[.7,.3,1],t:[.35,.16,1]}
const clean=({wait,focus,...x})=>({...x,...(wait?{wait:{...wait}}:{}),...(focus?{focus}:{})})
const from=(board,id,to,o={})=>{const x=board.find(x=>x.id===id);if(!x)throw Error('no shot '+id);return {...clean(x),id:to,chapter:chapters[to[0]],...o}}
const A=(id,to,o)=>from(first,id,to,o),B=(id,to,o)=>from(second,id,to,o),N=(id,title,note,o)=>({id,chapter:chapters[id[0]],title,note,seconds:7,...o})
const plain={kind:undefined,before:undefined,labels:undefined,pace:1}
const busy={density:30,walkers:46,shopWalkers:24,robots:.14}
const trail="(s,m,a)=>{s.site.pilot='trail';return a.S.pilot(s)}",race="(s,m,a)=>{s.site.pilot='race';return a.S.pilot(s)}",stand="()=>({steer:0,throttle:0,brake:1})"
const speed="(s,t,a)=>{a.pill(Math.round(Math.hypot(s.ego.v,s.ego.vl??0)*3.6)+' km/h',2500,60,{align:'right',px:34})}"
// A tripod that looks at a point given in metres right, up and ahead of the start.
const look=(r,y,f)=>`(s)=>{const q=s.filmStart??={x:s.ego.x,z:s.ego.z,h:s.ego.h},c=Math.cos(q.h),n=Math.sin(q.h);return {x:q.x+c*${r}+n*${f},y:${y},z:q.z+n*${r}-c*${f}}}`
const pairs=(...k)=>k.flatMap(k=>['111','112'].map(b=>'evidence/photo112/'+k+'-'+b+'.jpg'))
export const storyboard=[
 // ---------------------------------------------------------------- opening
 {id:'a01',seconds:9,zone:'Central Boulevard',seed:42,cfg:{density:30},ticks:200,fadeIn:1.2,fade:0,weather:{hour:10.4,clouds:.35},cam:{side:[-3.4,-1.2],height:[1.5,2.3],back:[6.6,9],yaw:[14,2],tilt:[1,4],fov:[42,48]},big:'The whole story',title:'Build 0.112',note:'Every live picture is drawn in a web browser'},
 {id:'a02',seconds:4,zone:'Off-road Park',ticks:1500,command:trail,weather:{hour:10.8,clouds:.3},cam:{side:[2.6,1.8],height:[1.3,1.8],back:[6.4,7.6],yaw:[-10,-4],tilt:4,fov:48}},
 {id:'a03',seconds:4,zone:'Little China',seed:3,cfg:busy,ticks:900,weather:{hour:19.4,rain:.4,clouds:.7},cam:{side:[-1.6,.4],height:[1.7,2.2],back:[7.2,8.6],yaw:[8,0],tilt:3,fov:44}},
 {id:'a04',seconds:4,zone:'Little Germany',seed:4,cfg:busy,ticks:420,weather:{hour:10.2,clouds:.3},cam:'front'},
 B('a03','a05'),
 {id:'a06',seconds:4,zone:'Little America',seed:2,cfg:busy,ticks:700,weather:{hour:15.2,clouds:.3},cam:{side:[2.6,1.4],height:[1.0,1.9],back:[6.6,8.4],yaw:[-12,-5],tilt:2.5,fov:42}},
 // --------------------------------------------- the story of 0.110: the image
 A('c01','b01',{seconds:15}),A('c02','b02',{seconds:8}),
 A('c06','b03'),A('c07','b04'),A('c08','b05'),A('c09','b06'),
 A('c05','b07',{...plain,title:'Trees from photographs',note:'Bark, twigs and leaves of one picture. Sunlight passes through the crown.',seconds:8}),
 A('c10','b08',{...plain,note:'Window reveals, sky in the panes, stone joints and iron balconies',weather:{hour:9.4,clouds:.25},seconds:7}),A('c11','b09',{seconds:7}),
 A('c12','b10',{seconds:8}),A('c13','b11',{seconds:7}),A('c14','b12',{seconds:8}),A('c15','b13',{seconds:8}),
 // --------------------------------------------------- new in 0.112: the look
 N('c01','Same place, same second','First 0.111, then 0.112',{seconds:36,kind:'compare',cam:'front',labels:['0.111','0.112'],files:pairs('fr','de','us','cn','off','track','rain','works','people')}),
 N('c02','Asphalt with a history','Cracks, repairs, tyre polish and stains from photographs, placed by the length of the road',{seconds:8,zone:'Little Germany',seed:6,cfg:busy,ticks:200,weather:{hour:15.4,clouds:.3},cam:{side:[.3,-.2],height:[.75,.95],back:[-2.2,-2.6],yaw:[4,0],tilt:2,fov:50}}),
 N('c03','Arrows and words after the rules of each country','Germany, America and China have their own shapes, sizes and distances',{seconds:8,zone:'Little America',seed:5,cfg:busy,ticks:240,weather:{hour:14.6,clouds:.25},cam:{side:[0,.6],height:[5.4,6.6],back:[3,1],yaw:[0,3],tilt:[24,30],fov:54}}),
 N('c04','Lines end where a road worker would end them','No line runs through a crossing any more',{seconds:7,zone:'Little China',seed:3,cfg:{density:16,walkers:10},ticks:300,weather:{hour:12.6,clouds:.45},cam:{side:[-8,-3],height:[13,16],back:[-4,-10],yaw:[12,4],tilt:[36,40],fov:54}}),
 N('c05','The French boulevard','Street names in enamel, bollards, covers, and signals on free-standing poles',{seconds:8,zone:'Central Boulevard',seed:42,cfg:{density:26},ticks:240,weather:{hour:11.4,clouds:.35},cam:{side:[4.6,3.4],height:[1.7,1.9],back:[2,-2],yaw:[8,16],tilt:1,fov:46}}),
 N('c06','Against the low sun','Lens glare follows the glare law of the CIE. The exposure closes as a camera does.',{seconds:8,zone:'Ring Motorway',seed:5,cfg:{density:36},ticks:700,weather:{hour:17.5,clouds:.35,azimuth:12},cam:'front',telemetry:true}),
 N('c07','Rain on an old town street','Stones stand out of the water film, only puddles mirror',{seconds:7,zone:'Little Germany',seed:9,cfg:busy,ticks:900,weather:{hour:13,rain:.6,clouds:.95},cam:'front',telemetry:true}),
 N('d01','German signals','Red and amber together for one second, then green',{seconds:6.5,zone:'Little Germany',seed:6,cfg:busy,ticks:1700,weather:{hour:14.4,clouds:.35},cam:{stand:'ego',look:look(3.9,2.8,1.4),side:[3.0,3.2],ahead:[-3.6,-2.7],height:[1.7,1.8],fov:[36,31]}}),
 N('d02','Chinese signals','The masts stand at the edge of the junction. A countdown shows the seconds.',{seconds:7.5,zone:'Little China',seed:7,cfg:busy,ticks:1680,weather:{hour:10.4,clouds:.4},cam:{stand:'ego',look:look(-1.6,5.2,64),side:[3,1],ahead:[44,49],height:[1.7,1.9],fov:[34,30]}}),
 N('d03','Motorway signs','Wording and arrows checked sign by sign',{seconds:7,zone:'Ring Motorway',seed:5,cfg:{density:40},ticks:860,weather:{hour:16.2,clouds:.35},cam:{side:[0,0],height:[2,2.2],back:[-3,-3],yaw:[2,2],tilt:[-3,-6],fov:30},telemetry:true}),
 // ------------------------------------------ the story of 0.110: the streets
 ...['d00','d01','d02','d03','d04','d05','d06','d07','d08'].map((id,i)=>A(id,'e0'+(i+1),{seconds:[9,9,8,8,7,8,9,7,8][i]})),
 ...Array.from({length:10},(_,i)=>A('e0'+i,'f'+String(i+1).padStart(2,'0'))),
 A('f01','g01'),A('f02','g02'),A('f03','g03'),A('f04','g04'),A('f05','g05'),A('f06','g06'),A('f07','g07'),A('f08','g08'),A('f09','g09'),A('f10','g10'),
 // ------------------------------------------ the story of 0.111: new places
 B('b00','h01',{seconds:9}),B('b01','h02'),B('b02','h03'),B('b03','h04'),B('b04','h05'),B('b05','h06'),B('b06','h07'),B('b07','h08'),B('b08','h09'),B('b09','h10'),
 B('b10','h11',{note:'2.6 km race track with pit lane, stands and a skid pad. Kerbs have a real profile.',cam:'front',ticks:900,weather:{hour:15,clouds:.3},seconds:8}),
 B('b11','h12',{title:'Off-road Park',note:'Photographed trees, undergrowth, ruts and ground, driven by the trail pilot',ticks:2100,weather:{hour:9.4,clouds:.3},cam:'front',hud:speed,seconds:9}),
 N('h13','Forest in autumn','',{seconds:6,zone:'Off-road Park',ticks:2600,command:trail,weather:{hour:15.6,clouds:.4,season:'autumn'},cam:{side:[-2.4,1],height:[1.8,2.4],back:[7,8.4],yaw:[9,-3],tilt:6,fov:50}}),
 // ------------------------------------------------------ people and robots
 B('c01','i01',{title:'Thirty faces from photographs',note:'Skin, eyes, brows, hair and cloth. Every person is invented.'}),B('c02','i02'),B('c03','i03',{seed:14,ticks:600}),B('c04','i04'),B('c05','i05',{title:'A march through the town'}),
 // --------------------------------------------------------- cars and riders
 B('d01','j01',{title:'Tyres, rims and cabins',note:'New wheel kit, seats, dashboards and drivers behind the glass. Plates follow the country.',seconds:14,weather:{hour:14.8,clouds:.35}}),
 ...['g01','g02','g03','g04'].map((id,i)=>A(id,'j0'+(i+2),{weather:{hour:15.4,clouds:.3}})),A('g05','j06'),B('d03','j07'),B('d04','j08'),
 // ------------------------------------------------------ physics and parking
 B('e01','k01'),B('e02','k02',{cam:{back:[-4.6,-3.9],height:[1.7,1.4],side:[-.6,.2],yaw:[172,182],tilt:[9,7],fov:50}}),B('e03','k03'),B('e04','k04'),B('e05','k05'),
 B('f01','l01'),B('f02','l02'),A('h01','l03'),A('h02','l04'),
 // --------------------------------------------------------------- sensors
 A('i01','m01',{title:'Calibrated cameras',note:'Front, left, right and rear of a rig with six cameras',seconds:8}),B('g01','m02'),B('g02','m03'),B('g03','m04'),
 // ------------------------------------------- test, editor, learning, data
 B('h01','n01'),B('h02','n02'),B('h03','n03'),B('h04','n04'),B('h05','n05'),B('h07','n06'),B('h06','n07',{ui:'ui111/ui-h06'}),
 B('i01','o01',{ui:'ui111/ui-i01'}),B('i02','o02',{ui:'ui111/ui-i02'}),
 B('j01','p01',{ui:'ui111/ui-j01'}),B('j02','p02'),B('j03','p03'),B('j04','p04'),B('j05','p05'),
 B('k01','q01',{ui:'ui111/ui-k01'}),
 B('k02','q02',{note:'The changed frame is rendered again, with its labels',seconds:12,files:[1,2,3].flatMap(i=>['a','b'].map(k=>'evidence/photo112/augment-'+i+k+'.jpg'))}),
 A('j01','r01',{ui:'ui110/ui-j01'}),A('j02','r02',{ui:'ui110/ui-j02'}),A('j03','r03',{ui:'ui110/ui-j03'}),A('j04','r04',{ui:'ui110/ui-j04'}),
 // ------------------------------------------------- new in 0.112: photo pass
 N('s01','Turn the view into a photograph','The picture goes to Nano Banana 3 only after the button is pressed',{kind:'ui',cam:'front',seconds:20,ui:'ui112/ui-s01'}),
 N('s02','Live view and generated photograph','A check compares edges and surfaces, so the labels can stay',{seconds:27,kind:'compare',cam:'front',labels:['Live view','Generated photo'],files:['fr','us','cn','off','rain','people'].flatMap(k=>['evidence/photo112/'+k+'-112.jpg','evidence/photo112/'+k+'-112-photo.jpg'])}),
 // --------------------------------------------------- results and the close
 {id:'t01',seconds:13,zone:'Little Germany',seed:4,cfg:busy,ticks:900,weather:{hour:15.2,clouds:.35},cam:{side:[-1.2,1.2],height:[3,5],back:[10,14],tilt:8,fov:48},card:{kicker:'Measured',title:'What was checked',step:128,rows:[['591','automatic tests pass'],['– 34 %','time per picture against 0.111, mean of twelve places'],['55 / 58','Euro and US NCAP scenarios pass with assistance'],['76.2 km','driven by the pilot in dense traffic, with three contacts'],['7.6 / 15.3 / 24.2','fine contrast in Little Germany. Generated photo of the same view: 7.5 / 15.6 / 25.6'],['0.2 px','median shift of edges in the photo pass']],foot:'Details and limits: docs/iteration-112.md'}},
 {id:'t02',seconds:11,zone:'Ring Motorway',seed:5,cfg:{density:30},ticks:600,weather:{hour:15.6,clouds:.4},cam:{side:[-2,1],height:[3,9],back:[9,20],yaw:[8,0],tilt:[7,16],fov:50},card:{kicker:'Still open',title:'Limits',step:128,rows:[['People up close','Hair of some people is blocky, and walking cycles repeat'],['Shop windows','are photographs behind glass, not rooms'],['Vehicles','A city bus with a free licence is still missing'],['Free parking','without a planned path was not learned'],['Photo pass','can change small things far away'],['Euro NCAP points','are a simulation aid, not an official rating']],foot:'All results, also the failed ones, are in the project'}},
 {id:'t03',seconds:10,zone:'Central Boulevard',seed:42,cfg:{density:26},ticks:500,fadeOut:2,weather:{hour:10.4,clouds:.35},cam:{side:[1.2,0],height:[2,9],back:[8,19],yaw:[-6,0],tilt:[4,13],fov:48},big:'Your turn to drive',title:'Build 0.112',note:'Two worlds · 34 starts · one browser'}
]
