# guardrail.py <clip folder> <plan.json>: steel guard rails for the drawn street, written into a finished street.bin (after street.py)
# plan "rails": [{"p":[[x,z],...] course at the posts, "road":1 or -1 (road to the right or to the left of the course), "start":4,"end":3 (metres of the sloped ends), "every":2 (posts),
#                 "hide":[{"p":[[x,z],...],"thick":.2}]}]
# hide: strips of houses.bin with a film picture that stood for the rail before (bodies of one plain colour, as pillars, stay); the exact replay keeps them. Always start from the street.bin of street.py, not from its own result.
import sys,json,struct,zlib,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from readable import parts
RAIL=11; TOP=.75
def read(f):
    b=open(f,'rb').read(); assert b[:4]==b'STR1'; l=struct.unpack_from('<I',b,4)[0]; h=json.loads(b[8:8+l]); r=zlib.decompress(b[8+l:]); at=0; o=[]; n=h['corners']
    for t,m,s in (('<f4',n*3,(-1,3)),('i1',n*3,(-1,3)),('u1',n,(-1,)),('u1',n*3,(-1,3)),('u1',n*2,(-1,2)),('<f4',n,(-1,)),('<u4',n,(-1,)),('<u4',h['triangles']*3,(-1,3)),('u1',(h['old']+7)//8,(-1,)),('u1',h['nx']*h['ny'],(-1,)),('u1',h['tiles']*h['tile']**2*4,(-1,))):
        a=np.frombuffer(r,t,m,at).reshape(s); at+=a.nbytes; at+=(4-at%4)%4; o.append(a)
    return h,o
def write(f,h,o):
    body=b''
    for p in o: q=p.tobytes(); body+=q+b'\0'*((4-len(q)%4)%4)
    d=json.dumps(h).encode(); d+=b' '*((4-len(d)%4)%4); t=f+'.new'; open(t,'wb').write(b'STR1'+struct.pack('<I',len(d))+d+zlib.compress(body,6)); os.replace(t,f)
def near(P,L):
    L=np.asarray(L,float); best=np.full(len(P),9e9)
    for a,b in zip(L[:-1],L[1:]):
        d=b-a
        if d@d<1e-9: continue
        f=np.clip(((P-a)@d)/(d@d),0,1); best=np.minimum(best,np.linalg.norm(P-a-f[:,None]*d,axis=1))
    return best
def main():
    F,plan=sys.argv[1].rstrip('/')+'/',json.load(open(sys.argv[2],encoding='utf8')); h,o=read(F+'street.bin'); assert not any(w.get('rail') for w in h['walls']),'this street has its rails already'
    V,N,K,C,L,A,R,T,old,at,tiles=o; g=json.load(open(F+'scene.json',encoding='utf8'))['ground']; H=np.fromfile(F+'ground.bin','<i2',g['nx']*g['ny']).reshape(g['ny'],g['nx'])/500.
    def land(p): q=np.stack([(p[:,0]-g['x0'])/g['step'],(-p[:,1]-g['y0'])/g['step']],1); i=np.floor(q).astype(int); f=q-i; z=lambda a,b: H[i[:,1]+b,i[:,0]+a]; return (z(0,0)*(1-f[:,0])+z(1,0)*f[:,0])*(1-f[:,1])+(z(0,1)*(1-f[:,0])+z(1,1)*f[:,0])*f[:,1]
    hh,ho=parts(open(F+'houses.bin','rb').read()); P=ho['pos'][1].reshape(-1,3); I=ho['index'][1].reshape(-1,3); painted=np.ptp(ho['uv'][1].reshape(-1,3)[I],axis=1).max(1)>1e-4; off=np.unpackbits(old)[:h['old']].astype(bool); road=np.isin(K,(1,)); light=L[road]; rule=R[road][0]
    for r in plan.get('rails',[]):
        p=np.array(r['p'],float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; q=np.linspace(0,s[-1],int(s[-1]/.25)+1); from scipy.interpolate import CubicSpline
        c=CubicSpline(s,p)(q); d=np.gradient(c,axis=0); d/=np.linalg.norm(d,axis=1)[:,None]; side=np.stack([-d[:,1],d[:,0]],1)*r.get('road',1) # to the road: right of the course seen from above in x, z
        y=land(c); y=np.convolve(np.pad(y,8,mode='edge'),np.ones(17)/17,'valid'); lower=1-np.minimum(1,np.minimum(q/r.get('start',4),(s[-1]-q)/r.get('end',3))); y0=y-lower*(TOP+.02)
        prof=np.array([[.012,.75],[.080,.715],[.080,.665],[.012,.612],[.012,.578],[.080,.525],[.080,.475],[.012,.44]]); new=[[],[],[]] # corners, directions, metres along
        def quad(a,b,c_,d_,sa,sb):
            n=np.cross(b-a,d_-a); n/=np.linalg.norm(n)+1e-12; new[0].extend([a,b,c_,a,c_,d_]); new[1].extend([n]*6); new[2].extend([sa,sb,sb,sa,sb,sa])
        ring=lambda i,back: np.stack([np.r_[c[i,0]+side[i,0]*(x-back),y0[i]+z,c[i,1]+side[i,1]*(x-back)] for x,z in prof])
        def facing(a,b,c_,d_,to,sa,sb): # wound so that the surface looks to 'to'
            n=np.cross(b-a,d_-a); quad(a,b,c_,d_,sa,sb) if n@to>0 else quad(b,a,d_,c_,sb,sa)
        for i in range(len(q)-1):
            for back in (0.,.006):
                E,G=ring(i,back),ring(i+1,back); t=np.r_[side[i,0],0,side[i,1]]*(1 if back==0 else -1)
                for k in range(len(prof)-1): facing(E[k],G[k],G[k+1],E[k+1],t,q[i],q[i+1])
        every=r.get('every',2.)
        for sp in np.arange(every/2,s[-1],every):
            i=int(np.argmin(np.abs(q-sp))); e=np.r_[d[i,0],0,d[i,1]]; f=np.r_[side[i,0],0,side[i,1]]; m=np.r_[c[i,0],0,c[i,1]]-f*.045; lo,hi=y[i]-.15,y0[i]+.70
            if hi-y[i]<.12: continue
            for u,v,a,b in ((e,f,.03,.05),(-e,f,.03,.05),(f,e,.05,.03),(-f,e,.05,.03)): # sides of a post of 6 x 10 cm
                B=[m+u*a+v*x*b+np.r_[0,z,0] for x,z in ((-1,lo),(1,lo),(1,hi),(-1,hi))]; facing(*B,u,sp,sp)
            B=[m+e*x*.03+f*z*.05+np.r_[0,hi,0] for x,z in ((-1,-1),(1,-1),(1,1),(-1,1))]; facing(*B,np.r_[0,1.,0],sp,sp)
        Q,M,Z=(np.array(v) for v in new); m=len(Q); k0=len(V); near_=np.argsort(((V[road][:,[0,2]]-c[len(c)//2])**2).sum(1))[:400]
        V=np.r_[V,Q.astype('<f4')]; N=np.r_[N,np.round(M*127).astype('i1')]; K=np.r_[K,np.full(m,RAIL,'u1')]; C=np.r_[C,np.tile(np.array(r.get('tone',[150,153,152]),'u1'),(m,1))]; L=np.r_[L,np.tile(np.median(light[near_],0).round().astype('u1'),(m,1))]; A=np.r_[A,Z.astype('<f4')]; R=np.r_[R,np.full(m,rule,'<u4')]; T=np.r_[T,(k0+np.arange(m).reshape(-1,3)).astype('<u4')]
        for w in r.get('hide',[]):
            z=near(P[:,[0,2]],w['p'])<w.get('thick',.2); hit=z[I].all(1)&painted; hit[hh['triangles']-hh['soft']:]=False; hit&=~off; off|=hit; print('painted triangles hidden:',int(hit.sum()))
        w=len(c)//12 or 1; h['walls'].append({'p':np.round(c[::w],2).tolist(),'top':np.round(y0[::w]+TOP,2).tolist(),'thick':.12,'rail':True}) # film points at the rail give way too (real-view.js)
        print(f'rail {s[-1]:.1f} m, {m//3} triangles, foot {y.min():.2f} to {y.max():.2f}')
    h['corners'],h['triangles']=len(V),len(T); write(F+'street.bin',h,[V,N,K,C,L,A,R,T,np.packbits(off),at,tiles])
if __name__=='__main__': main()
