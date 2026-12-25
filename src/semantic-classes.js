// Classes of the semantic pictures and the rules that give every mesh of both worlds a class. No three, runs in Node.
// Ids and colours are those of the Cityscapes label table (Cordts et al. 2016, labels.py, "id" and "color").
// The 19 training classes are there; two more entries are ours: lane marking (34) and static (4, our colour).
export const classes=[
 {id:0,name:'unlabelled',color:[0,0,0]},
 {id:4,name:'static',color:[40,40,40]},          // Cityscapes colour is black, which would equal "unlabelled": ours differs
 {id:5,name:'dynamic',color:[111,74,0]},
 {id:7,name:'road',color:[128,64,128]},
 {id:8,name:'sidewalk',color:[244,35,232]},
 {id:11,name:'building',color:[70,70,70]},
 {id:12,name:'wall',color:[102,102,156]},
 {id:13,name:'fence',color:[190,153,153]},
 {id:17,name:'pole',color:[153,153,153]},
 {id:19,name:'traffic light',color:[250,170,30]},
 {id:20,name:'traffic sign',color:[220,220,0]},
 {id:21,name:'vegetation',color:[107,142,35]},
 {id:22,name:'terrain',color:[152,251,152]},
 {id:23,name:'sky',color:[70,130,180]},
 {id:24,name:'person',color:[220,20,60]},
 {id:25,name:'rider',color:[255,0,0]},
 {id:26,name:'car',color:[0,0,142]},
 {id:27,name:'truck',color:[0,0,70]},
 {id:28,name:'bus',color:[0,60,100]},
 {id:31,name:'train',color:[0,80,100]},
 {id:32,name:'motorcycle',color:[0,0,230]},
 {id:33,name:'bicycle',color:[119,11,32]},
 {id:34,name:'lane marking',color:[250,250,200]}
]
export const byName=Object.fromEntries(classes.map(c=>[c.name,c.id]))
export const byId=Object.fromEntries(classes.map(c=>[c.id,c]))
export const palette=(()=>{const p=new Uint8Array(256*3);for(const c of classes)p.set(c.color,3*c.id);return p})()
export const C=Object.fromEntries(classes.map(c=>[c.name.replace(/ (.)/g,(_,a)=>a.toUpperCase()),c.id]))
// ------------------------------------------------------------------------------------------ actors
// kind text of a simulated actor (kind, variant, model, appearance joined) to a class. Order matters.
export function actorClass(text,part=''){
 const tok=new Set(String(text).toLowerCase().split(/[^a-z0-9]+/)),any=(...w)=>w.some(x=>tok.has(x))
 const human=/skin|hair|rider|person|helmet|lod\d|cloth|shirt|jacket|human|body/.test(part)
 if(any('motorcycle','motorbike','moto','scooter'))return human?C.rider:C.motorcycle
 if(any('cyclist','bicycle','bike'))return human?C.rider:C.bicycle
 if(any('bus','transit'))return C.bus
 if(any('truck','lorry'))return C.truck
 if(any('robot','person','pedestrian','walker','worker','surveyor','child','march','man','woman','male','female','business','sports','construction'))return C.person
 if(any('car','van','hatchback','wagon','a6','avant','q4','concept','ego','sedan','taxi','police','ambulance','delivery','realistic','modern'))return C.car
 if(any('train','tram','rail'))return C.train
 // Cityscapes: standing objects such as cones and barriers are static, things that can move on their own or roll are dynamic
 if(any('cone','chicane','triangle','barrel'))return C.static
 if(any('carton','roll','wheel','football','fox','animal','crate','box','ball'))return C.dynamic
 return C.static
}
// ------------------------------------------------------------------------------------------ meshes
// Descriptor of a mesh, built by semantic.js:
//  names  lower case text of the names of the mesh, its parents and its material
//  tex    file name or name of the colour texture, '' if none
//  col    colour 0xrrggbb of the material, 0xffffff if none
//  ori    'H' mostly upward faces, 'V' mostly upright faces, 'M' mixed
//  size   [dx,dy,dz] size of one object (one instance) in metres, world axes
//  y0,y1  lowest and highest point in the world (m, whole mesh, all instances)
//  area   share of the ground the mesh covers: extent in x and z in metres [ex,ez]
//  glass,alpha,transparent,instanced,skinned  flags
// Returns {cls, rule}. rule names the reason, so a view can report how much was only a guess (rule starts with "g:").
const rules=[]
const rule=(name,test,cls)=>rules.push({name,test,cls})
const has=(d,re)=>re.test(d.names)||re.test(d.tex)
// 1. names that the assets and builders already carry
rule('name:robot-quadruped',d=>has(d,/quadruped|\bgo2\b|\bb2\b|\bb1\b/),C.dynamic)
rule('name:robot',d=>has(d,/unitree|humanoid|\brobots?\b|\bg1\b|\bh1\b|\bh2\b|pelvis|_hip_|torso_link/),C.person)
rule('name:traffic-light',d=>has(d,/traffic[ _-]?light|signal[ _-]?head|signal[ _-]?lens|lens(?!es)|amber|pedestrian[ _-]?signal|ampel/),C.trafficLight)
rule('name:sign',d=>has(d,/street[ _-]?sign|road[ _-]?sign|traffic[ _-]?sign|sign[ _-]?(plate|face|panel|post)|speed[ _-]?limit|stop[ _-]?sign|signage|name[ _-]?plate|\bsigns?\b/)&&!/design/.test(d.names),C.trafficSign)
rule('name:pole',d=>has(d,/street[ _-]?lamp|lamp[ _-]?post|lamppost|\bpole\b|mast\b|pylon|electricity[ _-]?pole|bollard|post\b|lamp[ _-]?(arm|head|housing)|catenary|streetlight/)&&!/fence/.test(d.names),C.pole)
rule('name:fence',d=>has(d,/fence|chain[ _-]?link|railing|guard[ _-]?rail|barrier|crash|rail\b|handrail|gate\b|balustrade|\bbars?\b/),C.fence)
rule('name:garage-paint',d=>d.garage&&d.ori==='H'&&Math.min(d.size[0],d.size[2])<.8&&d.size[1]<.3&&/forms|concrete|slab/.test(d.tex),C.laneMarking)
rule('name:garage-floor',d=>d.garage&&d.ori==='H'&&d.size[1]<.6&&/forms|concrete|slab/.test(d.tex),C.road)
rule('name:vegetation',d=>has(d,/shrub|(?<!aerial_)grass|\btrees?\b|leaf|leaves|foliage|crown|palm|hedge|ivy|bush|flower|vine|plant|fern|photo-trees|photo-low|canopy|branch|bark|trunk|reed|moss|weed|undergrowth|vineyard|crop|wheat|orchard/)&&!/planter|plant(er|ation)?_?box/.test(d.names),C.vegetation)
rule('name:backdrop',d=>has(d,/air ?photo|backdrop|distant|far[ _-]?hills|countryside/),C.terrain)
rule('name:verge',d=>has(d,/tussock|verge|undergrowth|weeds?/),C.vegetation)
rule('name:terrain',d=>has(d,/\brock|stump|boulder|gravel|dirt|mud\b|sand|soil|meadow|hill|terrain|aerial_grass|turf|lawn|embank|\bground|shoulder|field|furrow|plough|ploughed/),C.terrain)
rule('name:marking',d=>has(d,/zebra|crosswalk|crossing|stripe|marking|stop[ _-]?line|arrow|dashed|paint|lane[ _-]?line|glyph|lane-mark|road-mark|hatch/)&&d.size[1]<.3,C.laneMarking)
rule('name:road',d=>has(d,/manhole|gully|drain|asphalt|tarmac|road(?!_?(sign|barrier|side))|carriageway|speed[ _-]?bump|tram/)&&(d.ori==='H'||/asphalt|tarmac/.test(d.tex)),C.road)
rule('name:sidewalk',d=>has(d,/pavers|paving|pavement|sidewalk|footpath|kerb|curb|cobble|tactile|promenade|plaza/)&&d.ori!=='V',C.sidewalk)
rule('name:wall',d=>has(d,/retaining|dry[ _-]?stone|stone[ _-]?wall|\bwall\b|parapet|coping|fence_wall/)&&d.size[1]<3.2,C.wall)
rule('name:static',d=>has(d,/\bcones?\b|traffic[ _-]?cone|\brack\b|bike[ _-]?(share|stand|rack)|bicycle[ _-]?(stand|rack)|trash|litter|\bbin_|dustbin|\bbench|planter|hydrant|mail[ _-]?box|bollard/)&&!/pole|lamp/.test(d.names),C.static)
rule('name:barrier-top',d=>d.y0>.35&&d.y1<1.4&&d.size[1]<.5&&Math.max(d.size[0],d.size[2])<4,C.fence)
rule('name:building',d=>has(d,/house|building|facade|façade|comptoir|storefront|shopfront|shop|roof|window|chimney|balcon|cornice|door\b|forms\.jpg|atelier|facades|resort|viaduct|village|estate|portal|limestone|zinc|brick|plaster|stucco|tower|hall\b|station|garage|pump|canopy|awning|apartment|office|tile|slate|half[ _-]?timber|wooden[ _-]?house|bungalow|barn|silo|mill|church|market/),C.building)
// 2. what is only a guess from shape and colour (rule names start with g:)
const lum=c=>{const r=c>>16&255,g=c>>8&255,b=c&255;return (.2126*r+.7152*g+.0722*b)/255}
const sat=c=>{const r=c>>16&255,g=c>>8&255,b=c&255,m=Math.max(r,g,b),n=Math.min(r,g,b);return m?(m-n)/m:0}
const greenish=c=>{const r=c>>16&255,g=c>>8&255,b=c&255;return g>=r&&g>=b&&g>40&&sat(c)>.12}
const brownish=c=>{const r=c>>16&255,g=c>>8&255,b=c&255;return r>=g&&g>=b&&sat(c)>.2&&lum(c)<.6}
rule('g:garage-paint',d=>d.garage&&d.ori==='H'&&Math.min(d.size[0],d.size[2])<1&&d.size[1]<.05,C.laneMarking)
rule('g:sign-panel',d=>d.ori==='V'&&d.size[1]>.3&&d.size[1]<4.5&&Math.min(d.size[0],d.size[2])<.3&&d.y0>.8&&d.y1<6&&d.tex!=='',C.trafficSign)
rule('g:marking',d=>d.ori==='H'&&d.size[1]<.12&&d.y1<.35&&lum(d.col)>.62&&sat(d.col)<.35&&d.tex==='',C.laneMarking)
rule('g:flat-green',d=>d.ori==='H'&&d.y1<1.5&&greenish(d.col)&&d.size[1]<.6,C.terrain)
rule('g:flat-brown',d=>d.ori==='H'&&d.y1<1.2&&brownish(d.col)&&d.size[1]<.6,C.terrain)
rule('g:flat-light',d=>d.ori==='H'&&d.y1<.4&&lum(d.col)>.5&&sat(d.col)<.25&&d.size[1]<.4,C.sidewalk)
rule('g:flat-dark',d=>d.ori==='H'&&d.y1<.4&&d.size[1]<.6,C.road)
rule('g:elevated-small',d=>d.y0>2&&Math.max(...d.size)<3,C.pole)
rule('g:thin-pole',d=>d.size[1]>2&&Math.max(d.size[0],d.size[2])<.5,C.pole)
rule('g:long-thin',d=>Math.max(d.size[0],d.size[2])>10&&Math.min(d.size[0],d.size[2])<1&&d.size[1]<1&&d.y1<2.6,C.static)
rule('g:low-box',d=>d.size[1]<1.3&&Math.max(d.size[0],d.size[2])>.4&&d.ori!=='H'&&d.y1<1.6&&Math.max(...d.size)<4,C.static)
rule('g:building',d=>d.size[1]>2.4||d.y1>3,C.building)
rule('g:flat',d=>d.ori==='H'&&d.y1<1,C.road)
rule('g:small',d=>d.y1<2.2,C.static)
export function classify(d){
 for(const r of rules)if(r.test(d))return {cls:r.cls,rule:r.name}
 return {cls:0,rule:'none'}
}
export const ruleNames=rules.map(r=>r.name)
