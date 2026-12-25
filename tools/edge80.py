"""Metric shoulder measurements from the same calibrated front RGB image."""
import math
import numpy as np


class Rays:
    def __init__(self, c, *, lateral_start=.25):
        if (c.get("name"), c.get("profile"), c.get("width"), c.get("height")) != ("CAM_F0", "c1-caltech", 960, 512):
            raise ValueError("Expected C1 front camera")
        self.x = np.arange(4.5, 14.51, .25)
        self.y = np.arange(lateral_start, 4.51, .025)
        right, forward = np.meshgrid(self.y, self.x)
        xyz = np.stack((right, np.zeros_like(right), forward, np.ones_like(right)))
        M = np.array(c["opticalFromRightUpForward"])
        if (M.shape!=(4,4) or not np.isfinite(M).all()
                or not np.allclose(M[3],[0,0,0,1]) or not np.allclose(M[:3,:3].T @ M[:3,:3],np.eye(3),atol=1.e-9)
                or np.max(np.abs(M[:3,:] @ [c['right'],c['up'],c['forward'],1]))>1.e-8):
            raise ValueError("Invalid C1 front transform")
        x, y, z = np.einsum("ij,jkl->ikl", M[:3], xyz)
        k = c["K"]
        d = c['distortion']
        a,b = x/z, y/z
        r = a*a + b*b
        g = 1+r*(d['k1']+r*(d['k2']+r*d['k3']))
        u = k[0][2]+k[0][0]*(a*g+2*d['p1']*a*b+d['p2']*(r+2*a*a))
        v = k[1][2]+k[1][1]*(b*g+d['p1']*(r+2*b*b)+2*d['p2']*a*b)
        self.xy = np.stack([u,v],-1)
        self.valid = (u>0)&(u<960)&(v>0)&(v<512)&(np.abs(a)<.85)&(np.abs(b)<.45)&(z>0)
        self.col = u.astype('int32').clip(0,959)
        self.row = v.astype('int32').clip(0,511)

    def sample(self,rgb):
        return rgb[self.row,self.col].astype(np.float32)

    def prepare(self):
        # Search straight segments in a short section of the ground plane.
        # y = transverse distance at 7.5 m, m = local tangent.
        self.span = 25
        self.dx = self.x[:self.span]-7.5
        yy = np.arange(.55,3.575,.025)[:,None,None]
        mm = np.arange(-.30,.301,.015)[None,:,None]
        j = np.rint((yy+mm*self.dx-self.y[0])/.025).astype(np.int32)
        self.index = j.clip(4,len(self.y)-5)+np.arange(self.span,dtype=np.int32)*len(self.y)
        self.bias = -.021*np.abs(yy[...,0]-1.70)-.084*np.abs(mm[...,0])
        self.offset = yy[:,0,0]
        self.slope = mm[0,:,0]

    def read(self, rgb):
        if rgb.shape != (512,960,3) or rgb.dtype != np.uint8:
            raise ValueError("Expected decoded CAM_F0 bytes")
        if not hasattr(self,'index'):
            self.prepare()
        L = self.span
        a = self.sample(rgb)[:L]
        lum = .25*a[:,:,0]+.5*a[:,:,1]+.25*a[:,:,2]
        # Positive step at the boundary, smooth tarmac on the road side.
        g = np.zeros_like(lum)
        near = lum[:,2:-6]
        delta = (lum[:,6:-2]-near)*.48+(lum[:,5:-3]-lum[:,3:-5])*.52
        rough = abs(lum[:,:-8]-near)+.45*abs(a[:,2:-6,0]-a[:,2:-6,2])
        g[:,4:-4] = np.clip((delta-5)/19,0,1)*np.clip(1.3-rough/30,0,1)*self.valid[:L,8:]
        # Integrate across distance with a tolerance for mild curvature.
        score = (g+.7*(np.roll(g,1,1)+np.roll(g,-1,1))+.29*(np.roll(g,2,1)+np.roll(g,-2,1)))/2.98
        votes = score.ravel()[self.index].mean(axis=-1)
        i,j = np.unravel_index((votes+self.bias).argmax(),votes.shape)
        start = self.index[i,j]
        local = g.ravel()[start[:,None]+np.arange(-4,5)]
        offset = np.argmax(local,axis=1)-4
        points = self.y[start%len(self.y)+offset]
        weights = local.max(axis=1)
        good = weights>.25
        if good.sum()<10 or votes[i,j]<.22 or min(good[:10].sum(),good[-10:].sum())<3:
            return None
        # Refine sub-grid intercept and slope using weighted least squares.
        x = self.dx
        s = weights.sum()
        m = weights@x/s
        avg = weights@points/s
        slope = (weights*(x-m))@points/(weights@(x-m)**2)
        intercept = avg-slope*m
        return dict(offset=float(intercept),slope=float(slope),votes=float(votes[i,j]),support=int(good.sum()))

def assist(edge, requested, ego):
    """Right-hand traffic, single unmarked lane. No map or vehicle labels."""
    speed = ego['vx']
    if (edge is None or not .40 <= edge['votes'] <= 1.00001
            or not 17 <= edge['support'] <= 25
            or not 1.0 < edge['offset'] < 2.85 or not abs(edge['slope']) <= .22):
        return requested
    # Look ahead from the rear axle, not the camera. Aim about half
    # a lane to the left of the shoulder. Keep C1 within a steering band.
    dx = 7.5 + 1.324
    dy = edge['offset'] - 1.68
    base = ego['wheelbase_m']
    target = math.atan2(2*base*dy,dx*dx+dy*dy)/.57
    steer = max(target-.014,min(target+.014,requested))
    prev = -ego['tire_steering_angle']/.57
    rate = min(.085, .1*1.6*base/(.57*max(1.,speed**2)))
    return max(-.5,min(.5, max(prev-rate, min(prev+rate, steer))))
