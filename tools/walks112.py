"""Wear of pavements for build 0.112: python tools/walks112.py <work folder>
Two pictures of 6 x 6 m become public/walk-c.jpg. Each is divided by its own soft mean, so it holds stains only."""
import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import nano112 as N
from PIL import Image,ImageFilter
from concurrent.futures import ThreadPoolExecutor
O=sys.argv[1].rstrip('/')+'/';os.makedirs(O,exist_ok=True)
B='Real aerial documentary photograph, camera exactly straight down, orthographic, a piece of six by six metres fills the frame edge to edge, even overcast light without any shadow, full-frame camera, 35 mm lens at f/8, unretouched, natural fine sensor grain. '
T={'walk-eu':B+'An old city pavement of smooth pale grey concrete in Germany, cast without any joints or slabs: hundreds of flattened dark and pale chewing gum spots of 2 to 4 centimetres in uneven clusters, drink stains with soft rims, a drip trail, fine sand and dust drifts, a few cigarette ends, small moss traces, worn lighter walking line through the middle. No people, no objects, no text, no joints.',
 'walk-us':B+'An old city sidewalk of poured concrete in New York without any joints: dark ground-in dirt, black gum spots, rust streaks, faint tyre and hand truck marks, hairline cracks, small chipped spots with visible stones, water stains. No people, no objects, no text, no joints, no slabs.'}
def go(k):return k if os.path.exists(O+k+'.png') else N.make(O+k+'.png',T[k],'2K','1:1',()) and k
with ThreadPoolExecutor(2) as e:print(list(e.map(go,T)))
Q=1280;out=np.zeros((Q,Q*2,3),np.uint8)
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4);enc=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,1)**(1/2.4)-.055)
for i,k in enumerate(T):
    a=lin(np.asarray(Image.open(O+k+'.png').convert('RGB').resize((Q,Q),Image.LANCZOS)).astype(float)/255)
    g=a@np.array([.2126,.7152,.0722]);s=np.asarray(Image.fromarray(np.pad(g*255,300,mode='reflect').astype(np.uint8)).filter(ImageFilter.GaussianBlur(150))).astype(float)[300:-300,300:-300]/255
    r=a/np.maximum(s,.02)[...,None];r=r/r.mean((0,1));print(k,'spread',round(float(r.mean(2).std()),3));out[:,i*Q:i*Q+Q]=np.clip(enc(np.clip(.214*r,0,1))*255,0,255).astype(np.uint8)
Image.fromarray(out).save('public/walk-c.jpg',quality=84,optimize=True)
