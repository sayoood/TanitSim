"""Joins the recordings of the filmed streets to one film: titles, comparisons with a moving line, grids of variations, original music.
python film119.py <shots.py> <folder with recordings> <work folder of real/, with <clip>/film.json: times and files of all film pictures> <out.mp4> [shot,shot]
shots.py defines SHOTS, a list of dicts:
  kind   card | clip | wipe | split | grid | still
  a, b   recordings (name without .mp4) or 'film:<clip>:<recording>' = the film pictures at the moments of this recording
  title, text, label, labels, seconds, start (seconds into the recording), line (function t -> 0..1 for wipe)"""
import sys, os, json, math, subprocess, runpy, functools, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
shots_file,rec,work,out=sys.argv[1:5]; only=sys.argv[5].split(',') if len(sys.argv)>5 else None
W,H,FPS=1920,1080,30; INK=(244,247,248); SOFT=(176,190,196); GOLD=(240,178,74)
font=functools.lru_cache(None)(lambda size,bold=False: ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib.ttf' if bold else 'segoeui.ttf'),size))
ease=lambda x: (lambda u: u*u*(3-2*u))(min(1,max(0,x)))

class Clip:
    """a recording, or the film pictures at the same moments"""
    def __init__(s,name,start=0.):
        s.film=name.startswith('film:'); s.i0=int(round(start*FPS)); s.at=-1; s.im=None
        if s.film:
            _,c,r=name.split(':'); j=json.load(open(f'{rec}/{r}.json')); s.t=j['t']; s.dir=f'{work}/{c}/'; q=json.load(open(s.dir+'film.json')); s.ft,s.file=np.array(q['t']),q['file']; s.n=len(s.t)
        else: s.cap=cv2.VideoCapture(f'{rec}/{name}.mp4'); assert s.cap.isOpened(),name; s.n=int(s.cap.get(cv2.CAP_PROP_FRAME_COUNT)); s.cap.set(cv2.CAP_PROP_POS_FRAMES,s.i0)
    def frame(s,i):
        if s.film:
            t=s.t[min(s.n-1,s.i0+i)]; im=cv2.imread(s.dir+s.file[int(np.argmin(np.abs(s.ft-t)))]); return im if im.shape[1]==W else cv2.resize(im,(W,H),interpolation=cv2.INTER_AREA)
        while s.at<i:
            ok,im=s.cap.read(); s.at+=1
            if ok: s.im=im if im.shape[1]==W else cv2.resize(im,(W,H))
        return s.im

@functools.lru_cache(None)
def words(title,text,label,corner):
    """text layer (rgba): title and text below left, label above left"""
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    if title or text:
        lines=text.split('\n') if text else []; y=H-70-46*len(lines)-(78 if title else 0)
        for k in range(H-y+90): d.line([(0,y-90+k),(W,y-90+k)],fill=(6,10,12,int(190*ease(k/170))))
        if title: d.text((84,y),title,font=font(58,True),fill=INK); y+=80
        for l in lines: d.text((86,y),l,font=font(33),fill=(222,230,233)); y+=46
    if label: tag(d,label,40,36)
    return np.asarray(im).astype(np.float32)
def tag(d,s,x,y,right=False,size=30):
    w=d.textlength(s,font=font(size,True)); x=x-w-36 if right else x; d.rounded_rectangle([x,y,x+w+36,y+size*1.75],12,fill=(8,13,16,205)); d.text((x+18,y+size*.22),s,font=font(size,True),fill=INK)
@functools.lru_cache(None)
def tags(items):
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    for s,x,y,right,size in items: tag(d,s,x,y,right,size)
    return np.asarray(im).astype(np.float32)
bands={}
def over(im,layer,a=1.):
    """blends only the rows that have something on them: the rest of the picture stays as it is"""
    if a<=0: return im
    if id(layer) not in bands: r=np.where(layer[...,3].any(1))[0]; bands[id(layer)]=(layer,int(r[0]),int(r[-1])+1) if len(r) else (layer,0,0)
    _,u,v=bands[id(layer)]
    if u==v: return im
    l=layer[u:v]; k=l[...,3:]/255*a; im=im.copy(); im[u:v]=(im[u:v]*(1-k)+l[...,2::-1]*k).astype(np.uint8); return im
@functools.lru_cache(None)
def card(title,text,small,back):
    if back: b=cv2.resize(cv2.imread(back),(W,H)); b=cv2.GaussianBlur(b,(0,0),9)*.34; im=Image.fromarray(b[...,::-1].astype(np.uint8)).convert('RGBA')
    else: im=Image.new('RGBA',(W,H),(9,14,17,255))
    d=ImageDraw.Draw(im); lines=text.split('\n') if text else []; y=H/2-50-26*len(lines); d.rectangle([160,y-34,250,y-28],fill=GOLD); d.text((156,y-8),title,font=font(84,True),fill=INK); y+=122
    for l in lines: d.text((160,y),l,font=font(38),fill=(214,224,228)); y+=56
    if small: d.text((160,H-120),small,font=font(26),fill=SOFT)
    return np.asarray(im)[...,2::-1].copy()

def shot(s,put):
    k=s['kind']; n=int(round(s['seconds']*FPS)); show=lambda i: ease(i/14)*ease((n-1-i)/12); layer=words(s.get('title',''),s.get('text',''),s.get('label',''),0)
    if k=='card':
        im=card(s['title'],s.get('text',''),s.get('small',''),s.get('back',''))
        for i in range(n): z=1+.02*i/n; M=cv2.getRotationMatrix2D((W/2,H/2),0,z); put(cv2.warpAffine(im,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE))
    elif k=='still':
        im=cv2.imread(s['a']); f=max(W/im.shape[1],H/im.shape[0]); im=cv2.resize(im,None,fx=f,fy=f,interpolation=cv2.INTER_AREA if f<1 else cv2.INTER_CUBIC); y,x=(im.shape[0]-H)//2,(im.shape[1]-W)//2; im=im[y:y+H,x:x+W]
        for i in range(n): M=cv2.getRotationMatrix2D((W/2,H/2),0,1+.05*i/n); put(over(cv2.warpAffine(im,M,(W,H),borderMode=cv2.BORDER_REPLICATE),layer,show(i)))
    elif k=='clip':
        a=Clip(s['a'],s.get('start',0))
        for i in range(n): put(over(a.frame(i),layer,show(i)))
    elif k=='wipe':
        a,b=Clip(s['a'],s.get('start',0)),Clip(s['b'],s.get('start',0)); line=s.get('line',lambda t: .5+.36*math.sin(t*1.1)); la,lb=s['labels']; tl=tags(((la,40,36,False,30),)); tr=tags(((lb,W-40,36,True,30),))
        for i in range(n):
            u=min(1,max(0,line(i/FPS))); x=int(W*u); im=b.frame(i).copy(); im[:,:x]=a.frame(i)[:,:x]; im[:,max(0,x-2):x+2]=(255,255,255)
            if 0<x<W: cv2.circle(im,(x,H//2),26,(255,255,255),-1,cv2.LINE_AA); cv2.putText(im,'< >',(x-21,H//2+8),0,.62,(30,24,20),2,cv2.LINE_AA)
            im=over(over(im,tl,ease((u-.1)*8)),tr,ease((.9-u)*8)); put(over(im,layer,show(i)))
    elif k=='split':
        a,b=Clip(s['a'],s.get('start',0)),Clip(s['b'],s.get('start_b',s.get('start',0))); la,lb=s['labels']; t=tags(((la,24,292,False,26),(lb,W//2+22,292,False,26)))
        for i in range(n):
            im=np.full((H,W,3),(17,14,9),np.uint8); im[H//2-268:H//2+268,4:4+954]=cv2.resize(a.frame(i),(954,536),interpolation=cv2.INTER_AREA); im[H//2-268:H//2+268,962:962+954]=cv2.resize(b.frame(i),(954,536),interpolation=cv2.INTER_AREA); put(over(over(im,t),layer,show(i)))
    elif k=='grid':
        q=[Clip(x,s.get('start',0)) for x in s['a']]; c=int(math.ceil(math.sqrt(len(q)))); w,h=(W-4*(c-1))//c,(H-4*(c-1))//c; t=tags(tuple((l,(j%c)*(w+4)+16,(j//c)*(h+4)+14,False,20) for j,l in enumerate(s.get('labels',[])) if l))
        for i in range(n):
            im=np.zeros((H,W,3),np.uint8)
            for j,x in enumerate(q): r,o=divmod(j,c); im[r*(h+4):r*(h+4)+h,o*(w+4):o*(w+4)+w]=cv2.resize(x.frame(i),(w,h),interpolation=cv2.INTER_AREA)
            put(over(over(im,t),layer,show(i)))
    return n

if __name__=='__main__':
    S=[s for s in runpy.run_path(shots_file)['SHOTS'] if not only or s['name'] in only]; FADE=8; silent=out[:-4]+'-silent.mp4'
    ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',silent],stdin=subprocess.PIPE)
    tail=[]; total=0; marks=[]
    for s in S:
        # short cross fade between two shots
        cnt=[0]; head=tail; tail=[]; n=int(round(s['seconds']*FPS)); marks.append((s['name'],round(total/FPS,2)))
        def put(im):
            global total
            i=cnt[0]; cnt[0]+=1
            if i<len(head): u=(i+1)/(len(head)+1); im=cv2.addWeighted(head[i],1-u,im,u,0)
            if i>=n-FADE: tail.append(im)
            else: ff.stdin.write(im.tobytes()); total+=1
        shot(s,put); print(s['name'],n/FPS,'s',flush=True)
    for im in tail: ff.stdin.write(im.tobytes()); total+=1
    ff.stdin.close(); ff.wait(); json.dump(dict(marks=marks,seconds=total/FPS),open(out[:-4]+'.json','w'),indent=1); print('film',round(total/FPS,1),'s')
