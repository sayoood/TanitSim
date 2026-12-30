# freewalls.py <houses.bin> <strips-shape.json>: marks the garden walls, fences and railings among the modelled bodies (fourth number of `turn`, unused before).
# The film knows the foot of such a wall only thinly: its own ground closed the gaps. On the drawn ground one would look through it, so the page puts the marked bodies half a metre behind
# the film points (`foot` in src/real-houses.js). Houses are not marked: flower pots and doors stand in front of them, and a modelled wall would hide them.
# After houses.py and all later steps that write houses.bin. A second run gives the same result.
import sys,json,os,struct,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from readable import parts
from guardrail import near
def main():
    f=sys.argv[1]; raw=bytearray(open(f,'rb').read()); h,o=parts(bytes(raw)); S=json.load(open(sys.argv[2],encoding='utf8')); at,t=o['turn']; pos=o['pos'][1].reshape(-1,3); I=o['index'][1].reshape(-1,3); card=o['card'][1].reshape(-1,2); turn=t.reshape(-1,4).copy(); turn[:,3]=0
    p=pos[I]; n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]); up=np.abs(n[:,1])/(np.linalg.norm(n,axis=1)+1e-12)<.5; solid=(card[I]==0).all((1,2)); solid[h['triangles']-h['soft']:]=False; hit=np.zeros(len(I),bool); Q=pos[:,[0,2]]
    for k,s in S.items():
        L=np.array([[a,-b] for a,b in s['p']],float); lo,hi=L.min(0)-1,L.max(0)+1; c=np.flatnonzero(((Q>lo)&(Q<hi)).all(1)); m=np.zeros(len(Q),bool); m[c]=near(Q[c],L)<s.get('thick',.2)/2+.12; hit|=m[I].all(1)&up&solid
    hit&=np.ptp(p[...,1],axis=1)<2.6 # lamp and sign posts beside a wall are no wall
    turn[I[hit].ravel(),3]=127; b=turn.astype(t.dtype).tobytes(); raw[at:at+len(b)]=b; open(f+'.new','wb').write(raw); os.replace(f+'.new',f); print(f,'marked',int(hit.sum()),'of',int((up&solid).sum()),'upright triangles,',len(S),'walls')
if __name__=='__main__': main()
