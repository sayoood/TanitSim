"""Street lamps stand where the film shows them. A modelled lamp beside the filmed one is seen twice as soon as the model takes over, also in the exact replay.
python lampposts.py out <clip folder> <copy of the folder>            a copy without the modelled lamps. Record the front camera there: node real/data.mjs with a plan of one camera (60 degrees, step 0.5)
python lampposts.py find <clip folder> <recording/original> <out.json> [sheet.jpg]
      every view votes: a strip around the expected line is straightened, the mast is a narrow band in it that differs from both sides in the same way. Look at the sheet: every view is centred on the found place
python lampposts.py move <clip folder> <plan.json>                    plan {"lamps":[{"at":[x,z],"to":[x,z],"top"?:height of the end of the mast,"arm"?:metres from the mast to the middle of the head,"head"?:[x,y,z] measured (two lines of sight),"sign"?:false (what hangs on it was invented)}],"masts":[at, to, for traffic lights],"cards":[{"at":[x,z],"like":[page,x0,y0,x1,y1],"width":..,"height":..,"top":[r,g,b]}]}
      moves mast, arm, head, the signs on the mast (houses.bin and street.bin), the surface for the laser (shell.bin) and the light of the lamp (scene.json); cards: a plant gets another picture. A second run changes nothing"""
import sys,json,struct,os,numpy as np
def houses(F):
    raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; h=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=h['corners']; o={'head':h,'raw':raw}
    for name,t,w in (('pos','<f4',3),('uv','<f4',3),('turn','i1',4),('aim','i1',4),('light','u1',4),('card','<f4',2),('rule','<u4',1),('index','<u4',3))+((('tone','u1',4),) if h.get('tone') else ()):
        k=(h['triangles'] if name=='index' else n)*w; a=np.frombuffer(raw,t,k,at).copy(); o[name]=a.reshape(-1,w); o['@'+name]=at; at+=a.nbytes; at+=(4-at%4)%4
    return o
def save(F,o,names):
    raw=bytearray(o['raw'])
    for n in names: b=o[n].tobytes(); raw[o['@'+n]:o['@'+n]+len(b)]=b
    open(F+'houses.bin.new','wb').write(raw); os.replace(F+'houses.bin.new',F+'houses.bin')
def bodies(o):
    """parts that hang together, with their boxes; and all lamps: mast, arm, head"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    P=o['pos']; key,inv=np.unique(np.round(P*500).astype(np.int64),axis=0,return_inverse=True); inv=inv.ravel(); T=inv[o['index']]; g=coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),shape=(len(key),len(key))); n,lab=connected_components(g,False); L=lab[inv]
    lo=np.full((n,3),1e9); hi=np.full((n,3),-1e9); np.minimum.at(lo,L,P); np.maximum.at(hi,L,P); cnt=np.bincount(L,minlength=n); s=hi-lo; mid=(lo+hi)/2; lamps=[]
    for i in np.where((s[:,1]>4)&(s[:,[0,2]].max(1)<.4)&(cnt<36)&(cnt>=30))[0]:
        k=np.where((np.abs(mid[:,1]-hi[i,1])<.8)&(np.hypot(mid[:,0]-mid[i,0],mid[:,2]-mid[i,2])<2.6)&(s.max(1)<3.2)&np.isin(cnt,(32,34,40))&(lo[:,1]>lo[i,1]+2.2))[0]
        if len(k)>1: lamps.append((int(i),k.tolist()))
    return L,lo,hi,mid,s,cnt,lamps
def out(F,G):
    os.makedirs(G,exist_ok=True)
    for f in os.listdir(F):
        if f!='houses.bin' and not os.path.exists(G+f): os.link(F+f,G+f)
    o=houses(F); L,*_,lamps=bodies(o); gone=[j for i,k in lamps for j in (i,*k)]; w=np.isin(L[o['index'][:,0]],gone); o['index'][w]=o['index'][w][:,:1]; save(G,o,['index']); print(len(lamps),'lamps,',int(w.sum()),'triangles taken out')
def find(F,D,file,sheet=None):
    import cv2
    o=houses(F); L,lo,hi,mid,s,cnt,lamps=bodies(o); D+='/'; V=[(np.linalg.inv(np.array(q['pose']).reshape(4,4).T),q,cv2.imread(D+q['file']+'.jpg').astype(np.float32)) for q in map(json.loads,open(D+'frames.jsonl'))]; res=[]; tiles=[]
    def proj(M,q,P): X=P@M[:3,:3].T+M[:3,3]; z=-X[:,2]; return np.stack([q['k'][2]+q['k'][0]*X[:,0]/z,q['k'][3]-q['k'][1]*X[:,1]/z],1),z
    def strip(M,q,im,m,H,half):
        uv,z=proj(M,q,np.c_[np.full(len(H),m[0]),H,np.full(len(H),m[2])])
        if z.min()<5 or z.max()>50: return None
        W=np.arange(-half,half+1e-6,.02); x=(uv[:,:1]+W[None]*q['k'][0]/z[:,None]).astype(np.float32); y=np.repeat(uv[:,1:],len(W),1).astype(np.float32); ok=(x>1)&(x<q['w']-2)&(y>3)&(y<q['h']-4)
        return None if ok[:,len(W)//2].sum()<18 else (cv2.remap(im,x,y,cv2.INTER_LINEAR),ok,W,float(z.mean()))
    def band(st,ok,wide):
        k=max(3,int(round(wide/.04))); g=cv2.blur(st,(2*k+1,1)); gap=2*k+4; m,l,r=g[:,gap:-gap],g[:,:-2*gap],g[:,2*gap:]; a,b=m-l,m-r; v=np.where(np.sign(a)==np.sign(b),np.minimum(abs(a),abs(b))*np.sign(a),0).mean(2); w=ok[:,gap:-gap]&ok[:,:-2*gap]&ok[:,2*gap:]; v=np.where(w,np.clip(v,-22,22),0); n=np.maximum(w.sum(0),18); e=np.zeros(st.shape[1]); e[gap:-gap]=np.abs(v.sum(0))/n/12*np.maximum((v>2.5).sum(0),(v<-2.5).sum(0))/n; return np.minimum(e,1)
    for i,_ in lamps:
        m=mid[i]; H=np.linspace(lo[i,1]+1.2,hi[i,1]-.3,70); vs=[(M,q,band(t[0],t[1],s[i,0]*.8),t[2]) for M,q,im in V if (t:=strip(M,q,im,m,H,4.6))]
        if len(vs)<3: continue
        def score(G):
            h=[]
            for M,q,a,W in vs: u0,z0=proj(M,q,m[None]); u1,_=proj(M,q,np.c_[m[0]+G[:,0],np.full(len(G),m[1]),m[2]+G[:,1]]); h.append(np.interp((u1[:,0]-u0[0,0])*z0[0]/q['k'][0],W,a,left=0,right=0))
            return np.mean(h,0)-.012*np.hypot(*G.T),np.array(h)
        grid=lambda g: np.stack(np.meshgrid(g,g,indexing='ij'),-1).reshape(-1,2)
        G=grid(np.arange(-4,4.01,.05)); G=G[np.hypot(*G.T)<=4]; S,_=score(G); G2=G[S.argmax()]+grid(np.arange(-.08,.081,.01)); S2,h2=score(G2); e=S2.argmax(); d=G2[e]; good=int((h2[:,e]>.12).sum()); res.append(dict(at=m[[0,2]].round(3).tolist(),to=(m[[0,2]]+d).round(3).tolist(),far=round(float(np.hypot(*d)),2),score=round(float(S2[e]),2),views=[good,len(vs)])); print(res[-1])
        new=m+[d[0],0,d[1]]; k=[(t,q) for M,q,im in V if (t:=strip(M,q,im,new,H,1.7))]; row=[]
        for j in np.unique(np.linspace(0,len(k)-1,5).astype(int)):
            (st,ok,W,z),q=k[j]; st=np.where(ok[...,None],st,0).astype(np.uint8)[::-1]; t=cv2.resize(st,(260,180)); [cv2.line(t,(130,y),(130,y+10),(0,0,255),1) for y in (0,168)]; cv2.putText(t,f"{m[0]:.0f},{m[2]:.0f} t{q['t']} {z:.0f}m",(3,176),0,.4,(0,255,255),1); row.append(t)
        tiles.append(np.hstack(row+[np.zeros((180,260,3),np.uint8)]*(5-len(row))))
    json.dump({'lamps':res},open(file,'w'),indent=1)
    if sheet: cv2.imwrite(sheet,np.vstack(tiles),[1,88])
def move(F,file):
    from guardrail import read,write
    plan=json.load(open(file,encoding='utf8')); o=houses(F); L,lo,hi,mid,s,cnt,lamps=bodies(o); P=o['pos']; hs,so=read(F+'street.bin'); so[0]=V=so[0].copy(); scene=json.load(open(F+'scene.json',encoding='utf8')); g=scene['ground']; H=np.fromfile(F+'ground.bin','<i2',g['nx']*g['ny']).reshape(g['ny'],g['nx'])/500.; land=lambda p: float(H[int(round((-p[1]-g['y0'])/g['step'])),int(round((p[0]-g['x0'])/g['step']))]); done=0; sb=bytearray(open(F+'shell.bin','rb').read()); _,sn,sm=struct.unpack_from('<III',sb,0); sx=np.frombuffer(sb,'<f4',6,12).copy(); sp=np.frombuffer(sb,'<u2',sn*3,36+sm*12).reshape(-1,3).copy(); X=sx[:3]+sp*(sx[3:]-sx[:3])/65535; X=np.c_[X[:,0],X[:,2],-X[:,1]]   # the surface that the laser meets has the masts too
    def shell(a,d,y0,y1): w=(np.hypot(X[:,0]-a[0],X[:,2]-a[1])<.13)&(X[:,1]>y0-.15)&(X[:,1]<y1+.3); X[w]+=d; return int(w.sum())
    for q in plan.get('lamps',[]):
        a,b=np.array(q['at']),np.array(q['to']); hit=[(i,k) for i,k in lamps if np.hypot(mid[i,0]-a[0],mid[i,2]-a[1])<.03]
        if not hit: print('no lamp at',q['at'],'(moved already?)'); continue
        i,k=hit[0]; near=np.where((np.hypot(mid[:,0]-a[0],mid[:,2]-a[1])<.6)&(s.max(1)<1.3)&(lo[:,1]>lo[i,1]+1)&(hi[:,1]<hi[i,1]))[0]; near=[j for j in near if j not in (i,*k) and np.abs(o['card'][L==j]).max()<1e-4]; d=np.array([b[0]-a[0],land(b)-land(a),b[1]-a[1]]); keep=q.get('sign',True)
        # mast, arm and head: the mast gets its height, the arm its length and direction
        h0=mid[k[int(np.argmax(cnt[k]))]]; T0=np.array([a[0],hi[i,1],a[1]]); T1=np.array([b[0],q.get('top',hi[i,1]+d[1]),b[1]]); e0=(h0-T0)[[0,2]]; n0=np.hypot(*e0); H1=np.array(q['head'],float) if 'head' in q else T1+np.r_[e0[0]/n0*q['arm'],.1,e0[1]/n0*q['arm']] if 'arm' in q else h0+d+[0,T1[1]-T0[1]-d[1],0]
        e1=(H1-T1)[[0,2]]; w=np.arctan2(e1[1],e1[0])-np.arctan2(e0[1],e0[0]); C_,S_=np.cos(w),np.sin(w); spin=lambda v: np.c_[v[:,0]*C_-v[:,2]*S_,v[:,1],v[:,0]*S_+v[:,2]*C_]; y0=lo[i,1]
        def mast(v): return np.c_[v[:,0]+d[0],y0+d[1]+(v[:,1]-y0)*(T1[1]-y0-d[1])/(T0[1]-y0),v[:,2]+d[2]]
        def arm(v): t=((v-T0)[:,[0,2]]@e0/n0**2)[:,None]; return T1+t*(H1-T1)+spin(v-T0-t*(h0-T0))
        def top(v): return H1+spin(v-h0)
        for j in (i,*k): m=L==j; P[m]=(mast if j==i else top if cnt[j]==40 else arm)(P[m].astype(float)); o['turn'][m,:3]=np.round(spin(o['turn'][m,:3].astype(float))) if j!=i else o['turn'][m,:3]
        for j in near: P[L==j]=P[L==j]+d if keep else P[L==j][:1]
        w=(np.hypot(V[:,0]-a[0],V[:,2]-a[1])<.6)&(V[:,1]>y0+1)&(V[:,1]<hi[i,1]); V[w]=V[w]+d if keep else V[w][:1]; g_=[r for r in hs['signs'] if np.hypot(r['p'][0]-a[0],r['p'][2]-a[1])<.4 and r['p'][1]>y0+1]; n=len(g_)
        for r in g_:
            if keep: r['p']=(np.array(r['p'])+d).round(3).tolist()
            else: hs['signs'].remove(r)
        l=[r for r in scene['lamps'] if np.hypot(r['x']-h0[0],r['z']-h0[2])<3 and np.hypot(r['x']-h0[0],r['z']-h0[2])==min(np.hypot(r_['x']-h0[0],r_['z']-h0[2]) for r_ in scene['lamps'])]
        for r in l: r['x'],r['y'],r['z']=(H1-[0,.08,0]).round(2).tolist()
        g0=np.hypot(X[:,0]-a[0],X[:,2]-a[1]); m=(g0<.13)&(X[:,1]>y0-.15)&(X[:,1]<hi[i,1]+.05); u=~m&(g0<n0+.6)&(X[:,1]>hi[i,1]-.5)&(X[:,1]<hi[i,1]+.7); c=int(m.sum()+u.sum()); f_=u&(np.hypot(X[:,0]-h0[0],X[:,2]-h0[2])<.4); X[m]=mast(X[m]); u&=~f_; X[u]=arm(X[u]); X[f_]=top(X[f_])
        done+=1; print('lamp',q['at'],'->',q['to'],'by',np.hypot(d[0],d[2]).round(2),'m, top',hi[i,1].round(2),'->',T1[1].round(2),'arm',n0.round(2),'->',np.hypot(*e1).round(2),'| parts on the mast',len(near),'signs',n,'' if keep else '(taken away)','lights',len(l),'corners for the laser',c)
    for q in plan.get('masts',[]):   # a mast with long arms: what is on the mast moves, the arms get longer or shorter; signals: [{at,to}] places of signals, gone: [middle of a bracket]
        a,b=np.array(q['at']),np.array(q['to']); i=[i for i in np.where((s[:,1]>3)&(s[:,[0,2]].max(1)<.4))[0] if np.hypot(mid[i,0]-a[0],mid[i,2]-a[1])<.03]
        if not i: print('no mast at',q['at'],'(moved already?)'); continue
        w=(np.hypot(P[:,0]-a[0],P[:,2]-a[1])<.3)&(P[:,1]>lo[i[0],1]-.05)&(P[:,1]<hi[i[0],1]+.3)&(np.abs(o['card']).max(1)<1e-4); d=np.array([b[0]-a[0],land(b)-land(a),b[1]-a[1]]); arms=[]
        # an arm keeps its far end, where the signal hangs, and reaches to the new place of the mast; a bracket that is not needed any more goes
        for j in np.where((s[:,[0,2]].max(1)>1)&(s[:,1]<.5)&(lo[:,1]>lo[i[0],1]+2)&(np.hypot(mid[:,0]-a[0],mid[:,2]-a[1])<s[:,[0,2]].max(1)))[0]:
            v=P[L==j].astype(float); r=np.hypot(v[:,0]-a[0],v[:,2]-a[1]); e,h=v[r<r.min()+.2].mean(0),v[r>r.max()-.2].mean(0)
            if r.min()>.35 or np.abs(o['card'][L==j]).max()>1e-4: continue
            line=(e-h)/((e-h)@(e-h)); near=lambda x: (np.linalg.norm(x-h-((x-h)@line)[:,None]*(e-h),axis=1)<.15)&(((x-h)@line)>-.05)&(((x-h)@line)<1.05)
            m=near(X); gone=any(np.linalg.norm(mid[j]-g)<.3 for g in map(np.array,q.get('gone',[])))
            if gone: P[L==j]=P[L==j][:1]; X[m]=[a[0],e[1],a[1]]
            else: P[L==j]=v+((v-h)@line)[:,None]*(d*[1,0,1]); X[m]+=((X[m]-h)@line)[:,None]*(d*[1,0,1])
            w&=L!=j; arms.append(('gone' if gone else 'arm',r.max().round(2),int(m.sum())))
        P[w]+=d.astype('<f4'); c=shell(a,d,lo[i[0],1],hi[i[0],1]); done+=1; n=0
        for g in q.get('signals',[]):
            for r in (h for k in scene['signals'] for h in k.get('heads',[])):
                if np.linalg.norm(np.array([r['x'],r['y'],r['z']])-g['at'])<.02: r['x'],r['y'],r['z']=g['to']; n+=1
        print('mast',q['at'],'->',q['to'],int(w.sum()),'corners, for the laser',c,'| arms',arms,'signals',n)
    pg=o['head']['page']; C=o['card']; U=o['uv']
    for q in plan.get('cards',[]):
        v=np.where((np.hypot(P[:,0]-q['at'][0],P[:,2]-q['at'][1])<.05)&(np.abs(C).max(1)>1e-4))[0]; k,x0,y0,x1,y1=q['like']; u=U[v]; a,b=u[:,:2].min(0),u[:,:2].max(0); f=(u[:,:2]-a)/(b-a); assert len(v)==4,len(v); U[v]=np.c_[(x0+f[:,0]*(x1-x0))/pg,(y0+f[:,1]*(y1-y0))/pg,np.full(4,k)]; C[v]=np.c_[np.sign(C[v,0])*q['width']/2,np.where(f[:,1]<.5,q['height'],0)]; t=np.full((4,4),128,'u1'); t[:,3]=o['tone'][v,3]
        if 'top' in q: t[f[:,1]<.5,:3]=q['top']
        same=np.where((np.abs(C).max(1)>1e-4)&(np.hypot(P[:,0]-q['at'][0],P[:,2]-q['at'][1])>.05)&(U[:,2]==k)&(np.abs(U[:,:2]-U[v[0],:2]).max(1)<(x1-x0+y1-y0)/pg)&(U[:,0]>=x0/pg-1e-4)&(U[:,0]<=x1/pg+1e-4)&(U[:,1]>=y0/pg-1e-4)&(U[:,1]<=y1/pg+1e-4))[0]   # light and rule of the plants with this picture
        for w,z in ((f[:,1]<.5,C[same,1]>.5),(f[:,1]>=.5,C[same,1]<=.5)): o['light'][v[w]]=np.median(o['light'][same[z]],0).astype('u1')
        o['tone'][v]=t; done+=1; print('plant at',q['at'],'has a new picture')
    save(F,o,['pos','uv','card','tone','light','turn']); write(F+'street.bin',hs,so); Y=np.c_[X[:,0],-X[:,2],X[:,1]]; sb[36+sm*12:36+sm*12+sn*6]=np.clip(np.round((Y-sx[:3])/(sx[3:]-sx[:3])*65535),0,65535).astype('<u2').tobytes(); open(F+'shell.bin.new','wb').write(sb); os.replace(F+'shell.bin.new',F+'shell.bin'); json.dump(scene,open(F+'scene.json.new','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False); os.replace(F+'scene.json.new',F+'scene.json'); print(done,'changes')
if __name__=='__main__':
    m,F,*r=sys.argv[1:]; F=F.rstrip('/')+'/'
    if m=='out': out(F,r[0].rstrip('/')+'/')
    if m=='find': find(F,*r)
    if m=='move': sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); move(F,r[0])
