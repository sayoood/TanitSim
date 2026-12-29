"""Parked cars on the drawn street: python restand.py <clip folder> <folder with the first ground.bin>
street.py changes the ground (kerbs, islands, one even road). Every parked car on changed ground gets a second stance (stand2: height, pitch, roll) from the four places of its wheels.
The exact replay keeps the first one. Run it after street.py."""
import sys,json,numpy as np
F,O=sys.argv[1]+'/',sys.argv[2]+'/'; S=json.load(open(F+'scene.json',encoding='utf8')); g=S['ground']; n=g['nx']*g['ny']; A,B=[np.fromfile(f+'ground.bin',np.int16,n).reshape(g['ny'],g['nx'])/500. for f in (F,O)]
def at(H,x,z):
    u=np.clip((x-g['x0'])/g['step'],0,g['nx']-1.001); v=np.clip((-z-g['y0'])/g['step'],0,g['ny']-1.001); i,j=u.astype(int),v.astype(int); a,b=u-i,v-j; return (H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b
for a in S['actors']:
    a.pop('stand2',None)
    if not a.get('still') or a['kind']=='person' or not a.get('stand'): continue
    h=a['h']; W=[(s*.78,f*1.3) for f in (1,-1) for s in (1,-1)]; d=np.array([(dx,dz) for dx in (-.12,0,.12) for dz in (-.12,0,.12)]); x=np.array([a['x']+np.sin(h)*f+np.cos(h)*s for s,f in W])[:,None]+d[:,0]; z=np.array([a['z']-np.cos(h)*f+np.sin(h)*s for s,f in W])[:,None]+d[:,1]
    new,old=at(A,x,z).mean(1),at(B,x,z).mean(1)
    if np.abs(new-old).max()<.02 or abs(new.mean()-a['stand'][0])>.6: continue
    # a wheel a little in the grass looks right, a wheel in the air never does
    p=float(np.arctan((new[0]+new[1]-new[2]-new[3])/2/2.6)); r=float(np.clip(np.arctan((new[0]+new[2]-new[1]-new[3])/2/1.56),-.12,.12)); gap=np.array([new.mean()+np.tan(p)*f+np.tan(r)*s for s,f in W])-new
    a['stand2']=[round(float(new.mean()-max(0,gap.max())*.6-.015),3),round(p,4),round(r,4)]; print(a['id'],'stood',a['stand'],'stands',a['stand2'])
json.dump(S,open(F+'scene.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
