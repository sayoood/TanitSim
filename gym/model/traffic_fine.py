"""Cars, vans, coach and cyclist of hall 4 at full quality for the camera in the eyes of a robot, added to the coarse ones of traffic_pack.py.
  python traffic_fine.py <public folder> <coarse.bin> <public/look-traffic.bin> <folder with node_modules/meshoptimizer>
Everything that nobody can see from outside goes away first (ray tracing), then meshoptimizer thins the rest with a limit for the error of shape and shading.
Positions int16 / 2048 m, normals int8, material uint8, padded to 4 bytes, triangles uint16. Meshes with more than 65,000 corners are not allowed."""
import sys, json, struct, subprocess, tempfile, os, numpy as np, trimesh
from scipy.spatial import cKDTree
pub, coarse, out, tools = sys.argv[1:5]; rng = np.random.default_rng(2)
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
CLASS = ['paint', 'glass', 'trim', 'chrome', 'rubber', 'rim', 'lamp_front', 'lamp_rear', 'skin', 'cloth']; ALIAS = dict(interior='trim')
LIST = [(k, 'car-'+k+'.glb', 4.6, 1.86, None) for k in ('astra', 'bmw3', 'eclass', 'e63wagon', 'model3', 'fabia', 'eqe', 'rs6')]+[('van', 'car-sprinter.glb', 5.92, 2., 2.66), ('coach', 'car-coach.glb', 11.8, 2.52, 3.55)]
TURN = ('coach',)      # stored with its front to the back: until 0.116 the coach drove backwards. Its lamps carry the wrong names, too
NODE = """
import fs from 'node:fs';const [,,tools,a,b]=process.argv,{MeshoptSimplifier:S}=await import('file:///'+tools.replaceAll('\\\\','/')+'/node_modules/meshoptimizer/index.js');await S.ready;const d=fs.readFileSync(a),u=new Uint32Array(d.buffer,d.byteOffset,4),[nv,ni]=u,err=new Float32Array(d.buffer,d.byteOffset+8,2),o=d.byteOffset+16,P=new Float32Array(d.buffer.slice(o,o+12*nv)),N=new Float32Array(d.buffer.slice(o+12*nv,o+24*nv)),I=new Uint32Array(d.buffer.slice(o+24*nv,o+24*nv+4*ni));
const [q,e]=S.simplifyWithAttributes(I,P,3,N,3,[err[1],err[1],err[1]],null,0,err[0],['ErrorAbsolute']);fs.writeFileSync(b,Buffer.from(q.buffer,q.byteOffset,q.byteLength))"""
tmp = tempfile.mkdtemp(); js = os.path.join(tmp, 's.mjs'); open(js, 'w').write(NODE)
def thin(p, n, f, err, w):
    a, b = os.path.join(tmp, 'a'), os.path.join(tmp, 'b'); open(a, 'wb').write(struct.pack('<IIff', len(p), f.size, err, w)+p.astype('<f4').tobytes()+n.astype('<f4').tobytes()+f.astype('<u4').tobytes()); subprocess.run(['node', js, tools, a, b], check=True); return np.fromfile(b, '<u4').reshape(-1, 3)
def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20+n]); B = b[28+n:]
    def get(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize*c); m = a['count']
        r = np.lib.stride_tricks.as_strided(np.frombuffer(B[o:o+st*(m-1)+t.itemsize*c], 'u1'), (m, t.itemsize*c), (st, 1)).copy().view(t).reshape(m, c); return r/float(np.iinfo(t).max) if a.get('normalized') else r
    P, N, F, K, at = [], [], [], [], 0
    def walk(i, W):
        nonlocal at, K; q = J['nodes'][i]; m = np.eye(4)
        if 'matrix' in q: m = np.array(q['matrix'], float).reshape(4, 4).T
        else:
            x, y, z, w = q.get('rotation', (0, 0, 0, 1)); R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]); m[:3, :3] = R*np.array(q.get('scale', (1, 1, 1))); m[:3, 3] = q.get('translation', (0, 0, 0))
        W = W@m
        if 'mesh' in q:
            for pr in J['meshes'][q['mesh']]['primitives']:
                p = get(pr['attributes']['POSITION']).astype(float)@W[:3, :3].T+W[:3, 3]; f = get(pr['indices']).reshape(-1, 3).astype(int); nm = get(pr['attributes']['NORMAL']).astype(float)@np.linalg.inv(W[:3, :3]) if 'NORMAL' in pr['attributes'] else None
                if nm is None: t = trimesh.Trimesh(p, f, process=False); nm = np.array(t.vertex_normals)
                name = J['materials'][pr['material']].get('name', '') if 'material' in pr else ''; name = name.split('.')[0]; P.append(p); N.append(nm); F.append(f+at); K += [ALIAS.get(name, name)]*len(f); at += len(p)
        for c in q.get('children', []): walk(c, W)
    for i in J['scenes'][J.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    A = np.array([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], float); n = np.vstack(N); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); return np.vstack(P)@A.T, n@A.T, np.vstack(F), np.array(K)
b = open(coarse, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; J = json.loads(b[4:4+n]); head, blob = [], bytearray()
low = {m['name']: b[4+n+m['at']:4+n+m['at']+(10*m['vertices']+3)//4*4+(6*m['triangles']+3)//4*4] for m in J['meshes']}; info = {m['name']: m for m in J['meshes']}
D = rng.normal(size=(96, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); D[:, 2] = np.abs(D[:, 2])*np.where(rng.random(96) < .25, -.35, 1); D /= np.linalg.norm(D, axis=1, keepdims=True)
for name, file, L, W, H in LIST:
    p, nn, f, k = load(os.path.join(pub, file)); lo, hi = p.min(0), p.max(0); s = np.array([L/(hi[0]-lo[0]), W/(hi[1]-lo[1]) if W else L/(hi[0]-lo[0]), H/(hi[2]-lo[2]) if H else 1.]); p = (p-[(lo[0]+hi[0])/2, (lo[1]+hi[1])/2, lo[2]])*s; nn = nn/s; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    if name in TURN: p, nn = p*[-1, -1, 1], nn*[-1, -1, 1]
    # two sources have dents in their flat panels: here a corner takes the mean direction of the panel around it (only faces that point nearly the same way)
    if name in ('van', 'eclass'):
        pf = f[k == 'paint']; e = np.cross(p[pf[:, 1]]-p[pf[:, 0]], p[pf[:, 2]]-p[pf[:, 0]]); ar = np.linalg.norm(e, axis=1); fn = e/np.maximum(ar, 1e-12)[:, None]; m = np.maximum(1, (np.sqrt(ar)/.05).astype(int)); q = np.repeat(np.arange(len(pf)), np.minimum(m*m, 400)); u = rng.random((len(q), 2)); u = np.where(u.sum(1, keepdims=True) > 1, 1-u, u); x = p[pf[q, 0]]+u[:, :1]*(p[pf[q, 1]]-p[pf[q, 0]])+u[:, 1:]*(p[pf[q, 2]]-p[pf[q, 0]]); w = ar[q]/np.minimum(m*m, 400)[q]
        tree = cKDTree(x); v = np.unique(pf); near = tree.query(p[v], k=160, distance_upper_bound=.30 if name == 'van' else .20)[1]; ok = near < len(q); near = np.where(ok, near, 0); d = np.einsum('ijk,ik->ij', fn[q[near]], nn[v]); g = w[near]*ok*(d > (.90 if name == 'van' else .60)); b_ = np.einsum('ij,ijk->ik', g, fn[q[near]]); l = np.linalg.norm(b_, axis=1); nn[v] = np.where((l > 1e-9)[:, None], b_/np.maximum(l, 1e-12)[:, None], nn[v])
    # seen from outside?
    S = trimesh.Trimesh(p, f, process=False); ray = trimesh.ray.ray_pyembree.RayMeshIntersector(S); c = p[f].mean(1); see = np.zeros(len(f), bool)
    for d in D:
        i = np.where(~see)[0]
        if len(i): see[i] = ~ray.intersects_any(c[i]+d*.004, np.tile(d, (len(i), 1)))
    grow = np.zeros(len(p), bool); grow[f[see]] = True; see |= grow[f].any(1); total = len(f); f, k = f[see], k[see]; cls = np.array([CLASS.index(q) if q in CLASS else 9 for q in k]); cls = np.where(cls == 6, 7, np.where(cls == 7, 6, cls)) if name in TURN else cls; 
    if name == 'bike': cls = np.where((cls == 9) & (p[f].mean(1)[:, 2] > 1.45), 8, cls)
    P, N, C, I = [], [], [], []; at = 0
    for q in np.unique(cls):
        g = f[cls == q]; key = np.hstack([np.round(p*20000), np.round(nn*60)])[g.ravel()]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = g.ravel()[first]; g = inv.reshape(-1, 3); g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
        g = thin(p[v], nn[v], g, dict(paint=.0035, glass=.004, trim=.007, chrome=.007, rubber=.006, rim=.005).get(CLASS[q], .004), .012)
        u, inv = np.unique(g.ravel(), return_inverse=True); P.append(p[v[u]]); N.append(nn[v[u]]); C += [q]*len(u); I.append(inv.reshape(-1, 3)+at); at += len(u)
    P, N, I, C = np.vstack(P), np.vstack(N), np.vstack(I), np.array(C, 'u1'); assert len(P) < 65000, (name, len(P))
    for nm, data, v, t in ((name+'-lo', low[name+'-lo'], info[name+'-lo']['vertices'], info[name+'-lo']['triangles']), (name+'-hi', None, len(P), len(I))):
        if data is None: x = np.clip(np.round(P*2048), -32767, 32767).astype('<i2').tobytes()+np.round(N*127).astype('i1').tobytes()+C.tobytes(); x += b'\0'*(-len(x) % 4)+I.astype('<u2').tobytes(); data = x+b'\0'*(-len(x) % 4)
        head.append(dict(name=nm, vertices=v, triangles=t, at=len(blob))); blob += data
    print(name, 'triangles', total, '-> seen', len(f), '-> thinned', len(I), 'corners', len(P))
h = json.dumps(dict(classes=CLASS, meshes=head), separators=(',', ':')).encode(); h += b' '*(-len(h) % 4); open(out, 'wb').write(struct.pack('<I', len(h))+h+bytes(blob)); print('file', round((len(h)+len(blob))/1e6, 2), 'MB')
