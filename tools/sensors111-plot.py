# Quick look plots of PCD files written by the lidar tools. Usage: python -I sensors111-plot.py in.pcd out.png [bev|front] [extent_m]
import sys,numpy as np
from PIL import Image
def read(p):
    b=open(p,'rb').read();i=b.index(b'DATA binary\n')+12
    n=int(b[:i].split(b'POINTS ')[1].split()[0])
    dt=np.dtype([('x','<f4'),('y','<f4'),('z','<f4'),('i','<f4'),('ring','<u2'),('t','<f4'),('ret','u1'),('label','<u2')]).newbyteorder('<')
    dt=np.dtype({'names':['x','y','z','i','ring','t','ret','label'],'formats':['<f4','<f4','<f4','<f4','<u2','<f4','u1','<u2'],'offsets':[0,4,8,12,16,18,22,23],'itemsize':25})
    return np.frombuffer(b[i:i+n*25],dtype=dt)
def turbo(t):
    t=np.clip(t,0,1)
    r=np.clip(34.61+t*(1172.33-t*(10793.56-t*(33300.12-t*(38394.49-t*14825.05)))),0,255)
    g=np.clip(23.31+t*(557.33+t*(1225.33-t*(3574.96-t*(1073.77+t*707.56)))),0,255)
    b=np.clip(27.2+t*(3211.1-t*(15327.97-t*(27814-t*(22569.18-t*6838.66)))),0,255)
    return np.stack([r,g,b],1).astype(np.uint8)
if __name__=='__main__':
    p=read(sys.argv[1]);out=sys.argv[2];mode=sys.argv[3] if len(sys.argv)>3 else 'bev';ext=float(sys.argv[4]) if len(sys.argv)>4 else 60
    W=H=1000;img=np.zeros((H,W,3),np.uint8)+8
    if mode=='bev': u=p['y'];v=p['x'];c=turbo((p['z']+2)/6)
    else: u=p['y'];v=p['z']+ext*.2;c=turbo(np.clip(np.hypot(p['x'],p['y'])/ext,0,1))
    px=(W/2-u/ext*W/2).astype(int);py=(H*.85-v/ext*H*.85).astype(int) if mode=='bev' else (H*.7-v/ext*H*.7).astype(int)
    ok=(px>=1)&(px<W-1)&(py>=1)&(py<H-1)
    order=np.argsort(p['z'][ok]) if mode=='bev' else np.argsort(-p['x'][ok])
    for dx in (0,1):
        for dy in (0,1): img[py[ok][order]+dy,px[ok][order]+dx]=c[ok][order]
    Image.fromarray(img).save(out)
    print(len(p),'points; range',np.hypot(p['x'],p['y']).max(),'intensity',p['i'].min(),p['i'].max())
