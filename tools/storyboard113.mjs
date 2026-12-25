// Four shots for the evidence film: the Navigator takes the pilot to the robot hall of TanitRLGym.
//   node tools/film111.mjs --board=storyboard113 --out=folder
// a1 needs the interface pictures of tools/film113-ui.mjs in folder/ui-a1-navigator first.
export const chapters={a:'TaniWorld 0.113'}
export const sound={a:[.45,.4,1]}
// Metres from the hall centre (150, 1003.6) in OpenDRIVE axes: x east, y north. The gate side is y = 965.
const near=(x,y,r)=>`(s)=>{const o=s.world.net.origin;return Math.hypot(s.ego.x-(o.x+${x}),s.ego.z-(o.z-${y}))<${r}}`
// The robots are loaded up front and then run at exactly 1/60 s per picture.
const prep="async(s,m,a)=>{const h=a.v.gymHall;h.setQuality('Ultra');await h.prepare();for(let i=0;i<120;i++)await h.advance(1/60)}"
const frame="async(s,t,a)=>{await a.v.gymHall.advance(1/60)}"
const dusk={hour:18.1,clouds:.1}
const base={zone:'Little Germany',trip:true,seed:5,weather:dusk,prep,frame,chapter:'TaniWorld 0.113',limit:60*400}
export const storyboard=[
 {id:'a1-navigator',kind:'ui',cam:'front',ui:'ui-a1-navigator',seconds:6,zone:'Little Germany',seed:5,ticks:0,fade:0,fadeIn:.6,chapter:'TaniWorld 0.113',title:'A new destination in the Navigator',weather:dusk},
 {...base,id:'a2-approach',seconds:6,cfg:{density:14,walkers:6},until:near(150,897,3),
  cam:{side:[2.5,-1.5],height:[2.6,1.7],back:[11,7],yaw:[0,0],tilt:[4,2],fov:[46,42]},title:'The pilot drives to the robot hall'},
 {...base,id:'a3-gate',seconds:5,cfg:{density:0,walkers:0},until:near(150,948,1),
  cam:{side:[.8,-.4],height:[.8,1.3],back:[7,5],yaw:[0,0],tilt:[1,3],fov:[60,64]}},
 {...base,id:'a4-aisle',seconds:7,cfg:{density:0,walkers:0},until:near(150,1002,1),
  cam:{side:[0,0],height:[2.9,2.3],back:[10,5.5],yaw:[0,0],tilt:[8,5],fov:[56,48]}}
]
