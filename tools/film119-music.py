"""Original music for the film of the real drives, as long as its cut, by the instruments of film111.py (104 beats per minute, E minor).

python film119-music.py <marks .json of film119.py> <silent .mp4> <out .mp4> [ffmpeg video options]
"""
import sys,os,json,subprocess,tempfile,shutil
marks,silent,out,*video=sys.argv[1:]; q=json.load(open(marks)); M=q['marks']; END=q['seconds']; here=os.path.dirname(os.path.abspath(__file__))
# chapter of a shot (a change brings a rise and a low hit) and how full the music is
CH={'title':('a',.35),'film':('a',.45),'replay':('b',.62),'replay-city':('b',.7),'leave':('c',.4),'before':('c',.62),'clay':('c',.68),'street':('c',.74),'finished':('d',.8),'above-c':('d',.85),'chase-v':('d',.9),'chase-c':('d',.95),'back-city':('d',.85),
 'wheel':('e',.45),'nord':('e',.86),'west':('e',.9),'ost':('e',.95),'light':('f',.45),'sun':('f',.72),'looks-v':('f',.8),'looks-c':('f',.85),'night':('f',.58),'snow':('f',.62),'rain':('f',.7),'nightback':('f',.6),'paint':('g',.88),'vary':('g',.95),'vary-c':('g',1.),
 'cameras':('h',.7),'numbers':('h',.6),'limits':('h',.4),'end':('i',.35)}
folder=tempfile.mkdtemp(prefix='music119-')
try:
    json.dump([dict(id=CH.get(n,('d',.7))[0]+str(i),seconds=(M[i+1][1] if i+1<len(M) else END)-t,sound=[CH.get(n,('d',.7))[1],0,1.]) for i,(n,t) in enumerate(M)],open(os.path.join(folder,'order.json'),'w'))
    text=open(os.path.join(here,'film111.py'),encoding='utf-8').read().split("meta=os.path.join(folder,'chapters.txt')")[0]; argv=sys.argv; sys.argv=['film111.py',folder,out]; exec(compile(text,'film111.py','exec'),{'__name__':'music'}); sys.argv=argv
    subprocess.run(['ffmpeg','-v','error','-y','-i',silent,'-i',os.path.join(folder,'mix.wav'),'-map','0:v','-map','1:a',*(video or ['-c:v','copy']),'-af','loudnorm=I=-16:TP=-1.5:LRA=9','-ar','48000','-c:a','aac','-b:a','224k','-movflags','+faststart',out],check=True)
finally: shutil.rmtree(folder)
