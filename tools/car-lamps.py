"""Gives the scans without lamp classes real tail lamps. Their lamp units were filed under black trim or window glass, so these cars had black lamps.
The outer faces become red lens (class lamp_rear), with an amber and a white window (class livery, vertex colours). Usage: python tools/car-lamps.py car-fabia.glb [more cars]"""
import sys,re,json,struct,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
T={5121:np.uint8,5122:np.int16,5123:np.uint16,5120:np.int8,5125:np.uint32,5126:np.float32}; K={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
AMBER,WHITE=(.80,.27,.02),(.74,.75,.76)
# mesh that holds the lamp, box of the unit on the right side (x and y from, to; z from), windows: x from, to, y from, to, colour
CARS={'fabia':('trim',(.45,.75,.58,.95,1.76),[(0,1,.705,.775,AMBER),(0,1,.655,.705,WHITE)]),
 'astra':('glass',(.30,.76,.76,.98,1.60),[(.565,.80,.835,.872,AMBER),(.40,.53,.835,.872,WHITE)]),
 'sprinter':('glass',(.70,.86,.65,1.19,2.65),[(0,1,.90,1.0,AMBER),(0,1,.80,.90,WHITE)]),
 'fiat500':('glass',(.45,.68,.70,.95,1.40),[(0,1,.80,.86,AMBER),(0,1,.755,.80,WHITE)])}
def acc(i):
    a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; t=np.dtype(T[a['componentType']]); k=K[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); s=v.get('byteStride',t.itemsize*k)
    x=np.stack([np.frombuffer(B,t,k,o+s*j) for j in range(a['count'])]); return x/float(np.iinfo(t).max) if a.get('normalized') else x
def put(x,kind,target):
    while len(B)%4: B.append(0)
    J['bufferViews'].append({'buffer':0,'byteOffset':len(B),'byteLength':x.nbytes,'target':target}); B.extend(x.tobytes())
    a={'bufferView':len(J['bufferViews'])-1,'componentType':{'float32':5126,'uint32':5125,'uint16':5123}[x.dtype.name],'count':len(x),'type':kind}
    if kind=='VEC3': a['min']=x.min(0).tolist(); a['max']=x.max(0).tolist()
    J['accessors'].append(a); return len(J['accessors'])-1
def cut(V,axis,at):
    """Splits triangles (n,3,6: place and normal) at a height or at a distance from the middle."""
    out=[]
    for t in V:
        d=(abs(t[:,0]) if axis==0 else t[:,1])-at
        if (d>=0).all() or (d<=0).all(): out.append(t); continue
        for sign in (1,-1):
            q=[]
            for i in range(3):
                a,c=t[i],t[(i+1)%3]; da,dc=sign*d[i],sign*d[(i+1)%3]
                if da>=0: q.append(a)
                if da*dc<0: q.append(a+(c-a)*da/(da-dc))
            out+=[np.stack([q[0],q[i],q[i+1]]) for i in range(1,len(q)-1)]
    return np.stack(out)
def mesh(name,V,mat,colour=None):
    P=V[:,:,:3].reshape(-1,3); N=V[:,:,3:].reshape(-1,3); N=N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-6); C=np.zeros((len(P),0)) if colour is None else np.repeat(colour,3,0)
    A,I=np.unique(np.round(np.concatenate([P,N,C],1),4),axis=0,return_inverse=True); A=A.astype(np.float32)   # corners that are the same are stored once
    at={'POSITION':put(A[:,:3].copy(),'VEC3',34962),'NORMAL':put(A[:,3:6].copy(),'VEC3',34962)}
    if colour is not None: at['COLOR_0']=put(A[:,6:].copy(),'VEC3',34962)
    J['meshes'].append({'name':name,'primitives':[{'attributes':at,'indices':put(I.reshape(-1,1).astype(np.uint16 if len(A)<65536 else np.uint32),'SCALAR',34963),'material':mat}]}); J['nodes'].append({'name':name,'mesh':len(J['meshes'])-1})
    for s in J['scenes']:
        if [i for i in s['nodes'] if J['nodes'][i]['name']=='trim']: s['nodes'].append(len(J['nodes'])-1); return
    root=[q for q in J['nodes'] if any(J['nodes'][i]['name']=='trim' for i in q.get('children',[]))][0]; root['children'].append(len(J['nodes'])-1)
def tidy():
    """Leaves out what no mesh uses any more."""
    global B
    acs=sorted({i for m in J['meshes'] for q in m['primitives'] for i in [q['indices'],*q['attributes'].values()]}|{i for a in J.get('animations',[]) for s in a['samplers'] for i in (s['input'],s['output'])}|{s['inverseBindMatrices'] for s in J.get('skins',[]) if 'inverseBindMatrices' in s}); to={a:i for i,a in enumerate(acs)}
    for m in J['meshes']:
        for q in m['primitives']: q['indices']=to[q['indices']]; q['attributes']={k:to[v] for k,v in q['attributes'].items()}
    for a in J.get('animations',[]):
        for s in a['samplers']: s['input'],s['output']=to[s['input']],to[s['output']]
    for s in J.get('skins',[]):
        if 'inverseBindMatrices' in s: s['inverseBindMatrices']=to[s['inverseBindMatrices']]
    J['accessors']=[J['accessors'][i] for i in acs]; users=J['accessors']+[i for i in J.get('images',[]) if 'bufferView' in i]; vs=sorted({a['bufferView'] for a in users}); to={v:i for i,v in enumerate(vs)}; out=bytearray()
    for v in vs:
        while len(out)%4: out.append(0)
        w=J['bufferViews'][v]; o=w.get('byteOffset',0); w['byteOffset']=len(out); out+=B[o:o+w['byteLength']]
    J['bufferViews']=[J['bufferViews'][v] for v in vs]; B=out
    for a in users: a['bufferView']=to[a['bufferView']]
for p in sys.argv[1:]:
    b=open(p,'rb').read(); n=struct.unpack_from('<I',b,12)[0]; J=json.loads(b[20:20+n]); B=bytearray(b[20+n+8:20+n+8+struct.unpack_from('<I',b,20+n)[0]]); key=re.search(r'car-(\w+)\.glb',p)[1]
    if any(m['name']=='lamp_rear' for m in J['meshes']): print(key,'has lamps already'); continue
    source,(x0,x1,y0,y1,z0),windows=CARS[key]
    J['materials']+=[{'name':'lamp_rear','pbrMetallicRoughness':{'baseColorFactor':[.4,.004,.003,1],'roughnessFactor':.1,'metallicFactor':0},'doubleSided':True},{'name':'livery','pbrMetallicRoughness':{'roughnessFactor':.3,'metallicFactor':0},'doubleSided':True}]; red=len(J['materials'])-2
    for pre in ('','mid_','far_'):
        q=[m for m in J['meshes'] if m['name']==pre+source][0]['primitives'][0]; P=acc(q['attributes']['POSITION']); N=acc(q['attributes']['NORMAL'])[:,:3]; I=acc(q['indices']).reshape(-1,3).astype(int)
        u,inv=np.unique(np.round(P,4),axis=0,return_inverse=True); F=inv.reshape(-1)[I]; e=np.concatenate([F[:,:2],F[:,1:]]); c=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(len(u),len(u))),False)[1][F[:,0]]
        hit=np.zeros(len(I),bool)
        for k in np.unique(c):
            V=u[F[c==k].ravel()]; lo,hi=V.min(0),V.max(0); a,z=(lo[0],hi[0]) if lo[0]>0 else (-hi[0],-lo[0])
            if lo[0]*hi[0]>0 and a>x0 and z<x1 and lo[1]>y0 and hi[1]<y1 and lo[2]>z0 and (source!='trim' or hi[1]-lo[1]>.2): hit|=c==k
        V=np.concatenate([P[I[hit]],N[I[hit]]],2).astype(float); print(key,pre+source,len(I),'lamp faces',hit.sum()); assert hit.any()
        q['indices']=put(I[~hit].reshape(-1,1).astype(np.uint16 if len(P)<65536 else np.uint32),'SCALAR',34963)
        for a,z,f,h,_ in windows:
            for w in (f,h): V=cut(V,1,w)
            for w in (a,z):
                if 0<w<1: V=cut(V,0,w)
        m=V[:,:,1].mean(1); x=abs(V[:,:,0].mean(1)); r=np.ones(len(V),bool); col=np.zeros((len(V),3))
        for a,z,f,h,k in windows: s=(m>f)&(m<h)&(x>a)&(x<z); r&=~s; col[s]=k
        if pre=='far_': mesh('far_livery',V[~r],red+1,col[~r]); mesh('far_lamp_rear',V[r],red); continue
        back=V.copy(); back[:,:,:3]-=back[:,:,3:]*.004; col[r]=(.30,.012,.008)                          # the reflector shows through the red glass
        if source=='glass': back,col=back[~r],col[~r]                                                  # these scans have a reflector of their own
        mesh('mid_livery' if pre else 'livery_90',back,red+1,col); mesh(pre+'lamp_rear',V[r],red)
    tidy(); J['buffers'][0]['byteLength']=len(B); j=json.dumps(J,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); B+=b'\0'*(-len(B)%4)
    open(p,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B)); print(key,'bytes',28+len(j)+len(B))
