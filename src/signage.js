// Road signs of the second world. Pure data placed on the OpenDRIVE roads so
// that they reach the exported map: country DE / US / CN, the catalogue type
// number of that country and the picture name the renderer draws.
import {edges} from './decor.js'
import {speedAt,crossSection} from './net.js'
const {max,min,abs,round}=Math
// Catalogue numbers: StVO Zeichen, MUTCD codes, GB 5768 groups.
const TYPE={
 DE:{stop:'206',yield:'205',priority:'306',limit:'274',zone:'274.1',noStop:'283',noPark:'286',noEntry:'267',parking:'314',crossing:'350',town:'310',townEnd:'311',oneWay:'220',motorwayStart:'330.1',exit:'333',announce:'448',beacon:'450',bend:'625',chevron:'625',direction:'418',bikePath:'237',warn101:'101',warn133:'133',warn136:'136',warn123:'123'},
 US:{stop:'R1-1',yield:'R1-2',limit:'R2-1',noPark:'R7-1',crossing:'W11-2',school:'S1-1',signalAhead:'W3-3',oneWay:'R6-1',street:'D3-1',town:'D3',shield:'M1-1',guide:'D1-1',laneArrow:'R3-5',chevron:'W1-8',direction:'D1-1'},
 CN:{stop:'GB5768-2.2',yield:'GB5768-2.3',limit:'GB5768-2.7',noPark:'GB5768-2.9',noStop:'GB5768-2.9',crossing:'GB5768-4.1',warnPed:'GB5768-1.20',warnSlow:'GB5768-1.40',parking:'GB5768-4.5',oneWay:'GB5768-4.3',street:'GB5768-5.1',town:'GB5768-5.2',direction:'GB5768-5.3',laneUse:'GB5768-4.7',chevron:'GB5768-1.6'}
}
export const countryOf=district=>district==='us'?'US':district==='cn'?'CN':'DE'
export const signType=(country,name)=>TYPE[country]?.[name]??name
const exits={
 '1N':{name:'Tanitstadt',sub:'Zentrum · Waldpark',num:11},'1S':{name:'Liberty',sub:'Zentrum',num:12},'2N':{name:'Tanit Ring',sub:'Rennstrecke',num:21},
 '2S':{name:'NCAP City',sub:'Prüfgelände',num:22},'3S':{name:'Xincheng',sub:'Zentrum',num:31},'3N':{name:'Xincheng',sub:'Ost',num:32},service:{name:'Raststätte',sub:'Tanit Süd',num:0}
}
const far={'1N':'Liberty','1S':'Tanitstadt','2N':'NCAP City','2S':'Tanit Ring','3S':'Tanitstadt','3N':'Tanitstadt',service:'Tanitstadt'}
const towns={
 de:{text:'Tanitstadt|Ortsteil Mitte',lim:50,zone:30,country:'DE'},us:{text:'LIBERTY|CITY LIMIT|POP. 12,400',lim:35,zone:25,country:'US'},cn:{text:'新城|Xincheng',lim:60,zone:40,country:'CN'}
}
const pinyin={'中山大道':'Zhongshan Dadao','和平街':'Heping Jie','人民路':'Renmin Lu','建设路':'Jianshe Lu','西街':'Xi Jie','东街':'Dong Jie','环城连接线':'Huancheng Lianjiexian'}
const kmh=v=>max(10,round(v*3.6/10)*10),mph=v=>max(5,round(v*2.237/5)*5)
const lanesOf=(road,s)=>crossSection(road,max(.01,min(road.length-.01,s))).rows.filter(q=>q.lane.id<0&&q.lane.type==='driving'&&q.w>1.2).length
export function signage(net){
 const at=(road,s,side,name,o={})=>{
  if(s<1||s>road.length-1)return
  const e=edges(road,s,side),dir=side<0?'+':'-',off=o.off??.75,country=o.country??countryOf(road.district)
  road.signals.push({id:'t'+road.id+'-'+road.signals.length,name,s:+s.toFixed(2),t:+(side*(e.out+off)).toFixed(3),zOffset:o.up??2.1,dynamic:false,country,type:signType(country,name),subtype:'-1',value:o.value??-1,unit:o.unit,text:o.text??'',orientation:dir})
 }
 const kerbOff=(road,s,side)=>{const e=edges(road,s,side);return -(e.out-e.kerb)+.5}
 const limitAt=(road,s,side,o={})=>{
  const c=o.country??countryOf(road.district),v=speedAt(road,s),off=o.off??kerbOff(road,s,side)
  if(c==='US')at(road,s,side,'limit',{...o,value:mph(v),unit:'mph',off,country:c})
  else at(road,s,side,'limit',{...o,value:kmh(v),unit:'km/h',off,country:c})
 }
 for(const road of net.roads){
  if(road.junction!=='-1')continue
  // ------------------------------------------------------------ motorway
  const main=/^Ring (outer|inner) \d+$/.test(road.name)
  if(main){
   const next=net.lanesOfRoad[road.index].filter(l=>l.type==='exit'||l.id===-4).flatMap(l=>l.next).map(l=>l.road.name).find(n=>/^(Exit|Service exit)/.test(n))
   const id=next==='Service exit'?'service':next?.replace('Exit ','')
   road.gantries=[]
   if(id&&exits[id]){
    const x=exits[id],L=road.length,ahead=[far[id],id==='2N'||id==='2S'?'Tanitstadt':'Tanit Ring'],route='A 88'
    const mk=s=>({s,route,ahead,lanes:max(2,lanesOf(road,s)),exit:{name:x.name,sub:x.sub,num:x.num||0,dist:round((L-s)/100)*100>=100?round((L-s)/100)*100+' m':'Ausfahrt'}})
    if(L>650)road.gantries.push(mk(L-500))
    road.gantries.push(mk(max(30,L-190)))
    at(road,L-3,-1,'exit',{off:1.8,up:1.1,text:x.name})
    if(L>1150)at(road,L-1000,-1,'announce',{off:2.2,up:1.7,text:x.name+'|1000 m|'+(x.num||'')})
    for(const [i,d] of [[3,300],[2,200],[1,100]])if(L>d+60)at(road,L-d,-1,'beacon',{off:1.3,up:.55,value:i})
   }
   const after=min(320,road.length*.45)
   for(const s of [after,after+1200])if(s<road.length-300)at(road,s,-1,'limit',{value:130,unit:'km/h',off:.9})
  }
  if(/^Exit|^Service exit/.test(road.name)){at(road,road.length*.32,-1,'limit',{value:80,unit:'km/h',off:.8});at(road,road.length*.62,-1,'limit',{value:road.name==='Service exit'?30:50,unit:'km/h',off:.8})}
  if(/^Entry/.test(road.name)){at(road,road.length*.25,-1,'motorwayStart',{off:1.5,up:1.7})}
  // ------------------------------------------------- towns and their rules
  const T=towns[road.district],street=road.sections[0].left.concat(road.sections[0].right).some(l=>l.type==='sidewalk')
  if(T&&!street){
   // The road into the town. Its lower end lies at the town.
   const start=/Interstate|环城/.test(road.name),c=T.country
   if(start){
    at(road,38,1,'town',{text:T.text,country:c,off:1.3,up:1.3});limitAt(road,30,1,{country:c,off:.9});limitAt(road,150,-1,{country:c,off:.9})
    if(c==='DE')at(road,38,-1,'townEnd',{text:T.text,country:c,off:1.3,up:1.3})
    if(c==='US')at(road,130,1,'guide',{text:'^Downtown|>Interstate 88',country:'US',off:1.6,up:1.9})
    if(c==='CN')at(road,130,1,'direction',{text:'^中山大道/Zhongshan Dadao|>和平街/Heping Jie',country:'CN',off:1.6,up:1.9})
   }else{
    const L=road.length
    at(road,L-38,-1,'town',{text:T.text,country:c,off:1.3,up:1.3});limitAt(road,L-30,-1,{country:c,off:.9});limitAt(road,L-150,1,{country:c,off:.9})
    if(c==='DE')at(road,L-38,1,'townEnd',{text:T.text,country:c,off:1.3,up:1.3})
   }
  }
  if(T&&street&&road.length>90){
   const parking=road.sections[0].left.concat(road.sections[0].right).some(l=>l.type==='parking'),slow=road.type?.at(-1)?.speed<9||/Marktplatz|Marktstraße/.test(road.name),c=T.country
   for(const side of [-1,1]){
    const s=side<0?26:road.length-26,off=kerbOff(road,s,side)
    // On the kerb, before the houses.
    if(parking&&c==='DE')at(road,side<0?47:road.length-47,side,'parking',{country:c,off:kerbOff(road,side<0?47:road.length-47,side),text:'Parkscheibe|2 Std.'})
    else if(parking&&c==='CN')at(road,side<0?47:road.length-47,side,'parking',{country:c,off:kerbOff(road,side<0?47:road.length-47,side)})
    if(slow&&c==='DE')at(road,s,side,'zone',{value:30,country:c,off,up:2.1})
    else if(slow||c!=='DE')limitAt(road,s,side,{country:c,off})
   }
  }
  // ---------------------------------------- crosswalks without signals
  for(const o of road.objects??[]){
   if(o.type!=='crosswalk'||!['de','us','cn'].includes(road.district))continue
   if(road.signals.some(g=>g.dynamic&&abs(g.s-o.s)<9))continue
   const atStart=o.s<road.length/2,side=atStart?1:-1,s=atStart?o.s+13:o.s-13
   if(s>1&&s<road.length-1)at(road,s,side,'crossing',{off:kerbOff(road,s,side),country:countryOf(road.district),up:1.8})
  }
  // ----------------------------------------------- country roads and bends
  if(road.name==='Feldstraße'){
   at(road,road.length-45,-1,'direction',{text:'^Tanit Ring|^NCAP City',country:'DE',off:1.4,up:1.9});at(road,45,1,'direction',{text:'^Tanitstadt|^Liberty',country:'DE',off:1.4,up:1.9})
   for(const s of [road.length*.33,road.length*.66]){limitAt(road,s,-1,{country:'DE',off:.9});limitAt(road,s,1,{country:'DE',off:.9})}
  }
  if(road.name==='Waldweg'){at(road,road.length-45,-1,'direction',{text:'^Tanitstadt',country:'DE',off:1.4,up:1.9});at(road,45,1,'direction',{text:'>Offroad-Park',country:'DE',off:1.4,up:1.9})}
  if(road.name==='Paddock road')at(road,road.length-60,-1,'direction',{text:'^Tanit Ring',country:'DE',off:1.4,up:1.9})
  if(road.name==='Tanit Ring')for(let s=30;s<road.length-30;s+=11){const k=net.pose(road,s,0).k;if(abs(k)>.017)at(road,s,k>0?1:-1,'chevron',{off:abs(k)>.02?15:13,up:.7,text:k>0?'L':'R',country:'DE'})}
 }
 // ------------------------------------ street names and signals ahead
 for(const j of net.junctions){
  const arms=(j.arms??[]).map(a=>({road:a.road??net.byId.get(a[0]),end:a.end??a[1]})).filter(a=>a.road)
  for(const a of arms){
   const r=a.road,c=countryOf(r.district)
   if(r.junction!=='-1'||!['us','cn'].includes(r.district))continue
   const side=a.end==='end'?-1:1,s=a.end==='end'?r.length-12:12
   if(r.length<40)continue
   const other=arms.find(b=>b.road.name!==r.name&&b.road.district===r.district)
   if(other&&(j.rule!=='right'||arms.length>2)){
    const text=c==='CN'?other.road.name+'|'+(pinyin[other.road.name]??''):other.road.name
    at(r,s,side,'street',{text,country:c,off:kerbOff(r,s,side)+.15,up:c==='CN'?2.3:2.45})
   }
   if(j.program&&c==='US'){const d=60,sa=a.end==='end'?r.length-d:d;at(r,sa,side,'signalAhead',{country:c,off:kerbOff(r,sa,side),up:1.9})}
  }
 }
}
