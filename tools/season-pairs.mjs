// Static renderer comparisons. No optical flow or invented intermediate views.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const views=[
 ['market','Central Boulevard','Autumn canopy, dappled light and asphalt albedo'],
 ['kerb','Intersection','Municipal bins, lamp-post banners and pedestrian space'],
 ['central','Summer','The same traffic and front camera on a clear day'],
 ['ice','A6 warning','Winter branches and roadside ice warnings'],
 ['clear','A6 horizon','Clear-sky gradient, steel rails and road aggregate'],
 ['pass','Vineyards','Slope vegetation and sunlit stone'],
 ['avenue','Night crossing','Warm light under street lamps and low cloud'],
 ['crossing','Signals','Sparser occupied windows and a warmer headlamp beam'],
 ['bridge','Under the deck','Compare cool overhead lights against the city sky'],
 ['rain','Rain','Wet paving and street lighting through rain'],
 ['powder','Snow in the vineyards','Compacted slush, snow cover and deeper haze'],
 ['motorway','Winter on A6','Bare branches and wheel paths'],
 ['snow','Snow in the city','Paint under snow, curb edges and slush']
]
const root='evidence/light-'
const [a,b]=await Promise.all([26,28].map(async n=>JSON.parse(await readFile(root+n+'.json','utf8'))))
let ass='[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 752\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Effect, Encoding\n'
function style(k,s,c,b){return 'Style: '+k+',Segoe UI,'+s+',&H00'+c+',&H00FFFFFF,&H00000000,&H00000000,'+b+',0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n'}
ass=ass.replace('MarginV, Effect, Encoding','MarginV, Encoding')+style('title',41,'FFF8F3',-1)+style('sub',28,'E6D6C8',0)+style('stamp',27,'C3EE72',-1)+'[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
const time=i=>'0:00:'+String(i*3).padStart(2,'0')+'.00'
for(const [i,[key,label,note]] of views.entries()){
 const before=a.frames.find(f=>f.key===key),after=b.frames.find(f=>f.key===key)
 for(const k of ['tick','w','h','x','z','cam','weather'])assert.deepEqual(before[k],after[k])
 const tag=(style,x,y,text)=>'Dialogue: 0,'+time(i)+','+time(i+1)+','+style+',,0,0,0,,{\\pos('+x+','+y+')}'+text+'\n'
 ass+=tag('title',36,24,label)+tag('sub',1444,33,'TaniWorld    /    Matched renders     '+String(i+1).padStart(2,'0')+'   /   13')
 ass+=tag('stamp',36,662,'0.26     BEFORE')+tag('stamp',994,662,'0.29.1    REVISED')
 ass+=tag('sub',36,702,note)+tag('sub',1438,702,'Balanced    ·    Physics tick '+after.tick)
}
await writeFile('season-comparison.ass',ass)
const args=['-v','error','-y','-f','image2pipe','-framerate','2/3','-vcodec','mjpeg','-i','pipe:0','-an','-vf','scale=960:540:flags=lanczos,tile=2x1:nb_frames=2,pad=1920:752:0:100:0x10191f,fps=24,ass=season-comparison.ass','-c:v','libx264','-preset','veryfast','-threads','3','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-season-pairs.mp4']
const ff=spawn('ffmpeg',args,{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
for(const [key] of views)for(const version of [26,28]){
 if(!ff.stdin.write(await readFile(root+version+'-'+key+'.jpg')))await once(ff.stdin,'drain')
}
ff.stdin.end()
assert.equal((await done)[0],0)

