// Three sorts opaque draws by material id. GLTFLoader allocates those ids
// in completion order. Reissue materials once, in the manifest's order,
// without copying textures or geometries or changing the renderer sort.
export function orderPropMaterials(entries){
 const stable=new Map()
 for(const [,parts] of entries){
  if(!Array.isArray(parts))continue
  for(const part of parts){
   const original=part.material
   if(!stable.has(original))stable.set(original,original.clone())
   part.material=stable.get(original)
  }
 }
}
