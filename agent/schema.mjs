// A small JSON Schema checker (the parts of 2020-12 that the tools use). Its messages are written for a language model:
// they name the field, say what is allowed and, for a misspelt name, what was probably meant.
const kind=v=>v===null?'null':Array.isArray(v)?'array':Number.isInteger(v)?'integer':typeof v
const fits=(t,v)=>{const k=kind(v);return t===k||t==='number'&&k==='integer'}
export function distance(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){
  const next=[i]
  for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]!==b[j-1]))
  row=next
 }
 return row[b.length]
}
export function closest(word,list,most=3){
 const w=String(word).toLowerCase()
 return list.map(x=>{const y=String(x).toLowerCase();return [x,y===w?0:y.includes(w)||w.includes(y)?1:distance(w,y)]}).filter(([x,d])=>d<=Math.max(2,String(x).length*.45)).sort((a,b)=>a[1]-b[1]).slice(0,most).map(([x])=>x)
}
const show=v=>{const s=JSON.stringify(v);return s===undefined?'nothing':s.length>60?s.slice(0,57)+'...':s}
// Returns a list of messages, empty when the value is right. `root` resolves local references (#/$defs/...).
export function check(schema,value,path='',root=schema,depth=0){
 if(schema===true||schema===undefined)return []
 if(schema===false)return [(path||'value')+' is not allowed']
 if(depth>60)return [(path||'value')+' is nested too deeply']
 const at=path||'the arguments',out=[],deeper=(s,v,p)=>check(s,v,p,root,depth+1)
 if(schema.$ref){
  if(!schema.$ref.startsWith('#/'))return ['Only local references are resolved, not '+schema.$ref]
  const target=schema.$ref.slice(2).split('/').reduce((o,k)=>o?.[k.replace(/~1/g,'/').replace(/~0/g,'~')],root)
  if(!target)return ['Unknown reference '+schema.$ref]
  out.push(...deeper(target,value,path))
 }
 if(schema.const!==undefined&&JSON.stringify(schema.const)!==JSON.stringify(value))out.push(at+' must be '+show(schema.const))
 if(schema.enum&&!schema.enum.some(x=>x===value)){
  const near=typeof value==='string'?closest(value,schema.enum.filter(x=>typeof x==='string')):[]
  return [...out,at+' must be one of '+schema.enum.map(show).join(', ')+', not '+show(value)+(near.length?'. Did you mean '+show(near[0])+'?':'')]
 }
 if(schema.type){
  const types=[].concat(schema.type)
  if(!types.some(t=>fits(t,value)))return [...out,at+' must be '+types.join(' or ')+', not '+show(value)]
 }
 for(const [word,need] of [['anyOf',n=>n>0],['oneOf',n=>n===1]])if(schema[word]){
  const tries=schema[word].map(s=>deeper(s,value,path)),n=tries.filter(t=>!t.length).length
  if(!need(n)){const best=tries.slice().sort((a,b)=>a.length-b.length)[0];out.push(...(best.length?best:[at+' fits more than one form']))}
 }
 for(const s of schema.allOf??[])out.push(...deeper(s,value,path))
 if(typeof value==='number'){
  if(schema.minimum!==undefined&&value<schema.minimum)out.push(at+' must be at least '+schema.minimum+', not '+value)
  if(schema.maximum!==undefined&&value>schema.maximum)out.push(at+' must be at most '+schema.maximum+', not '+value)
 }
 if(typeof value==='string'){
  if(schema.maxLength!==undefined&&value.length>schema.maxLength)out.push(at+' is too long: '+value.length+' characters, at most '+schema.maxLength)
  if(schema.minLength!==undefined&&value.length<schema.minLength)out.push(at+' is too short, at least '+schema.minLength+' characters')
  if(schema.pattern&&!new RegExp(schema.pattern,'u').test(value))out.push(at+' does not have the form '+schema.pattern+': '+show(value))
 }
 if(Array.isArray(value)){
  if(schema.minItems!==undefined&&value.length<schema.minItems)out.push(at+' needs at least '+schema.minItems+' entries')
  if(schema.maxItems!==undefined&&value.length>schema.maxItems)out.push(at+' has '+value.length+' entries, at most '+schema.maxItems)
  if(schema.items)value.forEach((v,i)=>out.push(...deeper(schema.items,v,path+'['+i+']')))
 }
 if(kind(value)==='object'){
  const props=schema.properties??{},names=Object.keys(props)
  for(const k of schema.required??[])if(value[k]===undefined)out.push((path?path+'.':'')+k+' is missing'+(props[k]?.description?' ('+props[k].description.split('. ')[0]+')':''))
  for(const [k,v] of Object.entries(value)){
   if(v===undefined)continue
   if(props[k])out.push(...deeper(props[k],v,(path?path+'.':'')+k))
   else if(schema.additionalProperties===false){const near=closest(k,names);out.push('Unknown field '+(path?path+'.':'')+k+(near.length?'. Did you mean '+near[0]+'?':'. Known: '+names.join(', ')))}
   else if(schema.additionalProperties&&typeof schema.additionalProperties==='object')out.push(...deeper(schema.additionalProperties,v,(path?path+'.':'')+k))
  }
 }
 return out
}
// Fills in the defaults of the schema, one level of objects deep.
export function defaults(schema,value={}){
 const out={...value}
 for(const [k,p] of Object.entries(schema.properties??{}))if(out[k]===undefined&&p.default!==undefined)out[k]=structuredClone(p.default)
 return out
}
