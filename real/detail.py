"""What the 3D world misses in every film picture: film minus drawn picture, in neutral colours, with a map of distance and road user.
The page lays it on the surfaces (src/real-detail.js).   python detail.py <clip> <folder of real/plates.mjs> [quality=82] [skip=0] [extra=<folder of the plates of painted views, with extra.json>]  ->  public/real/<clip>/detail.bin
skip=n leaves out every n-th picture (for tests)"""
import sys, os, json, struct, zlib, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
from dots import undot
c,folder=sys.argv[1:3]; o=dict(quality=82,skip=0)
for a in sys.argv[3:]: k,v=a.split('='); o[k]=v if k=='extra' else int(v)
D=WORK+c+'/'; OUT=PUBLIC+c+'/'; S=json.load(open(OUT+'scene.json')); film=json.load(open(OUT+'film.json')); z=np.load(D+'scene.npz'); keys=z['keys']; num={int(k):int(v['n']) for k,v in json.load(open(D+'numbers.json')).items()} if os.path.exists(D+'numbers.json') else {}; path=S['camera']['path']; park=set(REVIEW.get(c,{}).get('parked',[]))
dots=np.load(D+'dots.npy',mmap_mode='r'); glass=cv2.imread(OUT+'glass.jpg')[...,::-1]/255.; dark=cv2.imread(OUT+'glass-dark.jpg')[...,::-1][...,:1]/255.; up=lambda a: cv2.resize(a.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR).reshape(H,W,-1); glass,dark=up(glass),1-up(dark)*.25
# the reflection in the windscreen wanders and changes its strength from picture to picture (pattern.py)
PT=None
if os.path.exists(D+'pattern-at.npz'): from pattern import moves; q_=np.load(D+'pattern-at.npz'); glass=up(q_['V']); dark=1-up(q_['T']); PT=np.load(D+'pattern.npy').astype(np.float32)/255; MV=moves(D,len(keys))
hood=cv2.imread(D+'uhood.png',0)>0; hood=cv2.dilate(hood.astype(np.uint8),np.ones((9,9)))>0; h=int(np.flatnonzero(hood.mean(1)<.97).max())+1; h=min(H,(h+4)//5*5); mh=h//5
# rim of the bonnet: the lowest usable row at 33 places from left to right
free=np.array([(np.flatnonzero(~hood[:,x]).max()+1 if (~hood[:,x]).sum()>200 else h) for x in range(W)]); rim=[int(min(h,free[max(0,int(k*W/32)-40):int(k*W/32)+40].min()-6)) for k in range(33)]
look=np.array(film['look']).T; ft=np.array(film['t'])
# places made unreadable (private.py, private2.py). A box that was handed on from picture to picture has grown over whole cars; there the picture says nothing, an earlier one with a small box does
PRIV=[json.load(open(D+f)) for f in ('private.json','private2.json','private3.json') if os.path.exists(D+f)]
def blurred(k,lab):
    m=np.zeros(lab.shape,np.uint8); out=np.zeros(lab.shape,bool)
    for q in PRIV:
        v=q.get(str(int(k))) or []
        for b in (v['plates']+v['heads'] if isinstance(v,dict) else v): m[max(0,b[1]):max(0,b[3]),max(0,b[0]):max(0,b[2])]=1
    for j in np.unique(lab):
        o_=lab==j
        if j and o_.sum()>3000 and m[o_].mean()>.3: out|=cv2.dilate((o_&(m>0)).astype(np.uint8),np.ones((41,41),np.uint8))>0
    return out
def mirrored(i): return cv2.warpAffine(PT,np.float32([[1,0,MV[i,0]],[0,1,MV[i,1]]]),(W,H),borderMode=cv2.BORDER_REPLICATE)*float(MV[i,2])
def one(i):
    f=f'{folder}/{i:04d}.png'
    if not os.path.exists(f) or o['skip'] and i%o['skip']==o['skip']//2: return None
    base=cv2.imread(f)[...,::-1].astype(np.float32)/255; I=undot(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1].astype(np.float32),dots[i])/255; g=np.array([np.interp(path['t'][i],ft,r) for r in look],np.float32); I=((I-glass)/dark-(mirrored(i) if PT is not None else 0)-g[3:])/np.exp(g[:3]); r=np.clip(I-base,-.5,.5)
    # a picture point counts when film and page show the same road user there; next to moving things and in their shadow the still street does not count
    lab=label(c,keys[i]); film_id=np.zeros_like(lab); mv=np.zeros(lab.shape,np.uint8)
    for q in np.unique(lab):
        if not q: continue
        m=lab==q; film_id[m]=num.get(int(q),255); y,x=np.nonzero(m)
        if int(q) in park or len(y)<40: continue
        y1,hh=y.max(),y.max()-y.min(); a=int(max(3,.16*hh)); mv[max(0,y1-int(.12*hh)):min(H,y1+a),max(0,x.min()-a//2):min(W,x.max()+a//2)]=1; mv|=m.astype(np.uint8)
    mv=cv2.dilate(mv,np.ones((9,9),np.uint8)); mp=np.fromfile(f'{folder}/{i:04d}.map',np.uint8).reshape(216,384,2).copy(); at=(slice(2,H,5),slice(2,W,5)); near=cv2.erode(film_id.astype(np.uint8),np.ones((5,5),np.uint8))[at]; far=cv2.dilate(film_id.astype(np.uint8),np.ones((5,5),np.uint8))[at]; idp=mp[...,1]
    free=~hood[at]&~blurred(keys[i],lab)[at]; ok=np.where(idp>0,(near==idp)&(far==idp),mv[at]==0)&free
    # Vehicles that the page carries (carried() in src/real-view.js): a picture of its own, the film colours with the outline of the vehicle as alpha, also where the film was made unreadable, because nothing else shows it.
    # In the difference picture their places stay empty
    away=None; body=np.zeros((H,W),bool); at_front=0.
    if os.path.exists(f'{folder}/{i:04d}.car'): cm=np.fromfile(f'{folder}/{i:04d}.car',np.uint8).reshape(216,384,2); n_=np.unique(cm[...,1]); body=np.isin(film_id,n_[n_>0])&~hood
    if body.sum()>400:
        # a hole made by something that stands in front of it (a sign): alpha .25, and the distance of the sign; the page lets its pixels travel at that distance
        front=(mp[...,0]>0)&(idp==0)&(cm[...,1]>0)&(mp[...,0].astype(int)<cm[...,0].astype(int)-6); M_=path['m'][i]; f_=S['camera']['f']; y_,x_=np.mgrid[2:H:5,2:W:5]; far_=.5*np.exp((mp[...,0].astype(np.float32)-1)/254*math.log(400)); front&=((M_[1]*(x_-W/2)-M_[5]*(y_-H/2))/f_-M_[9])*far_>.45-S['camera']['up']   # higher than the road
        hole=cv2.morphologyEx(body[::4,::4].astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(51,51))).repeat(4,0).repeat(4,1)>0; hole&=~body&(film_id==0)&~hood; sure=front&hole[at]; at_front=float(np.median(far_[sure])) if sure.sum()>12 else 0.
        Y_,X_=np.mgrid[:H,:W].astype(np.float32); hole&=(cv2.resize(cv2.dilate(sure.astype(np.uint8),np.ones((21,21),np.uint8)),(W,H),interpolation=cv2.INTER_NEAREST)>0)&(((M_[1]*(X_-W/2)-M_[5]*(Y_-H/2))/f_-M_[9])*at_front>.3-S['camera']['up'])&(at_front>0)
        C=np.clip(I,0,1)
        near_=cv2.dilate(body.astype(np.uint8),np.ones((33,33),np.uint8))>0; al=np.where(near_|hole,np.maximum(cv2.GaussianBlur(body.astype(np.float32),(0,0),1.)*255,1),0); al=np.where(hole,64,al); im4=np.dstack([np.where((near_|hole)[...,None],C*255,128)[...,::-1],al]).round().astype(np.uint8)[:h]; away=cv2.imencode('.webp',im4,[cv2.IMWRITE_WEBP_QUALITY,o['quality']])[1].tobytes()
    # Near it no correction for soft points: where the page begins to carry it, these points are gone from one moment to the next
    gone=cv2.dilate(body[::4,::4].astype(np.uint8),np.ones((45,45),np.uint8)).repeat(4,0).repeat(4,1)[at]>0
    # the road round a moving car with its shadow: right for this moment only, so the page takes it in the exact replay and nowhere else (number 254)
    now=(idp==0)&(mv[at]>0)&(near==0)&(far==0)&free&~(cv2.dilate(body.astype(np.uint8),np.ones((9,9),np.uint8))[at]>0)&(mp[...,0]>0); mp[now,1]=254; ok|=now
    # Where the page shows a road user and the film does not, or the other way round (soft points beside an outline), the film picture counts at its own moment only: number 253
    rest=~ok&free&(mp[...,0]>0)&~gone; mp[rest,1]=253; ok|=rest
    # a glow of soft points before the sky, which the page counts as empty: number 252, far away, also at its own moment only
    glow=cv2.blur(np.abs(cv2.blur(r,(9,9))).max(2),(25,25))[at]>.016; sky=(mp[...,0]==0)&free&~gone&(cv2.dilate(glow.astype(np.uint8),np.ones((5,5),np.uint8))>0); mp[sky]=(255,252); ok|=sky; mp[~ok]=0; big=cv2.resize(cv2.erode(ok.astype(np.uint8),np.ones((1,1),np.uint8)),(W,H),interpolation=cv2.INTER_NEAREST)>0; soft=cv2.dilate(big.astype(np.uint8),np.ones((11,11),np.uint8))>0; r[~soft]=0
    im=np.clip(np.round(r*255+128),0,255).astype(np.uint8)[:h]; e,b=cv2.imencode('.webp',im[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,o['quality']]); z_=zlib.compressobj(9,zlib.DEFLATED,-15); m=z_.compress(mp[:mh].tobytes())+z_.flush(); return i,b.tobytes(),m,float(np.abs(r[big]).mean()),away,at_front
dead=[i for i in range(len(keys)) if os.path.exists(f'{folder}/{i:04d}.png') and cv2.imread(f'{folder}/{i:04d}.png',cv2.IMREAD_REDUCED_GRAYSCALE_8).mean()<3]
if dead: sys.exit(f'{len(dead)} pictures of the page are black (the graphics card lost the page; draw them again, with nothing else on the card)')
with ThreadPoolExecutor(8) as ex: res=[q for q in ex.map(one,range(len(keys))) if q]
blob=bytearray(); items=[]
for i,a,m,_,v,front in res:
    items.append(dict(t=path['t'][i],m=path['m'][i],img=[len(blob),len(a)],map=[len(blob)+len(a),len(m)])); blob+=a+m
    if v: items[-1].update(car=[len(blob),len(v)],**({'front':round(front,2)} if front else {})); blob+=v
# painted views: places the film never had, seen with the same lens; the film comes first
if o.get('extra'):
    E=o['extra']; lens=float(S['camera']['f'])
    def painted(v):
        f=next(q for q in (f"{E}/{v['name']}",f"{folder}/{v['name']}") if os.path.exists(q+'.png')); im=cv2.imread(v['picture'])[...,::-1].astype(np.float32)/255; k=lens/v['f']; M_=np.array([[k,0,W/2-v['cx']*k],[0,k,H/2-v['cy']*k]],np.float32); I=cv2.warpAffine(im,M_,(W,H),flags=cv2.INTER_CUBIC); there=cv2.warpAffine(np.ones(im.shape[:2],np.uint8),M_,(W,H),flags=cv2.INTER_NEAREST)>0; there=cv2.erode(there.astype(np.uint8),np.ones((9,9),np.uint8))>0
        if v.get('sure'): q=np.load(v['sure']); s=np.maximum(q['real'].astype(np.float32),q['film'].astype(np.float32) if 'film' in q else 0); there&=cv2.warpAffine(s,M_,(W,H),flags=cv2.INTER_LINEAR)>.6
        base=cv2.imread(f+'.png')[...,::-1].astype(np.float32)/255; r=np.clip(I-base,-.5,.5); mp=np.fromfile(f+'.map',np.uint8).reshape(216,384,2).copy(); mp[~there[2::5,2::5]]=0; ok=cv2.resize((mp[...,0]>0).astype(np.uint8),(W,H),interpolation=cv2.INTER_NEAREST); r[cv2.dilate(ok,np.ones((11,11),np.uint8))==0]=0
        im8=np.clip(np.round(r*255+128),0,255).astype(np.uint8)[:h]; e,b=cv2.imencode('.webp',im8[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,o['quality']]); z_=zlib.compressobj(9,zlib.DEFLATED,-15); return v['m'],b.tobytes(),z_.compress(mp[:mh].tobytes())+z_.flush()
    with ThreadPoolExecutor(8) as ex: more=list(ex.map(painted,json.load(open(E+'/extra.json'))))
    for m_,a,m in more: items.append(dict(t=None,m=m_,img=[len(blob),len(a)],map=[len(blob)+len(a),len(m)])); blob+=a+m
head=json.dumps(dict(rim=rim,v=1,w=W,h=h,mw=384,mh=mh,f=S['camera']['f'],cx=W/2,cy=H/2,items=items),separators=(',',':')).encode(); open(OUT+'detail.bin','wb').write(struct.pack('<II',0x31445254,len(head))+head+blob); print(c,len(items),'pictures, rows',h,'mean missing part',round(float(np.mean([q[3] for q in res]))*255,1),'of 255, file',round(len(blob)/1e6,1),'MB')
