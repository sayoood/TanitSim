// The cast of photo-based avatars (Microsoft Rocketbox, MIT) shipped as public/person-<key>.glb. Pure data and
// deterministic picking, importable in Node. height is the stature in metres of the shipped model (measured by the pipeline).
// look: eu | eastasian | southasian | african | latino | mideast. style: gaits.js styles.
import {hash} from './gaits.js'
const E=(key,name,sex,age,look,style,height,roles=['ped'])=>({key,name,sex,age,look,style,height,roles})
export const cast=[
 E('female-child-01','Girl, ponytail','f',8,'eu','child',1.30),
 E('male-child-01','Boy, blue sweater','m',9,'eu','child',1.36),
 E('male-child-02','Boy, orange shirt','m',10,'african','child',1.40),
 E('female-child-02','Girl, headscarf','f',9,'mideast','child',1.32),
 E('female-adult-01','Woman, pink blouse','f',28,'eu','neutral',1.68),
 E('female-adult-02','Woman, white shirt','f',32,'latino','cool',1.66),
 E('female-adult-03','Woman, purple top','f',26,'eastasian','neutral',1.64),
 E('female-adult-08','Woman, grey tee','f',30,'latino','phone',1.66),
 E('female-adult-12','Girl, hoodie','f',19,'eu','brisk',1.67),
 E('female-adult-15','Woman, blue blouse','f',38,'eu','neutral',1.70),
 E('female-adult-06','Woman, headscarf','f',40,'mideast','neutral',1.62),
 E('business-female-01','Businesswoman','f',34,'african','brisk',1.70,['ped','business']),
 E('business-female-02','Businesswoman, older','f',58,'eu','old',1.66,['ped','business']),
 E('male-adult-05','Man, vest','m',55,'eu','old',1.81),
 E('male-adult-09','Man, ponytail','m',27,'eastasian','neutral',1.76),
 E('male-adult-10','Man, red jacket','m',24,'eastasian','brisk',1.74),
 E('male-adult-04','Man, curly hair','m',25,'latino','cool',1.78),
 E('male-adult-12','Man, denim jacket','m',30,'african','cool',1.82),
 E('male-adult-17','Man, hoodie','m',22,'southasian','phone',1.74),
 E('male-adult-14','Man, bald','m',64,'eu','old',1.78),
 E('male-adult-01','Man, striped shirt','m',23,'eu','sport',1.80),
 E('male-adult-08','Man, blue shirt','m',33,'eu','call',1.84),
 E('business-male-01','Businessman','m',37,'eu','brisk',1.80,['ped','business']),
 E('business-male-04','Businessman, bald','m',52,'eu','neutral',1.79,['ped','business']),
 E('police-male-03','Police officer','m',35,'eu','neutral',1.82,['police']),
 E('construction-male-03','Construction worker','m',38,'african','neutral',1.83,['worker']),
 E('construction-male-01','Site worker, vest','m',42,'eu','neutral',1.80,['worker']),
 E('delivery-male-01','Courier','m',33,'eu','carry',1.80,['delivery']),
 E('medical-female-03','Paramedic','f',36,'eu','brisk',1.68,['medical']),
 E('sports-male-04','Runner','m',29,'eu','sport',1.80,['ped','sport'])
]
export const byKey=new Map(cast.map(c=>[c.key,c]))
// share of looks by region (the rest is drawn from the other looks)
const mix={
 eu:{eu:.74,latino:.07,african:.06,southasian:.05,eastasian:.05,mideast:.03},
 cn:{eastasian:.8,southasian:.06,latino:.05,eu:.05,african:.02,mideast:.02},
 us:{eu:.45,latino:.2,african:.17,eastasian:.08,southasian:.07,mideast:.03}
}
const ageMix=[['child',.09],['young',.3],['adult',.4],['old',.21]]
const bandOf=c=>c.age<14?'child':c.age<32?'young':c.age<56?'adult':'old'
// Deterministic pick: look by region share, age band by population, then a person of that look and band; widens the
// search when the combination does not exist. role 'ped' avoids uniforms; other roles pick that profession.
export function castFor(id,seed=0,region='eu',role='ped'){
 const sid=(id|0)+Math.imul(seed|0,7919)
 if(role==='adult'){const list=cast.filter(c=>c.roles.includes('ped')&&c.age>=18);return list[Math.floor(hash(sid,5)*list.length)%list.length]}
 const pool=cast.filter(c=>c.roles.includes(role))
 if(!pool.length)return cast[0]
 if(role!=='ped')return pool[Math.floor(hash(sid,1)*pool.length)%pool.length]
 const m=mix[region]??mix.eu
 let r=hash(sid,2),look='eu';for(const [k,p] of Object.entries(m)){if(r<p){look=k;break}r-=p}
 r=hash(sid,3);let band='adult';for(const [k,p] of ageMix){if(r<p){band=k;break}r-=p}
 const tries=[c=>c.look===look&&bandOf(c)===band,c=>c.look===look,c=>bandOf(c)===band,()=>true]
 for(const f of tries){const s=pool.filter(f);if(s.length)return s[Math.floor(hash(sid,4)*s.length)%s.length]}
 return pool[0]
}
