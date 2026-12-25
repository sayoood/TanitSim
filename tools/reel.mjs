// Edited excerpts from actual browser recordings and replay. No frame
// synthesis. The lower strip identifies the source and what is measured.
import {spawn} from 'node:child_process'
import {writeFile,mkdir} from 'node:fs/promises'
import {once} from 'node:events'
import {resolve} from 'node:path'
const shots=[
 ['daylight',7,4,'Museum Turn','Low sun, directional shadows and approximate light shafts'],
 ['frontage',15.3,5,'Shopping streets','Pedestrians, intersections and shopfronts along the connector'],
 ['promenade',1,5,'Palm Promenade','Transit corridor with overhead walkways and scheduled stops'],
 ['challenges',15.1,4,'East Works','Construction vehicles and a temporary lane closure'],
 ['circle',1,5,'Orchard Circle','Three route choices and independent circulating traffic'],
 ['freight',7.4,5,'Freight Pass','Traffic evaluates the rear gap before overtaking a truck'],
 ['pair',3.3,5,'Controlled comparison','The same approach, then continued acceleration or early braking'],
 ['valley',7.3,4,'Les Vignes','Ten vineyard parcels, seasonal foliage and guideposts'],
 ['valley',17.5,4,'Meadow Valley','Autumn color and low-angle illumination'],
 ['valley',36.6,4,'Winter','Exposed trellises, snow and recent tire tracks'],
 ['windshield',5.2,4,'Wet windshield','Wiping and refracted droplets appear in the cabin view only'],
 ['windshield',35.3,4,'Central Boulevard','Night traffic and wet pavement'],
 ['calibrated',3,4,'Camera calibration','Matched poses with pinhole and calibrated lens projections'],
 ['visibility',8,5,'Pixel inspection','Replay includes camera depth and visible actor IDs'],
 ['REFe-canal-calibrated-visibility',3,6,'Native REFe C1','Four calibrated inputs at simulation speed. The model ran at 0.073x real time.'],
 ['REFe-circle-calibrated-curb-next',5,6,'Orchard Circle failure','Native REFe C1 attempted a curb crossing at 25.32 simulated seconds.'],
 ['contact',22,4,'Contact review','The inspector shows the tested vehicle footprint and curb geometry.'],
 ['REFe-shadow',2,5,'Manual drive with shadow inference','Only keyboard requests were applied. Live responses arrived late.'],
 ['REFe-shadow',21,6,'Offline command comparison','Three navigation commands on the same recorded inputs. White follows the driven path.']
]
const test=process.argv.includes('--test')
const root='.evidence-edit'
await mkdir(root,{recursive:true})
const run=async args=>{
 const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{windowsHide:true,stdio:['ignore','ignore','inherit']})
 const [code]=await once(p,'exit')
 if(code)throw Error('ffmpeg '+code)
}
let timeline=[],files=[],time=0
for(const [i,[name,start,duration,title,detail]] of shots.entries()){
 const stem=name.startsWith('REFe-')?name:'TaniWorld-'+name
 const n=String(i+1).padStart(2,'0'),f=n+'.mp4'
 if(process.argv.includes('--prepare')&&name==='REFe-shadow')break
 const path='evidence/'+stem+'.mp4'
 const text=(s,x,y,sz,c,bold=false)=>"drawtext=fontfile='C\\:/Windows/Fonts/"+(bold?'segoeuib':'segoeui')+".ttf':text='"+s+"':x="+x+":y="+y+":fontsize="+sz+":fontcolor="+c
 const vf=['fps=30','scale=1600:900:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos','setsar=1','pad=1600:1000:(ow-iw)/2:(900-ih)/2:color=0x0a1419',
  'drawbox=x=0:y=900:w=iw:h=2:color=0x28444c:t=fill',
  'drawbox=x=0:y=900:w='+Math.round(1600*(i+1)/shots.length)+':h=2:color=0x69e2c5:t=fill',
  text('TANIWORLD',33,923,19,'0x75e6c6',true),text(n+'   /   '+shots.length,33,952,19,'0xb4c6cf'),
  'drawbox=x=194:y=924:w=2:h=52:color=0x334a54:t=fill',
  text(title,226,917,28,'white',true),text(detail,227,956,20,'0xc0d0d5')].join(',')
 if(test){
  await run(['-ss',String(start),'-i',path,'-vf',vf,'-frames:v','1','-q:v','2','caption.jpg'])
  break
 }
 if(!process.argv.includes('--finish')||name==='REFe-shadow')await run(['-ss',String(start),'-threads','2','-i',path,'-an','-t',String(duration),'-vf',vf,'-filter_threads','2','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',resolve(root,f)])
 files.push("file '"+f+"'");timeline.push({time,start,duration,path,title,detail});time+=duration
 console.log(n,title,time)
}
if(!test&&!process.argv.includes('--prepare')){
 const list=resolve(root,'edit.txt')
 await writeFile(list,files.join('\n')+'\n')
 await run(['-f','concat','-safe','1','-i',list,'-an','-c','copy','-movflags','+faststart','evidence/TaniWorld-review.mp4'])
 await writeFile('evidence/review-shots.json',JSON.stringify(timeline,null,2))
}
