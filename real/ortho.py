"""What the ground of houses.bin looks like from above (.png), and its height (-h.npy): python ortho.py <clip folder> <out prefix> x0 z0 x1 z1 dot   (page metres)"""
import sys,json,struct,numpy as np,cv2
from PIL import Image
if __name__=='__main__': F,out=sys.argv[1]+'/',sys.argv[2]; x0,z0,x1,z1,dot=map(float,sys.argv[3:8])
def read(F):
    raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; h=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=h['corners']; o={}
    for k,t,w in (('pos','<f4',3),('uv','<f4',3),('turn','i1',4),('aim','i1',4),('light','u1',4),('card','<f4',2),('rule','<u4',1),('index','<u4',0),('tone','u1',4)):
        q=n*w if w else h['triangles']*3; o[k]=np.frombuffer(raw,t,q,at).reshape(-1,w or 3).copy(); at+=o[k].nbytes; at+=(4-at%4)%4
    return h,o
if __name__=='__main__':
    h,o=read(F); P=o['pos']; I=o['index'][:h['triangles']-h['soft']].astype(np.int64); T=P[I]; nr=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); L=np.linalg.norm(nr,axis=1)+1e-12; flat=(nr[:,1]/L>.9)&(o['card'][I[:,0]]==0).all(1)
    print({k:v for k,v in h.items() if not isinstance(v,(list,dict))},'ground-like',flat.sum()); pages=[np.array(Image.open(F+p).convert('RGB')) for p in h['pages']]; S=h['page']
    W,H=int((x1-x0)/dot),int((z1-z0)/dot); img=np.zeros((H,W,3),np.uint8); top=np.full((H,W),-99.,np.float32); U=o['uv']; tone=o['tone'][:,:3].astype(np.float32)/128
    sel=np.where(flat&(T[:,:,0].max(1)>x0)&(T[:,:,0].min(1)<x1)&(T[:,:,2].max(1)>z0)&(T[:,:,2].min(1)<z1))[0]; m=T[sel,:,1].mean(1)
    # what lies clearly above the ground (roofs) goes: compare with the height map
    s=json.load(open(F+'scene.json',encoding='utf8'))['ground']; HM=np.fromfile(F+'ground.bin',np.int16,s['nx']*s['ny']).reshape(s['ny'],s['nx'])/500.; c=T[sel].mean(1); hi=HM[np.clip(((-c[:,2]-s['y0'])/s['step']).astype(int),0,s['ny']-1),np.clip(((c[:,0]-s['x0'])/s['step']).astype(int),0,s['nx']-1)]; sel=sel[m-hi<1.9]
    for q in sel:
        x=(T[q,:,0]-x0)/dot-.5; y=(T[q,:,2]-z0)/dot-.5; a0,b0=max(0,int(np.ceil(x.min()))),max(0,int(np.ceil(y.min()))); a1,b1=min(W,int(x.max())+1),min(H,int(y.max())+1)
        if a1<=a0 or b1<=b0: continue
        D=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
        if abs(D)<1e-9: continue
        gx,gy=np.meshgrid(np.arange(a0,a1),np.arange(b0,b1)); a=((y[1]-y[2])*(gx-x[2])+(x[2]-x[1])*(gy-y[2]))/D; b=((y[2]-y[0])*(gx-x[2])+(x[0]-x[2])*(gy-y[2]))/D; e=1-a-b; hh=a*T[q,0,1]+b*T[q,1,1]+e*T[q,2,1]; ok=(a>=-1e-6)&(b>=-1e-6)&(e>=-1e-6)&(hh>top[b0:b1,a0:a1])
        if not ok.any(): continue
        i=I[q]; uv=a[ok][:,None]*U[i[0],:2]+b[ok][:,None]*U[i[1],:2]+e[ok][:,None]*U[i[2],:2]; col=cv2.remap(pages[int(round(U[i[0],2]))],(uv[:,0]*S-.5).astype(np.float32).reshape(1,-1),(uv[:,1]*S-.5).astype(np.float32).reshape(1,-1),cv2.INTER_LINEAR)[0]*(a[ok][:,None]*tone[i[0]]+b[ok][:,None]*tone[i[1]]+e[ok][:,None]*tone[i[2]])
        img[b0:b1,a0:a1][ok]=np.clip(col,0,255); top[b0:b1,a0:a1][ok]=hh[ok]
    Image.fromarray(img).save(out+'.png'); np.save(out+'-h.npy',top); print(img.shape,'covered',(top>-90).mean().round(3))
