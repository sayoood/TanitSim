"""A new street gets the shape of a road. Its heights come from what the film saw from far away and from copied pieces, so it leaned by up to 6 degrees and climbed a metre
within 10 m where two sources met. Here every street of branches.json gets one smooth height along its middle and a surface that is flat across and leans at most 2 percent. Within 3 m of the
filmed way nothing changes, from 10 m on the new shape counts alone; over the first 8 m of a street it comes in softly. What belongs to the film (points, parked cars) stays on the measured ground.
python evenroad.py <clip> <folder>   -> <folder>/even.npz (ground picture's heights; height and lean of every street), ground-even.npz beside the ground of the clip
Then: branches.py, street3d.py, bodyground.py, blender/houses.py, clean.py, solids.py, light.py, page.sh"""
import sys, numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from common import *
from branches import Main,Branch,road_part
LEAN=.02; near=lambda v,a=3.,b=10.: (lambda t: t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def smooth(z,w,reach,step=.5):
    """the smoothest curve near the values z with the weights w; reach: length over which a value of weight .02 still counts"""
    n=len(z); D=np.zeros((n-2,n)); i=np.arange(n-2); D[i,i],D[i,i+1],D[i,i+2]=1,-2,1; return np.linalg.solve(np.diag(w)+.02*(reach/step)**4*D.T@D,w*z)
if __name__=='__main__':
    c,B=sys.argv[1:3]; B+='/'; g=dict(np.load(groundfile(c))); H=g['height'].astype(np.float64).copy(); S=float(g['step']); m=Main(B,film=True); BR=[Branch(m,q,g) for q in m.J['branches']]; way=cKDTree(np.load(WORK+c+'/pose.npz')['C'][:,:2]); known=(g['mask2'] if 'mask2' in g else g['mask'])>0; ny,nx=H.shape; out=dict()
    read=lambda A,p,x0,y0,st,mode=cv2.INTER_LINEAR: cv2.remap(A.astype(np.float32),((p[...,0]-x0)/st).astype(np.float32),((p[...,1]-y0)/st).astype(np.float32),mode,borderMode=cv2.BORDER_REPLICATE)
    a,b_=np.meshgrid(np.arange(m.Z.shape[0]),np.arange(m.Z.shape[1]),indexing='ij'); PZ=m.place(m.s0+a*m.CE,-m.WD+b_*m.CE); Z=m.Z.astype(np.float64).copy(); yy,xx=np.mgrid[0:ny,0:nx]; PG=np.stack([float(g['x0'])+xx*S,float(g['y0'])+yy*S],-1).astype(np.float64)
    far=[near(way.query(q.reshape(-1,2),workers=8)[0]).reshape(q.shape[:-1]) for q in (PZ,PG)]
    for b in BR:
        half=float(b.q.get('half',3.4)); lat=b.side; n=np.stack([-b.t[:,1],b.t[:,0]],-1); p=b.p[:,None]+n[:,None]*lat[None,:,None]; s,d,inn=m.at(p); h=b.z[:,None]+b.cross(lat); h=np.where(inn,m.height(s,np.clip(d,-m.WD,m.WD)),h)
        inside=(p[...,0]>g['x0'])&(p[...,0]<g['x0']+(nx-1)*S)&(p[...,1]>g['y0'])&(p[...,1]<g['y0']+(ny-1)*S); kn=inside&(read(known*1.,p,g['x0'],g['y0'],S,cv2.INTER_NEAREST)>.5); h=np.where(kn,read(H,p,g['x0'],g['y0'],S),h)
        road=np.abs(lat)<half-.3; L=lat[road]; mid=np.median(h[:,road],1); lean=(h[:,road]*L).sum(1)/(L*L).sum(); mid=(h[:,road]-lean[:,None]*L).mean(1); r=near(way.query(b.p)[0]); w=1-r+.02*r
        z=mid*(1-r)+smooth(mid,w,22.)*r; k=lean*(1-r)+smooth(np.where(r>.5,np.clip(lean,-LEAN,LEAN),lean),w,14.)*r; k=np.where(r>.98,np.clip(k,-LEAN,LEAN),k); T=z[:,None]+k[:,None]*lat[None]
        slope=lambda v: float(np.abs(np.gradient(gaussian_filter1d(v,2),.5))[r>.5].max()*100); rough=np.degrees(np.arctan(np.abs(h[:,np.argmin(np.abs(lat-.75))]-h[:,np.argmin(np.abs(lat+.75))])/1.5))[r>.5]
        print(f'{b.name}: steepest {slope(mid):.1f} -> {slope(z):.1f} %, lean of a car {rough.max():.1f} -> {np.degrees(np.arctan(np.abs(k[r>.5]).max())):.1f} degrees, middle moved by up to {np.abs(z-mid).max():.2f} m')
        # both height maps get the road itself, not a difference: they are not the same beyond the measured area. Beside the road each one follows its own edge
        for A,q,f,own in ((Z,PZ,far[0],np.where(inn,m.height(s,np.clip(d,-m.WD,m.WD)),h)),(H,PG,far[1],np.where(inside,read(H,p,g['x0'],g['y0'],S),h))):
            l,i=b.T.query(q.reshape(-1,2),workers=8,distance_upper_bound=half+9); j=np.flatnonzero(np.isfinite(l)); i=i[j]; e=q.reshape(-1,2)[j]-b.p[i]; la=b.t[i,0]*e[:,1]-b.t[i,1]*e[:,0]; al=(b.t[i]*e).sum(1); ok=np.abs(al)<.6; j,i,la,al=j[ok],i[ok],la[ok],al[ok]; u=b.u[i]+al
            edge=[gaussian_filter1d((T-own)[:,np.argmin(np.abs(lat-v*(half-.3)))],4,mode='nearest') for v in (-1,1)]; w_,fade=road_part(la,half); side=np.where(la<0,np.interp(u,b.u,edge[0]),np.interp(u,b.u,edge[1]))*fade; now=A.ravel()[j]; A.ravel()[j]=now+f.ravel()[j]*near(u,0.,8.)*(w_*(np.interp(u,b.u,z)+np.interp(u,b.u,k)*la-now)+(1-w_)*side)
        out[b.name+'_u'],out[b.name+'_z'],out[b.name+'_lean']=b.u,z,k
    np.savez_compressed(B+'even.npz',Z=Z.astype(np.float32),**out); g['height_film']=g['height']; g['height']=H.astype(np.float32); np.savez_compressed(WORK+c+'/ground-even.npz',**g); print(c,'ground changed by more than 5 cm on',round(float((np.abs(H-g['height_film'])>.05).sum()*S*S)),'m2, at most',round(float(np.abs(H-g['height_film']).max()),2),'m')
