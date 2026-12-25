// Shot list of the 0.110 film. Weather functions run in the page, so they are
// strings. "wait" looks for a street event and starts "lead" seconds before it.
const chase={side:0,height:2.5,back:8.6,tilt:5,fov:46}
const event=(id,title,note,o)=>({id,chapter:'Unscripted streets',title,note,cam:'front',telemetry:true,...o})
const pair=(id,title,note,o)=>({id,chapter:'Before and after',title,note,kind:'wipe',cam:'front',seconds:8,...o})
const tech=(id,title,note,o)=>({id,chapter:'How it works',title,note,...o})
const world=(id,title,note,o)=>({id,chapter:'One world, many situations',title,note,seconds:6,...o})
export const storyboard=[
 // ---------------------------------------------------------------- opening
 {id:'a01',seconds:8,zone:0,ticks:560,fadeIn:1.2,fade:0,weather:{hour:17.1,clouds:.2,season:'autumn'},cam:{side:[-3.4,1.2],height:[1.0,2.6],back:[7.4,9.6],yaw:[12,-3],tilt:[1,6],fov:[40,48]},big:'Photographic',title:'Build 0.110',note:'Rendered frame by frame in a web browser'},
 {id:'a02',seconds:4,zone:3,ticks:700,weather:{hour:17.4,clouds:.22},cam:{side:[4.6,3.2],height:1.3,back:[5.2,8],yaw:[-24,-14],tilt:3,fov:44}},
 {id:'a03',seconds:4,zone:5,ticks:420,weather:{hour:12,snow:.7,clouds:.9,fog:.3,season:'winter'},cam:{...chase,height:[2,3.2]}},
 {id:'a04',seconds:4,zone:0,ticks:420,weather:{hour:22,rain:.7,clouds:.9,fog:.18,sodium:true,season:'autumn'},cam:{side:[2.6,1.4],height:[.8,1.5],back:[6.6,8.4],yaw:[-10,-4],tilt:1.5,fov:42}},
 {id:'a05',seconds:4,zone:14,ticks:500,weather:{hour:9.2,clouds:.3},cam:{side:[-6,-2],height:[6,4.2],back:[12,10],yaw:[20,6],tilt:[15,10],fov:46}},
 {id:'a06',seconds:4,zone:8,ticks:420,weather:{hour:17.8,clouds:.12},cam:{side:[-3.6,-2.2],height:[1.5,2.6],back:[7,10],yaw:[14,4],tilt:4,fov:46}},
 // ------------------------------------------------------- before and after
 {id:'b00',seconds:9,zone:0,ticks:520,kind:'wipe',cam:'front',weather:{hour:14.2},chapter:'Before and after',title:'Same position, same traffic, same time',note:'Left: build 0.108. Right: build 0.110.',labels:['Before · 0.108','After · 0.110']},
 pair('b01','Autumn on the boulevard','Leaves turn one by one and gather light from behind',{zone:0,ticks:760,weather:{hour:14.6,clouds:.45,season:'autumn'}}),
 pair('b02','Overcast winter','Soft light from the whole sky, bare twigs, zinc roofs',{zone:0,ticks:420,weather:{hour:13,clouds:.95,season:'winter'}}),
 pair('b03','Open country','Sunlight and open shade in a realistic ratio',{zone:4,ticks:330,weather:{hour:11}}),
 pair('b04','Snow on the road','Cleared wheel tracks between soft ridges',{zone:0,ticks:420,weather:{hour:12,snow:.85,clouds:.85,fog:.22,season:'winter'}}),
 pair('b05','Rain at night','Shop windows and lamps in the wet road',{zone:0,ticks:420,weather:{hour:22,rain:.75,clouds:.9,fog:.18}}),
 pair('b06','Motorway in low sun','',{zone:3,ticks:520,weather:{hour:17.3,clouds:.25}}),
 pair('b07','Stone Lane','',{zone:5,ticks:300,weather:{hour:10.4,clouds:.3}}),
 // ----------------------------------------------------------- how it works
 tech('c01','Thirteen measured skies','HDR photographs light the scene, colour the haze and fill every reflection',{seconds:18,zone:4,ticks:200,pace:.5,linear:true,clock:true,weather:"t=>({hour:5.6+t*17.2,clouds:.30})",cam:{side:[-1,1],height:[3.2,3.8],back:9,yaw:[-8,8],tilt:[1,1],fov:58}}),
 tech('c02','From clear to overcast','Shadows, colour and camera exposure follow the clouds',{seconds:9,zone:6,ticks:300,linear:true,weather:"t=>({hour:13,clouds:t*.98})",meter:"t=>'Clouds '+Math.round(t*98)+' %'",cam:'front'}),
 tech('c03','Photographed asphalt','Lane wear, cracks and repairs. The old road is on the left.',{seconds:8,zone:3,ticks:470,kind:'wipe',pace:.5,weather:{hour:9.2,clouds:.2},cam:{side:[1.2,2.2],height:.62,back:[-3.2,-5],yaw:[-10,-16],tilt:9,fov:40}}),
 tech('c04','Granite setts','Every stone has its own tone, joint and highlight',{seconds:7,zone:0,ticks:610,pace:.5,weather:{hour:17.2,clouds:.2},cam:{side:[-2.4,1.2],height:[.55,.9],back:[-2.8,-3.6],yaw:[10,-6],tilt:7,fov:42}}),
 tech('c05','Trees grown from photographed leaves','Seven cultivars branch towards the light. Sunlight passes through the leaves.',{seconds:9,zone:0,ticks:640,kind:'wipe',pace:.5,weather:{hour:10.2,clouds:.2},cam:{side:[4.4,5.4],height:[1.7,2.2],back:[-3,-7],yaw:[14,22],tilt:[-26,-32],fov:52}}),
 tech('c06','Four seasons in one street','',{seconds:3.4,zone:0,ticks:560,weather:{hour:13.4,clouds:.3,season:'spring'},meter:"t=>'Spring'",cam:'front',fade:.6}),
 tech('c07','Four seasons in one street','',{seconds:3.4,zone:0,ticks:764,weather:{hour:13.4,clouds:.3,season:'summer'},meter:"t=>'Summer'",cam:'front',fade:.6}),
 tech('c08','Four seasons in one street','',{seconds:3.4,zone:0,ticks:968,weather:{hour:13.4,clouds:.3,season:'autumn'},meter:"t=>'Autumn'",cam:'front',fade:.6}),
 tech('c09','Four seasons in one street','',{seconds:3.4,zone:0,ticks:1172,weather:{hour:13.4,clouds:.3,season:'winter'},meter:"t=>'Winter'",cam:'front',fade:.6}),
 tech('c10','Façades with real depth','Window reveals, sky in the panes, stone joints and iron balconies',{seconds:9,zone:0,ticks:520,kind:'wipe',pace:.7,weather:{hour:9.4,clouds:.25,season:'winter'},cam:{side:[-2,-3.4],height:[4.4,6],back:[-2,-4],yaw:[-48,-56],tilt:[-7,-9],fov:48}}),
 tech('c11','Slate mansards, dormers and chimneys','',{seconds:8,zone:0,ticks:420,weather:{hour:16.6,clouds:.3},cam:{side:[-3,3],height:[15,24],back:[16,24],yaw:[8,-8],tilt:[10,18],fov:50}}),
 tech('c12','Snow settles on the road','Traffic keeps its tracks clear',{seconds:9,zone:0,ticks:480,linear:true,weather:"t=>({hour:12.4,snow:t*.95,clouds:.7+.25*t,fog:.06+.16*t,season:'winter'})",meter:"t=>'Snow '+Math.round(t*95)+' %'",cam:'front'}),
 tech('c13','Rain, puddles and tyre spray','',{seconds:8,zone:3,ticks:640,weather:{hour:15.6,rain:.9,clouds:.92,fog:.2},cam:{side:[2.4,-2],height:[1.1,1.6],back:[8,10],yaw:[-8,6],tilt:3,fov:42}}),
 tech('c14','Fog closes in','',{seconds:9,zone:4,ticks:420,linear:true,weather:"t=>({hour:8.2,clouds:.5,fog:.06+.84*t})",meter:"t=>'Fog '+Math.round(6+84*t)+' %'",cam:'front'}),
 tech('c15','White LED or orange sodium','The street lamps set the colour of the night',{seconds:9,zone:0,ticks:560,kind:'wipe',weather:{hour:21.6,clouds:.7,season:'autumn',sodium:true},before:{sodium:false},labels:['LED','Sodium'],cam:'front'}),
 // ----------------------------------------------------------------- events
 event('d00','A pedestrian between parked cars','A seeded director decides what happens, where and when',{seconds:10,zone:22,weather:{hour:13,clouds:.45},wait:{type:'jaywalk',gap:20,phase:'active',lateral:3.4,lead:5.5},focus:'Pedestrian',focusAt:3.2}),
 event('d01','A pedestrian from behind a stopped van','',{seconds:10,zone:22,weather:{hour:16.4,clouds:.3,season:'autumn'},wait:{type:'occluded',gap:22,phase:'active',lateral:3.8,lead:5.5},focus:'Pedestrian',focusAt:3.6}),
 event('d02','A delivery stop in the outer lane','Hazard lights, then half a minute of blocked lane',{seconds:9,zone:22,weather:{hour:10.5,clouds:.85,rain:.25},wait:{type:'delivery',gap:34,lead:4,limit:5000},focus:'Delivery van',focusAt:.8}),
 event('d03','A cyclist in the traffic','',{seconds:9,zone:22,weather:{hour:17.6,clouds:.2},wait:{type:'cyclist',gap:17,lead:5,from:11},focus:'Cyclist',focusAt:.8}),
 event('d04','The car ahead brakes hard','',{seconds:8,zone:23,weather:{hour:9,clouds:.4},wait:{type:'hardbrake',gap:34,lead:2.6,minSpeed:14},focus:'Braking car',focusAt:.6}),
 event('d05','An emergency vehicle at night','Then a pedestrian steps out. Events can overlap.',{seconds:8,zone:22,weather:{hour:21.8,rain:.6,clouds:.9,fog:.15},wait:{type:'emergency',gap:30,lead:3.6},focus:'Emergency vehicle',focusAt:.8}),
 event('d06','A stranded car','A warning triangle first, then the car. The driver waits behind the rail.',{seconds:10,zone:23,weather:{hour:16.8,clouds:.35},wait:{type:'breakdown',gap:26,index:0,lead:5.5,minSpeed:10},focus:'Stranded car',focusAt:1.6}),
 event('d07','Lost cargo','',{seconds:7,zone:23,weather:{hour:12,clouds:.9},wait:{type:'debris',gap:16,lead:3.6,minSpeed:10},focus:'Cargo',focusAt:1}),
 event('d08','A fox at dawn','',{seconds:9,zone:24,weather:{hour:6.9,clouds:.3,fog:.3},wait:{type:'animal',gap:14,phase:'active',lateral:3,lead:4.6,from:12},focus:'Fox',focusAt:2.4}),
 // --------------------------------------------------------- random drives
 ...[[211,22],[37,5],[1024,23],[58,8],[4711,0],[902,14],[77,2],[3141,24],[640,6],[2718,3]].map(([seed,zone],i)=>({id:'e'+String(i).padStart(2,'0'),random:seed,zone,seed,ticks:420+i*37,seconds:2.8,fade:.25,cam:i%3===1?{...chase}:'front',chapter:'Random drive',title:'',cfg:{incidents:2}})),
 // -------------------------------------------------------------- the world
 world('f01','Orchard Circle','A roundabout with priority, three exits and a village',{zone:2,ticks:420,weather:{hour:10.5,clouds:.3},cam:{side:[-6,3],height:[9,6.5],back:[16,12],yaw:[18,-6],tilt:[21,16],fov:50}}),
 world('f02','Mill Road','',{zone:12,ticks:900,weather:{hour:17.2,clouds:.3},cam:{side:[4,-2],height:[4,5],back:11,yaw:[-14,6],tilt:9,fov:48}}),
 world('f03','Palm Promenade','Grand hotels, a transit lane and terraces',{zone:8,ticks:700,weather:{hour:11.2,clouds:.25},cam:{side:[-5,-2],height:[6,8],back:[13,17],yaw:[12,4],tilt:[13,17],fov:52}}),
 world('f04','East Works','A lane closure with a working crew',{zone:1,ticks:360,weather:{hour:14,clouds:.4},cam:{side:[-3,-4],height:[4,6],back:[10,13],yaw:[14,20],tilt:[10,14],fov:50}}),
 world('f05','Freight Pass','Overtaking between trucks on the A6',{zone:13,ticks:900,weather:{hour:15,clouds:.35},cam:{side:[-5,4],height:[3,5],back:[9,14],yaw:[14,-10],tilt:[6,12],fov:50}}),
 world('f06','Mill Narrows','Room for one. Priority is negotiated.',{zone:15,ticks:300,seconds:7,weather:{hour:12.4,clouds:.5},cam:{side:0,height:[3.6,5],back:[10,12],tilt:[9,14],fov:50}}),
 world('f07','School Crossing','A ball, then a child',{zone:16,ticks:70,seconds:9,weather:{hour:8.6,clouds:.3},cam:'front'}),
 world('f08','Civic March','Twelve people cross with placards',{zone:17,ticks:420,seconds:7,weather:{hour:15.2,clouds:.75},cam:'front'}),
 world('f09','Loose Load','A roll falls from the truck ahead',{zone:18,ticks:240,seconds:8,weather:{hour:13,clouds:.6},cam:'front'}),
 world('f10','Viaduct Drop','A wheel falls from the bridge',{zone:19,ticks:240,seconds:8,weather:{hour:16.5,clouds:.3},cam:'front'}),
 world('f11','3DGS City','A scanned campus inside the same world',{zone:20,ticks:130,seconds:7,weather:{hour:14.4,clouds:.3},cam:{side:[-3,2],height:[4,7],back:[10,14],yaw:[10,-6],tilt:[7,13],fov:52}}),
 // --------------------------------------------------------------- vehicles
 ...[['q4','Audi Q4 e-tron'],['a6','Audi A6 e-tron'],['avant','Audi A6 Avant e-tron'],['concept','Concept']].map(([m,name],i)=>({id:'g0'+(i+1),chapter:'Four vehicles to drive',title:name,seconds:4,fade:.5,zone:8,ticks:300,cfg:{egoModel:m,...(m==='concept'?{curbMode:undefined}:{})},weather:{hour:17.5,clouds:.2},cam:{side:[4.4,2.2],height:[1.25,1.7],back:[2.6,6.4],yaw:[-62,-24],tilt:[5,5],fov:42}})),
 {id:'g05',chapter:'In the cabin',title:'Live displays, mirrors and rain on the glass',seconds:8,zone:0,ticks:600,weather:{hour:16.6,rain:.75,clouds:.9,fog:.15},cam:'cabin'},
 // ----------------------------------------------------------------- garage
 {id:'h01',chapter:'Tanit Garage',title:'Reverse into a bay',note:'Fifteen manoeuvres on three levels',seconds:8,pace:2,zone:21,cfg:{parkingTask:0},ticks:240,cam:{side:0,height:3.6,back:9,tilt:9,fov:54}},
 {id:'h02',chapter:'Tanit Garage',title:'Ramp with gravity and rollback',seconds:7,zone:21,cfg:{parkingTask:11,rampPhysics:true},ticks:420,cam:'front'},
 // ---------------------------------------------------------------- sensors
 {id:'i01',chapter:'Training data',title:'',seconds:10,zone:0,ticks:640,kind:'rig',weather:{hour:14.2},cam:'front'},
 {id:'i02',chapter:'Training data',title:'Ground truth for every pixel',note:'Recorded with the image. Event actors are included.',seconds:14,zone:22,seed:3,ticks:260,cfg:{incidents:2},kind:'truth',weather:{hour:13.2,clouds:.4},cam:'front'},
 // -------------------------------------------------------------- interface
 {id:'j01',kind:'ui',title:'Change the light while you drive',note:'Time, clouds, season, rain, snow, fog and lamp type',chapter:'Working with the simulator',cam:'front'},
 {id:'j02',kind:'ui',title:'Random drive',note:'A new place, season, hour, weather and set of events from one seed',chapter:'Working with the simulator',cam:'front'},
 {id:'j03',kind:'ui',title:'Record and replay',note:'Images, labels and state in one archive',chapter:'Working with the simulator',cam:'front'},
 {id:'j04',kind:'ui',title:'Run graph',note:'Wire measurements and stop conditions',chapter:'Working with the simulator',cam:'front'},
 {id:'j05',kind:'ui',cam:'front'},
 {id:'j06',kind:'ui',cam:'front',tag:'Earlier recording'},
 // -------------------------------------------------- results and the close
 {id:'k01',seconds:15,zone:4,ticks:700,pace:.5,weather:{hour:17.6,clouds:.35},cam:{side:0,height:[5,7],back:[12,15],tilt:[10,13],fov:50},card:{kicker:'What was measured',title:'Closer to photographs',step:126,rows:[['0.353 → 0.414','Similarity to the eight photos used for tuning. Town photos among themselves: 0.433'],['60 fps','On the boulevard, in the browser at 1920 × 1080, on an RTX 4060'],['120 drives','With frequent random events and the route pilot. No contact.'],['443 tests','All pass. The original image remains available.'],['No gain','With a detector trained on photographs: 252 vehicles before, 243 after']],foot:'Next step: test a trained driving model on real footage. Synthetic images do not yet replace real data.'}},
 {id:'k02',seconds:11,zone:0,ticks:900,fadeOut:2.4,weather:{hour:17.35,clouds:.3},cam:{side:[0,0],height:[2.2,11],back:[8,20],tilt:[4,10],fov:[44,50]},big:'Your turn to drive',title:'Location → Random drive',note:'Every seed is a new drive'}
]
