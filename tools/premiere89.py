"""Edit real browser sequences and archive excerpts, keeping simulation time."""
import subprocess as sp, json,sys,textwrap,os,math
from pathlib import Path
import numpy as np
tour='--tour' in sys.argv
extended='--extended' in sys.argv or tour
if tour:from program104 import show,chapters,chapter,offset
elif extended:from program93 import show,chapters,chapter,offset
else:from program89 import show,chapters,chapter,offset
out=Path('cuts104' if tour else 'cuts93' if extended else 'cuts89')
film='evidence/TaniWorld-Business' if tour else 'evidence/TaniWorld-Edition' if extended else 'evidence/TaniWorld-Showcase'
out.mkdir(exist_ok=True)
def cmd(*args):
 sp.run(['ffmpeg','-hide_banner','-loglevel','error','-y',*map(str,args)],check=True)
def stamp(t):
 h=int(round(t*100))
 return f'{h//360000}:{h//6000%60:02d}:{h//100%60:02d}.{h%100:02d}'
def bgr(color):return color[4:]+color[2:4]+color[:2]
mint='65F1D2';white='FAFCFF';soft='CFDFE8';dim='80A6AD';ink='09141C'
def titles(i):
 name,src,d,style,headline,sub=show[i]
 chapter_id=chapter(i);num=list(chapters).index(chapter_id)+1
 s=['[Script Info]','ScriptType: v4.00+','PlayResX: 1920','PlayResY: 1080','WrapStyle: 2','ScaledBorderAndShadow: yes','YCbCr Matrix: TV.709','[V4+ Styles]',
 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
 'Style: Main,Segoe UI,40,&HFFFFFF,&HFFFFFF,&H000000,&H000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
 '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
 def item(pos,msg,size=32,color=white,bold=False,t=.06,end=None,align=7,space=0,slide=0,fx='',vector=False):
  x,y=pos
  tag=(rf'\move({x},{y+slide},{x},{y},0,490)' if slide else rf'\pos({x},{y})')
  tag+=rf'\an{align}\fad(300,290)\fs{size}\c&H{bgr(color)}&\b{int(bold)}\fsp{space}'+fx
  s.append(f'Dialogue: {1 if vector else 3},{stamp(t)},{stamp(end if end!=None else d-.06)},Main,,0,0,0,,{{{tag}}}{msg}')
 def poly(x,y,p,c=mint,k=1,**kw):
  path=' '.join(('m ' if j==0 else 'l ')+str(round(u*k))+' '+str(round(v*k)) for j,(u,v) in enumerate(p))
  item((x,y),path,20,c,fx=r'\p1',vector=True,**kw)
 def rule(x,y,w,h,c=mint,**kw):
  poly(x,y,[(0,0),(w,0),(w,h),(0,h)],c,**kw)
 def mark(x,y,k=1,**kw):
  for a in [[(4,0),(41,0),(37,7.5),(0,7.5)],[(14,11),(22,11),(12,31),(3,31)],[(25,11),(33,11),(39,31),(31,31)]]:
   u=min(t[0] for t in a);v=min(t[1] for t in a)
   poly(x+round(k*u),y+round(k*v),[(q-u,r-v) for q,r in a],mint,k,**kw)
 badge=f'{num:02d}   /   '+chapters[chapter_id].upper()
 if style=='credits':
  mark(905,222,2.7)
  item((960,391),'TaniWorld',72,white,True,.08,align=8)
  for j,m in enumerate(['Driving footage and original sound   /   TaniWorld simulator','Campus scan   /   UCLA-VAIL · SidewalkBench (MIT)     •     Materials   /   Poly Haven (CC0)','Car Concept adapted from Eric Chadwick · Darmstadt Graphics Group (CC BY 4.0)','Interface and trial footage includes earlier builds. Model trials run on simulation time.']):
   item((960,540+62*j),m,33,mint if j==0 else soft,align=8)
 elif style in ['title','end']:
  t=.38 if style=='title' else 3.05
  last=6.9 if style=='title' else 9.42
  mark(878,292,4,t=t,end=last)
  item((960,436),headline,152,white,True,t+.15,last,8,-4,19)
  item((960,635),sub,48,mint,False,t+.52,last,8,1,12)
  if style=='end':item((960,905),'BROWSER SIMULATION     /     SENSOR DATA     /     CLOSED-LOOP TESTING',24,soft,True,4.1,last,8,3)
 elif style=='wide':
  mark(83,68,1.04)
  item((142,65),'TaniWorld',35,white,True,fx=r'\bord1\3a&HAA&')
  item((1828,73),badge,28,white,True,align=9,space=2,fx=r'\bord1\3a&HAA&')
  t=.19
  rule(92,806,78,6,t=t)
  item((87,829),headline,83,white,True,t+.08,space=-1,slide=16)
  item((91,945),sub,40,soft,False,t+.31,slide=12)
  if name=='city':item((1828,1003),'SCAN     /     UCLA-VAIL  ·  SIDEWALKBENCH',23,mint,True,align=9,space=2)
  if name=='wipe':item((1828,1003),'SIMULATED AUDIO     /     CABIN',23,mint,True,align=9,space=2)
 elif style=='desk':
  mark(71,81,1.2)
  item((140,78),'TaniWorld',39,white,True)
  item((70,273),badge,24,mint,True,space=1)
  rule(72,327,68,5)
  lines=textwrap.wrap(headline,15,break_long_words=False)
  for j,m in enumerate(lines):item((68,362+74*j),m,67,white,True,.23,space=-1,slide=15)
  for j,m in enumerate(textwrap.wrap(sub,26,break_long_words=False)):
   item((72,397+74*len(lines)+j*46),m,36,soft,False,.45+j*.052,slide=9)
  rule(72,930,340,2,'29434B')
  item((72,952),('RECORDED DRIVE' if tour and 40<=i<=43 else 'SIMULATOR INTERFACE'),23,dim,True,space=2)
 elif style=='band':
  item((82,859),headline,61,white,True,.12,space=-1,slide=9)
  item((84,949),sub,35,soft,False,.32,slide=8)
  item((1834,881),badge,23,mint,True,align=9,space=2)
  rule(84,831,1752,2,'213C47')
  rule(84,831,78,4,mint)
  if 26<=i<=32:item((1834,1006),'ARCHIVED TRIAL    /    SIMULATION CLOCK',22,dim,True,align=9,space=1)
 elif style=='maps':
  mark(82,73)
  item((142,70),badge,28,mint,True,space=2)
  item((79,146),headline,71,white,True,.19,slide=14)
  for k,key in enumerate(['RGB    /    FRONT','DEPTH    /    LOG SCALE','INSTANCE    /    ACTOR ID']):
   x=81+k*595
   item((x,325),key,25,mint,True,.3+.1*k,space=1)
  item((81,786),sub,45,white,True,.55,slide=9)
  item((81,882),'3DGS CITY     /     640 × 360     /     16-BIT DEPTH AND INSTANCE MAPS',26,dim,True,.8,space=2)
 path=out/f'slide{i:02}.ass'
 path.write_text('\n'.join(s)+'\n',encoding='utf-8')
 return path
def mask(style):
 f=out/(style+'.rgba')
 if not f.exists():
  y,x=np.mgrid[0:1080,0:1920]/np.array([1079,1919])[:,None,None]
  a=np.zeros((1080,1920,4),dtype='uint8')
  a[:,:,:3]=[4,12,19]
  if style=='wide':
   v=np.clip((y-.54)/.45,0,1)
   opacity=.89*v*v*(3-2*v)+.51*np.maximum(0,1-y/.24)**2
  else:opacity=.59+.22*((x-.5)**2+(y-.5)**2)
  a[:,:,3]=np.clip(opacity*255,0,255)
  a.tofile(f)
 return f
def edit(i):
 name,start,d,style,headline,sub=show[i]
 dest=out/f'edit{i:02}.mp4'
 source=Path('evidence')/(name[1:]+'.mp4') if name.startswith('@') else out/(name if name.endswith('.png') else name+'.mp4')
 if extended and (i<33 or i>=(48 if tour else 40)) and not name.startswith('@'):source=Path('cuts89')/source.name
 args=['-ss',start] if not name.endswith('.png') else ['-loop','1','-framerate','30']
 args+=['-i',source]
 step='fps=30,setsar=1,trim=end_frame='+str(d*30)+',setpts=N/30/TB'
 if style=='credits':
  graph=f'[0:v]{step},drawbox=x=0:y=0:w=iw:h=ih:c=0x09141C:t=fill[v];'
 elif style in ['wide','title','end']:
  args+=['-f','rawvideo','-pix_fmt','rgba','-s','1920x1080','-i',mask(style)]
  graph='[0:v]'+step+',scale=1920:1080:flags=lanczos[base];[base][1:v]overlay=eof_action=repeat:format=yuv420[v];'
 elif style in ['desk','band']:
  w,h=(1352,760) if style=='desk' else (1840,784)
  x='514' if style=='desk' else '(ow-iw)/2'
  y='(oh-ih)/2' if style=='desk' else '22+(784-ih)/2'
  graph=f'[0:v]{step},scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,pad=1920:1080:{x}:{y}:color=0x09141C[v];'
 else:
  args+=['-ss',start,'-i',out/'maps.mp4','-ss',start,'-i',out/'objects.mp4']
  graph=''.join(f'[{j}:v]{step},scale=568:320[p{j}];' for j in range(3))+'[p0][p1][p2]xstack=inputs=3:layout=0_0|595_0|1190_0:fill=0x09141C,pad=1920:1080:80:394:color=0x09141C[v];'
 a=1.05 if i==0 else .32 if i in chapters else .12
 b=.42 if style=='credits' else 1 if style=='end' else .26 if i+1 in chapters else .10
 graph+=f'[v]setsar=1,ass={titles(i).as_posix()},fade=t=in:d={a},fade=t=out:st={d-b}:d={b},format=yuv420p[out]'
 cmd(*args,'-filter_complex_threads',4,'-filter_complex',graph,'-map','[out]','-an','-frames:v',d*30,'-c:v','h264_nvenc','-preset','p5','-rc','vbr','-cq',17,'-b:v','10M','-maxrate','23M','-bufsize','36M','-g',60,'-bf',2,'-movflags','+faststart',dest)
 frames=sp.check_output(['ffprobe','-v','error','-show_entries','stream=nb_frames','-of','csv=p=0',dest]).strip()
 if int(frames.split(b',')[0])!=30*d:raise ValueError((dest,frames))
 print(i,headline,flush=True)
def finish():
 (out/'queue.txt').write_text(''.join("file '"+('../cuts89/' if extended and j<33 else '../cuts93/' if tour and j<40 else '')+f"edit{j:02}.mp4'\n" for j in range(len(show))))
 (out/'chapters.txt').write_text(';FFMETADATA1\ntitle=TaniWorld | Driving simulation for autonomy teams\nartist=TaniWorld\n'+''.join(f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={1000*offset(i)}\nEND={1000*offset(j)}\ntitle={name}\n' for (i,name),j in zip(chapters.items(),list(chapters)[1:]+[len(show)])))
 cmd('-f','concat','-safe',0,'-i',out/'queue.txt','-i',out/'mix.wav','-i',out/'chapters.txt','-map','0:v','-map','1:a','-map_chapters',2,'-map_metadata',2,'-c:v','copy','-bsf:v','h264_metadata=sample_aspect_ratio=1/1','-aspect','16:9','-c:a','aac','-b:a','256k','-movflags','+faststart',film+'.mp4')
 cmd('-ss',3.8,'-i',film+'.mp4','-frames:v',1,'-q:v',1,'evidence/showcase104.jpg' if tour else 'evidence/showcase93.jpg' if extended else 'evidence/showcase89.jpg')
 cmd('-i',film+'.mp4','-map','0:v:0','-map','0:a:0','-map_chapters',0,'-map_metadata',0,'-vf','scale=1280:720:flags=lanczos','-c:v','h264_nvenc','-preset','p6','-b:v','2900k','-maxrate','4950k','-bufsize','7500k','-g',60,'-c:a','copy','-movflags','+faststart',film+'-720p.mp4')
if __name__=='__main__':
 if 'final' in sys.argv:finish()
 else:
  for i in [int(i) for i in sys.argv[1:] if i.isdecimal()] or range(40 if tour else 33 if extended else 0,len(show)):edit(i)
