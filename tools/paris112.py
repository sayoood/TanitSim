# Paid pictures for the French street decals. Usage: python tools/paris112.py <work folder>
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import nano112 as N
from concurrent.futures import ThreadPoolExecutor
O=os.path.join(sys.argv[1],'')
B='Real photograph, camera exactly straight down, orthographic, flat overcast light without any cast shadow, full-frame camera, 50 mm lens at f/8, unretouched, natural sensor grain. Isolated subject on a transparent background, filling 94 percent of the square picture. '
T={
'cover':B+'One worn French cast-iron street manhole cover: a round cover with a fine raised square tread pattern and two lifting slots, polished by tyres to bright grey on the raised studs, dark rust-brown dirt in the recesses, seated in a square cast-iron frame of the same material. A thin ragged collar of patched dark asphalt around the frame. No readable text.',
'chamber':B+'One worn French telecom chamber cover in a street: rectangular cast-iron frame, wide format 3 to 2, with two triangular cast-iron plates that meet on the diagonal, raised lozenge tread polished by shoes and tyres, dirt and sand in the joints. No readable text.',
'patch':B+'One utility trench repair patch in an old grey asphalt street, wide format 2 to 1: lighter and coarser grey-brown asphalt with visible stones, sunken a little, crumbled ragged edges with loose grit, a dark bitumen seam along two sides. Only the patch itself, nothing around it.',
'fleck':B+'A few remains of old white road paint on a street: three worn elongated white flecks, scraped, cracked and mostly gone, strongly irregular, no solid shapes. Only the paint remains, everything else transparent.',
}
def go(k):return k,N.make(O+k+'.png',T[k],'1K','1:1',(),extra={'background':'transparent'})
with ThreadPoolExecutor(4) as e:
    for r in e.map(go,T):print(r)
