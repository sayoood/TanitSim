# readable.py <houses.bin> x,y,z [x,y,z ...]: turns the picture of a wall around where its writing would read backwards.
# A wall that the film never saw borrows the picture of a wall it saw (houses.py). When the borrowed wall runs the other way, posters and house numbers are mirrored.
# Each x,y,z is one point on such a wall. The whole wall (same plane, same picture) is turned; nothing else changes. Running it twice brings the old state back.
import sys,json,struct,os,numpy as np
def parts(b):
    n0=struct.unpack_from('<I',b,4)[0]; head=json.loads(b[8:8+n0]); at=8+n0; at+=(4-at%4)%4; n=head['corners']; o={}
    for k,t,m in (('pos','<f4',n*3),('uv','<f4',n*3),('turn','i1',n*4),('aim','i1',n*4),('light','u1',n*4),('card','<f4',n*2),('rule','<u4',n),('index','<u4',head['triangles']*3)):
        o[k]=(at,np.frombuffer(b,t,m,at).copy()); at+=o[k][1].nbytes; at+=(4-at%4)%4
    return head,o
if __name__=='__main__':
    f,*L=sys.argv[1:]; b=bytearray(open(f,'rb').read()); head,o=parts(bytes(b)); P=o['pos'][1].reshape(-1,3); at,uv=o['uv']; U=uv.reshape(-1,3); I=o['index'][1].reshape(-1,3); N=o['turn'][1].reshape(-1,4)[:,:3]/127.; M=P[I].mean(1)
    for q in L:
        q=np.array([float(v) for v in q.split(',')]); near=int(np.argmin(np.linalg.norm(M-q,axis=1))); n=N[I[near,0]].copy(); n[1]=0; n/=np.linalg.norm(n); page=U[I[near,0],2]; r=np.cross([0,1,0],n)
        on=(np.abs((P-P[I[near,0]])@n)<.15)&(U[:,2]==page)&(N@n>.98); F=np.where(on[I].all(1))[0]
        s=P@r; g=np.zeros(len(P),bool); g[I[near]]=True # the connected part of the plane, joined through places, not only through shared corners
        key=np.unique(np.round(P[I[F]].reshape(-1,3),2),axis=0,return_inverse=True)[1].reshape(-1,3); up=np.arange(key.max()+1)
        def root(i):
            while up[i]!=i: up[i]=up[up[i]]; i=up[i]
            return i
        for a,c,d in key: up[root(a)]=root(c); up[root(c)]=root(d)
        own=root(key[np.where(F==near)[0][0],0]); W=F[[root(k[0])==own for k in key]]; V=np.unique(I[W]); other=np.setdiff1d(np.arange(len(I)),W); assert not np.isin(V,I[other]).any(),'corners shared with another wall'
        c=np.polyfit(s[V],U[V,0],1); rest=np.abs(np.polyval(c,s[V])-U[V,0]).max(); assert rest<1e-3,('not one flat picture',rest)
        lo,hi=U[V,0].min(),U[V,0].max(); U[V,0]=lo+hi-U[V,0]; print(f'wall of {len(W)} faces, {np.ptp(s[V]):.1f} m wide, {np.ptp(P[V,1]):.1f} m high: picture turned')
    b[at:at+uv.nbytes]=U.astype('<f4').tobytes(); t=f+'.new'; open(t,'wb').write(b); os.replace(t,f)
