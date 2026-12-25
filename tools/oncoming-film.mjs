// Compare the two real camera streams up to each run's own last frame.
import {spawnSync} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const captions=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 800
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: title,Segoe UI,42,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: note,Segoe UI,29,&H00DACDBB,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: accent,Segoe UI,30,&H00C9EE6B,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:22.10,title,,0,0,0,,{\pos(36,25)}Orchard Circle     /     REFe C1    ·    Native FP32
Dialogue: 0,0:00:00.00,0:00:22.10,note,,0,0,0,,{\pos(1340,34)}Recorded front camera    ·    10 Hz sim time
Dialogue: 0,0:00:00.00,0:00:22.10,accent,,0,0,0,,{\pos(36,100)}A    /    Reference traffic
Dialogue: 0,0:00:00.00,0:00:22.10,accent,,0,0,0,,{\pos(996,100)}B    /    Experimental oncoming response
Dialogue: 0,0:00:00.00,0:00:15.80,note,,0,0,0,,{\pos(36,725)}Both drives use smooth rolling resistance and a first-exit command. The simulator pilot is off.
Dialogue: 0,0:00:15.80,0:00:22.10,title,,0,0,0,,{\pos(122,341)}Contact with vehicle 9
Dialogue: 0,0:00:15.80,0:00:22.10,note,,0,0,0,,{\pos(122,419)}Recording ended at tick 946    ·    15.77 s
Dialogue: 0,0:00:15.80,0:00:22.10,note,,0,0,0,,{\pos(122,469)}43.20 m driven    ·    Two forced traffic stops
Dialogue: 0,0:00:15.80,0:00:22.10,note,,0,0,0,,{\pos(996,725)}At 22 s    ·    No contact    ·    Still 156 m short of destination
`
await writeFile('oncoming.ass',captions)
const prefix='evidence/REFe-nav-2-11-'
const render=spawnSync('ffmpeg',['-v','error','-y','-i',prefix+'smooth.mp4','-i',prefix+'oncoming.mp4','-filter_complex',
 '[0]crop=1184:696:48:84,scale=920:540,tpad=stop_mode=add:stop_duration=6.3:color=0x17262c,pad=960:540:20:0:0x10191f[left];[1]crop=1184:696:48:84,scale=920:540,pad=960:540:20:0:0x10191f[right];[left][right]hstack=inputs=2:shortest=1,pad=1920:800:0:148:0x10191f,setsar=1,ass=oncoming.ass','-c:v','libx264','-preset','veryfast','-threads','3','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-oncoming.mp4'],{stdio:'inherit',windowsHide:true})
assert.equal(render.status,0)
