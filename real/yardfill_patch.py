"""A square piece of one ground material whose picture can be laid side by side when every second one is mirrored (meadow around a filmed street, street3d.py)."""
import numpy as np, cv2
from dress import quilt
def patch(raw,box,size):
    a,b,c,d=box; dot,s0,w=float(raw['dot']),float(raw['s0']),float(raw['wide']); x=raw['img'][int((w-d)/dot):int((w-c)/dot),int((a-s0)/dot):int((b-s0)/dot),::-1].astype(np.float32); low=cv2.GaussianBlur(x,(0,0),12,borderType=cv2.BORDER_REFLECT); x=x-low+.3*low+.7*np.median(x.reshape(-1,3),0); o=quilt(np.zeros((size,size,3),np.float32),np.zeros((size,size),bool),x,7,block=48,lap=16,pick=1.7); return np.clip(o,0,255).astype(np.uint8)
