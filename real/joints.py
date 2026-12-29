"""New streets are laid out from pieces of the filmed street (branches.py). Where two pieces meet, kerbs, gutters, wheel tracks and the tone of the tar jump. Here the first piece goes on beyond the
joint, along the street, and changes into the second one over some metres; the kerbs of the second one are lined up first. The weather rules of the corners (looks.bin) fade in the same way.
python joints.py <clip> <folder with branches.json, yard.npz> <folder with houses.bin> <plan.json> [look]   plan: {page, free: [x,y,w,h] free place on that page in dots, half: metres to both sides, skip: [[branch, joint],..], dashes?: metres beside the middle where a dashed line lies}
look: only writes joints.jpg (before above, after below) into the working folder"""
import sys, os, json, struct, numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
from PIL import Image, JpegImagePlugin
from branches import load
from common import *
# lap: the pieces overlap a little before the joint, so the first one is trusted only up to there
c,B,F=sys.argv[1],sys.argv[2]+'/',sys.argv[3]+'/'; plan=json.load(open(sys.argv[4])); look=len(sys.argv)>5; dot=.03; wide=7.; ahead=7.6; back=1.05; lap=.78; half=plan['half']; m,BR=load(c,B)
raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; head=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=head['corners']; size=head['page']; o={}
for k,t,w_ in (('pos','<f4',3),('uv','<f4',3),('turn','i1',4),('aim','i1',4),('light','u1',4),('card','<f4',2),('rule','<u4',1),('index','<u4',0),('tone','u1',4)):
    q=n*w_ if w_ else head['triangles']*3; o[k]=np.frombuffer(raw,t,q,at).reshape(-1,w_ or 3).copy(); at+=o[k].nbytes; at+=(4-at%4)%4
rb=open(F+'looks.bin','rb').read(); rl=struct.unpack_from('<I',rb,4)[0]; rh=json.loads(rb[8:8+rl]); N=rh['count']; Lk=len(rh['looks']); V=np.frombuffer(rb,'<f2',N*12*Lk,8+rl).reshape(Lk,N,12); extra=[]
P,U,I=o['pos'].astype(np.float64),o['uv'].astype(np.float64),o['index'].astype(np.int64); tone=o['tone'][:,:3].astype(np.float32)/128; T=P[I]; nr=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); flat=np.abs(nr[:,1])/(np.linalg.norm(nr,axis=1)+1e-12)>.9; mid=T.mean(1); pages=[cv2.imread(F+p) for p in head['pages']]
I0=I.copy()
def coordinates(b,p):
    q=np.stack([p[:,0],-p[:,2]],1); _,i=b.T.query(q); r=q-b.p[i]; t=b.t[i]; return b.u[i]+(r*t).sum(1),t[:,0]*r[:,1]-t[:,1]*r[:,0]
def raster(b,u0,u1):
    """what one sees from above in street coordinates: rows beside the street, columns along it"""
    p0=b.frame(np.array((u0+u1)/2))[0]; near=np.where(flat&(np.hypot(mid[:,0]-p0[0],-mid[:,2]-p0[1])<(u1-u0)/2+half+3))[0]; cs=np.unique(I0[near]); pos=np.full(n,-1); pos[cs]=np.arange(len(cs)); u,lat=coordinates(b,P[cs]); lim=np.interp(u,b.u,b.z)+.5; W,H=int(round((u1-u0)/dot)),int(round(2*half/dot)); img=np.zeros((H,W,3),np.float32); top=np.full((H,W),-1e9); who=np.full((H,W),-1)
    for q in near:
        k=pos[I0[q]]
        if (P[I0[q],1]>lim[k]).any(): continue
        x=(u[k]-u0)/dot; y=(lat[k]+half)/dot; lo=np.maximum(np.floor([x.min(),y.min()]).astype(int),0); hi=np.minimum(np.ceil([x.max(),y.max()]).astype(int),[W,H])
        if (hi<=lo).any(): continue
        D=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if abs(D)<1e-9: continue
        gx,gy=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5); a=((y[1]-y[2])*(gx-x[2])+(x[2]-x[1])*(gy-y[2]))/D; e=((y[2]-y[0])*(gx-x[2])+(x[0]-x[2])*(gy-y[2]))/D; g=1-a-e; h=a*P[I0[q,0],1]+e*P[I0[q,1],1]+g*P[I0[q,2],1]; s=np.s_[lo[1]:hi[1],lo[0]:hi[0]]; ok=(a>=-1e-6)&(e>=-1e-6)&(g>=-1e-6)&(h>top[s])
        if not ok.any(): continue
        w=U[I0[q],:2]*size; uv=a[ok][:,None]*w[0]+e[ok][:,None]*w[1]+g[ok][:,None]*w[2]; col=cv2.remap(pages[int(round(U[I0[q,0],2]))],(uv[:,0]-.5).astype(np.float32).reshape(1,-1),(uv[:,1]-.5).astype(np.float32).reshape(1,-1),cv2.INTER_LINEAR)[0].astype(np.float32)
        img[s][ok]=col*(tone[I0[q,0]]*a[ok][:,None]+tone[I0[q,1]]*e[ok][:,None]+tone[I0[q,2]]*g[ok][:,None])[:,::-1]; top[s][ok]=h[ok]; who[s][ok]=q
    gap=who<0
    if gap.any() and gap.mean()<.2: img=cv2.inpaint(np.clip(img,0,255).astype(np.uint8),gap.astype(np.uint8),3,cv2.INPAINT_TELEA).astype(np.float32)
    return img,who,cs,u,lat
def moved(a,b_,part):
    """how far the second piece lies beside the first one: best agreement of the steps in brightness"""
    f=lambda q:(lambda v:gaussian_filter1d(np.diff(gaussian_filter1d(v,3)),2))(np.median(q.mean(-1),1)); A,Bq=f(a),f(b_); best=(-1,0)
    for s in range(-int(.75/dot),int(.75/dot)+1):
        r=np.arange(part[0]+30,part[1]-30); x,y=A[r],Bq[r-s]; k=(x*y).sum()/np.sqrt((x*x).sum()*(y*y).sum()+1e-9)-abs(s)*dot*.12; best=max(best,(k,s))
    return best[1]*dot if best[0]>.35 else 0.,best[0]
fx,fy,fw,fh=plan['free']; cx,cy=fx,fy; H=int(round(2*half/dot)); W=int(round((ahead+back)/dot)); pad=8; full=np.array(Image.open(F+head['pages'][plan['page']]).convert('RGB')) if not look else None; show=[]; add={k:[] for k in o if k!='index'}; total=n
for b in BR:
    for k in range(1,len(b.pieces)):
        if [b.name,k] in plan.get('skip',[]) or b.pieces[k][0]>b.end-3: continue
        j=b.pieces[k][0]; img,who,cs,u,lat=raster(b,j-ahead-1.8,j+ahead+.4); J=int(round((ahead+1.8)/dot)); g=int(.24/dot); h2=H//2; e=int(round(half/dot*.94))
        sh=[moved(img[:,J-85:J-27],img[:,J+g:J+60],q) for q in ((0,h2),(h2,H))]; X=np.arange(img.shape[1]); d=(X+.5-J)*dot; f=1-np.clip(d/wide,0,1); f=f*f*(3-2*f); rows=np.arange(H)[:,None]; y=(rows+.5)*dot-half; s_=sh[0][0]+(sh[1][0]-sh[0][0])*np.clip((y+3)/6,0,1)
        J0=J-int(lap/dot); gx=np.broadcast_to(np.where(X>J0,2*J0-X,X),(H,len(X))).astype(np.float32); gx=np.maximum(gx,0); on=cv2.remap(img,gx,np.broadcast_to(rows,gx.shape).astype(np.float32),cv2.INTER_LINEAR); own=cv2.remap(img,np.broadcast_to(np.maximum(X,J+g),gx.shape).astype(np.float32),(rows-s_*f/dot*np.ones_like(gx)).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        end=np.clip((half-np.abs(y))/.6,0,1); w=(f*end)[...,None]; new=on*w+own*(1-w); keep=(X<J0)[None,:,None]; new=np.where(keep,img,new); new=img*(1-end[...,None])+new*end[...,None]
        for lt in plan.get('dashes',[]): # a dashed line keeps its own dashes: only its tone follows
            band=1-np.clip((np.abs(y-lt)-.36)/.14,0,1); by=((np.abs(y-lt)>.5)&(np.abs(y-lt)<.95))[:,0]; off=np.median(new[by]-img[by],0); off=cv2.GaussianBlur(off[None].astype(np.float32),(0,0),6)[0]; new=np.where(keep,img,new*(1-band[...,None])+(img+off[None])*band[...,None])
        a0=J-int(round(back/dot)); patch=np.clip(new[:,a0:a0+W]+.5,0,255).astype(np.uint8); show.append(np.vstack([np.clip(img,0,255).astype(np.uint8),np.zeros((6,img.shape[1],3),np.uint8),np.clip(new,0,255).astype(np.uint8)])); cv2.putText(show[-1],f'{b.name} {k}',(6,20),0,.6,(0,255,255),2)
        print(b.name,k,'kerbs moved',[(round(float(v[0]),2),round(float(v[1]),2)) for v in sh])
        if look: continue
        if cx+W+2*pad>fx+fw: cx,cy=fx,cy+H+2*pad
        assert cy+H+2*pad<=fy+fh,'no free place left'; assert full[cy:cy+H+2*pad,cx:cx+W+2*pad].max()<12,'the place is not free'; full[cy:cy+H+2*pad,cx:cx+W+2*pad]=cv2.copyMakeBorder(patch[...,::-1],pad,pad,pad,pad,cv2.BORDER_REPLICATE)
        ps=np.full(n,-1); ps[cs]=np.arange(len(cs)); seen=np.unique(who[:,a0:a0+W]); seen=seen[seen>=0]; q=ps[I0[seen]]; inside=((u[q]>j-back+.05)&(u[q]<j+ahead-.05)&(np.abs(lat[q])<half-.05)).all(1); seen=seen[inside]; uniq,inv=np.unique(I0[seen].ravel(),return_inverse=True); uu,ll=u[ps[uniq]],lat[ps[uniq]]
        # rules of both sides, by the place beside the street
        allseen=np.unique(who); allseen=np.unique(I0[allseen[allseen>=0]]); au,al=u[ps[allseen]],lat[ps[allseen]]; R=lambda sel,l_: (lambda ww: np.einsum('ck,lkr->lcr',ww/ww.sum(1,keepdims=True),V[:,o['rule'][allseen[sel],0]].astype(np.float32)))(np.exp(-.5*((l_[:,None]-al[sel][None])/.7)**2)+1e-6)
        first,second=(au<j-lap)&(au>j-lap-1.8),(au>j+.02)&(au<j+1.8); D=R(first,ll)-R(second,ll); ff=1-np.clip((uu-j)/wide,0,1); ff=ff*ff*(3-2*ff)*(uu>j-.02)*np.clip((half-np.abs(ll))/.6,0,1); r=V[:,o['rule'][uniq,0]].astype(np.float32)+D*ff[None,:,None]
        for key in add: add[key].append(o[key][uniq].copy())
        add['uv'][-1][:]=np.stack([(cx+pad+(uu-j+back)/dot)/size,(cy+pad+(ll+half)/dot)/size,np.full(len(uu),plan['page'])],1); add['tone'][-1][:,:3]=128; add['rule'][-1][:,0]=N+len(extra); 
        base=N+sum(x.shape[1] for x in extra); add['rule'][-1][:,0]=base+np.arange(len(uniq)); extra.append(r.astype('<f2')); I[seen]=(total+np.arange(len(uniq)))[inv].reshape(-1,3); total+=len(uniq); cx+=W+2*pad
if show: wmax=max(s.shape[1] for s in show); cols=4 if H<500 else 5; show+= [np.zeros_like(show[0])]*(-len(show)%cols); cv2.imwrite(WORK+'joints.jpg',np.vstack([np.hstack(show[i:i+cols]) for i in range(0,len(show),cols)]),[1,88])
if look: sys.exit()
for k in add: o[k]=np.concatenate([o[k]]+add[k])
o['index']=I.astype('<u4'); head['corners']=int(total); im=Image.open(F+head['pages'][plan['page']]); q=im.quantization; sub=JpegImagePlugin.get_sampling(im); Image.fromarray(full).save(F+head['pages'][plan['page']],qtables=q,subsampling=sub)
rh['count']=int(N+sum(x.shape[1] for x in extra)); h=json.dumps(rh,separators=(',',':')).encode(); h+=b' '*((-(8+len(h)))%4); open(F+'looks.bin','wb').write(rb[:4]+struct.pack('<I',len(h))+h+b''.join(np.concatenate([V[l_]]+[x[l_] for x in extra]).astype('<f2').tobytes() for l_ in range(Lk)))
h=json.dumps(head,separators=(',',':')).encode(); out=bytearray(raw[:4]+struct.pack('<I',len(h))+h); out+=b'\0'*((4-len(out)%4)%4)
for k in ('pos','uv','turn','aim','light','card','rule','index','tone'): out+=o[k].tobytes(); out+=b'\0'*((4-len(out)%4)%4)
open(F+'houses.bin','wb').write(out); print('joints',len(extra),'new corners',total-n,'rules',rh['count']-N)
