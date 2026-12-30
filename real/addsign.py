# addsign.py <clip folder> <plan.json>: signs that have no modelled body, written into a finished street.bin (after street.py and guardrail.py)
# plan "boards": [{"name":"keepRight","p":[x,y,z] middle of the face,"n":[x,0,z] where it looks to,"w":.6,"h":.6,"text"?,"value"?,"post":.03 (radius, 0 = none), "replaces":.45?}]
# replaces: modelled bodies of houses.bin that stand nearer than this to the middle give way (a post with the picture of a sign). Film points at another distance: name a box in "air" of the plan.
# The place comes from two or more lines of sight in film pictures. A sign that stands there already is left as it is, so a second run changes nothing.
import sys,json,numpy as np,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from guardrail import read,write,RAIL
from readable import parts
def main():
    F,plan=sys.argv[1].rstrip('/')+'/',json.load(open(sys.argv[2],encoding='utf8')); h,o=read(F+'street.bin'); V,N,K,C,L,A,R,T,old,at,tiles=o; g=json.load(open(F+'scene.json',encoding='utf8'))['ground']; H=np.fromfile(F+'ground.bin','<i2',g['nx']*g['ny']).reshape(g['ny'],g['nx'])/500.; done=0; off=np.unpackbits(old)[:h['old']].astype(bool); h['air']=plan.get('air',h.get('air',[]))
    for s in plan.get('boards',[]):
        p=np.array(s['p'],float); n=np.array(s['n'],float); n/=np.linalg.norm(n)
        if any(np.linalg.norm(np.array(q['p'])-p)<.3 and q['name']==s['name'] for q in h['signs']): print(s['name'],'stands there already'); continue
        near=np.argsort(((V[:,[0,2]]-p[[0,2]])**2).sum(1))[:60]; light=np.median(L[near],0).round().astype(int); like=min(h['signs'],key=lambda q:np.linalg.norm(np.array(q['p'])-p)) if h['signs'] else None
        h['signs'].append({'name':s['name'],'p':p.round(3).tolist(),'n':n.round(4).tolist(),'w':s['w'],'h':s['h'],**{k:s[k] for k in ('text','value') if k in s},'light':light.tolist(),'rule':like['rule'] if like else int(R[near[0]])})
        # back of the face and post: steel, as the guard rail
        r=np.cross([0,1.,0],n); r/=np.linalg.norm(r); up=np.array([0,1.,0]); Q=[]; M=[]; ring=[(np.cos(a),np.sin(a)) for a in np.linspace(0,2*np.pi,33)]; tri=lambda a,b,c,t: (Q.extend([a,b,c] if np.cross(b-a,c-a)@t>0 else [a,c,b]),M.extend([t]*3))
        if s['w']==s['h']: E=[p-n*.004+r*x*s['w']/2+up*y*s['h']/2 for x,y in ring]
        else: E=[p-n*.004+r*x*s['w']/2+up*y*s['h']/2 for x,y in ((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))]
        for a,b in zip(E[:-1],E[1:]): tri(p-n*.004,a,b,-n)
        if s.get('post',.03):
            c=p-n*(.012+s.get('post',.03)); i,j=int(round((c[0]-g['x0'])/g['step'])),int(round((-c[2]-g['y0'])/g['step'])); foot=float(H[j,i])-.1; top=p[1]+s['h']*.5; q=s.get('post',.03); D=[(np.cos(a),np.sin(a)) for a in np.linspace(0,2*np.pi,13)]
            for (a,b),(d,e) in zip(D[:-1],D[1:]):
                u,v=r*a+n*b,r*d+n*e; w=[np.r_[c[0],y,c[2]]+z*q for y,z in ((foot,u),(foot,v),(top,v),(top,u))]; t=(u+v)/np.linalg.norm(u+v); tri(w[0],w[1],w[2],t); tri(w[0],w[2],w[3],t)
            print(s['name'],'foot',round(foot+.1,2),'middle',round(p[1]-foot-.1,2),'m above the ground')
        if s.get('replaces'):
            hh,ho=parts(open(F+'houses.bin','rb').read()); P=ho['pos'][1].reshape(-1,3); I=ho['index'][1].reshape(-1,3); q=P[I]; t=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); hit=(np.hypot(P[:,0]-p[0],P[:,2]-p[2])<s['replaces'])[I].all(1)&(np.abs(P[:,1]-p[1])<1.3)[I].all(1)&(np.abs(t[:,1])<.3*np.linalg.norm(t,axis=1)+1e-12); hit[hh['triangles']-hh['soft']:]=False; off|=hit; print('  modelled triangles that give way:',int(hit.sum()))
        m=len(Q); k=len(V); V=np.r_[V,np.array(Q,'<f4')]; N=np.r_[N,np.round(np.array(M)*127).astype('i1')]; K=np.r_[K,np.full(m,RAIL,'u1')]; C=np.r_[C,np.tile(np.array(s.get('tone',[132,135,136]),'u1'),(m,1))]; L=np.r_[L,np.tile(light.astype('u1'),(m,1))]; A=np.r_[A,(1+np.array(Q)@r-p@r).astype('<f4')]; R=np.r_[R,np.full(m,int(R[near[0]]),'<u4')]; T=np.r_[T,(k+np.arange(m).reshape(-1,3)).astype('<u4')]; done+=1
    h['corners'],h['triangles']=len(V),len(T); write(F+'street.bin',h,[V,N,K,C,L,A,R,T,np.packbits(off),at,tiles])
    print(done,'signs added,',len(h['signs']),'in all')
if __name__=='__main__': main()
