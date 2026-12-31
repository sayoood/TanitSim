# bench.py <rounds> name=file.dll ...  the same tasks and sizes as bench.mjs, native code
import sys,ctypes as C,numpy as np,time,json,os,hashlib
R=int(sys.argv[1]);V=[a.split('=') for a in sys.argv[2:]];ONLY=os.environ.get('ONLY','').split(',') if os.environ.get('ONLY') else None;r=np.random.default_rng(7);f=np.float32
N,W,CARS,ROWS,BOX,SIDE=600000,768,1500,1024,6000,52
h=r.random(BOX)*6.283;box=np.stack([r.random(BOX)*400+2,r.random(BOX)*400+2,np.cos(h),np.sin(h),1.8+r.random(BOX)*.6,.85+r.random(BOX)*.2],1).astype(f).ravel()
cars=np.stack([r.random(CARS)*500,r.random(CARS)*40-20,r.random(CARS)-.5,5+r.random(CARS)*20,np.zeros(CARS),np.zeros(CARS)],1).astype(f).ravel()
u32,u16=np.uint32,np.uint16;z=lambda n,t=f:np.zeros(n,t);w=((r.random(23816)-.5)*.35).astype(f);inp=(r.random(ROWS*48)*2-1).astype(f);F,U=C.c_float,C.c_uint32
T={'order':([(r.random(N)*300).astype(f),(r.random(N)*30).astype(f),(r.random(N)*300).astype(f),z(N,u16),z(N,u16),z(N,u32),z(N,u32)],'k_order',[F(150),F(2),F(150)],5),
 'terrain':([z(W*W),z(W*W)],'k_terrain',[U(W),U(W),U(10)],0),'noise':([z(W*W),z(W*W)],'k_terrain',[U(W),U(W),U(0)],0),'cars':([cars],'k_cars',[U(300)],0),
 'network':([w,inp,z(ROWS*8)],'k_policy',[],2),'network4':([w,inp,z(ROWS*8)],'k_policy4',[],2),'network8':([w,inp,z(ROWS*8)],'k_policy8',[],2),'contacts':([box,z(SIDE*SIDE+1,u32),z(BOX,u32)],'k_contacts',[U(SIDE)],2)}
L=[(n,C.CDLL(os.path.abspath(p))) for n,p in V];out={}
for k,(A,name,S,o) in T.items():
    if ONLY and k not in ONLY:continue
    X=[]
    for n,l in L:
        g=getattr(l,name+'2',None) if n.endswith('tuned') else None
        if n.endswith('tuned') and g is None:continue
        g=g or getattr(l,name,None)
        if g is None:continue
        g.restype=U if name=='k_contacts' else None;B=[a.copy() for a in A];args=[]
        for b in B:args+=[b.ctypes.data_as(C.c_void_p),C.c_size_t(b.size)]
        X.append([n,g,B,args+S,[],None])
    for q in range(R+2):
        for x in (X if q%2 else X[::-1]):
            for a,b in zip(A,x[2]):b[:]=a
            t=time.perf_counter();v=x[1](*x[3]);t=(time.perf_counter()-t)*1e3
            if q>1:x[4].append(t)
            x[5]=hashlib.sha1(x[2][o].tobytes()+str(v).encode()).hexdigest()[:8]
    print(k);out[k]={}
    for n,g,B,_,m,s in X:
        m.sort();out[k][n]=dict(median=m[len(m)//2],low=m[0],high=m[int(len(m)*.9)],same=s==X[0][5]);print(f'  {n:10} {m[len(m)//2]:8.2f} ms  low {m[0]:8.2f}  90 % {m[int(len(m)*.9)]:8.2f}',s,'same bits' if s==X[0][5] else 'differs')
if os.environ.get('OUT'):json.dump(out,open(os.environ['OUT'],'w'),indent=1)
