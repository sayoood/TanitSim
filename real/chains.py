"""Long points become chains of short ones. A Gaussian is drawn with one distance for its whole length. That holds while it is short against its distance to the eye. Lane lines and kerbs are learned as
points up to 22 m long that pass close by the eye: in the film's own view the training made them fit, but as soon as the camera turns, they stand in the picture as slanted bars.
chains(part, eyes, ratio): every point longer than ratio x (distance to the nearest camera of the film) is replaced by pieces of that length along the same line."""
import numpy as np
from scipy.spatial import cKDTree
GAP=1.3   # distance of two pieces, in lengths (sigma) of a piece
def dense(a):
    """opacity of a long row of pieces with opacity a: mean of the places on a piece and between two"""
    k=np.arange(-6,7); f=lambda u: 1-np.prod(1-np.multiply.outer(a,np.exp(-(k*GAP+u)**2/2)),-1); return (f(0)+f(GAP/4)+f(GAP/2))/3
TABLE=np.r_[0,np.linspace(.0005,.9995,2000)]; ROW=dense(TABLE)
def slim(o):
    """overlapping pieces are denser beside their line than one point: how much thinner they have to be so that one width beside the line is as dense as before"""
    side=np.exp(-.5); a=np.interp(np.minimum(o,.99),ROW,TABLE); return 1/np.sqrt(-2*np.log(np.interp(side*np.minimum(o,.99),ROW,TABLE)/a))
def weights(o,sigma,piece):
    """places (in metres from the middle) and opacities of the pieces: together they are as dense as the long point"""
    p=np.sqrt(sigma**2-piece**2); n=max(1,int(np.ceil(2.6*p/piece/GAP))); x=np.arange(-n,n+1)*piece*GAP; want=np.minimum(o*sigma/p,.9995)*np.exp(-x*x/(2*p*p)); return x,np.interp(want,ROW,TABLE)
def chains(part,eyes,ratio,least=.12):
    X,sc=part['means'],part['scales']; q=part['quats']/np.linalg.norm(part['quats'],axis=1,keepdims=True); k=sc.argmax(1); ln=sc.max(1); T=cKDTree(eyes); d=T.query(X,workers=8)[0]; w,x,y,z=q.T
    M=np.stack([1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)],1).reshape(-1,3,3); ax=M[np.arange(len(X)),:,k]
    # the nearest that any part of the point comes to a camera
    m=np.flatnonzero(ln>ratio*np.maximum(d-2.2*ln,least/ratio)); u=np.linspace(-2.2,2.2,23); near=T.query((X[m,None]+ax[m,None]*(u[None,:,None]*ln[m,None,None])).reshape(-1,3),workers=8)[0].reshape(len(m),-1).min(1); piece=np.maximum(ratio*near,least); second=np.sort(sc[m],1)[:,1]; piece=np.maximum(piece,second); f=ln[m]>1.35*piece; m,piece=m[f],piece[f]
    idx,off,op,size=[],[],[],[]
    for i,s in zip(m,piece): a,b=weights(float(part['opacities'][i]),float(ln[i]),float(s)); idx.append(np.full(len(a),i)); off.append(a); op.append(b); size.append(np.full(len(a),s))
    if not len(m): return part,np.arange(len(X))
    idx,off,op,size=[np.concatenate(v) for v in (idx,off,op,size)]; f=op>.01; idx,off,op,size=idx[f],off[f],op[f],size[f]; stay=np.ones(len(X),bool); stay[m]=False; old=np.flatnonzero(stay); at=np.r_[old,idx]; n=len(old); new={a:(b[at].copy() if b is not None else None) for a,b in part.items()}
    new['means'][n:]+=(ax[idx]*off[:,None]).astype(new['means'].dtype); new['opacities'][n:]=op; new['scales'][n:]*=slim(part['opacities'][idx])[:,None]; new['scales'][n+np.arange(len(idx)),k[idx]]=size
    new['limit'][n:,4]=np.maximum(0,new['limit'][n:,4]-np.abs(off))   # "never seen from nearer than": a piece lies up to its place in the chain nearer than the middle
    print('chains: points',len(m),'longest',round(float(ln[m].max()),1),'m, pieces',len(idx),'middle length',round(float(np.median(size)),2),'m'); return new,at
if __name__=='__main__':
    for o in (.1,.5,.96):
        for r in (1.4,2,5,40):
            s=1.; a=s/r; x,b=weights(o,s,a); t=np.linspace(0,2,400); want=o*np.exp(-t*t/2); got=1-np.prod(1-b[:,None]*np.exp(-(t-x[:,None])**2/(2*a*a)),0); side=np.exp(-.5); thin=np.exp(-.5/slim(o)**2); got2=1-np.prod(1-thin*b[:,None]*np.exp(-(t-x[:,None])**2/(2*a*a)),0); print('opacity',o,'length ratio',r,'pieces',len(x),'largest difference along',np.abs(got-want).max().round(3),'one width beside',np.abs(got2-side*want).max().round(3))
