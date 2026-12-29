"""Last touches on finished page files.
python finish.py island <folder with houses.bin> <plan.json>   a small kerbed island for a traffic light that stands on the middle line of a new street; plan: {page, free: [x,y] in dots, drop: [[x,z],..] posts that go away, islands: [[x,z, metres long, metres wide, heading of the road in degrees, z for the foot of its post or null],..]}
python finish.py map <folder with houses.bin, ground.bin, scene.json> <points.json>   the height map takes over the drawn road where the two differ; points.json: [[x, z, height of the map],..] on all lanes, x east, z south"""
import sys, os, json, struct, numpy as np, cv2
from PIL import Image, JpegImagePlugin
F=sys.argv[2]+'/'; plan=json.load(open(sys.argv[3])); raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; head=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=head['corners']; size=head['page']; o={}
NAMES=(('pos','<f4',3),('uv','<f4',3),('turn','i1',4),('aim','i1',4),('light','u1',4),('card','<f4',2),('rule','<u4',1),('index','<u4',0),('tone','u1',4))
for k,t,w in NAMES: q=n*w if w else head['triangles']*3; o[k]=np.frombuffer(raw,t,q,at).reshape(-1,w or 3).copy(); at+=o[k].nbytes; at+=(4-at%4)%4
P,I=o['pos'].astype(float),o['index'].astype(np.int64); T=P[I]; nr=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); flat=np.abs(nr[:,1])>.8*np.linalg.norm(nr,axis=1)
def tops(X,limit):
    """height of the highest flat surface at each place, below its limit"""
    from scipy.spatial import cKDTree
    top=np.full(len(X),np.nan); G=T[flat]; c=G[:,:,[0,2]].mean(1); r=np.linalg.norm(G[:,:,[0,2]]-c[:,None],axis=2).max(1)
    for k,q in enumerate(cKDTree(X).query_ball_point(c,r+1e-6)):
        if not q: continue
        q=np.array(q); a,b,d=G[k]; D=(b[0]-a[0])*(d[2]-a[2])-(d[0]-a[0])*(b[2]-a[2])
        if abs(D)<1e-9: continue
        x,z=X[q,0]-a[0],X[q,1]-a[2]; s=(x*(d[2]-a[2])-(d[0]-a[0])*z)/D; t=((b[0]-a[0])*z-x*(b[2]-a[2]))/D; y=a[1]+s*(b[1]-a[1])+t*(d[1]-a[1]); ok=(s>=-1e-6)&(t>=-1e-6)&(s+t<=1+1e-6)&(y<limit[q]); top[q[ok]]=np.fmax(top[q[ok]],y[ok])
    return top
if sys.argv[1]=='map':
    from scipy.ndimage import gaussian_filter
    from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
    from scipy.spatial import cKDTree
    sc=json.load(open(F+'scene.json',encoding='utf8')); g=sc['ground']; nx,ny,step=g['nx'],g['ny'],g['step']; b=open(F+'ground.bin','rb').read(); h=np.frombuffer(b,'<i2',nx*ny).reshape(ny,nx).astype(float)/500; kind=np.frombuffer(b,'u1',nx*ny,nx*ny*2).reshape(ny,nx); assert len(b)==nx*ny*3; Q=np.array(plan,float); X=Q[:,:2]
    # the map ends where the film ended; new streets go on: room for them, first with the height of the border
    lo=np.ceil(np.maximum(0,[g['x0']+16-X[:,0].min(),g['y0']+16+X[:,1].max()])/step).astype(int); hi=np.ceil(np.maximum(0,[X[:,0].max()+16-g['x0']-(nx-1)*step,-X[:,1].min()+16-g['y0']-(ny-1)*step])/step).astype(int); pad=((lo[1],hi[1]),(lo[0],hi[0])); h=np.pad(h,pad,mode='edge'); kind=np.pad(kind,pad); ny,nx=h.shape; g.update(x0=g['x0']-lo[0]*step,y0=g['y0']-lo[1]*step,nx=nx,ny=ny); d=tops(X,Q[:,2]+1.5)+.05-Q[:,2]; ok=~np.isnan(d); X,d=X[ok],d[ok]
    way=np.stack([sc['ego']['x'],-np.array(sc['ego']['y'])],1); far=np.clip((cKDTree(way).query(X)[0]-30)/20,0,1); d=np.where(np.abs(d)<.02,0,d)*far
    gx,gy=np.meshgrid(g['x0']+np.arange(nx)*step,g['y0']+np.arange(ny)*step); G=np.stack([gx.ravel(),-gy.ravel()],1); e,_=cKDTree(X).query(G); near=e<14; c=np.zeros(nx*ny); v=LinearNDInterpolator(X,d)(G[near]); m=NearestNDInterpolator(X,d)(G[near]); c[near]=np.where(np.isnan(v)|(e[near]>2.5),m,v)*np.clip((14-e[near])/10,0,1); c=gaussian_filter(c.reshape(ny,nx),1.2/step); c[np.abs(c)<.002]=0
    new=np.clip(np.round((h+c)*500),-32768,32767).astype('<i2'); open(F+'ground.bin','wb').write(new.tobytes()+kind.tobytes()); open(F+'scene.json','w',encoding='utf8').write(json.dumps(sc,separators=(',',':'),ensure_ascii=False)); print('map',nx,'x',ny); print('map changed on %.1f %% of its area, by up to %.2f m'%(100*np.mean(c!=0),np.abs(c).max())); sys.exit()
rng=np.random.default_rng(5); page=np.array(Image.open(F+head['pages'][plan['page']]).convert('RGB')); fx,fy=plan['free']; add={k:[] for k in o if k!='index'}; tri=[]; total=n; mid=T.mean(1); gone=np.zeros(len(I),bool)
for x,z in plan.get('drop',[]): gone|=(np.hypot(mid[:,0]-x,mid[:,2]-z)<.9)&~flat&(np.abs(nr[:,1])<.5*np.linalg.norm(nr,axis=1)); print('post at',x,z,'triangles',int(gone.sum()))
def noise(h,w,s): q=rng.normal(size=(h,w)).astype(np.float32); q=cv2.GaussianBlur(q,(0,0),s); return q/q.std()
for x,z,L,W,deg,foot in plan['islands']:
    dot=.01; w,h=int(L/dot),int(W/dot); yy,xx=np.mgrid[0:h,0:w]; R=h/2; ax=np.clip(xx+.5,R,w-R); dist=R-np.hypot(xx+.5-ax,yy+.5-R); along=np.where(yy<R,1.,-1.)*(xx-w/2); kerb=dist<13
    base=np.where(kerb,150.,112.)+3.2*noise(h,w,.8)+3*noise(h,w,5)+4*noise(h,w,22)-np.where(kerb,0,1)*5*(noise(h,w,1.6)>1.1); base-=26*np.exp(-((dist-13)/1.1)**2); base-=30*np.exp(-(((along+1000)%62-31)/.9)**2)*kerb; base-=14*np.exp(-np.maximum(dist,0)/2.2); img=np.stack([base*1.0,base*.995,base*.965],-1); side=np.stack([118+4*noise(16,w,.9)+6*noise(16,w,9)-np.linspace(0,26,16)[:,None]]*3,-1); pad=6
    pic=cv2.copyMakeBorder(np.clip(np.vstack([img,side]),0,255).astype(np.uint8),pad,pad,pad,pad,cv2.BORDER_REPLICATE); s=page[fy:fy+pic.shape[0],fx:fx+pic.shape[1]]; assert s.max()<12,'the place is not free'; s[:]=pic
    a=np.radians(deg); f=np.array([np.cos(a),np.sin(a)]); r=np.array([-f[1],f[0]]); half=(L-W)/2; ang=np.linspace(-np.pi/2,np.pi/2,9); ring=np.concatenate([np.stack([half+W/2*np.cos(ang),W/2*np.sin(ang)],1),np.stack([-half-W/2*np.cos(ang),-W/2*np.sin(ang)],1)]); near=np.argmin(np.hypot(P[:,0]-x,P[:,2]-z)+np.where(o['turn'][:,1]>120,0,99)); xz=np.array([x,z])+ring[:,:1]*f+ring[:,1:]*r; y0=tops(np.vstack([xz,[[x,z]]]),np.full(len(ring)+1,P[near,1]+1)); m=len(ring); c=y0[-1]+.12
    def corner(p,uv,t):
        for k in add: add[k].append(o[k][near:near+1].copy())
        add['pos'][-1][0]=p; add['uv'][-1][0]=[(fx+pad+uv[0])/size,(fy+pad+uv[1])/size,plan['page']]; add['turn'][-1][0]=[int(q*127) for q in t]+[0]; add['tone'][-1][0,:3]=128
    put=lambda q:[(q[0]+L/2)/dot,(q[1]+W/2)/dot]
    corner([x,c+.01,z],[w/2,h/2],[0,1,0]); inner=ring*np.array([(L-.05)/L,(W-.05)/W])
    for q in inner: p=np.array([x,z])+q[0]*f+q[1]*r; corner([p[0],c,p[1]],put(q),[0,1,0])
    for q,p,yb in zip(ring,xz,y0): u=q[0]*f+q[1]*r; u=u/np.linalg.norm(u); corner([p[0],c-.025,p[1]],put(q),[u[0]*.7,.7,u[1]*.7])
    for q,p,yb in zip(ring,xz,y0): u=q[0]*f+q[1]*r; u=u/np.linalg.norm(u); corner([p[0],c-.025,p[1]],[put(q)[0],h+2],[u[0],0,u[1]])
    for q,p,yb in zip(ring,xz,y0): u=q[0]*f+q[1]*r; u=u/np.linalg.norm(u); corner([p[0],yb-.03,p[1]],[put(q)[0],h+14],[u[0],0,u[1]])
    for k in range(m):
        j=(k+1)%m; tri+=[[total,total+1+j,total+1+k],[total+1+k,total+1+j,total+1+m+j],[total+1+k,total+1+m+j,total+1+m+k],[total+1+2*m+k,total+1+2*m+j,total+1+3*m+j],[total+1+2*m+k,total+1+3*m+j,total+1+3*m+k]]
    if foot is not None: q=np.unique(I[(np.hypot(mid[:,0]-x,mid[:,2]-foot[0])<.6)&~flat]); v=(np.ptp(P[q][:,[0,2]],axis=0)); near_=q[np.hypot(P[q,0]-foot[1],P[q,2]-foot[0])<.2]; o['pos'][near_,2]+=foot[2]-foot[0]; print('post moved',len(near_),'corners')
    total+=1+4*m; fy+=pic.shape[0]+4
for k in add: o[k]=np.concatenate([o[k]]+add[k])
side_=lambda t_: (np.cross(o['pos'][t_[:,1]]-o['pos'][t_[:,0]],o['pos'][t_[:,2]]-o['pos'][t_[:,0]])*o['turn'][t_[:,0],:3]).sum(1); tri=np.array(tri); up=np.sign(np.median(np.sign(side_(I[flat][:4000])))); wrong=np.sign(side_(tri))!=up; tri[wrong]=tri[wrong][:,::-1]   # only front sides are drawn
# the see-through triangles stay the last ones
assert not gone[len(I)-head.get('soft',0):].any(); o['index']=np.vstack([tri,I[~gone]]).astype('<u4'); head['corners']=int(total); head['triangles']=int(len(o['index']))
im=Image.open(F+head['pages'][plan['page']]); q=im.quantization; sub=JpegImagePlugin.get_sampling(im); Image.fromarray(page).save(F+head['pages'][plan['page']],qtables=q,subsampling=sub)
h=json.dumps(head,separators=(',',':')).encode(); out=bytearray(raw[:4]+struct.pack('<I',len(h))+h); out+=b'\0'*((4-len(out)%4)%4)
for k,_,_ in NAMES: out+=o[k].tobytes(); out+=b'\0'*((4-len(out)%4)%4)
open(F+'houses.bin','wb').write(out); print('islands',len(plan['islands']),'corners',total-n,'triangles gone',int(gone.sum()))
