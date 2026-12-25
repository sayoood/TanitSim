import {execFileSync} from 'node:child_process'
import {statSync} from 'node:fs'
// Generate mipmapped runtime inputs from the local CC0 diffuse maps.
for(const [id,file,size] of [
 ['tree_bark_03','wood',768],['leafy_grass','meadow',1024],['rocky_terrain_02','bank',1024],
 ['gravel_road','shoulder',768],['concrete_wall_009','viaduct',1024],['concrete_wall_005','forms',768],
 ['forrest_ground_01','litter',1024]]){
 const out='public/'+file+'.jpg'
 execFileSync('ffmpeg',['-v','error','-y','-i','references/materials/'+id+'_Diffuse.jpg','-vf','scale='+size+':-1:flags=lanczos','-q:v','3',out],{windowsHide:true})
 console.log(file,statSync(out).size)
}
