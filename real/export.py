"""World file for the browser (read by src/real-splats.js). Map frame (east, north, up) becomes the frame of TaniWorld (x east, y up, z south).
from export import write;  write(path, parts, styles, meta)  parts: list of dict(means,quats,scales,opacities,rgb,sh,kind,object)"""
import json, struct, numpy as np
A=np.array([[1.,0,0],[0,0,1],[0,-1,0]])
def quat_mul(a,b): w,x,y,z=a; W,X,Y,Z=b.T; return np.stack([w*W-x*X-y*Y-z*Z,w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W],1)
QA=np.array([np.sqrt(.5),-np.sqrt(.5),0,0])
def morton(p):
    q=((p-p.min(0))/(np.ptp(p,0).max()+1e-9)*1023).astype(np.uint64); r=np.zeros(len(p),np.uint64)
    for i in range(10):
        for a in range(3): r|=((q[:,a]>>np.uint64(i))&np.uint64(1))<<np.uint64(3*i+a)
    return r
def write(path,parts,styles=None,meta=None,frame='map'):
    cat=lambda k: np.concatenate([p[k] for p in parts]); P,Q,S,O,C,kind,ob=[cat(k) for k in ('means','quats','scales','opacities','rgb','kind','object')]; sh=cat('sh') if all(p.get('sh') is not None for p in parts) else None
    # objects are already in their own frame (x right, y up, z back); only the world is turned
    lim=cat('limit') if all(p.get('limit') is not None for p in parts) else None  # dir x y z, cone, near
    still=ob==0; Q=Q/np.linalg.norm(Q,axis=1,keepdims=True); P=P.copy(); P[still]=P[still]@A.T; Q[still]=quat_mul(QA,Q[still]).astype(Q.dtype)
    if sh is not None: sh=np.where(still[:,None,None],np.stack([-sh[:,1],sh[:,0],sh[:,2]],1),sh)
    if lim is not None: lim=np.c_[np.where(still[:,None],lim[:,:3]@A.T,0),lim[:,3:]]
    # objects stay together, the world is ordered along a space-filling curve
    o=np.lexsort((morton(P),ob)); P,Q,S,O,C,kind,ob=[x[o] for x in (P,Q,S,O,C,kind,ob)]; n=len(P); m=(n+255)//256; box=np.zeros((m,6),np.float32); pos=np.zeros((n,3),np.uint16)
    for b in range(m): s=slice(b*256,min(n,b*256+256)); lo,hi=P[s].min(0),P[s].max(0); hi=np.maximum(hi,lo+1e-6); box[b]=np.r_[lo,hi]; pos[s]=np.round((P[s]-lo)/(hi-lo)*65535)
    big=np.argmax(np.abs(Q),1); Q=Q*np.sign(Q[np.arange(n),big])[:,None]; rest=np.array([[1,2,3],[0,2,3],[0,1,3],[0,1,2]])[big]; s3=np.take_along_axis(Q,rest,1); s3=np.clip(np.round((s3+.70710678)/1.41421356*1023),0,1023).astype(np.uint32); turn=s3[:,0]|s3[:,1]<<10|s3[:,2]<<20|big.astype(np.uint32)<<30
    size=np.clip(np.round((np.log(np.maximum(S,1e-6))+9)/14*255),0,255).astype(np.uint8); col=np.c_[np.clip(np.round(C*255),0,255),np.clip(np.round(O*255),0,255)].astype(np.uint8)
    head=dict(count=n,sh=sh is not None,limits=lim is not None,objects=bool(ob.max()>0),styles=list(styles or {}),**(meta or {})); h=json.dumps(head).encode()
    with open(path,'wb') as f:
        def put(b): f.write(b); f.write(b'\0'*((4-f.tell()%4)%4))
        put(struct.pack('<II',0x31525354,len(h))+h); put(box.tobytes()); put(pos.tobytes()); put(size.tobytes()); put(turn.tobytes()); put(col.tobytes()); put(kind.astype(np.uint8).tobytes())
        if head['objects']: put(ob.astype(np.uint8).tobytes())
        if sh is not None: put(np.clip(np.round(sh[o]*127),-127,127).astype(np.int8).reshape(n,9).tobytes())
        if lim is not None:
            q=lim[o]; c=np.where(q[:,3]>3.1,0,np.clip(np.round(q[:,3]/np.pi*254)+1,1,255)); d=np.where(q[:,4]<=0,0,np.clip(np.round(np.log2(np.maximum(q[:,4],.05)/.25)*24)+1,1,255))
            put(np.clip(np.round(q[:,:3]*127),-127,127).astype(np.int8).tobytes()); put(np.c_[c,d].astype(np.uint8).tobytes())
        for k in head['styles']: put(np.c_[np.clip(np.round(styles[k][o][:,:3]*255),0,255),np.clip(np.round(styles[k][o][:,3]*255),0,255) if styles[k].shape[1]>3 else np.zeros(n)].astype(np.uint8).tobytes())  # fourth number: part of the light that comes straight from the sun
    return n
def limits(w,n):
    """direction, cone and nearest distance of every point; open where the world has none"""
    L=w.get('limit'); return np.tile(np.float32([0,0,0,4,0]),(n,1)) if L is None else np.c_[L['dir'].numpy(),L['cone'].numpy(),L['near'].numpy()].astype(np.float32)
def from_torch(w,ground=None,cut=.02):
    """numbers of a trained world (world.pt)"""
    s={k:v.numpy() for k,v in w['splats'].items()}; op=1/(1+np.exp(-s['opacities'])); keep=op>cut; P=s['means'][keep]; rgb=s['sh0'][keep]*.28209479+.5; kind=np.zeros(len(P),np.uint8)
    if ground is not None:
        g=ground; i=np.clip((P[:,0]-g['x0'])/g['step'],0,g['height'].shape[1]-1).astype(int); j=np.clip((P[:,1]-g['y0'])/g['step'],0,g['height'].shape[0]-1).astype(int); kind[(np.abs(P[:,2]-g['height'][j,i])<.12)&(g['mask']|g['mask2'] if 'mask2' in g else g['mask'])[j,i]]=1
    return dict(means=P,quats=s['quats'][keep],scales=np.exp(s['scales'][keep]),opacities=op[keep],rgb=rgb,sh=s['shN'][keep] if s['shN'].shape[1]==3 else None,kind=kind,object=np.zeros(len(P),np.uint8),limit=limits(w,len(op))[keep])  # the number of a gate is written into the kind, see pack.py
