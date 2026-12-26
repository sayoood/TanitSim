"""Soft light and web files for the charging models (hall 3, service task). Counterpart of bake_rig.py.

  python charge_bake.py <raw.glb from charge_visual.py> <look-rig.glb> <public/charge-flap.glb> <public/charge-station.glb> [--shadow public/charge-shadow.png]

What it does
 * reads the Blender file (positions in rig axes; group `plug` in the frame of the plug),
 * normals of the painted skin of the fender patch and of the flap (outer side) are taken from the smooth normals of `car-paint` of the rig, so that patch and
   flap shade exactly like the panel around them (the facets of the original are flat),
 * ambient occlusion per vertex (attribute _AO, 4 x u8): R = flap closed, G = flap open 110 degrees (groups fender, flap, recess, socket; the others have the same in both),
   as bake_rig.py does it for the door. Occluders: the rig around the fender (without the triangles that the page drops), the parts themselves, the floor,
 * writes two files: charge-flap.glb (fender, flap, recess, socket) and charge-station.glb (station, plug, parking). Quantised normals as in the rig (KHR_mesh_quantization),
   `low_` objects are the light version,
 * the floor shadow of the station and the bollard (red channel) as png.
Needs trimesh with embree, numpy, PIL, scipy."""
import sys, json, struct, math, numpy as np, trimesh
from PIL import Image, ImageFilter
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import charge_params as P
RAW, RIG, OUT_F, OUT_S = sys.argv[1:5]; SHADOW = sys.argv[sys.argv.index('--shadow')+1] if '--shadow' in sys.argv else None
rng = np.random.default_rng(5)
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
def read_glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20+n]); D = b[28+n:]
    def get(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0)
        st = v.get('byteStride')
        if st and st != t.itemsize*c: r = np.ndarray((a['count'], c), t, D, o, (st, t.itemsize))
        else: r = np.frombuffer(D, t, a['count']*c, o).reshape(-1, c)
        if a.get('normalized'): r = r.astype(float)/(np.iinfo(t).max)
        return r[:, 0] if c == 1 else r
    items = []
    for q in J['nodes']:
        if 'mesh' not in q: continue
        pr = J['meshes'][q['mesh']]['primitives'][0]; a = pr['attributes']
        items.append(dict(name=q['name'], p=get(a['POSITION']).astype(float), n=get(a['NORMAL']).astype(float), uv=get(a['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in a else None,
                          f=get(pr['indices']).reshape(-1, 3).astype(int), mat=J['materials'][pr['material']]))
    return items
items = read_glb(RAW)
for q in items:
    q['name'] = q['name'].split('.')[0]
    if not q['name'].endswith('display'): q['uv'] = None
rig = read_glb(RIG); rigd = {q['name']: q for q in rig}
# ---------------------------------------------------------------- normals of the painted skin from the rig
def skin_normals():
    q = rigd['car-paint']; sel, outer, flip = P.select_fender(q['p'], q['f']); f = q['f'][outer].copy(); f[flip[outer]] = f[flip[outer]][:, [0, 2, 1]]
    return q['p'][f], q['n'][f]
TP, TN = skin_normals()
def lookup(x, z):
    """y and normal of the rig skin at (x, z)"""
    A, B, C = TP[:, 0], TP[:, 1], TP[:, 2]; den = (B[:, 2]-C[:, 2])*(A[:, 0]-C[:, 0])+(C[:, 0]-B[:, 0])*(A[:, 2]-C[:, 2]); Y = np.full(len(x), np.nan); N = np.zeros((len(x), 3))
    for i in range(len(x)):
        l1 = ((B[:, 2]-C[:, 2])*(x[i]-C[:, 0])+(C[:, 0]-B[:, 0])*(z[i]-C[:, 2]))/den; l2 = ((C[:, 2]-A[:, 2])*(x[i]-C[:, 0])+(A[:, 0]-C[:, 0])*(z[i]-C[:, 2]))/den; l3 = 1-l1-l2; k = np.nonzero((l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6))[0]
        if len(k): j = k[0]; Y[i] = l1[j]*A[j, 1]+l2[j]*B[j, 1]+l3[j]*C[j, 1]; N[i] = l1[j]*TN[j, 0]+l2[j]*TN[j, 1]+l3[j]*TN[j, 2]
    return Y, N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def sd_cut(x, z):
    qx = np.abs(x-P.FLAP_C[0])-(P.CUT_W/2-P.CUT_R); qz = np.abs(z-P.FLAP_C[1])-(P.CUT_H/2-P.CUT_R); return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0))+np.minimum(np.maximum(qx, qz), 0)-P.CUT_R
for q in items:
    if q['name'].replace('low_', '') in ('fender-paint', 'flap-paint'):
        n = q['n']; p = q['p']; idx = np.nonzero(n[:, 1] > .6)[0]; Y, N = lookup(p[idx, 0], p[idx, 2]); ok = ~np.isnan(Y) & (np.abs(p[idx, 1]-Y) < .0025)
        if q['name'].endswith('flap-paint'): ok &= sd_cut(p[idx, 0], p[idx, 2]) < -.0012
        else: ok &= (sd_cut(p[idx, 0], p[idx, 2]) > .0011)
        q['n'][idx[ok]] = N[ok]; print(q['name'], 'skin normals from the rig:', int(ok.sum()), 'of', len(p), 'vertices')
# ---------------------------------------------------------------- the occluders
I_ = json.load(open(RAW+'.info.json')); HA, HB = np.array(I_['hinge_a']), np.array(I_['hinge_b']); HD = (HB-HA)/np.linalg.norm(HB-HA)      # opening: turn by -angle about HD (up), i.e. +angle about -HD
def rot(p, ang_deg):
    a = -np.deg2rad(ang_deg); k = HD; c, s = np.cos(a), np.sin(a); q = p-HA; return HA+q*c+np.cross(k, q)*s+k*(q@k)[:, None]*(1-c)
TH = (0., 110.)
MOVING = ('flap-',); FLAPGROUP = ('fender-', 'flap-', 'recess-', 'socket-')
def keep_rig(q):
    if q['name'].startswith(('low_', 'eye', 'cluster', 'center', 'wheel', 'column', 'glass')): return False
    p = q['p']; return (p[:, 0] > .30).any() and (p[:, 1] > .25).any()
Vr, Fr, o = [], [], 0
x0, x1, z0, z1 = P.REMOVE
for q in rig:
    if not keep_rig(q): continue
    p, f = q['p'], q['f']
    if q['name'] == 'car-paint':
        T = p[f]; cen = T.mean(1); drop = (T[:, :, 0].max(1) > x0) & (T[:, :, 0].min(1) < x1) & (T[:, :, 2].max(1) > z0) & (T[:, :, 2].min(1) < z1) & (cen[:, 1] > .38); f = f[~drop]
    sub = (p[:, 0] > .1) & (p[:, 0] < 2.3) & (p[:, 1] > .2); ok = sub[f].any(1); Vr.append(p); Fr.append(f[ok]+o); o += len(p)
rigV = np.vstack(Vr); rigF = np.vstack(Fr)
def scene(th, extra):
    V, F, o = [rigV], [rigF], len(rigV)
    for q in items:
        if q['name'].startswith(('low_', 'plug-')): continue
        p = q['p']
        if q['name'].startswith(MOVING): p = rot(p, th)
        V.append(p); F.append(q['f']+o); o += len(p)
    V.append(np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0]], float)); F.append(np.array([[0, 1, 2], [0, 2, 3]])+o)
    return trimesh.ray.ray_pyembree.RayMeshIntersector(trimesh.Trimesh(np.vstack(V), np.vstack(F), process=False))
def occ(ray, p, n, N, far):
    n = n/(np.linalg.norm(n, axis=1, keepdims=True)+1e-9); s = np.zeros(len(p)); t = np.where(np.abs(n[:, :1]) > .7, [[0, 1, 0]], [[1, 0, 0]]); u = np.cross(n, t); u /= np.linalg.norm(u, axis=1, keepdims=True)+1e-9; v = np.cross(n, u)
    for k in range(N):
        r = np.sqrt((k+rng.random(len(p)))/N); a = 2*np.pi*(k*.618034+rng.random(len(p))*.25); d = u*(r*np.cos(a))[:, None]+v*(r*np.sin(a))[:, None]+n*np.sqrt(np.maximum(0, 1-r*r))[:, None]; q = p+n*.0008+d*.0004
        loc, idx, _ = ray.intersects_location(q, d, multiple_hits=False); h = np.full(len(p), 1e9); h[idx] = np.linalg.norm(loc-q[idx], axis=1); s += np.clip(h/far, 0, 1)**.7
    return s/N
rays = {th: scene(th, None) for th in TH}
# the plug is baked alone in its own frame (a cylinder of free air around it is not an occluder)
PL = [q for q in items if q['name'].startswith('plug-')]; _o = np.cumsum([0]+[len(q['p']) for q in PL])
plug_ray = trimesh.ray.ray_pyembree.RayMeshIntersector(trimesh.Trimesh(np.vstack([q['p'] for q in PL]), np.vstack([q['f']+_o[i] for i, q in enumerate(PL)]), process=False))
for q in items:
    nm = q['name']; base = nm.replace('low_', '')
    if base.startswith('plug-'): a = .08+.92*occ(plug_ray, q['p'], q['n'], 40, .06); q['ao'] = np.stack([a, a], 1); continue
    if base.startswith(FLAPGROUP):
        ao = []
        for th in TH:
            p, k = q['p'], q['n']
            if base.startswith(MOVING): pr = rot(p, th); k = rot(p+k, th)-pr; p = pr
            ao.append(.06+.94*occ(rays[th], p, k, 40, .35 if base.startswith(('recess', 'socket')) else .55))
        q['ao'] = np.stack(ao, 1)
    else:
        a = .06+.94*occ(rays[0.], q['p'], q['n'], 40, .55); q['ao'] = np.stack([a, a], 1)
    print('AO', nm, len(q['p']))
# ---------------------------------------------------------------- write
def write(sel, out):
    buf = bytearray(); views, acc, meshes, nodes, mats = [], [], [], [], []; tot = 0
    def put(a, target, typ, comp, norm=False, mm=False):
        nonlocal buf
        buf += b'\0'*(-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); s = dict(bufferView=len(views)-1, componentType=comp, count=len(a), type=typ)
        if norm: s['normalized'] = True
        if mm: s['min'] = a.min(0).tolist(); s['max'] = a.max(0).tolist()
        buf += a.tobytes(); acc.append(s); return len(acc)-1
    for q in sel:
        fine = q['name'].endswith(('paint', 'chrome', 'black', 'mirror', 'steel', 'glass', 'piano', 'alu', 'logo', 'skin')); K = 32767 if fine else 127
        nb = np.zeros((len(q['p']), 4), '<i2' if fine else 'i1'); nn = q['n']/np.maximum(np.linalg.norm(q['n'], axis=1, keepdims=True), 1e-9); nb[:, :3] = np.clip(np.round(nn*K), -K, K)
        A = np.zeros((len(q['p']), 4), 'u1'); A[:, :2] = np.clip(np.round(q['ao']*255), 0, 255)
        at = dict(POSITION=put(q['p'].astype('<f4'), 34962, 'VEC3', 5126, mm=True), NORMAL=put(nb, 34962, 'VEC4', 5122 if fine else 5120, True)); acc[at['NORMAL']]['type'] = 'VEC3'; views[acc[at['NORMAL']]['bufferView']]['byteStride'] = 8 if fine else 4
        at['_AO'] = put(A, 34962, 'VEC4', 5121, True)
        if q['uv'] is not None: at['TEXCOORD_0'] = put(q['uv'].astype('<f4'), 34962, 'VEC2', 5126)
        big = len(q['p']) > 65535; ix = put(q['f'].ravel().astype('<u4' if big else '<u2'), 34963, 'SCALAR', 5125 if big else 5123); mats.append(q['mat'])
        meshes.append(dict(name=q['name'], primitives=[dict(attributes=at, indices=ix, material=len(mats)-1)])); nodes.append(dict(name=q['name'], mesh=len(meshes)-1)); tot += len(q['f'])
    g = dict(asset=dict(version='2.0', generator='TanitSimA charge_bake.py'), extensionsUsed=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))],
             materials=[{k: v for k, v in m.items() if k in ('name', 'pbrMetallicRoughness')} for m in mats])
    buf += b'\0'*(-len(buf) % 4); g['buffers'][0]['byteLength'] = len(buf); j = json.dumps(g, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
    open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(buf))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(buf), b'BIN\0')+bytes(buf)); print(out, 'triangles', tot, round((len(j)+len(buf))/1e6, 2), 'MB')
    return tot
nf = write([q for q in items if q['name'].replace('low_', '').startswith(FLAPGROUP)], OUT_F)
ns = write([q for q in items if not q['name'].replace('low_', '').startswith(FLAPGROUP)], OUT_S)
# ---------------------------------------------------------------- floor shadow of the station: red channel, area x .7..1.9, y .45..1.7
if SHADOW:
    X0, X1, Y0, Y1, W, H = .70, 1.95, .45, 1.70, 256, 256; gx, gy = np.meshgrid(X0+(np.arange(W)+.5)*(X1-X0)/W, Y1-(np.arange(H)+.5)*(Y1-Y0)/H); p = np.stack([gx.ravel(), gy.ravel(), np.full(W*H, .001)], 1)
    e = np.minimum.reduce([(gx-X0)/.15, (X1-gx)/.15, (gy-Y0)/.15, (Y1-gy)/.15]).clip(0, 1); a = occ(rays[0.], p, np.tile([[0, 0, 1.]], (W*H, 1)), 64, .8).reshape(H, W); C = 1-(1-a)*e
    Image.fromarray((np.stack([C, C, C], 2)*255).astype('u1')).filter(ImageFilter.GaussianBlur(.8)).save(SHADOW); print('shadow', round(float(C.min()), 3))
