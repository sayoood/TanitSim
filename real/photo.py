"""Paints streets beyond the film with the film itself. The pieces of quilt.py know where they come from, so every pixel of a new view finds its place in the
real pictures and takes from there what the points do not have: fine structure of plaster, tiles, hedges, asphalt.
python photo.py <clip> <world>            film minus points for every key picture -> <work>/<clip>/miss/ (once per world, on the processor)
from photo import Photo; Photo(clip,world,points,[street]).view(M,X)"""
import sys, os, json, math, time, ctypes, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
from quilt import *
from film import CORNER
def rod(v): return cv2.Rodrigues(np.asarray(v,np.float64))[0]
def skies(c,z,sky,file):
    """the sky in all directions (sky.py goes on where the film did not look)"""
    if not os.path.exists(file): from sky import fill,seen_sky; np.save(file,fill(sky,seen_sky(c,z)).astype(np.float32))
    return np.load(file)
TONE=8.  # reach of the tone correction in quarter pixels
class Film:
    """the key pictures without glass reflection and with the brightness of the world"""
    def __init__(s,c,world):
        import torch; s.c,s.world=c,world; s.D=WORK+c+'/'; W_=torch.load(s.D+world+'/world.pt',map_location='cpu',weights_only=False,mmap=True); z=np.load(s.D+'scene.npz'); s.keys,s.K=z['keys'],z['K']; R,t=z['R'],z['t']; q=W_['pose'].numpy(); s.look=W_['look'].numpy(); s.sky=skies(c,z,W_['sky'],s.D+world+'/sky-all.npy')
        s.R=np.stack([rod(q[i,:3])@R[i] for i in range(len(R))]); s.t=np.stack([rod(q[i,:3])@t[i]+q[i,3:]*20 for i in range(len(R))]); s.X=np.stack([-r.T@t_ for r,t_ in zip(s.R,s.t)]); s.hood=cv2.dilate((cv2.imread(s.D+'uhood.png',0)>0).astype(np.uint8),np.ones((9,9))); cv2.fillPoly(s.hood,[np.array(CORNER,np.int32)],1); s.hood=s.hood>0; s.park=[q['id'] for q in json.load(open(s.D+'objects.json')) if q['still'] and q['kind']!='person']+list(REVIEW[c]['parked'])
        s.cams=np.stack([np.r_[s.R[i].ravel(),s.X[i],s.K[0,0],s.K[1,1],W/2,H/2,W,H] for i in range(len(R))]).astype(np.float32)
    def picture(s,i):
        """film picture without the reflection in the windscreen (film.py takes out what stands still in the picture while the street moves)"""
        if not hasattr(s,'g'): import film; s.g=film.Film(s.c,s.world,dev='cpu')
        return s.g.clean(i).permute(1,2,0).numpy()
    def still(s,i):
        """1 where nothing moves: no vehicle on its way, no shadow under it, no bonnet"""
        lab=label(s.c,s.keys[i]); lab[np.isin(lab,s.park)]=0; m=(lab>0).astype(np.uint8); m=cv2.dilate(m,np.ones((9,9),np.uint8))
        for q in np.unique(lab):
            y,x=np.nonzero(lab==q)
            if not q or len(y)<40: continue
            y1,hh=y.max(),y.max()-y.min(); a=int(max(3,.16*hh)); m[max(0,y1-int(.12*hh)):min(H,y1+a),max(0,x.min()-a//2):min(W,x.max()+a//2)]=1
        return (m==0)&~s.hood
    def above(s,M,w,h,f,cy):
        """sky seen by a camera"""
        y,x=np.mgrid[0:h,0:w].astype(np.float32); d=np.stack([(x+.5-w/2)/f,(y+.5-h*cy)/f,np.ones_like(x)],-1)@np.asarray(M,np.float32); d/=np.linalg.norm(d,axis=-1,keepdims=True); hh,ww=s.sky.shape[:2]; return cv2.remap(s.sky,(((np.arctan2(d[...,0],d[...,1])/math.pi+1)/2)*ww-.5).astype(np.float32),((1-np.arcsin(np.clip(d[...,2],-1,1))/(math.pi/2))/2*hh-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def fine(r,m,s=18):
    """only the fine structure: slow changes of brightness and colour differ from film picture to film picture and would show as patches. r: film minus points, m: where it counts"""
    q=cv2.resize(m.astype(np.float32),(W//2,H//2),interpolation=cv2.INTER_AREA); a=cv2.resize(r*m[...,None],(W//2,H//2),interpolation=cv2.INTER_AREA); b=cv2.GaussianBlur(q,(0,0),s/2); low=cv2.GaussianBlur(a,(0,0),s/2)/np.maximum(b,.02)[...,None]; h=r-cv2.resize(low,(W,H),interpolation=cv2.INTER_LINEAR); g=h.mean(2,keepdims=True); return (g+(h-g)*.5)*m[...,None]
def measure(c,world):
    F=Film(c,world); P=read(F.D+world+'.bin'); os.makedirs(F.D+'miss',exist_ok=True); n=len(F.keys); t=time.time(); M=np.lib.format.open_memmap(F.D+'miss/miss.npy','w+',np.int8,(n,H,W,3)); Z=np.lib.format.open_memmap(F.D+'miss/depth.npy','w+',np.uint16,(n,H//2,W//2)); P=np.ascontiguousarray(P,np.float32)
    F.picture(0); ex=ThreadPoolExecutor(5); film=[None]*n; ahead=lambda i: (F.picture(i),F.still(i))
    for i in range(min(8,n)): film[i]=ex.submit(ahead,i)
    e=[]
    for i in range(n):
        if i+8<n: film[i+8]=ex.submit(ahead,i+8)
        o=np.empty((H,W,6),np.float32); lib().street_draw(ptr(P),len(P),ptr(F.cams[i]),ptr(o)); I,m=film[i].result(); film[i]=None; a=o[...,4:5]; base=o[...,:3]+(1-a)*F.above(F.R[i],W,H,F.K[0,0],.5); r=I-base; z=o[...,3]/np.maximum(o[...,4],1e-3); m&=(o[...,4]>.6)&(z<300); M[i]=np.clip(np.rint(fine(r.astype(np.float32),m)*254),-127,127).astype(np.int8); s=m[::2,::2]&m[1::2,::2]&m[::2,1::2]&m[1::2,1::2]; Z[i]=np.where(s,np.clip(z[::2,::2]*100,1,65000),0).astype(np.uint16); e.append(float(np.sqrt((r[m]**2).mean())))
        if i%40==0: print(c,i,n,'left over',round(-20*math.log10(e[-1]),1),'dB',round(time.time()-t),'s',flush=True)
    print(c,'pictures',n,'median',round(-20*math.log10(float(np.median(e))),2),'dB',round(time.time()-t),'s')
def pictures(c,world):
    """the clean film pictures and their measured distances in one file each: cm, 65535 sky, 0 not usable (vehicles, people, bonnet, corner with the reflection)"""
    F=Film(c,world); n=len(F.keys); os.makedirs(F.D+'miss',exist_ok=True); F.picture(0); P=np.ascontiguousarray(read(F.D+world+'.bin'),np.float32); sw,sh=W//4,H//4; A=np.lib.format.open_memmap(F.D+'miss/film.npy','w+',np.uint8,(n,H,W,3)); Z=np.lib.format.open_memmap(F.D+'miss/range.npy','w+',np.uint16,(n,H//2,W//2)); S=np.load(F.D+'miss/depth.npy',mmap_mode='r'); t=time.time(); cv2.setNumThreads(1); done=[0]
    def one(i,o):
        # the phone changes brightness and colour from place to place and from picture to picture. The world is the mean of all pictures: every picture gets its tone in the large and keeps its own detail
        I=F.picture(i); lab=label(F.c,F.keys[i]); a=o[...,4:5]; r=cv2.resize(I,(sw,sh),interpolation=cv2.INTER_AREA)-o[...,:3]-(1-a)*F.above(F.R[i],sw,sh,F.K[0,0]/4,.5); ms=cv2.resize(F.still(i).astype(np.float32),(sw,sh),interpolation=cv2.INTER_AREA)*(np.abs(r).max(2)<.3); b=cv2.GaussianBlur(ms,(0,0),TONE); low=cv2.GaussianBlur(r*ms[...,None],(0,0),TONE)/np.maximum(b,.02)[...,None]
        A[i]=np.clip(np.rint((I-cv2.resize(low,(W,H),interpolation=cv2.INTER_LINEAR))*255),0,255).astype(np.uint8); big.append(float(np.abs(low).mean())); g=np.load(f"{F.D}depth/{F.keys[i]:05d}.npz"); near=lambda a: cv2.resize(a.astype(np.float32),(W//2,H//2),interpolation=cv2.INTER_NEAREST); d,sk=near(g['depth']),near(g['sky'])
        # the world of the drive knows distances from many pictures: the single picture is drawn to it in the large and keeps its sharp edges
        s=S[i].astype(np.float32)/100; ok=(s>1)&(s<70)&(d>.5); e=np.where(ok,np.log(np.maximum(s,.1)/np.maximum(d,.1)),0); ok&=np.abs(e)<.12; k=cv2.GaussianBlur(ok.astype(np.float32),(0,0),14); q=cv2.GaussianBlur((e*ok).astype(np.float32),(0,0),14)/np.maximum(k,.05); d=d*np.exp(q*np.clip(k/.2,0,1)); m=F.still(i)&(cv2.dilate((lab>0).astype(np.uint8),np.ones((9,9),np.uint8))==0); m=m[::2,::2]&m[1::2,::2]&m[::2,1::2]&m[1::2,1::2]
        Z[i]=np.where(m,np.where((sk>.5)|(d>300),65535,np.clip(d*100,60,40000)),0).astype(np.uint16); done[0]+=1
        if done[0]%60==0: print(c,done[0],n,round(time.time()-t),'s',flush=True)
    big=[]; K4=np.r_[F.K[0,0]/4,F.K[1,1]/4,sw/2,sh/2,sw,sh]; jobs=[]
    with ThreadPoolExecutor(8) as ex:
        for i in range(n):
            o=np.empty((sh,sw,6),np.float32); lib().street_draw(ptr(P),len(P),ptr(np.r_[F.cams[i][:12],K4].astype(np.float32)),ptr(o)); jobs.append(ex.submit(one,i,o))
            if len(jobs)>16: jobs.pop(0).result()
        for j in jobs: j.result()
    print(c,'pictures and distances',n,'tone moved by',round(float(np.mean(big)),4),round(time.time()-t),'s')
class Photo:
    def __init__(s,c,world,points,streets):
        """points: the joined points (array or file), streets: names in the order they were joined"""
        s.F=Film(c,world); s.P=np.ascontiguousarray(read(points) if isinstance(points,str) else points,np.float32); s.M=np.load(s.F.D+'miss/miss.npy',mmap_mode='r'); s.Z=np.load(s.F.D+'miss/depth.npy',mmap_mode='r'); s.S={}
        for k,name in enumerate(streets):
            _,S_,N=plan(c,name); r=S_+[N]; nodes=np.concatenate([q['nodes'] for q in r]).astype(np.float32); a=np.cumsum([0]+[len(q['nodes']) for q in r]); s.S[name]=dict(N=N,tag=1000*(k+1)+1,roads=np.array([[a[i],len(q['nodes']),q['half']] for i,q in enumerate(r)],np.float32),nodes=nodes,map=read(s.F.D+name+'.bin.map').astype(np.float32).copy())
        n=len(s.M); s.pm=(ctypes.c_void_p*n)(*[s.M.ctypes.data+i*s.M[0].nbytes for i in range(n)]); s.pz=(ctypes.c_void_p*n)(*[s.Z.ctypes.data+i*s.Z[0].nbytes for i in range(n)])
    def real(s,street,M,X,w=1248,h=704,f=None,cy=.44,ranks=20,back=0.,front=.85,raw=False):
        """the same view with real pixels of the film wherever a line of sight finds them; the points only fill what is left"""
        if not hasattr(s,'A'):
            s.A=np.load(s.F.D+'miss/film.npy',mmap_mode='r'); s.Q=np.load(s.F.D+'miss/range.npy',mmap_mode='r'); n=len(s.A); s.pa=(ctypes.c_void_p*n)(*[s.A.ctypes.data+i*s.A[0].nbytes for i in range(n)]); s.pq=(ctypes.c_void_p*n)(*[s.Q.ctypes.data+i*s.Q[0].nbytes for i in range(n)])
        f=f or VF; c=camera(M,X,w,h,f,cy); o=np.empty((h,w,6),np.float32); lib().street_draw(ptr(s.P),len(s.P),ptr(c),ptr(o)); g=np.zeros((h,w),np.float32); S=s.S[street]; lib().street_film(ptr(c),ptr(o),ptr(g),ptr(S['roads']),len(S['roads']),ptr(S['nodes']),ptr(S['map']),len(S['map']),S['tag'],ptr(s.F.cams),s.pm,s.pz,len(s.M),ctypes.c_float(.035))
        lib().street_photo(ptr(c),ptr(o),ptr(g),ptr(S['roads']),len(S['roads']),ptr(S['nodes']),ptr(S['map']),len(S['map']),ptr(s.F.cams),s.pa,s.pq,len(s.A),ranks,ctypes.c_float(back),ctypes.c_float(front),0)
        if raw: return o,g
        return np.clip(o[...,:3]+(1-np.clip(o[...,4:5],0,1))*s.F.above(M,w,h,f,cy),0,1),o[...,3]/np.maximum(o[...,4],1e-3),g
    def sources(s,street,views):
        """finished pictures of a new street become its film: views: list of dict(M, X, f, cy, im uint8 rgb, depth m, sky, bad); all look in one direction"""
        n=s.S[street]['N']['nodes'].astype(np.float32).copy(); h=np.asarray(views[0]['M'],float)[2,:2]; k=int(np.argmin(((n[:,:2]-np.asarray(views[0]['X'])[:2])**2).sum(1))); turned=float(h@n[k,3:5])<0
        if turned: n=n[::-1].copy(); n[:,3:]*=-1
        N=len(n); L=N*.25; H_=float(s.S[street]['roads'][-1][2]); hn=H_-.9; m=np.zeros((3,142),np.float32)
        for i in range(3): m[i,:10]=[0,0,0,hn,hn,i==2,0,0,i if i<2 else 0,L+5]; m[i,10:76]=-1000; m[i,76:]=1000
        A=[np.ascontiguousarray(v['im']) for v in views]; Q=[]
        for v in views: d=v['depth'][::2,::2].astype(np.float32); z=np.clip(d*100,60,40000); z=np.where(v['sky'][::2,::2]>0,65535,z); Q.append(np.ascontiguousarray(np.where(v['bad'][::2,::2]>0,0,z).astype(np.uint16)))
        c=np.stack([np.r_[np.asarray(v['M'],float).ravel(),np.asarray(v['X'],float),v['f'],v['f'],v['im'].shape[1]/2,v['im'].shape[0]*v['cy'],v['im'].shape[1],v['im'].shape[0]] for v in views]).astype(np.float32); q=len(views)
        return dict(nodes=np.ascontiguousarray(np.r_[n,n]),roads=np.float32([[0,N,H_],[N,N,H_]]),map=m,cams=c,A=A,Q=Q,pa=(ctypes.c_void_p*q)(*[a.ctypes.data for a in A]),pq=(ctypes.c_void_p*q)(*[a.ctypes.data for a in Q]))
    def between(s,B,M,X,w,h,f,cy,ranks=12,street=None,own=True):
        """a view between finished pictures: every line of sight finds its pixel in the nearest of them that shows the place; the points fill what is left"""
        c=camera(M,X,w,h,f,cy); o=np.zeros((h,w,6),np.float32); g=np.zeros((h,w),np.float32)
        film=np.zeros((h,w),np.float32)
        if street: o,film=s.real(street,M,X,w,h,f,cy,ranks=8,raw=True); film=film.copy()  # what no finished picture shows comes from the film, then from the points
        else: lib().street_draw(ptr(s.P),len(s.P),ptr(c),ptr(o))
        lib().street_photo(ptr(c),ptr(o),ptr(g),ptr(B['roads']),2,ptr(B['nodes']),ptr(B['map']),len(B['map']),ptr(B['cams']),B['pa'],B['pq'],len(B['A']),min(ranks,len(B['A'])),ctypes.c_float(0),ctypes.c_float(0),2 if own else 1); s.filmed=np.clip(film,0,1)*(1-np.clip(g,0,1)); return np.clip(o[...,:3]+(1-np.clip(o[...,4:5],0,1))*s.F.above(M,w,h,f,cy),0,1),o[...,3]/np.maximum(o[...,4],1e-3),g
    def view(s,street,M,X,w=1248,h=704,f=None,cy=.44,slack=.035,film=True):
        """picture, picture without film detail, distance, piece, how much came from the film"""
        f=f or VF; c=camera(M,X,w,h,f,cy); o=np.empty((h,w,6),np.float32); lib().street_draw(ptr(s.P),len(s.P),ptr(c),ptr(o)); a=o[...,4:5].copy(); sky=(1-a)*s.F.above(M,w,h,f,cy); base=o[...,:3]+sky; g=np.zeros((h,w),np.float32); S=s.S[street]
        if film: lib().street_film(ptr(c),ptr(o),ptr(g),ptr(S['roads']),len(S['roads']),ptr(S['nodes']),ptr(S['map']),len(S['map']),S['tag'],ptr(s.F.cams),s.pm,s.pz,len(s.M),ctypes.c_float(slack))
        return np.clip(o[...,:3]+sky,0,1),np.clip(base,0,1),o[...,3]/np.maximum(o[...,4],1e-3),o[...,5].astype(int),g
if __name__=='__main__': (pictures if 'pictures' in sys.argv[3:] else measure)(*sys.argv[1:3])
