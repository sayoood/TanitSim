"""Front-camera lane observations for testing on locally level, marked roads.
All measurements are in the rear-axle frame. No route or world coordinates.
"""
import io
import numpy as np
from PIL import Image


class LaneSensor:
    def __init__(self, cam, rear):
        if cam['name'] != 'CAM_F0' or cam['distortion']['model'] != 'brown-conrady':
            raise ValueError('Expected calibrated front camera')
        K, D = cam['K'], cam['distortion']
        self.size = (cam['width'],cam['height'])
        self.x = np.arange(5.,18.1,.5)
        self.left = np.arange(-250,251)*.04
        y,x = np.meshgrid(self.left,self.x)
        env = np.stack([-y,np.full_like(x,.01),x-rear,np.ones_like(x)])
        a,b,c = np.einsum('ij,jkl->ikl',np.array(cam['opticalFromRightUpForward'])[:3],env)
        u,v = a/c,b/c
        r = u*u+v*v
        p = 1+r*(D['k1']+r*(D['k2']+r*D['k3']))
        U = np.floor(K[0][0]*(p*u+2*D['p1']*u*v+D['p2']*(r+2*u*u))+K[0][2]).astype(int)
        V = np.floor(K[1][1]*(p*v+D['p1']*(r+2*v*v)+2*D['p2']*u*v)+K[1][2]).astype(int)
        bound = np.tan(np.deg2rad(cam['fov']/2))*D['cover']
        w,h = self.size
        self.valid = (np.abs(u)<bound)&(np.abs(v)<bound*h/w)&(U>=0)&(V>=0)&(U<w)&(V<h)&(c>0)
        self.lookup = (V.clip(0,h-1),U.clip(0,w-1))

    def measure(self, jpeg):
        with Image.open(io.BytesIO(jpeg)) as image:
            if image.size != self.size:
                raise ValueError('Unexpected front raster')
            luminance = np.asarray(image.convert('L'))[self.lookup].astype(np.float32)
        # Compare a bright paint ridge with darker flanks on *both* sides.
        l = luminance
        score = (l[:,5:-5]+.5*(l[:,4:-6]+l[:,6:-4]))*.5-np.maximum(l[:,:-10],l[:,10:])
        score[~(self.valid[:,:-10]&self.valid[:,10:])] = 0
        score[(l[:,5:-5]<100)|(score<34)] = 0
        # A pair of road markings observed on a transverse slice.
        peak = (score[:,1:-1]>=score[:,:-2])&(score[:,1:-1]>score[:,2:])
        pairs = []
        for i,j in enumerate(peak):
            k = np.flatnonzero(j)+1
            if len(k)<2:
                continue
            y = self.left[k+5]
            width = y[:,None]-y[None,:]
            mid = (y[:,None]+y[None,:])*.5
            w = np.minimum(score[i,k,None],score[i,k][None,:])
            w[(width<3.05)|(width>4.65)|(np.abs(mid)>.46*self.x[i])] = 0
            if np.max(w)>0:
                a = np.argmax(w)
                pairs.append((self.x[i],mid.flat[a],width.flat[a]))
        if len(pairs)<7:
            return None
        x,y,w = np.array(pairs).T
        # Median slope excludes short baselines. Reject isolated responses
        # from vehicle paint, signs and headlights via longitudinal support.
        j,k = np.where(x[:,None]-x[None,:]>=2)
        if not len(j):
            return None
        slope = np.median((y[j]-y[k])/(x[j]-x[k]))
        b = np.median(y-slope*x)
        ok = (np.abs(y-slope*x-b)<.17)&(np.abs(w-np.median(w))<.32)
        if ok.sum()<7 or np.ptp(x[ok])<4 or np.min(x[ok])>10:
            return None
        xx,yy = x[ok],y[ok]
        slope = np.sum((xx-xx.mean())*(yy-yy.mean()))/np.sum((xx-xx.mean())**2)
        b = yy.mean()-slope*xx.mean()
        if abs(b)>3 or abs(slope)>.65:
            return None
        return dict(n=int(ok.sum()),near=float(min(xx)),far=float(max(xx)),left_m=round(float(b),5),
                    slope=round(float(slope),5),width_m=round(float(np.median(w[ok])),4))


if __name__ == '__main__':
    import sys,json,zipfile
    for name in sys.argv[1:]:
        with zipfile.ZipFile(name) as archive:
            doc = json.loads(archive.read('manifest.json'))
            lane = LaneSensor(doc['rig'][0],1.324)
            values = [lane.measure(archive.read(str(row['tick'])+'-CAM_F0.jpg')) for row in doc['rows']]
            print(json.dumps(values,allow_nan=False))
