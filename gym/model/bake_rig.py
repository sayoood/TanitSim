"""Soft light for the car rig of hall 2, computed once by ray tracing: ambient occlusion per vertex (attribute _AO) and the shadow of the rig on the floor.

  python bake_rig.py <rig.glb from car_visual.py> <public/gym-rig.glb> <public/gym-rig-shadow.png> [--front]

--front: the whole front of hall 4. Its doors stay closed, and its shadow is larger.

The door is baked at three angles (closed, 30 and 62 degrees). The file keeps two numbers per vertex: closed and open; the page mixes them with the angle."""
import sys, json, struct, numpy as np, trimesh
from PIL import Image, ImageFilter
src, out, shadow = sys.argv[1:4]; FRONT = '--front' in sys.argv; TH = (0.,) if FRONT else (0., 62.); rng = np.random.default_rng(3); HINGE = np.array([.62, .40, 0])
CT = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20+n]); D = b[28+n:]
def get(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); r = np.frombuffer(D, t, a['count']*c, o).reshape(-1, c); return r[:, 0] if c == 1 else r
items = []
for q in J['nodes']:
    if 'mesh' not in q: continue
    pr = J['meshes'][q['mesh']]['primitives'][0]; a = pr['attributes']; items.append(dict(name=q['name'], p=get(a['POSITION']).astype(float), n=get(a['NORMAL']).astype(float), uv=get(a['TEXCOORD_0']) if 'TEXCOORD_0' in a and (q['name'].startswith(('screen', 'cluster', 'center')) or q['name'].endswith('-icon')) else None, f=get(pr['indices']).reshape(-1, 3).astype(int), mat=J['materials'][pr['material']]))
# ---- surface quality of the body panels. The skin of the original model has long thin triangles; a clear coat shows them as zigzag reflections.
def refine(q, L):
    """halves every edge longer than L until none is left; neighbours split the same edge at the same place, so no gaps appear"""
    p, n, f = q['p'], q['n'], q['f']
    for _ in range(7):
        w = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].ravel(); e = np.stack([f, np.roll(f, -1, 1)], 2); ln = np.linalg.norm(p[e[..., 0]]-p[e[..., 1]], axis=2); cut = ln > L
        if not cut.any(): break
        k = np.sort(w[e], 2); key = k[..., 0]*(w.max()+1)+k[..., 1]; own = np.sort(e, 2); ok = own[..., 0]*len(p)+own[..., 1]; u, inv = np.unique(ok[cut], return_inverse=True); a, b = u//len(p), u % len(p); mid = np.full(f.shape, -1); mid[cut] = len(p)+inv.ravel(); p = np.vstack([p, (p[a]+p[b])/2]); m = n[a]+n[b]; n = np.vstack([n, m/np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)]); out = []
        for t in range(8):
            s = np.nonzero((cut @ [1, 2, 4]) == t)[0]
            if not len(s): continue
            A, B, C = f[s].T; X, Y, Z = mid[s].T; T = lambda *r: out.extend(np.stack(c, 1) for c in r)
            if t == 0: T((A, B, C))
            elif t == 1: T((A, X, C), (X, B, C))
            elif t == 2: T((B, Y, A), (Y, C, A))
            elif t == 4: T((C, Z, B), (Z, A, B))
            elif t == 3: T((X, B, Y), (A, X, Y), (A, Y, C))
            elif t == 6: T((Y, C, Z), (B, Y, Z), (B, Z, A))
            elif t == 5: T((Z, A, X), (C, Z, X), (C, X, B))
            else: T((A, X, Z), (X, B, Y), (Z, Y, C), (X, Y, Z))
        f = np.vstack(out)
    q['p'], q['n'], q['f'] = p, n, f
def fair(q, r, src):
    """one smooth field of normals: mean of the true surface around each vertex (radius r, weighted by area), only of parts that look into nearly the same direction, so real edges stay"""
    from scipy.spatial import cKDTree
    p, f = src['p'], src['f']; x = np.cross(p[f[:, 1]]-p[f[:, 0]], p[f[:, 2]]-p[f[:, 0]]); ar = np.linalg.norm(x, axis=1); ok = ar > 1e-12; x, ar, c = x[ok]/ar[ok, None], ar[ok], p[f].mean(1)[ok]; T = cKDTree(c); n = q['n']/np.maximum(np.linalg.norm(q['n'], axis=1, keepdims=True), 1e-9)
    for _ in range(2):
        L = T.query_ball_point(q['p'], 2.2*r); o = n.copy()
        for i, l in enumerate(L):
            if not l: continue
            l = np.array(l); d = x[l]@n[i]; w = ar[l]*np.exp(-((c[l]-q['p'][i])**2).sum(1)/(2*r*r))*np.clip((d-.80)/.12, 0, 1); s = (w[:, None]*x[l]).sum(0); k = np.linalg.norm(s)
            if k > 1e-12: o[i] = s/k
        n = o
    q['n'] = n
def outward(q):
    """parts of wheel and column whose surface looks inwards are turned round; without this their light is computed from the inside and the leather gets nearly black"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _, u = np.unique(np.round(q['p'], 5), axis=0, return_inverse=True); u = u.ravel(); f = u[q['f']]; k = u.max()+1; _, c = connected_components(coo_matrix((np.ones(2*len(f)), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (k, k)), directed=False); c = c[f[:, 0]]; T = q['p'][q['f']]; x = np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0])/2; m = T.mean(1); n = 0
    x = np.where(((x*q['n'][q['f']].sum(1)).sum(1) < 0)[:, None], -x, x)      # the side the normals show
    for i in range(c.max()+1):
        s = c == i; a = np.linalg.norm(x[s], axis=1); v = ((m[s]-(m[s]*a[:, None]).sum(0)/max(a.sum(), 1e-12))*x[s]).sum()/3
        if v < -1e-3*a.sum()**1.5: l = np.unique(q['f'][s]); q['n'][l] *= -1; q['f'][s] = q['f'][s][:, ::-1]; n += 1
    if n: print(q['name'], n, 'parts turned')
for q in items:
    if q['name'].startswith(('wheel', 'low_wheel', 'column', 'low_column')): q['n'] = np.array(q['n']); q['f'] = np.array(q['f']); outward(q)
for q in items:
    if q['name'].endswith(('paint', 'chrome')) and not q['name'].startswith('low_'): k = len(q['p']); refine(q, .036); fair(q, .030 if FRONT and q['name'].endswith('paint') else .016, q); print(q['name'], k, '->', len(q['p']), 'vertices')
# the panes: the lights of the hall are reflected in them, and coarse normals look like cracks in the glass
for q in items:
    if q['name'].startswith('glass'): k = len(q['p']); refine(q, .05); fair(q, .045, q); print(q['name'], k, '->', len(q['p']), 'vertices')
for q in items:
    if q['name'].startswith('low_') and q['name'].endswith('paint'): fair(q, .020, next(o for o in items if o['name'] == q['name'][4:]))
def turn(p, th): c, s = np.cos(-th), np.sin(-th); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); return R
# the wheel is stored in its own frame (x = axis); for the light it stands where it belongs
WC = np.array([.345, 0, .7881]); TW = .24434609527920614; RW = np.array([[np.cos(TW), 0, np.sin(TW)], [0, 1, 0], [-np.sin(TW), 0, np.cos(TW)]])
def scene(th):
    V, F, o = [], [], 0
    for q in items:
        if q['name'].startswith(('low_', 'glass', 'eye')): continue      # the closed roof is only there for the camera in the eyes
        p = q['p']; p = (p-HINGE)@turn(p, th).T+HINGE if q['name'].startswith('door') else p@RW.T+WC if q['name'].startswith('wheel') else p; V.append(p); F.append(q['f']+o); o += len(p)
    V.append(np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0]], float)); F.append(np.array([[0, 1, 2], [0, 2, 3]])+o); return trimesh.ray.ray_pyembree.RayMeshIntersector(trimesh.Trimesh(np.vstack(V), np.vstack(F), process=False))
def occ(ray, p, n, N, far):
    n = n/(np.linalg.norm(n, axis=1, keepdims=True)+1e-9); s = np.zeros(len(p)); t = np.where(np.abs(n[:, :1]) > .7, [[0, 1, 0]], [[1, 0, 0]]); u = np.cross(n, t); u /= np.linalg.norm(u, axis=1, keepdims=True)+1e-9; v = np.cross(n, u)
    for k in range(N):
        r = np.sqrt((k+rng.random(len(p)))/N); a = 2*np.pi*(k*.618034+rng.random(len(p))*.25); d = u*(r*np.cos(a))[:, None]+v*(r*np.sin(a))[:, None]+n*np.sqrt(np.maximum(0, 1-r*r))[:, None]; q = p+n*.003+d*.001
        loc, idx, _ = ray.intersects_location(q, d, multiple_hits=False); h = np.full(len(p), 1e9); h[idx] = np.linalg.norm(loc-q[idx], axis=1); s += np.clip(h/far, 0, 1)**.7
    return s/N
rays = {th: scene(np.deg2rad(th)) for th in TH}
buf = bytearray(); views, acc, meshes, nodes = [], [], [], []
def put(a, target, typ, comp, norm=False, mm=False):
    global buf
    buf += b'\0'*(-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); s = dict(bufferView=len(views)-1, componentType=comp, count=len(a), type=typ)
    if norm: s['normalized'] = True
    if mm: s['min'] = a.min(0).tolist(); s['max'] = a.max(0).tolist()
    buf += a.tobytes(); acc.append(s); return len(acc)-1
mats = []; tot = 0
for q in items:
    ao = []
    for th in TH:
        p, k = q['p'], q['n']
        if q['name'].replace('low_', '').startswith('door'): R = turn(p, np.deg2rad(th)); p = (p-HINGE)@R.T+HINGE; k = k@R.T
        if q['name'].replace('low_', '').startswith('wheel'): p = p@RW.T+WC; k = k@RW.T
        ao.append(.06+.94*occ(rays[th], p, k, 40, .55))
    ao = np.stack((ao*2)[:2], 1); A = np.zeros((len(ao), 4), 'u1'); A[:, :2] = np.clip(np.round(ao*255), 0, 255); fine = q['name'].endswith(('paint', 'chrome', 'black', 'mirror', 'steel', 'glass', 'piano', 'alu', 'logo', 'skin')); nb = np.zeros((len(ao), 4), '<i2' if fine else 'i1'); K = 32767 if fine else 127; nb[:, :3] = np.clip(np.round(q['n']/np.maximum(np.linalg.norm(q['n'], axis=1, keepdims=True), 1e-9)*K), -K, K)      # 16 bit where the surface mirrors: 8 bit gives steps in the reflection
    at = dict(POSITION=put(q['p'].astype('<f4'), 34962, 'VEC3', 5126, mm=True), NORMAL=put(nb, 34962, 'VEC4', 5122 if fine else 5120, True)); acc[at['NORMAL']]['type'] = 'VEC3'; views[acc[at['NORMAL']]['bufferView']]['byteStride'] = 8 if fine else 4; at['_AO'] = put(A, 34962, 'VEC4', 5121, True)
    if q['uv'] is not None: at['TEXCOORD_0'] = put(q['uv'].astype('<f4'), 34962, 'VEC2', 5126)
    big = len(q['p']) > 65535; ix = put(q['f'].ravel().astype('<u4' if big else '<u2'), 34963, 'SCALAR', 5125 if big else 5123); mats.append(q['mat']); meshes.append(dict(name=q['name'], primitives=[dict(attributes=at, indices=ix, material=len(mats)-1)])); nodes.append(dict(name=q['name'], mesh=len(meshes)-1)); tot += len(q['p'])
g = dict(asset=dict(version='2.0', generator='TanitSimA bake_rig.py'), extensionsUsed=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))], materials=[{k: v for k, v in m.items() if k in ('name', 'pbrMetallicRoughness')} for m in mats])
buf += b'\0'*(-len(buf) % 4); g['buffers'][0]['byteLength'] = len(buf); j = json.dumps(g, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(buf))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(buf), b'BIN\0')+bytes(buf)); print('vertices', tot, round((len(j)+len(buf))/1e6, 2), 'MB')
# floor: red channel with closed door, green with the door open
X0, X1, Y0, Y1, W, H = (-1., 2.4, -2., 1.4, 512, 512) if FRONT else (-1., 1.4, -1., 1.6, 384, 416); gx, gy = np.meshgrid(X0+(np.arange(W)+.5)*(X1-X0)/W, Y1-(np.arange(H)+.5)*(Y1-Y0)/H); p = np.stack([gx.ravel(), gy.ravel(), np.full(W*H, .001)], 1); e = np.minimum.reduce([(gx-X0)/.25, (X1-gx)/.25, (gy-Y0)/.25, (Y1-gy)/.25]).clip(0, 1); C = []
for th in TH: a = occ(rays[th], p, np.tile([[0, 0, 1.]], (W*H, 1)), 96, .8).reshape(H, W); C.append(1-(1-a)*e)
im = Image.fromarray((np.stack([C[0], C[-1], C[-1]], 2)*255).astype('u1')).filter(ImageFilter.GaussianBlur(.8)); im.save(shadow); print('shadow', [round(float(c.min()), 3) for c in C])
