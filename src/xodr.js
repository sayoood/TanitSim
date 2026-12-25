// OpenDRIVE 1.7 / 1.8 / 1.9 reader and writer for the network source objects of net.js.
// Writing: version '1.9' (default), '1.8' or '1.7'. Reading: 1.x (older and newer files), see docs/notes-113/standards.md.
// Pure logic, works in Node and the browser. Node has no DOMParser, so this
// file brings a small tolerant XML reader that never expands entities or
// fetches anything: DOCTYPE and processing instructions are skipped.
// Data that OpenDRIVE has no place for (district, program, arms, main, rule,
// bridge, material, ...) travels in <userData code="tani..."> as JSON, so
// ring -> xodr -> ring keeps everything the simulator uses.
import {roadMap,mapSegments,forward,backward} from './arcmap.js'
export const LIMITS={bytes:64e6,nodes:4e6,depth:64,roads:20000,geometries:200000,junctions:20000}
export const XODR_VERSIONS=['1.9','1.8','1.7']
export const XODR_DEFAULT='1.9'
// ---------------------------------------------------------------- XML reader
const NAME=/[^\s=/>"'<]+/y
const predefined={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"}
export const decode=s=>s.indexOf('&')<0?s:s.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|lt|gt|amp|quot|apos);/g,(m,e)=>{
 if(e[0]!=='#')return predefined[e]
 const c=e[1]==='x'?parseInt(e.slice(2),16):+e.slice(1)
 return c>0&&c<0x110000&&!(c>=0xd800&&c<0xe000)?String.fromCodePoint(c):''
})
// Returns {tag,attrs,kids,text}. Throws Error with the line number on bad input.
export function parseXml(text,limits={}){
 const L={...LIMITS,...limits}
 if(typeof text!=='string')throw Error('XML input must be text')
 if(text.length>L.bytes)throw Error('XML input is larger than '+(L.bytes/1e6)+' MB')
 if(text.charCodeAt(0)===0xfeff)text=text.slice(1)
 const n=text.length,line=i=>{let c=1;for(let k=text.indexOf('\n');k>=0&&k<i;k=text.indexOf('\n',k+1))c++;return c}
 const fail=(m,i)=>{throw Error('XML error at line '+line(i)+': '+m)}
 let i=0,root=null,count=0
 const stack=[]
 while(i<n){
  const lt=text.indexOf('<',i)
  const chunk=text.slice(i,lt<0?n:lt)
  if(chunk.trim()){
   if(!stack.length)fail('text outside of the root element',i)
   stack[stack.length-1].text+=decode(chunk)
  }
  if(lt<0)break
  i=lt
  if(text.startsWith('<!--',i)){const e=text.indexOf('-->',i+4);if(e<0)fail('comment is not closed',i);i=e+3;continue}
  if(text.startsWith('<![CDATA[',i)){
   const e=text.indexOf(']]>',i);if(e<0)fail('CDATA is not closed',i)
   if(!stack.length)fail('CDATA outside of the root element',i)
   stack[stack.length-1].text+=text.slice(i+9,e);i=e+3;continue
  }
  if(text.startsWith('<?',i)){const e=text.indexOf('?>',i);if(e<0)fail('processing instruction is not closed',i);i=e+2;continue}
  if(text.startsWith('<!',i)){
   // DOCTYPE: skip, including an internal subset. Entities are never defined.
   let depth=0,k=i+2,q=null
   for(;k<n;k++){
    const c=text[k]
    if(q){if(c===q)q=null;continue}
    if(c==='"'||c==="'")q=c
    else if(c==='[')depth++
    else if(c===']')depth--
    else if(c==='>'&&depth<=0)break
   }
   if(k>=n)fail('declaration is not closed',i)
   i=k+1;continue
  }
  if(text[i+1]==='/'){
   NAME.lastIndex=i+2
   const m=NAME.exec(text);if(!m)fail('bad closing tag',i)
   const e=text.indexOf('>',NAME.lastIndex);if(e<0)fail('closing tag is not closed',i)
   const top=stack.pop()
   if(!top||top.tag!==m[0])fail('closing tag </'+m[0]+'> does not match <'+(top?.tag??'nothing')+'>',i)
   i=e+1;continue
  }
  NAME.lastIndex=i+1
  const m=NAME.exec(text);if(!m)fail('bad tag',i)
  if(++count>L.nodes)fail('more than '+L.nodes+' elements',i)
  const node={tag:m[0],attrs:Object.create(null),kids:[],text:''}
  let k=NAME.lastIndex,self=false
  for(;;){
   while(k<n&&/\s/.test(text[k]))k++
   if(k>=n)fail('tag <'+node.tag+'> is not closed',i)
   if(text[k]==='>'){k++;break}
   if(text[k]==='/'&&text[k+1]==='>'){self=true;k+=2;break}
   NAME.lastIndex=k
   const a=NAME.exec(text);if(!a)fail('bad attribute in <'+node.tag+'>',k)
   k=NAME.lastIndex
   while(k<n&&/\s/.test(text[k]))k++
   if(text[k]!=='=')fail('attribute '+a[0]+' has no value',k)
   k++
   while(k<n&&/\s/.test(text[k]))k++
   const q=text[k];if(q!=='"'&&q!=="'")fail('attribute '+a[0]+' needs quotes',k)
   const e=text.indexOf(q,k+1);if(e<0)fail('attribute value is not closed',k)
   if(a[0] in node.attrs)fail('attribute '+a[0]+' is given twice in <'+node.tag+'>',k)
   node.attrs[a[0]]=decode(text.slice(k+1,e));k=e+1
  }
  if(stack.length>=L.depth)fail('elements nested deeper than '+L.depth,i)
  if(stack.length)stack[stack.length-1].kids.push(node)
  else if(root)fail('more than one root element',i)
  else root=node
  if(!self)stack.push(node)
  i=k
 }
 if(stack.length)fail('element <'+stack.at(-1).tag+'> is not closed',n)
 if(!root)throw Error('XML error: no root element')
 return root
}
// -------------------------------------------------------------- XML writer
// Escape text for attributes and content. Control characters XML 1.0 forbids are dropped.
export const esc=v=>String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
export const fmt=n=>{
 if(!Number.isFinite(n))throw Error('Cannot write a number that is not finite: '+n)
 return Number.isInteger(n)?String(n):String(+n.toPrecision(13))
}
// Tiny builder: el(tag,attrs,children). attrs with undefined/null are left out.
export const el=(tag,attrs={},kids=null)=>({tag,attrs,kids})
export function xml(node,pad=0){
 const ind=' '.repeat(pad)
 const a=Object.entries(node.attrs).filter(([,v])=>v!=null&&v!==undefined).map(([k,v])=>' '+k+'="'+esc(typeof v==='number'?fmt(v):v)+'"').join('')
 const kids=(node.kids??[]).filter(Boolean)
 if(!kids.length)return ind+'<'+node.tag+a+'/>\n'
 return ind+'<'+node.tag+a+'>\n'+kids.map(k=>xml(k,pad+1)).join('')+ind+'</'+node.tag+'>\n'
}
// -------------------------------------------------------------- helpers
const kidsOf=(n,tag)=>n.kids.filter(k=>k.tag===tag)
const firstOf=(n,tag)=>n.kids.find(k=>k.tag===tag)
function num(n,name,def,ctx){
 const v=n.attrs[name]
 if(v==null||v.trim()===''){if(def===undefined)throw Error(ctx+': attribute "'+name+'" is missing');return def}
 const x=Number(v)
 if(!Number.isFinite(x))throw Error(ctx+': attribute '+name+'="'+v.slice(0,40)+'" is not a finite number')
 return x
}
const str=(n,name,def='')=>n.attrs[name]??def
const toMs=(v,unit)=>unit==='km/h'?v/3.6:unit==='mph'?v*.44704:v
const poly4=(n,key,ctx,base=0)=>({[key]:num(n,key,base,ctx),a:num(n,'a',0,ctx),b:num(n,'b',0,ctx),c:num(n,'c',0,ctx),d:num(n,'d',0,ctx)})
const polyEval=(p,u)=>p.a+u*(p.b+u*(p.c+u*p.d))
const shift=(p,d)=>({a:polyEval(p,d),b:p.b+2*p.c*d+3*p.d*d*d,c:p.c+3*p.d*d,d:p.d})
const json=s=>{try{return JSON.parse(s)}catch{return undefined}}
const userData=(n,code)=>{
 const u=n.kids.find(k=>k.tag==='userData'&&k.attrs.code===code)
 return u?json(u.attrs.value??u.text):undefined
}
// Keys of a source object that are not part of the standard are kept as JSON.
const extras=(o,known)=>{
 const out={}
 for(const k of Object.keys(o))if(!known.has(k)&&o[k]!==undefined&&typeof o[k]!=='function')out[k]=o[k]
 return Object.keys(out).length?out:null
}
const ud=(code,data)=>data?el('userData',{code,value:JSON.stringify(data)}):null
// File -> source: s values of a road with paramPoly3 geometry are true arc lengths, the source keeps the linear parameter of net.js.
// With our own taniArc data (exact geometry and the lists that had to be resampled) the source comes back unchanged.
function fromTrue(road,arc){
 if(!road.plan.some(g=>g.kind==='param'))return
 const fileStarts=road.plan.map(g=>g.s),fileLens=road.plan.map(g=>g.length),fileLength=road.length
 let plan=road.plan,ok=false
 if(arc&&Array.isArray(arc.plan)&&arc.plan.length===plan.length&&Number.isFinite(arc.length)){
  const cand=plan.map((g,i)=>({...arc.plan[i]}))
  const M=roadMap(cand)
  ok=cand.every(g=>g&&typeof g.kind==='string'&&Number.isFinite(g.s)&&g.length>0)&&M.geoms.every((G,i)=>Math.abs(G.Ts-fileStarts[i])<1e-6&&Math.abs(G.Tl-fileLens[i])<1e-6)
  if(ok)plan=cand
 }
 const M=roadMap(plan,{trueStarts:fileStarts,trueLengths:fileLens})
 if(M.identity&&!ok)return
 const B=backward(M),L=t=>M.toLin(t)
 const lin=(segs,key,base,end)=>segs?.length?mapSegments(segs,key,base,end,B).segments:segs
 for(const sc of road.sections){
  const i=road.sections.indexOf(sc),end=road.sections[i+1]?.s??fileLength,s0=sc.s
  for(const l of sc.lanes){
   l.width=lin(l.width,'sOffset',s0,end)
   for(const m of l.marks??[])m.sOffset=L(s0+m.sOffset)-L(s0)
  }
  sc.s=L(s0)
 }
 road.elevation=lin(road.elevation,'s',0,fileLength);road.superelevation=lin(road.superelevation,'s',0,fileLength);road.laneOffset=lin(road.laneOffset,'s',0,fileLength)
 for(const t of road.type??[])t.s=L(t.s)
 for(const o of road.objects??[])o.s=L(o.s)
 for(const o of road.signals??[])o.s=L(o.s)
 if(Array.isArray(road.bridge)&&road.bridge.length===2)road.bridge=road.bridge.map(L)
 road.length=ok?arc.length:L(fileLength)
 road.plan=plan
 if(ok&&arc.lists){
  const x=arc.lists
  if(x.elevation)road.elevation=x.elevation
  if(x.superelevation)road.superelevation=x.superelevation
  if(x.laneOffset)road.laneOffset=x.laneOffset
  road.sections.forEach((sc,si)=>{for(const l of sc.lanes)if(x['w'+si+':'+l.id])l.width=x['w'+si+':'+l.id]})
 }
 if(ok&&arc.bridge)road.bridge=arc.bridge
 if(ok&&arc.pos){road.objects?.forEach((o,i)=>{if(Number.isFinite(arc.pos.o?.[i]))o.s=arc.pos.o[i]});road.signals?.forEach((o,i)=>{if(Number.isFinite(arc.pos.g?.[i]))o.s=arc.pos.g[i]})}
}
// poly3 (deprecated since 1.8): v(u)=a+bu+cu^2+du^3 in the local frame, and the element length is the ARC length of the curve, so the local
// end u is shorter than the length. The curve is kept as an equal paramPoly3 with the parameter p=u/uEnd in [0,1] ('normalized').
function poly3ToParam(base,a,b,c,d){
 const L=base.length,dv=u=>b+u*(2*c+3*u*d)
 const arc=U=>{const n=64,h=U/n;let sum=Math.hypot(1,dv(0))+Math.hypot(1,dv(U));for(let i=1;i<n;i++)sum+=(i%2?4:2)*Math.hypot(1,dv(i*h));return sum*h/3}
 let lo=0,hi=Math.max(L*1.0001,1e-9)
 for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(arc(mid)<L)lo=mid;else hi=mid}
 const U=(lo+hi)/2
 return {...base,kind:'param',range:'normalized',au:0,bu:U,cu:0,du:0,av:a,bv:b*U,cv:c*U*U,dv:d*U*U*U}
}
// -------------------------------------------------------------- parse
// Returns a network source object. Unsupported constructs are collected in
// source.warnings (only present when there are any).
export function parseXodr(text,limits={}){
 const L={...LIMITS,...limits},warnings=[],notes={}
 const warn=m=>{if(warnings.length<200&&!warnings.includes(m))warnings.push(m)}
 const root=parseXml(text,L)
 if(root.tag!=='OpenDRIVE')throw Error('Not an OpenDRIVE file: the root element is <'+root.tag+'>')
 const header=firstOf(root,'header')
 const out={name:header?.attrs.name||'OpenDRIVE map',origin:{x:0,z:0},junctions:[],roads:[]}
 const taniNet=(header&&userData(header,'taniNet'))??userData(root,'taniNet')
 if(taniNet){
  if(taniNet.origin&&Number.isFinite(taniNet.origin.x)&&Number.isFinite(taniNet.origin.z))out.origin={x:taniNet.origin.x,z:taniNet.origin.z}
  for(const k of Object.keys(taniNet))if(!['origin','name'].includes(k)&&!(k in out))out[k]=taniNet[k]
  if(typeof taniNet.name==='string')out.name=taniNet.name
 }
 const rev={major:+(header?.attrs.revMajor??1),minor:+(header?.attrs.revMinor??0)}
 if(header&&(header.attrs.revMajor&&rev.major!==1))warn('OpenDRIVE revision '+header.attrs.revMajor+'.'+(header.attrs.revMinor??'?')+' is not 1.x, parsed like 1.9')
 else if(rev.minor>9)warn('OpenDRIVE revision 1.'+rev.minor+' is newer than 1.9, parsed like 1.9')
 notes.rev=rev
 const roadNodes=kidsOf(root,'road')
 if(roadNodes.length>L.roads)throw Error('More than '+L.roads+' roads')
 let geoCount=0
 for(const r of roadNodes){
  const id=str(r,'id');if(!id)throw Error('A road has no id')
  const ctx='Road '+id
  const road={id,name:str(r,'name',''),length:num(r,'length',0,ctx),junction:str(r,'junction','-1')||'-1',link:{},type:[],plan:[],elevation:[],superelevation:[],laneOffset:[],sections:[],objects:[],signals:[]}
  if(r.attrs.rule&&r.attrs.rule!=='RHT')warn(ctx+': rule="'+r.attrs.rule+'" ignored, the simulator drives on the right')
  const link=firstOf(r,'link')
  if(link)for(const [tag,key] of [['predecessor','predecessor'],['successor','successor']]){
   const k=firstOf(link,tag);if(!k)continue
   const type=str(k,'elementType');const eid=str(k,'elementId')
   if(type==='junction')road.link[key]={type:'junction',id:eid}
   else if(type==='road')road.link[key]={type:'road',id:eid,contact:str(k,'contactPoint','start')==='end'?'end':'start'}
   else warn(ctx+': link element type "'+type+'" ignored')
  }
  for(const t of kidsOf(r,'type')){
   const s=num(t,'s',0,ctx),row={s,type:str(t,'type','town')}
   const sp=firstOf(t,'speed')
   if(sp&&sp.attrs.max&&Number.isFinite(+sp.attrs.max))row.speed=toMs(+sp.attrs.max,sp.attrs.unit)
   road.type.push(row)
  }
  const plan=firstOf(r,'planView')
  if(!plan)throw Error(ctx+' has no planView')
  for(const g of kidsOf(plan,'geometry')){
   if(++geoCount>L.geometries)throw Error('More than '+L.geometries+' geometry elements')
   const base={s:num(g,'s',0,ctx),x:num(g,'x',0,ctx),y:num(g,'y',0,ctx),hdg:num(g,'hdg',0,ctx),length:num(g,'length',0,ctx)}
   const k=g.kids.find(q=>['line','arc','spiral','poly3','paramPoly3'].includes(q.tag))
   if(!k){warn(ctx+': geometry at s='+base.s+' has no known element, treated as a line');road.plan.push({...base,kind:'line'});continue}
   if(k.tag==='line')road.plan.push({...base,kind:'line'})
   else if(k.tag==='arc')road.plan.push({...base,kind:'arc',k:num(k,'curvature',undefined,ctx)})
   else if(k.tag==='spiral')road.plan.push({...base,kind:'spiral',k0:num(k,'curvStart',undefined,ctx),k1:num(k,'curvEnd',undefined,ctx)})
   else if(k.tag==='poly3')road.plan.push(poly3ToParam(base,num(k,'a',0,ctx),num(k,'b',0,ctx),num(k,'c',0,ctx),num(k,'d',0,ctx)))
   else{
    const q={};for(const key of ['aU','bU','cU','dU','aV','bV','cV','dV'])q[key[0]+key[1].toLowerCase()]=num(k,key,0,ctx)
    road.plan.push({...base,kind:'param',range:str(k,'pRange','normalized')==='arcLength'?'arcLength':'normalized',...q})
   }
  }
  road.plan.sort((a,b)=>a.s-b.s)
  if(!(road.length>0)&&road.plan.length){const l=road.plan.at(-1);road.length=l.s+l.length}
  const elev=firstOf(r,'elevationProfile')
  if(elev)road.elevation=kidsOf(elev,'elevation').map(e=>poly4(e,'s',ctx)).sort((a,b)=>a.s-b.s)
  if(!road.elevation.length)road.elevation=[{s:0,a:0,b:0,c:0,d:0}]
  const lat=firstOf(r,'lateralProfile')
  if(lat){
   road.superelevation=kidsOf(lat,'superelevation').map(e=>poly4(e,'s',ctx)).sort((a,b)=>a.s-b.s)
   if(kidsOf(lat,'shape').length)warn(ctx+': lateral shape profile ignored')
  }
  // OpenDRIVE 1.9 lane layers: the permanent layer is the road, a temporary layer (road works) is only reported
  const laneEls=kidsOf(r,'lanes'),lanes=laneEls.find(e=>(e.attrs.layer??'permanent')==='permanent')
  if(!lanes)throw Error(ctx+' has no lanes element'+(laneEls.length?' for the permanent layer':''))
  road.laneOffset=kidsOf(lanes,'laneOffset').map(e=>poly4(e,'s',ctx)).sort((a,b)=>a.s-b.s)
  for(const sn of kidsOf(lanes,'laneSection')){
   const section={s:num(sn,'s',0,ctx),lanes:[]},byId=new Map()
   const borders=new Map()
   for(const [side,tag] of [['left','left'],['center','center'],['right','right']]){
    const holder=firstOf(sn,tag);if(!holder)continue
    for(const ln of kidsOf(holder,'lane')){
     const lid=num(ln,'id',undefined,ctx);const lctx=ctx+' lane '+lid
     const lane={id:lid,type:str(ln,'type','none'),width:[],marks:[],link:{}}
     const ll=firstOf(ln,'link')
     if(ll)for(const key of ['predecessor','successor']){const k=firstOf(ll,key);if(k&&k.attrs.id!=null)lane.link[key]=num(k,'id',0,lctx)}
     lane.width=kidsOf(ln,'width').map(w=>poly4(w,'sOffset',lctx)).sort((a,b)=>a.sOffset-b.sOffset)
     const bl=kidsOf(ln,'border').map(w=>poly4(w,'sOffset',lctx)).sort((a,b)=>a.sOffset-b.sOffset)
     if(bl.length&&!lane.width.length)borders.set(lid,bl)
     for(const m of kidsOf(ln,'roadMark')){
      const mark={sOffset:num(m,'sOffset',0,lctx),type:str(m,'type','none'),color:str(m,'color','standard'),weight:str(m,'weight','standard'),width:num(m,'width',.12,lctx)}
      if(m.attrs.type==='custom'||firstOf(m,'type'))warn(lctx+': explicit road mark definition is reduced to its type name')
      lane.marks.push(mark)
     }
     lane.marks.sort((a,b)=>a.sOffset-b.sOffset)
     const sp=kidsOf(ln,'speed')
     if(sp.length&&Number.isFinite(+sp[0].attrs.max))lane.speed=toMs(+sp[0].attrs.max,sp[0].attrs.unit)
     if(sp.length>1)warn(lctx+': only the first speed limit of the lane is used')
     const h=firstOf(ln,'height')
     if(h){const v=Math.max(num(h,'inner',0,lctx),num(h,'outer',0,lctx));if(v>0)lane.height=v}
     const mat=firstOf(ln,'material');if(mat&&mat.attrs.surface)lane.material=mat.attrs.surface
     if(ln.attrs.level==='true')lane.level=true
     const extra=userData(ln,'taniLane');if(extra&&typeof extra==='object')Object.assign(lane,extra)
     section.lanes.push(lane);byId.set(lid,lane)
    }
   }
   // Borders become widths. The lane inside has the smaller |id|.
   for(const [lid,bl] of borders){
    const inner=byId.get(lid-Math.sign(lid)),ib=inner&&borders.get(inner.id)
    const lane=byId.get(lid)
    const at=[...new Set([...bl.map(b=>b.sOffset),...(ib??[]).map(b=>b.sOffset)])].sort((a,b)=>a-b)
    const evalAt=(list,o)=>{let q=list[0];for(const p of list)if(p.sOffset<=o+1e-9)q=p;return shift(q,o-q.sOffset)}
    lane.width=at.map(o=>{
     const p=evalAt(bl,o);const a=ib?evalAt(ib,o):{a:0,b:0,c:0,d:0}
     const sgn=Math.sign(lid)
     return {sOffset:o,a:sgn*(p.a-a.a),b:sgn*(p.b-a.b),c:sgn*(p.c-a.c),d:sgn*(p.d-a.d)}
    })
    warn('Road '+id+' lane '+lid+': border converted to width (exact only for the first lane next to the centre)')
   }
   if(!section.lanes.some(l=>l.id===0))section.lanes.push({id:0,type:'none',width:[],marks:[],link:{}})
   section.lanes.sort((a,b)=>b.id-a.id)
   road.sections.push(section)
  }
  road.sections.sort((a,b)=>a.s-b.s)
  const objs=firstOf(r,'objects')
  if(objs)for(const o of kidsOf(objs,'object')){
   const oc=ctx+' object '+str(o,'id')
   const q={id:str(o,'id'),type:str(o,'type','none'),name:str(o,'name',''),s:num(o,'s',0,oc),t:num(o,'t',0,oc),zOffset:num(o,'zOffset',0,oc),hdg:num(o,'hdg',0,oc),length:num(o,'length',0,oc),width:num(o,'width',0,oc)}
   if(o.attrs.height!=null)q.height=num(o,'height',0,oc)
   if(o.attrs.radius!=null)q.radius=num(o,'radius',0,oc)
   const extra=userData(o,'taniObject');if(extra&&typeof extra==='object')Object.assign(q,extra)
   if(extra?.type)q.type=extra.type
   // <repeat distance>0> is a row of single objects (trees, lamps, posts): expanded here. distance 0 is a continuous object (wall, guard rail), not built.
   const rp=firstOf(o,'repeat')
   if(rp){
    const rs=num(rp,'s',q.s,oc),rl=num(rp,'length',0,oc),dist=num(rp,'distance',0,oc)
    if(dist>0&&rl>=0){
     const n=Math.min(Math.floor(rl/dist+1e-9)+1,2000),lerp=(k,a,b,f)=>rp.attrs[k+'Start']!=null||rp.attrs[k+'End']!=null?num(rp,k+'Start',a,oc)+(num(rp,k+'End',b,oc)-num(rp,k+'Start',a,oc))*f:a
     for(let i=0;i<n;i++){
      const f=rl>0?Math.min(1,i*dist/rl):0,c={...q,id:q.id+(i?'_r'+i:''),s:rs+i*dist,t:lerp('t',q.t,q.t,f),zOffset:lerp('zOffset',q.zOffset,q.zOffset,f),width:lerp('width',q.width,q.width,f),length:lerp('length',q.length,q.length,f)}
      if(q.height!=null)c.height=lerp('height',q.height,q.height,f)
      if(q.radius!=null)c.radius=lerp('radius',q.radius,q.radius,f)
      road.objects.push(c)
     }
     if(Math.floor(rl/dist+1e-9)+1>2000)warn(oc+': repeat row cut to 2000 objects')
     continue
    }
    notes.continuous=(notes.continuous??0)+1
   }
   road.objects.push(q)
  }
  const sigs=firstOf(r,'signals')
  if(sigs)for(const s of kidsOf(sigs,'signal')){
   const sc=ctx+' signal '+str(s,'id')
   const q={id:str(s,'id'),name:str(s,'name',''),s:num(s,'s',0,sc),t:num(s,'t',0,sc),zOffset:num(s,'zOffset',0,sc),dynamic:str(s,'dynamic','no')==='yes',country:str(s,'country',''),type:str(s,'type','-1'),subtype:str(s,'subtype','-1'),value:num(s,'value',-1,sc),text:str(s,'text',''),orientation:str(s,'orientation','+')}
   const extra=userData(s,'taniSignal');if(extra&&typeof extra==='object')Object.assign(q,extra)
   road.signals.push(q)
  }
  if(firstOf(r,'surface'))warn(ctx+': surface (CRG) data ignored')
  if(firstOf(r,'railroad'))warn(ctx+': railroad data ignored')
  const extra=userData(r,'taniRoad');if(extra&&typeof extra==='object')for(const k of Object.keys(extra))if(!(k in road)||k==='district'||k==='material')road[k]=extra[k]
  fromTrue(road,userData(r,'taniArc'))
  out.roads.push(road)
 }
 // controllers
 const controllers=kidsOf(root,'controller')
 if(controllers.length)out.controllers=controllers.map(c=>({id:str(c,'id'),name:str(c,'name',''),sequence:c.attrs.sequence!=null?num(c,'sequence',0,'controller'):undefined,controls:kidsOf(c,'control').map(k=>({signalId:str(k,'signalId'),type:str(k,'type','')}))}))
 const jn=kidsOf(root,'junction')
 if(jn.length>L.junctions)throw Error('More than '+L.junctions+' junctions')
 for(const j of jn){
  const id=str(j,'id');if(!id)throw Error('A junction has no id')
  const ctx='Junction '+id,type=str(j,'type','default')
  const q={id,name:str(j,'name',''),connections:[]}
  if(type!=='default')q.type=type
  if(type==='virtual')q.virtual=true
  for(const c of kidsOf(j,'connection')){
   const incoming=str(c,'incomingRoad'),connecting=str(c,'connectingRoad')||str(c,'linkedRoad')
   const links=kidsOf(c,'laneLink').map(l=>({from:num(l,'from',undefined,ctx),to:num(l,'to',undefined,ctx)}))
   q.connections.push({id:str(c,'id',String(q.connections.length)),incoming,connecting,contact:str(c,'contactPoint','start')==='end'?'end':'start',links})
  }
  const refs=kidsOf(j,'controller')
  if(refs.length)q.controllers=refs.map(c=>({id:str(c,'id'),type:str(c,'type',''),sequence:c.attrs.sequence!=null?num(c,'sequence',0,ctx):undefined}))
  if(kidsOf(j,'priority').length)warn(ctx+': priority elements ignored, the simulator uses rule and main of the extension data')
  const extra=userData(j,'taniJunction');if(extra&&typeof extra==='object')Object.assign(q,extra)
  out.junctions.push(q)
 }
 if(kidsOf(root,'station').length)warn('Railroad stations ignored')
 for(const m of unsupported(root,notes))warn(m)
 Object.defineProperty(out,'info',{value:{standard:'OpenDRIVE',revMajor:rev.major,revMinor:rev.minor,version:rev.major+'.'+rev.minor,roads:out.roads.length,junctions:out.junctions.length},enumerable:false,configurable:true})
 if(warnings.length)out.warnings=warnings
 return out
}
// Names of elements and attributes that were read (or skipped) but have no effect in the simulator.
// Each entry: [test(node,parent), text]. One line per entry with the number of places.
const UNSUPPORTED=[
 [(n,p)=>n.tag==='lanes'&&(n.attrs.layer??'permanent')==='temporary','OpenDRIVE 1.9 temporary lane layer (road works lanes): read, not simulated, the permanent lanes are used'],
 [n=>n.tag==='laneSection'&&n.attrs.length!=null,'laneSection length (temporary layer sections): not simulated'],
 [n=>(n.tag==='predecessor'||n.tag==='successor')&&(n.attrs.fromLayer!=null||n.attrs.toLayer!=null||n.attrs.layer!=null)&&n.attrs.id!=null,'lane links between layers (layer, fromLayer, toLayer): not simulated'],
 [n=>n.tag==='laneLink'&&(n.attrs.fromLayer!=null||n.attrs.toLayer!=null),'junction lane links with fromLayer/toLayer: layers not simulated'],
 [(n,p)=>n.tag==='lane'&&n.attrs.roadWorks==='true','lane attribute roadWorks (1.8): not simulated'],
 [(n,p)=>n.tag==='lane'&&(n.attrs.direction!=null&&n.attrs.direction!=='standard'),'lane attribute direction (reversed/both): not simulated, lane keeps the driving direction of its sign'],
 [n=>n.tag==='lane'&&(n.attrs.advisory!=null&&n.attrs.advisory!=='none'),'lane attribute advisory (1.8): not simulated'],
 [n=>n.tag==='lane'&&(n.attrs.dynamicLaneType!=null||n.attrs.dynamicLaneDirection!=null),'dynamic lane type/direction (1.8): not simulated'],
 [n=>n.tag==='access','lane access rules (access, restriction): not simulated'],
 [(n,p)=>n.tag==='rule'&&p?.tag==='lane','lane rule elements: not simulated'],
 [n=>n.tag==='neighbor','road neighbor links: not used'],
 [n=>n.tag==='crossSectionSurface','lateral cross-section surface (1.8): not simulated, the road is flat across except superelevation'],
  [n=>n.tag==='geoReference','header geoReference: not used, coordinates are read as local metres'],
 [(n,p)=>n.tag==='offset'&&p?.tag==='header','header offset: not applied'],
 [n=>n.tag==='tunnel','tunnel elements: not built'],
 [n=>n.tag==='bridge','bridge elements: not built (the TaniWorld bridge flag is only read from its own extension data)'],
 [n=>n.tag==='outlines'||n.tag==='outline','object outlines: not built, objects are boxes or cylinders'],
 [n=>n.tag==='curveLocal','smooth object outline curves (1.9 curveLocal): not built'],
 [n=>n.tag==='skeleton','object skeletons (1.8): not built'],
 [(n,p)=>n.tag==='markings'||(n.tag==='marking'&&p?.tag==='markings'),'object markings: not drawn'],
 [(n,p)=>n.tag==='borders'||(n.tag==='border'&&p?.tag==='borders'),'object borders: not built'],
 [(n,p)=>n.tag==='parkingSpace','parking space elements: not simulated'],
 [(n,p)=>n.tag==='material'&&p?.tag==='object','object material: not used'],
 [(n,p)=>n.tag==='validity'&&(p?.tag==='object'||p?.tag==='signal'),'lane validity of objects and signals: not used, they count for all lanes'],
 [n=>(n.tag==='object'||n.tag==='signal'||n.tag==='sign')&&n.attrs.temporary==='true','temporary objects and signals (1.9): shown like permanent ones'],
 [n=>(n.tag==='object'||n.tag==='signal'||n.tag==='sign')&&n.attrs.invalidated==='true','invalidated objects and signals (1.9): shown like valid ones'],
 [n=>n.tag==='dependency','signal dependencies: not simulated'],
 [n=>n.tag==='signalReference','signal references: not used'],
 [n=>n.tag==='semantics','signal semantics (1.8/1.9): not used, type and subtype are kept'],
 [n=>n.tag==='staticBoard'||n.tag==='vmsBoard'||n.tag==='vmsGroup','signal boards and variable message signs (1.8): not simulated'],
 [n=>n.tag==='signalGroup','signal groups: not simulated'],
 [n=>n.tag==='boundary','junction boundary (1.8): not used, the outline is built from the incoming roads'],
 [n=>n.tag==='elevationGrid','junction elevation grid (1.8): not simulated'],
 [n=>n.tag==='crossPath','junction cross paths (1.8): not simulated'],
 [n=>n.tag==='junctionGroup','junction groups: not used'],
  [(n,p)=>n.tag==='junction'&&n.attrs.type==='crossing','junction type crossing (1.8): read as a junction, crossing behaviour not simulated'],
 [(n,p)=>n.tag==='connection'&&n.attrs.type==='virtual','virtual connections (deprecated since 1.8): read as normal connections'],
 [n=>n.tag==='geometry'&&n.kids.some(k=>k.tag==='poly3'),'poly3 geometry (deprecated since 1.8): read and converted to an equal paramPoly3'],
]
function unsupported(root,notes){
 const hit=UNSUPPORTED.map(()=>0),stack=[[root,null]]
 let visited=0
 while(stack.length){
  const [n,p]=stack.pop()
  if(++visited>4e6)break
  for(let i=0;i<UNSUPPORTED.length;i++)if(UNSUPPORTED[i][0](n,p))hit[i]++
  for(const k of n.kids)stack.push([k,n])
 }
 const out=[]
 UNSUPPORTED.forEach((u,i)=>{if(hit[i])out.push(u[1]+(hit[i]>1?' ('+hit[i]+' places)':''))})
 if(notes.continuous)out.push('continuous objects (repeat distance 0: walls, guard rails): not built ('+notes.continuous+' places)')
 return out
}
// -------------------------------------------------------------- write
const ROAD_KNOWN=new Set(['id','name','length','junction','link','type','plan','elevation','superelevation','laneOffset','sections','objects','signals'])
const LANE_KNOWN=new Set(['id','type','width','marks','link','speed','height','material','level'])
const OBJ_KNOWN=new Set(['id','type','name','s','t','zOffset','hdg','length','width','height','radius'])
const SIG_KNOWN=new Set(['id','name','s','t','zOffset','dynamic','country','type','subtype','value','text','orientation'])
const JUN_KNOWN=new Set(['id','name','type','virtual','connections','controllers'])
const OBJECT_TYPES=new Set('none obstacle car pole tree vegetation barrier building parkingSpace patch railing trafficIsland crosswalk streetLamp gantry soundBarrier van bus trailer bike motorbike tram train pedestrian wind roadMark'.split(' '))
const LANE_TYPES=new Set('shoulder border driving stop none restricted parking median biking sidewalk curb exit entry onRamp offRamp connectingRamp slipLane walking bidirectional bus taxi HOV mwyEntry mwyExit special1 special2 special3 roadWorks tram rail'.split(' '))
const MARK_TYPES=new Set(['none','solid','broken','solid solid','solid broken','broken solid','broken broken','botts dots','grass','curb','custom','edge'])
const MARK_COLORS=new Set(['black','blue','green','red','white','yellow','orange','violet','standard'])
// Values that OpenDRIVE 1.8 and later added to the enumerations. Older files get the nearest value and the original in the extension data.
const NEW_LANE_TYPES=new Set(['shared'])
const NEW_OBJECT_TYPES=new Set(['roadSurface'])
const check=(v,name)=>{if(typeof v==='number'&&!Number.isFinite(v))throw Error('Cannot write '+name+': '+v+' is not finite');return v}
const unit=m=>m==null?undefined:check(m,'speed')
// ---- s along the curve: see arcmap.js. Maps only exist for roads with paramPoly3 or poly3 geometry.
export function roadMaps(source){
 const m=new Map()
 for(const r of source.roads??[]){if(!r.plan?.some(g=>g.kind==='param'||g.kind==='poly3'))continue;const M=roadMap(r.plan);if(!M.identity)m.set(String(r.id),M)}
 return m
}
// The road as the file shows it: every s in true arc length, geometry lengths true. arc keeps what is needed to read our own file back exactly.
function trueRoad(r,M){
 const F=forward(M),S=l=>M.toTrue(l),lists={}
 const mk=(segs,key,base,end,name)=>{if(!segs?.length)return segs;const o=mapSegments(segs,key,base,end,F);if(o.resampled)lists[name]=segs;return o.segments}
 const plan=r.plan.map((g,i)=>{
  const G=M.geoms[i];let q={...g,s:G.Ts,length:G.Tl}
  const L=g.length
  if(g.kind==='poly3'){q={...q,kind:'param',range:'normalized',au:0,bu:L,cu:0,du:0,av:g.a,bv:g.b*L,cv:g.c*L*L,dv:g.d*L*L*L};for(const k of ['a','b','c','d'])delete q[k]}
  else if(g.kind==='param'&&g.range==='arcLength'&&Math.abs(G.Tl-L)>1e-9){q={...q,range:'normalized',bu:g.bu*L,cu:g.cu*L*L,du:g.du*L*L*L,bv:g.bv*L,cv:g.cv*L*L,dv:g.dv*L*L*L}}
  return q
 })
 const sec=r.sections.map((sc,si)=>{
  const end=r.sections[si+1]?.s??r.length
  return {...sc,s:S(sc.s),lanes:sc.lanes.map(l=>({...l,
   width:mk(l.width,'sOffset',sc.s,end,'w'+si+':'+l.id),
   marks:(l.marks??[]).map(m=>({...m,sOffset:S(sc.s+m.sOffset)-S(sc.s)}))}))}
 })
 const road={...r,length:S(r.length),plan,type:(r.type??[]).map(t=>({...t,s:S(t.s)})),
  elevation:mk(r.elevation,'s',0,r.length,'elevation'),superelevation:mk(r.superelevation,'s',0,r.length,'superelevation'),laneOffset:mk(r.laneOffset,'s',0,r.length,'laneOffset'),
  sections:sec,objects:(r.objects??[]).map(o=>({...o,s:S(o.s)})),signals:(r.signals??[]).map(o=>({...o,s:S(o.s)}))}
 if(Array.isArray(r.bridge)&&r.bridge.length===2)road.bridge=r.bridge.map(S)
 const arc={plan:r.plan.map(g=>({...g})),length:r.length}
 if(Object.keys(lists).length)arc.lists=lists
 // exact positions, because s -> arc length -> s is only exact to about 1e-12
 arc.pos={o:(r.objects??[]).map(o=>o.s),g:(r.signals??[]).map(o=>o.s)}
 if(road.bridge)arc.bridge=r.bridge
 return {road,arc}
}
// Writes OpenDRIVE text of the version 1.9 (default), 1.8 or 1.7. Throws for numbers that are not finite.
// 1.8 and 1.9 files do not use what 1.8 deprecated: poly3 (written as the equal paramPoly3 in arc length), the type and level of the centre lane.
export function writeXodr(source,{date,version=XODR_DEFAULT}={}){
 if(!XODR_VERSIONS.includes(String(version)))throw Error('OpenDRIVE version '+version+' cannot be written, choose '+XODR_VERSIONS.join(', '))
 const minor=+String(version).split('.')[1],modern=minor>=8
 const laneOk=t=>LANE_TYPES.has(t)||(modern&&NEW_LANE_TYPES.has(t)),objOk=t=>OBJECT_TYPES.has(t)||(modern&&NEW_OBJECT_TYPES.has(t))
 if(!source||!Array.isArray(source.roads))throw Error('writeXodr needs a network source with roads')
 if(source.roads.length>LIMITS.roads)throw Error('More than '+LIMITS.roads+' roads')
const maps=roadMaps(source)
 const roads=source.roads.map(r0=>{
  const tr=maps.has(String(r0.id))?trueRoad(r0,maps.get(String(r0.id))):null,r=tr?tr.road:r0,arc=tr?tr.arc:null
  const ctx='road '+r.id
  const nodes=[]
  const link=[]
  for(const key of ['predecessor','successor']){
   const l=r.link?.[key];if(!l)continue
   link.push(el(key,{elementType:l.type,elementId:l.id,contactPoint:l.type==='road'?(l.contact??'start'):undefined}))
  }
  const road=el('road',{name:r.name??'',length:check(r.length,ctx+' length'),id:r.id,junction:r.junction??'-1',rule:'RHT'},[
   link.length?el('link',{},link):null,
   ...(r.type??[]).map(t=>el('type',{s:t.s,type:t.type??'town'},t.speed!=null?[el('speed',{max:unit(t.speed),unit:'m/s'})]:null)),
   el('planView',{},r.plan.map(g=>{
    const a={s:check(g.s,ctx),x:check(g.x,ctx),y:check(g.y,ctx),hdg:check(g.hdg,ctx),length:check(g.length,ctx)}
    let k
    if(g.kind==='line')k=el('line')
    else if(g.kind==='arc')k=el('arc',{curvature:check(g.k,ctx)})
    else if(g.kind==='spiral')k=el('spiral',{curvStart:check(g.k0,ctx),curvEnd:check(g.k1,ctx)})
    else if(g.kind==='poly3'&&modern)k=el('paramPoly3',{aU:0,bU:1,cU:0,dU:0,aV:check(g.a,ctx),bV:check(g.b,ctx),cV:check(g.c,ctx),dV:check(g.d,ctx),pRange:'arcLength'})
    else if(g.kind==='poly3')k=el('poly3',{a:check(g.a,ctx),b:check(g.b,ctx),c:check(g.c,ctx),d:check(g.d,ctx)})
    else if(g.kind==='param')k=el('paramPoly3',{aU:check(g.au,ctx),bU:check(g.bu,ctx),cU:check(g.cu,ctx),dU:check(g.du,ctx),aV:check(g.av,ctx),bV:check(g.bv,ctx),cV:check(g.cv,ctx),dV:check(g.dv,ctx),pRange:g.range==='arcLength'?'arcLength':'normalized'})
    else throw Error('Road '+r.id+': unknown geometry kind "'+g.kind+'"')
    return el('geometry',a,[k])
   })),
   el('elevationProfile',{},(r.elevation??[]).map(e=>el('elevation',{s:check(e.s,ctx),a:check(e.a,ctx),b:check(e.b,ctx),c:check(e.c,ctx),d:check(e.d,ctx)}))),
   (r.superelevation?.length)?el('lateralProfile',{},r.superelevation.map(e=>el('superelevation',{s:check(e.s,ctx),a:check(e.a,ctx),b:check(e.b,ctx),c:check(e.c,ctx),d:check(e.d,ctx)}))):null,
   el('lanes',{},[
    ...(r.laneOffset??[]).map(e=>el('laneOffset',{s:check(e.s,ctx),a:check(e.a,ctx),b:check(e.b,ctx),c:check(e.c,ctx),d:check(e.d,ctx)})),
    ...r.sections.map(sec=>{
     const lane=l=>{
      const kids=[]
      const ll=[];for(const key of ['predecessor','successor'])if(l.link?.[key]!=null)ll.push(el(key,{id:l.link[key]}))
      if(ll.length)kids.push(el('link',{},ll))
      for(const w of l.width??[])kids.push(el('width',{sOffset:check(w.sOffset,ctx),a:check(w.a,ctx),b:check(w.b,ctx),c:check(w.c,ctx),d:check(w.d,ctx)}))
      for(const m of l.marks??[])kids.push(el('roadMark',{sOffset:check(m.sOffset,ctx),type:MARK_TYPES.has(m.type)?m.type:'solid',weight:m.weight==='bold'?'bold':'standard',color:MARK_COLORS.has(m.color)&&(modern||m.color!=='black')?m.color:'standard',width:check(m.width??.12,ctx),laneChange:'none'}))
      if(l.material)kids.push(el('material',{sOffset:0,surface:l.material,friction:.8,roughness:.01}))
      if(l.speed!=null)kids.push(el('speed',{sOffset:0,max:unit(l.speed),unit:'m/s'}))
      if(l.height)kids.push(el('height',{sOffset:0,inner:check(l.height,ctx),outer:check(l.height,ctx)}))
      let known=extras(l,LANE_KNOWN);if(!laneOk(l.type))(known??={}).type=l.type
      kids.push(ud('taniLane',known))
      if(modern&&l.id===0)return el('lane',{id:0},kids)
      return el('lane',{id:l.id,type:laneOk(l.type)?l.type:'none',level:l.level?'true':'false'},kids)
     }
     const side=f=>sec.lanes.filter(f).sort((a,b)=>Math.abs(a.id)-Math.abs(b.id))
     const left=side(l=>l.id>0).sort((a,b)=>b.id-a.id),center=sec.lanes.filter(l=>l.id===0),right=side(l=>l.id<0).sort((a,b)=>b.id-a.id)
     return el('laneSection',{s:check(sec.s,ctx)},[
      left.length?el('left',{},left.map(lane)):null,
      el('center',{},(center.length?center:[{id:0,type:'none',width:[],marks:[],link:{}}]).map(lane)),
      right.length?el('right',{},right.map(lane)):null
     ])
    })
   ]),
   (r.objects?.length)?el('objects',{},r.objects.map(o=>{
    let known=extras(o,OBJ_KNOWN);if(!objOk(o.type))(known??={}).type=o.type
    const t=objOk(o.type)?o.type:'none'
    const rad=o.radius>0
    return el('object',{id:o.id,name:o.name??'',type:t,s:check(o.s,ctx),t:check(o.t,ctx),zOffset:check(o.zOffset??0,ctx),hdg:check(o.hdg??0,ctx),pitch:0,roll:0,orientation:'none',
     radius:rad?check(o.radius,ctx):undefined,length:rad?undefined:check(o.length??0,ctx),width:rad?undefined:check(o.width??0,ctx),height:o.height==null?undefined:check(o.height,ctx)},[ud('taniObject',known)])
   })):null,
   (r.signals?.length)?el('signals',{},r.signals.map(s=>el('signal',{s:check(s.s,ctx),t:check(s.t,ctx),id:s.id,name:s.name??'',dynamic:s.dynamic?'yes':'no',orientation:['+','-','none'].includes(s.orientation)?s.orientation:'+',zOffset:check(s.zOffset??0,ctx),country:s.country||undefined,type:String(s.type??'-1'),subtype:String(s.subtype??'-1'),value:check(s.value??-1,ctx),text:s.text||undefined},[ud('taniSignal',extras(s,SIG_KNOWN))]))):null,
   ud('taniRoad',extras(r,ROAD_KNOWN)),
   ud('taniArc',arc)
  ])
  return road
 })
 const controllers=(source.controllers??[]).map(c=>el('controller',{id:c.id,name:c.name,sequence:c.sequence},(c.controls??[]).map(k=>el('control',{signalId:k.signalId,type:k.type}))))
 const junctions=(source.junctions??[]).map(j=>{
  const direct=j.type==='direct'
  return el('junction',{name:j.name??'',id:j.id,type:j.type??(j.virtual?'virtual':'default')},[
   ...(j.connections??[]).map(c=>el('connection',{id:c.id,incomingRoad:c.incoming,[direct?'linkedRoad':'connectingRoad']:c.connecting,contactPoint:c.contact==='end'?'end':'start'},(c.links??[]).map(l=>el('laneLink',{from:l.from,to:l.to})))),
   ...(j.controllers??[]).map(c=>el('controller',{id:c.id,type:c.type,sequence:c.sequence})),
   ud('taniJunction',extras(j,JUN_KNOWN))
  ])
 })
 const net={origin:source.origin??{x:0,z:0},name:source.name}
 for(const k of Object.keys(source))if(!['roads','junctions','controllers','origin','name','warnings'].includes(k))net[k]=source[k]
 const head=el('header',{revMajor:1,revMinor:minor,name:source.name??'',version:'1',date:date??'2026-01-01T00:00:00',vendor:'TaniWorld'},[ud('taniNet',net)])
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+xml(el('OpenDRIVE',{},[head,...roads,...controllers,...junctions]))
}
// Quick geometry facts used by the editor and the tests.
export function bounds(source){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
 for(const r of source.roads)for(const g of r.plan){
  for(const [x,y] of [[g.x,g.y],[g.x+g.length*Math.cos(g.hdg),g.y+g.length*Math.sin(g.hdg)]]){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 }
 return Number.isFinite(x0)?{x0,y0,x1,y1}:{x0:-100,y0:-100,x1:100,y1:100}
}