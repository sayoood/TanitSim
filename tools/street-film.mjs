// Static renderer comparisons. No optical flow or invented intermediate views.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const views=[
 ['report','Central Boulevard','Same traffic and camera at the reported stop'],
 ['crossing','Market approach','Compare the road texture, seams and worn white paint'],
 ['ramp','Crossing detail','Lowered corners, tactile paving and a curved curb'],
 ['signal','Traffic signals','Visors, lens falloff and filtered LED pattern'],
 ['lane','Lane surface','Scan-based material with local dashcam texture variation'],
 ['wet','Wet approach','Observe the edge of the low beam on the road'],
 ['night','Night approach','Check parked cars, glare and the reach of the lights'],
 ['promenade','Palm Promenade','Review the effects of the shared surface shader'],
 ['circle','Orchard Circle','Compare the approaching lane and roundabout'],
 ['a6','A6','Check the material at highway viewing distance'],
 ['country','Vineyard road','Look for texture repetition beyond the city']
]
const root='evidence/street-'
const [a,b]=await Promise.all([22,23].map(async n=>JSON.parse(await readFile(root+n+'.json','utf8'))))
let ass='[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 752\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Effect, Encoding\n'
function style(k,s,c,b){return 'Style: '+k+',Segoe UI,'+s+',&H00'+c+',&H00FFFFFF,&H00000000,&H00000000,'+b+',0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n'}
ass=ass.replace('MarginV, Effect, Encoding','MarginV, Encoding')+style('title',41,'FFF8F3',-1)+style('sub',28,'E6D6C8',0)+style('stamp',27,'C3EE72',-1)+'[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
const time=i=>'0:00:'+String(i*3).padStart(2,'0')+'.00'
for(const [i,[key,label,note]] of views.entries()){
 const before=a.frames.find(f=>f.key===key),after=b.frames.find(f=>f.key===key)
 for(const k of ['tick','w','h','x','z','cam'])assert.deepEqual(before[k],after[k])
 const tag=(style,x,y,text)=>'Dialogue: 0,'+time(i)+','+time(i+1)+','+style+',,0,0,0,,{\\pos('+x+','+y+')}'+text+'\n'
 ass+=tag('title',36,24,label)+tag('sub',1444,33,'TaniWorld    /    Matched renders     '+String(i+1).padStart(2,'0')+'   /   11')
 ass+=tag('stamp',36,662,'0.22     BEFORE')+tag('stamp',994,662,'0.23     REVISED')
 ass+=tag('sub',36,702,note)+tag('sub',1438,702,'Balanced    ·    Physics tick '+after.tick)
}
await writeFile('street-comparison.ass',ass)
const args=['-v','error','-y','-f','image2pipe','-framerate','2/3','-vcodec','mjpeg','-i','pipe:0','-an','-vf','scale=960:540:flags=lanczos,tile=2x1:nb_frames=2,pad=1920:752:0:100:0x10191f,fps=24,ass=street-comparison.ass','-c:v','libx264','-preset','veryfast','-threads','3','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-streets.mp4']
const ff=spawn('ffmpeg',args,{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
for(const [key] of views)for(const version of [22,23]){
 if(!ff.stdin.write(await readFile(root+version+'-'+key+'.jpg')))await once(ff.stdin,'drain')
}
ff.stdin.end()
assert.equal((await done)[0],0)

