# Packs Poly Haven interior panoramas (CC0) into public/site-rooms.jpg, one
# 1024 x 512 row per room. Windows of the second world look into them.
#   python -I pack-interiors.py <folder with *.hdr> <out.jpg>
import sys,os
import numpy as np
from PIL import Image
ROOMS=['comfy_cafe','decor_shop','phone_shop','gear_store','warm_restaurant','warm_bar','witsand_woolshop','warm_reception_dinner',
 'lythwood_room','lythwood_lounge','hotel_room','kiara_interior','photo_studio_loft_hall','wooden_lounge','poly_haven_studio','small_empty_room_3']
def read_hdr(path):
    d=open(path,'rb').read();i=d.index(b'\n\n')+2;j=d.index(b'\n',i);h,w=[int(v) for v in d[i:j].split()[1::2]];p=j+1
    out=np.zeros((h,w,4),np.uint8)
    for y in range(h):
        assert d[p]==2 and d[p+1]==2;p+=4
        for c in range(4):
            x=0
            while x<w:
                n=d[p];p+=1
                if n>128:n-=128;out[y,x:x+n,c]=d[p];p+=1
                else:out[y,x:x+n,c]=np.frombuffer(d,np.uint8,n,p);p+=n
                x+=n
    e=out[...,3].astype(np.float32)
    return out[...,:3].astype(np.float32)*np.exp2(e-136)[...,None]
rows=[]
for name in ROOMS:
    a=read_hdr(os.path.join(sys.argv[1],name+'_1k.hdr'));L=a@np.array([.2126,.7152,.0722])
    key=np.exp(np.mean(np.log(L[60:440]+1e-4)));a=a*(.20/key);a=a*(1+a/9)/(1+a)          # soft shoulder
    a=np.clip(a,0,1);srgb=np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055)
    rows.append((srgb*255+.5).astype(np.uint8))
Image.fromarray(np.concatenate(rows)).save(sys.argv[2],quality=84,subsampling=1)
print(len(rows),os.path.getsize(sys.argv[2]))
