"""Finer picture for a place where the ground picture is stretched (outside of a bend one dot can cover 10 cm, and a lane line gets steps).
python fineground.py <folder with houses.bin> <plan.json> [look]   plan: {rect:[x0,z0,x1,z1] in metres of the page, dot: 0.025, page: 2, at:[u,v] free place on the page in dots,
 lines:[{p:[[x,z],..], w: width, dash?: [length, period, first], clear?: half width laid new from the tar beside it},..]}
Also blends the weather rules of the corners (looks.bin) across the ease lines and puts the brightness factors of the corners into the picture.
Takes the picture as it is (smooth reading), lays the lines new, writes it into the free place and lets the triangles read it there. look: only writes patch.png"""
import sys, os, json, struct, numpy as np, cv2
from PIL import Image
F,plan=sys.argv[1]+'/',json.load(open(sys.argv[2])); look=len(sys.argv)>3; x0,z0,x1,z1=plan['rect']; dot=plan.get('dot',.025); page=plan['page']; W,H=int(round((x1-x0)/dot)),int(round((z1-z0)/dot))
raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; head=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=head['corners']; size=head['page']; o={}
for k,t,m in(('pos','<f4',3),('uv','<f4',3),('turn','i1',4),('aim','i1',4),('light','u1',4),('card','<f4',2),('rule','<u4',1),('index','<u4',0),('tone','u1',4)):
    if k=='tone' and not head.get('tone'): continue
    c=n*m if m else head['triangles']*3; o[k]=np.frombuffer(raw,t,c,at).reshape(-1,m or 3).copy(); at+=o[k].nbytes; at+=(4-at%4)%4
P,U,I=o['pos'].astype(np.float64),o['uv'].astype(np.float64),o['index'].astype(np.int64); T=P[I]; nrm=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); A=np.linalg.norm(nrm,axis=1)/2
near=((T[:,:,0].max(1)>x0)&(T[:,:,0].min(1)<x1)&(T[:,:,2].max(1)>z0)&(T[:,:,2].min(1)<z1)); flat=np.abs(nrm[:,1])/(2*A+1e-12)>.9
w=U[I][:,:,:2]*size; a1,a2=w[:,1]-w[:,0],w[:,2]-w[:,0]; dots=np.sqrt(A/np.maximum(np.abs(a1[:,0]*a2[:,1]-a1[:,1]*a2[:,0])/2,1e-9)); low=float(plan.get('below',1e9))
pages=[cv2.imread(F+p) for p in head['pages']]; img=np.zeros((H,W,3),np.float32); top=np.full((H,W),-1e9); who=np.full((H,W),-1)
tone=o['tone'][:,:3].astype(np.float32)/128 if 'tone' in o else np.ones((n,3),np.float32)
def spline(A,x,y):
    x,y=x-.5,y-.5; fx,fy=np.floor(x),np.floor(y); a,b=x-fx,y-fy; w=lambda t:((1-t)**3/6,(3*t**3-6*t**2+4)/6,(-3*t**3+3*t**2+3*t+1)/6,t**3/6); X,Y=w(a),w(b); r=0
    for j in range(4):
        for i in range(4): r=r+A[(fy+j-1).astype(int)%size,(fx+i-1).astype(int)%size].astype(np.float32)*(X[i]*Y[j])[:,None]
    return r
for q in np.where(near&flat&(T[:,:,1].max(1)<low))[0]:
    v=T[q]; p=np.stack([(v[:,0]-x0)/dot,(v[:,2]-z0)/dot],1); lo=np.maximum(np.floor(p.min(0)).astype(int),0); hi=np.minimum(np.ceil(p.max(0)).astype(int),[W,H])
    if (hi<=lo).any(): continue
    gx,gy=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5); D=(p[1,1]-p[2,1])*(p[0,0]-p[2,0])+(p[2,0]-p[1,0])*(p[0,1]-p[2,1])
    if abs(D)<1e-9: continue
    a=((p[1,1]-p[2,1])*(gx-p[2,0])+(p[2,0]-p[1,0])*(gy-p[2,1]))/D; b=((p[2,1]-p[0,1])*(gx-p[2,0])+(p[0,0]-p[2,0])*(gy-p[2,1]))/D; c=1-a-b; y=a*v[0,1]+b*v[1,1]+c*v[2,1]; s=np.s_[lo[1]:hi[1],lo[0]:hi[0]]; m=(a>=-1e-6)&(b>=-1e-6)&(c>=-1e-6)&(y>top[s])
    if not m.any(): continue
    uv=a[m][:,None]*w[q,0]+b[m][:,None]*w[q,1]+c[m][:,None]*w[q,2]; img[s][m]=spline(pages[int(round(U[I[q,0],2]))],uv[:,0],uv[:,1])*(tone[I[q,0]]*a[m][:,None]+tone[I[q,1]]*b[m][:,None]+tone[I[q,2]]*c[m][:,None])[:,::-1]; top[s][m]=y[m]; who[s][m]=q
gap=(who<0); print('patch',W,'x',H,'dots, without ground',round(float(gap.mean())*100,2),'%; dots of the old picture there (m): median',round(float(np.median(dots[who[~gap]])),3),'most',round(float(dots[who[~gap]].max()),3))
yy,xx=np.mgrid[0:H,0:W]; X=np.stack([x0+(xx+.5)*dot,z0+(yy+.5)*dot],-1)
for L in plan.get('join',[]): # two pieces of a street end at a line, with kerbs and gutters at another place: beyond the line the first piece goes on, turned by its slope, and changes into the second one over some metres. side: where the second one lies, shift: metres along the line that its kerbs are moved at the line
    a,b=np.array(L['p'],float); e=(b-a)/np.linalg.norm(b-a); nn=np.array([-e[1],e[0]])*L['side']; q=X-a; d=q@nn; u=q@e; f=1-np.clip(d/L['wide'],0,1); f=f*f*(3-2*f)
    def take(d_,u_): p=a+d_[...,None]*nn+u_[...,None]*e; return cv2.remap(img,((p[...,0]-x0)/dot-.5).astype(np.float32),((p[...,1]-z0)/dot-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    m=(d>-.24)&(u>0)&(u<np.linalg.norm(b-a)); end=np.clip(np.minimum(u,np.linalg.norm(b-a)-u)/.3,0,1); on=take(-np.abs(d)-(.24-np.minimum(np.abs(d),.24))*(d<0)-.24*(d>=0),u-L['slope']*np.maximum(d,0)); own=take(np.maximum(d,.24),u-L['shift']*f); w=(f*end)[...,None]; out_=on*w+own*(1-w); img=np.where(m[...,None],out_.astype(np.float32),img)
for L in plan.get('ease',[]): # two pieces of tar with another tone meet along a line: the difference fades over some metres. side 1: only the right side of the line changes, 0: both by half. rules 1: only the weather rules (after a join)
    if L.get('rules'): continue
    p=np.array(L['p'],float); d=np.full((H,W),1e9); u=np.zeros((H,W)); sg=np.ones((H,W)); run=0
    for a,b in zip(p[:-1],p[1:]):
        e=b-a; n2=e@e; kk=np.clip(((X-a)@e)/n2,0,1); r=np.linalg.norm(X-a-kk[...,None]*e,axis=-1); m=r<d; d[m]=r[m]; u[m]=(run+kk*np.sqrt(n2))[m]; sg[m]=np.sign(e[0]*(X-a)[...,1]-e[1]*(X-a)[...,0])[m]; run+=np.sqrt(n2)
    nb=max(int(run/.25),2); bin_=np.clip((u/.25).astype(int),0,nb-1); D=np.zeros((nb,3))
    for i in range(nb):
        q=[np.median(img[(bin_==i)&(sg==s)&(d>.2)&(d<1.1)],0) for s in(1,-1)]; D[i]=q[0]-q[1]
    D=cv2.GaussianBlur(cv2.medianBlur(D.astype(np.float32),5),(1,0),0,sigmaY=4) if nb>5 else D; D=np.clip(D.reshape(nb,3),-45,45); f=1-np.clip(d/L['wide'],0,1); f=f*f*(3-2*f); end=np.clip(np.minimum(u,run-u)/.4+.0,0,1); f=f*np.where((u>0)&(u<run),1,0); v=np.stack([np.interp(u/.25-.5,np.arange(nb),D[:,k]) for k in range(3)],-1); side=L.get('side',0)
    img=img-(sg*f*(np.where(sg>0,1,0) if side else .5))[...,None]*v
    thin=((d<.09)&(u>0)&(u<run)).astype(np.uint8); img=np.where(thin[...,None]>0,cv2.inpaint(np.clip(img,0,255).astype(np.uint8),thin,4,cv2.INPAINT_TELEA).astype(np.float32),img)
for L in plan.get('lines',[]):
    p=np.array(L['p'],float); d=np.full((H,W),1e9); u=np.zeros((H,W)); run=0
    for a,b in zip(p[:-1],p[1:]):
        e=b-a; n2=e@e; k=((X-a)@e)/n2; kk=np.clip(k,0 if run else -9,1 if b is not p[-1] else 9); r=np.linalg.norm(X-a-kk[...,None]*e,axis=-1); m=r<d; d[m]=r[m]; u[m]=(run+kk*np.sqrt(n2))[m]; run+=np.sqrt(n2)
    inside=(u>=0)&(u<=run); cl=L.get('clear',.3); z=(d<cl)&inside
    if z.any():
        bad=(z*255).astype(np.uint8); small=np.clip(img,0,255).astype(np.uint8); ys,xs=np.where(z); s=np.s_[max(ys.min()-20,0):ys.max()+20,max(xs.min()-20,0):xs.max()+20]; img[s]=cv2.inpaint(small[s],bad[s],5,cv2.INPAINT_TELEA).astype(np.float32); rng=np.random.default_rng(1); g=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),.8); img+= (g*z*1.6)[...,None]
    paint=np.clip((L['w']/2-d)/dot+.5,0,1)*inside
    if L.get('dash'): a,b,f=L['dash']; q=(u-f)%b; paint*=np.clip(np.minimum(q,a-q)/dot+.5,0,1)*(u>=f-1e-6)
    paint*=L.get('strong',.92); wear=1-.10*np.clip(cv2.GaussianBlur(np.random.default_rng(2).normal(0,1,(H,W)).astype(np.float32),(0,0),3)*6,0,1); img=img*(1-(paint*wear)[...,None])+np.array(L.get('hue',[196,198,196]),np.float32)[::-1]*(paint*wear)[...,None]
out=np.clip(img+.5,0,255).astype(np.uint8); out=cv2.inpaint(out,gap.astype(np.uint8),3,cv2.INPAINT_TELEA) if 0<gap.mean()<.02 else out
if look: cv2.imwrite(sys.argv[3] if sys.argv[3].endswith('.png') else 'patch.png',out); sys.exit()
# triangles that are seen from above there, lie wholly inside and had a coarser picture read the new one
seen=np.unique(who[who>=0]); full=(T[:,:,0].min(1)>=x0+2*dot)&(T[:,:,0].max(1)<=x1-2*dot)&(T[:,:,2].min(1)>=z0+2*dot)&(T[:,:,2].max(1)<=z1-2*dot); seen=seen[full[seen]&(dots[seen]>plan.get('coarser',.045))]
old=I[seen].ravel(); uniq,inv=np.unique(old,return_inverse=True); new=n+np.arange(len(uniq)); I[seen]=new[inv].reshape(-1,3)
for k in o:
    if k!='index': o[k]=np.concatenate([o[k],o[k][uniq]])
if 'tone' in o: o['tone'][n:,:3]=128
R=F+'looks.bin'
if plan.get('ease') and os.path.exists(R):
    rb=open(R,'rb').read(); rl=struct.unpack_from('<I',rb,4)[0]; rh=json.loads(rb[8:8+rl]); N=rh['count']; q=len(rh['looks']); at=8+rl; assert len(rb)-at==N*24*q,(len(rb)-at,N,q); V=np.frombuffer(rb,'<f2',at and N*12*q,at).reshape(q,N,12); own=V[:,o['rule'][n:,0]].astype(np.float32); X2=o['pos'][n:][:,[0,2]].astype(float); add=np.zeros_like(own)
    for L in plan['ease']:
        p=np.array(L['p'],float); d=np.full(len(X2),1e9); u=np.zeros(len(X2)); sg=np.ones(len(X2)); run=0
        for a,b in zip(p[:-1],p[1:]):
            e=b-a; n2=e@e; kk=np.clip(((X2-a)@e)/n2,0,1); r=np.linalg.norm(X2-a-kk[:,None]*e,axis=1); m=r<d; d[m]=r[m]; u[m]=(run+kk*np.sqrt(n2))[m]; sg[m]=np.sign(e[0]*(X2-a)[:,1]-e[1]*(X2-a)[:,0])[m]; run+=np.sqrt(n2)
        def mean(s): # rules beside the line, by the place along it
            k=(sg==s)&(d<1.6); w=np.exp(-.5*((u[:,None]-u[k][None])/1.2)**2)+1e-6; return np.einsum('ck,lkr->lcr',w/w.sum(1,keepdims=True),own[:,k])
        D=mean(1)-mean(-1); f=1-np.clip(d/L['wide'],0,1); f=f*f*(3-2*f); add-=(sg*f*(np.where(sg>0,1,0) if L.get('side',0) else .5))[None,:,None]*D
    new_=(own+add).astype('<f2'); hit=np.abs(add).max((0,2))>1e-4; k=np.where(hit)[0]; o['rule'][n+k,0]=N+np.arange(len(k)); rh['count']=int(N+len(k)); h=json.dumps(rh,separators=(',',':')).encode(); h+=b' '*((-(8+len(h)))%4); open(R,'wb').write(rb[:4]+struct.pack('<I',len(h))+h+b''.join(np.concatenate([V[l],new_[l,k]]).astype('<f2').tobytes() for l in range(q))); print('blended rules',len(k),'largest change',round(float(np.abs(add).max()),3))
for L in plan.get('lift',[]): # one surface ends some centimetres above the next one, and loose film points between them show like a veil: the lower one starts at the same height and comes down slowly
    a,b=np.array(L['p'],float); e=(b-a)/np.linalg.norm(b-a); X2=o['pos'][n:][:,[0,2]].astype(float); d=L['side']*(e[0]*(X2-a)[:,1]-e[1]*(X2-a)[:,0]); u=(X2-a)@e; k=(np.round(U[uniq,2])==L['page'])&(d>-3)&(u>0)&(u<np.linalg.norm(b-a)); f=1-np.clip(d/L['wide'],0,1); up=L['up']*f*f*(3-2*f)*np.clip(np.minimum(u,np.linalg.norm(b-a)-u)/1.5,0,1)*k; o['pos'][n:,1]+=up.astype(np.float32); print('lifted corners',int((up>1e-3).sum()),'by up to',round(float(up.max()),3))
u0,v0=plan['at']; o['uv'][n:,0]=((o['pos'][n:,0]-x0)/dot+u0)/size; o['uv'][n:,1]=((o['pos'][n:,2]-z0)/dot+v0)/size; o['uv'][n:,2]=page; o['index']=I.astype('<u4'); head['corners']=int(n+len(uniq))
im=Image.open(F+head['pages'][page]); q=im.quantization; from PIL import JpegImagePlugin; sub=JpegImagePlugin.get_sampling(im); full_=np.array(im.convert('RGB')); assert full_[v0:v0+H,u0:u0+W].max()<12,'the place is not free'
pad=8; big=cv2.copyMakeBorder(out[...,::-1],pad,pad,pad,pad,cv2.BORDER_REPLICATE); full_[max(v0-pad,0):v0+H+pad,max(u0-pad,0):u0+W+pad]=big[max(pad-v0,0):,max(pad-u0,0):][:full_.shape[0]-max(v0-pad,0),:full_.shape[1]-max(u0-pad,0)]
Image.fromarray(full_).save(F+head['pages'][page],qtables=q,subsampling=sub)
h=json.dumps(head,separators=(',',':')).encode(); b=bytearray(raw[:4]+struct.pack('<I',len(h))+h); b+=b'\0'*((4-len(b)%4)%4)
for k in('pos','uv','turn','aim','light','card','rule','index','tone'):
    if k in o: b+=o[k].tobytes(); b+=b'\0'*((4-len(b)%4)%4)
open(F+'houses.bin','wb').write(b); print('triangles that read the new picture:',len(seen),'new corners',len(uniq))
