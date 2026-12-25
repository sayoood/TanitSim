import {execFileSync as exec} from 'node:child_process'
import assert from 'node:assert/strict'
const out='evidence/TaniWorld-verge90.mp4'
const label=(x,y,size,color,text)=>"drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':fontcolor="+color+':fontsize='+size+':x='+x+':y='+y+':text='+text
const grid=['[0:v]crop=810:720:470:0[a]','[1:v]crop=810:720:470:0[b]',
 '[a][b]xstack=inputs=2:layout=0_0|826_0:fill=0x09141C,pad=1728:972:46:138:color=0x09141C,'+[
 label(46,45,24,'0x6CE8CB','TANIWORLD    /    ROADSIDE STUDY'),
 label(46,91,29,'white','Before     0.89.1'),
 label(872,91,29,'0x6CE8CB','Modelled verge     0.90.0'),
 label(46,896,26,'0xDEE8EB','Vineyard     /     Village     /     Night'),
 label(1300,896,23,'0xB4C4D0','SAME CAMERA   +   TRAJECTORY')
 ].join(',')+'[v]'].join(';')
exec('ffmpeg',['-hide_banner','-v','error','-y','-i','evidence/edge90-base.mp4','-i','evidence/edge90-field.mp4','-filter_complex',grid,'-map','[v]','-c:v','libx264','-preset','fast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out],{windowsHide:true})
const info=JSON.parse(exec('ffprobe',['-v','error','-show_streams','-of','json',out],{windowsHide:true})).streams[0]
assert.equal(+info.nb_frames,360)
assert.equal(+info.duration,15)
console.log(out,info.width,info.height,info.duration)
