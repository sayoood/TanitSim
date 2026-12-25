"""Trial for snow-covered roads. Fit two dark wheel paths to a ground plane."""
import numpy as np
from edge80 import Rays


class Tracks(Rays):
    def __init__(self,c,refine=True,centred=False):
        # In centred mode use the same nominal half lane as assist().
        # The inferred shoulder cancels out when steering to the midpoint.
        self.half_lane=1.68 if centred else 1.50
        self.refine=refine
        super().__init__(c,lateral_start=-3.0)
        self.dx=self.x[:25]-7.5
        yy=np.arange(-.85,1.66,.025)[:,None,None]
        mm=np.arange(-.20,.201,.01)[None,:,None]
        j=np.rint((yy+mm*self.dx-self.y[0])/.025).astype(np.int32)
        self.indices=j+np.arange(25,dtype=np.int32)*len(self.y)
        self.y0=yy[:,0,0]
        self.m=mm[0,:,0]
        self.bias=-.04*np.abs(yy[...,0])-.13*np.abs(mm[...,0])

    def read(self,rgb):
        if rgb.shape!=(512,960,3) or rgb.dtype!=np.uint8:
            raise ValueError('Expected C1 front image')
        lum=self.sample(rgb)[:25].mean(axis=-1)
        if np.median(lum[:,80:160])<148:
            return None
        # Narrow box blur along the lateral axis. A rut must be darker
        # than the snow between the wheels and outside the wheel track.
        a=np.pad(lum.cumsum(axis=1),((0,0),(1,0)))
        v=np.zeros_like(lum)
        v[:,4:-4]=(a[:,9:]-a[:,:-9])/9
        strength=np.zeros_like(v)
        l,m,r=v[:,:-40],v[:,20:-20],v[:,40:]
        strength[:,20:-20]=np.clip((np.minimum(l,r)-m-2)/13,0,1)*np.clip((m-65)/55,0,1)
        # 1.50 m wheel separation. Demand simultaneous support for both ruts.
        g=np.zeros_like(v)
        l,r=strength[:,:-60],strength[:,60:]
        g[:,30:-30]=np.sqrt(l*r)*self.valid[:25,:-60]*self.valid[:25,60:]
        score=g.ravel()[self.indices]
        means=score.mean(axis=-1)
        i,j=np.unravel_index((means+self.bias).argmax(),means.shape)
        good=score[i,j]>.16
        if good.sum()<10 or min(good[:10].sum(),good[-10:].sum())<3:
            return None
        # The inferred shoulder is a nominal half-lane away from the rut midpoint.
        y=self.y0[i]
        slope=self.m[j]
        if self.refine:
            # Refine the chosen band using its centre of mass. A high-contrast
            # track may produce identical peak votes over a 30 cm plateau.
            neighbourhood=self.indices[i,j,:,None]+np.arange(-14,15)
            w=g.ravel()[neighbourhood]**2
            x=self.dx[:,None]
            z=self.y[neighbourhood%len(self.y)]
            w*=good[:,None]
            mid=(w*x).sum()/w.sum()
            slope=(w*(x-mid)*z).sum()/(w*(x-mid)**2).sum()
            y=(w*z).sum()/w.sum()-slope*mid
        return dict(offset=float(y+self.half_lane),slope=float(slope),
                    votes=float(means[i,j]),support=int(good.sum()),source='paired-ruts')
