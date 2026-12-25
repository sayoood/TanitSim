# Paid pictures for the weathered metal. Usage: python tools/metal112.py <work folder>
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import nano112 as N
from concurrent.futures import ThreadPoolExecutor
O=os.path.join(sys.argv[1],'')
B='Real close-up photograph, camera exactly perpendicular to a flat surface, one square metre fills the frame edge to edge, even overcast daylight, no reflections of the photographer, full-frame camera, 50 mm macro lens at f/8, unretouched, natural fine sensor grain. '
T={
'coat':B+'The flat sheet-metal housing of an old roadside traffic signal cabinet in dark grey powder coat after fifteen years outdoors: fine orange-peel texture, dried dust film, small stone chips, thin scratches, wiped areas, tiny bird and insect specks, faint fingerprints. No text, no stickers, no screws, no edges.',
'zinc':B+'Hot-dip galvanised steel of an old street sign post seen flat: spangle crystals of different grey, matt white zinc bloom, thin drip runs, small brown rust freckles, dust. No text, no edges, no holes.',
'rain':B+'Painted light grey metal wall with thin dark vertical rain streaks of road grime that start at different heights and fade out downwards, exactly vertical, between them cleaner paint. No text, no edges, no seams.',
}
def go(k):return k,N.make(O+k+'.png',T[k],'1K','1:1',())
with ThreadPoolExecutor(3) as e:
    for r in e.map(go,T):print(r[0],bool(r[1]))
from PIL import Image,ImageFilter
import numpy as np
L=[]
for k in T:
    g=np.asarray(Image.open(O+k+'.png').convert('L').resize((1024,1024),Image.LANCZOS)).astype(float)
    big=np.asarray(Image.fromarray(np.pad(g,256,mode='wrap').astype(np.uint8)).filter(ImageFilter.GaussianBlur(110))).astype(float)[256:-256,256:-256]
    g=g/np.maximum(big,8)
    # Seamless: cross-fade each border with the shifted picture.
    s=np.roll(g,(512,512),(0,1));x=np.abs(np.linspace(-1,1,1024));w=np.clip((x-.72)/.24,0,1);w=np.maximum(w[None],w[:,None]);w=w*w*(3-2*w);g=g*(1-w)+s*w
    sd=g.std();g=1+(g-1)*min(3,.20/sd);L.append(np.clip(g*127,0,255));print(k,round(sd,3))
Image.fromarray(np.dstack(L).astype(np.uint8)).save(r'G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA/public/patina.jpg',quality=90,subsampling=0)
s=Image.new('RGB',(1500,500))
for i,k in enumerate(T):s.paste(Image.open(O+k+'.png').convert('RGB').resize((500,500)),(i*500,0))
s.save(O+'z.jpg')
