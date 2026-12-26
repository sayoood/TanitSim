"""TanitRLGym hall 3 ("integration hall"), service task: the robot charges the car.  Models of charging flap with socket, charging station, plug, parking place.

  blender -b --python charge_visual.py -- <public/look-rig.glb> <out-raw.glb> [--save x.blend]

Builds everything by script (nothing is read except look-rig.glb, the fender of the rig is measured and re-built around the hole).
Axes as in the rig (car_rig.py): x forward, y left, z up, metres, car at 78 %. All parts are in rig coordinates, closed flap, EXCEPT the plug:
its parts (group `plug`) are in the frame of the plug: origin in the middle of the grip, +x = direction of insertion, z = side of the button.
Object names `group-material` as in the rig; `low_` + name = light version for robots in the background.
Numbers: charge_params.py. Light/AO and write for the page: charge_bake.py. Physics file and check: charge_check.py."""
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector as V, Matrix as M
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import charge_params as P
argv = sys.argv[sys.argv.index('--')+1:]; RIG, OUT = argv[:2]
SAVE = argv[argv.index('--save')+1] if '--save' in argv else None
bpy.ops.wm.read_factory_settings(use_empty=True)
D2 = math.pi/180

# =================================================================== materials
MAT = {}
def mat(n, col, rough=.5, metal=0., em=None, emk=0., coat=0., alpha=1.):
    m = bpy.data.materials.new(n); MAT[n] = m; m.use_nodes = True; b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03
    if em: b.inputs['Emission Color'].default_value = (*em, 1); b.inputs['Emission Strength'].default_value = emk
    return m
for a in (('paint', (.10, .32, .30), .28, .3, None, 0, .6), ('body_paint', (.80, .82, .82), .30, 0., None, 0, .5), ('dark_paint', (.030, .034, .040), .38, .55, None, 0, .3),
          ('glass', (.006, .008, .010), .04, 0.), ('display', (.02, .05, .09), .2, 0., (.05, .15, .3), 1.2), ('status_led', (.4, 1., .8), .3, 0., (.4, 1., .8), 6.), ('light', (1., 1., 1.), .3, 0., (1., 1., 1.), 5.),
          ('rubber', (.012, .012, .013), .85), ('plastic', (.030, .032, .036), .55), ('black', (.010, .011, .012), .42), ('steel', (.50, .51, .53), .36, 1.), ('alu', (.78, .80, .81), .28, 1.), ('chrome', (.9, .9, .9), .07, 1.),
          ('logo', (.36, .93, .80), .22, .6), ('contact_alu', (.85, .83, .78), .22, 1.), ('button', (.10, .62, .55), .35), ('line_paint', (.80, .80, .78), .72), ('symbol_paint', (.06, .55, .46), .62),
          ('stop_paint', (.90, .66, .04), .55), ('stop_black', (.015, .015, .016), .6), ('rubber_grip', (.016, .017, .018), .72)):
    mat(*a)
parts = {}      # group -> list of objects
def obj(b, name, m, group, angle=38, smooth=True):
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.clear(); me.materials.append(MAT[m])
    for p in me.polygons: p.material_index = 0
    if smooth: me.shade_smooth()
    if smooth and angle: me.set_sharp_from_angle(angle=math.radians(angle))
    o['group'] = group; parts.setdefault(group, []).append(o); return o
def act(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def modify(o, *mods):
    act(o)
    for kind, kw in mods:
        q = o.modifiers.new(kind.lower(), kind)
        for k, v in kw.items(): setattr(q, k, v)
        bpy.ops.object.modifier_apply(modifier=q.name)
def bevel(o, w, seg=3, ang=35, **kw): modify(o, ('BEVEL', dict(width=w, segments=seg, limit_method='ANGLE', angle_limit=ang*D2, harden_normals=False, **kw)))
def solid(o, t, off=-1, even=True): modify(o, ('SOLIDIFY', dict(thickness=t, offset=off, use_even_offset=even)))
def drop(o):
    for g in parts.values():
        if o in g: g.remove(o)
    bpy.data.objects.remove(o)
def bool_diff(o, cutters, join=False):
    """difference with all cutters at once (they are joined to one body first; several single cuts in a row sometimes fail on coplanar faces)"""
    if join and len(cutters) > 1:
        act(cutters[0])
        for c in cutters: c.select_set(True)
        bpy.ops.object.join(); one = bpy.context.view_layer.objects.active
        for c in cutters[1:]:
            for g in parts.values():
                if c in g: g.remove(c)
        cutters = [one]
    act(o)
    for c in cutters:
        q = o.modifiers.new('b', 'BOOLEAN'); q.operation = 'DIFFERENCE'; q.object = c; q.solver = 'EXACT'; bpy.ops.object.modifier_apply(modifier=q.name)
    for c in cutters: drop(c)

# =================================================================== geometry helpers
def rbox(lo, hi, r=.003, seg=3, at=None):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1.); lo, hi = V(lo), V(hi)
    for v in b.verts: v.co = V(((v.co[i]+.5)*(hi[i]-lo[i])+lo[i]) for i in range(3))
    if r > 0: bmesh.ops.bevel(b, geom=b.edges[:]+b.verts[:], offset=min(r, .49*min(hi-lo)), segments=seg, profile=.5, affect='EDGES')
    if at is not None: b.transform(at)
    return b
def tube(pts, r, n=12, closed=False, flat=1., up=V((0, 0, 1)), cap=True):
    b = bmesh.new(); P_ = [V(p) for p in pts]; rings = []; N = len(P_)
    for i, p in enumerate(P_):
        t = (P_[(i+1) % N]-P_[i-1]) if closed else (P_[min(i+1, N-1)]-P_[max(i-1, 0)]); t.normalize(); x = t.cross(up); x = x.normalized() if x.length > .05 else t.cross(V((0, 1, 0))).normalized(); y = x.cross(t); q = r[i] if isinstance(r, (list, tuple)) else r
        rings.append([b.verts.new(p+x*math.cos(2*math.pi*k/n)*q+y*math.sin(2*math.pi*k/n)*q*flat) for k in range(n)])
    for i in range(N if closed else N-1):
        a, c = rings[i], rings[(i+1) % N]
        for k in range(n): b.faces.new((a[k], a[(k+1) % n], c[(k+1) % n], c[k]))
    if cap and not closed: b.faces.new(rings[0][::-1]); b.faces.new(rings[-1])
    b.normal_update(); return b
def curve(keys, n):
    K_ = [V(k) for k in keys]; out = []
    for i in range(len(K_)-1):
        a, b_, c, d = K_[max(i-1, 0)], K_[i], K_[i+1], K_[min(i+2, len(K_)-1)]
        for j in range(n): t = j/n; out.append(.5*((2*b_)+(c-a)*t+(2*a-5*b_+4*c-d)*t*t+(3*b_-a-3*c+d)*t**3))
    return out+[K_[-1]]
def lathe(prof, n=32, frame=None, axis=0, cap0=True, cap1=True):
    """body of revolution about the local x axis: prof = [(x, r), ..]; frame: 4x4 matrix"""
    b = bmesh.new(); rings = []
    for x, r in prof: rings.append([b.verts.new((x, r*math.cos(2*math.pi*k/n), r*math.sin(2*math.pi*k/n))) for k in range(n)])
    for i in range(len(prof)-1):
        for k in range(n):
            if prof[i][1] < 1e-9 and prof[i+1][1] < 1e-9: continue
            try: b.faces.new((rings[i][k], rings[i+1][k], rings[i+1][(k+1) % n], rings[i][(k+1) % n]))
            except ValueError: pass
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7)
    if cap0 and prof[0][1] > 1e-9:
        try: b.faces.new(rings[0][::-1])
        except ValueError: pass
    if cap1 and prof[-1][1] > 1e-9:
        try: b.faces.new(rings[-1])
        except ValueError: pass
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if frame is not None: b.transform(frame)
    return b
def cyl(p0, p1, r0, r1=None, n=24, cap=True):
    p0, p1 = V(p0), V(p1); d = p1-p0; L = d.length; z = d.normalized(); x = z.cross(V((0, 0, 1))) if abs(z.z) < .99 else z.cross(V((1, 0, 0))); x.normalize(); y = z.cross(x)
    Mx = M(((x.x, y.x, z.x, p0.x), (x.y, y.y, z.y, p0.y), (x.z, y.z, z.z, p0.z), (0, 0, 0, 1)))
    b = bmesh.new(); r1 = r0 if r1 is None else r1
    A = [b.verts.new((r0*math.cos(2*math.pi*k/n), r0*math.sin(2*math.pi*k/n), 0)) for k in range(n)]; B = [b.verts.new((r1*math.cos(2*math.pi*k/n), r1*math.sin(2*math.pi*k/n), L)) for k in range(n)]
    for k in range(n): b.faces.new((A[k], A[(k+1) % n], B[(k+1) % n], B[k]))
    if cap: b.faces.new(A[::-1]); b.faces.new(B)
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); b.transform(Mx); return b
def prism(poly, a, b_, to3):
    """polygon (list of 2d points, any direction) extruded between a and b_ ; to3(s, p) gives the 3d point"""
    b = bmesh.new(); A = [b.verts.new(to3(a, p)) for p in poly]; B = [b.verts.new(to3(b_, p)) for p in poly]; n = len(poly)
    for i in range(n): b.faces.new((A[i], A[(i+1) % n], B[(i+1) % n], B[i]))
    b.faces.new(A[::-1]); b.faces.new(B); bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); return b
def sdrr(x, z, cx, cz, w, h, r):
    """signed distance to a rounded rectangle (negative inside)"""
    qx = np.abs(np.asarray(x, float)-cx)-(w/2-r); qz = np.abs(np.asarray(z, float)-cz)-(h/2-r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0))+np.minimum(np.maximum(qx, qz), 0)-r
def rr_radius(th, w, h, r, iters=40):
    """distance from the middle to the outline of a rounded rectangle in direction th"""
    d = np.array([np.cos(th), np.sin(th)]); lo, hi = 0., math.hypot(w, h)
    for _ in range(iters):
        m = (lo+hi)/2
        if sdrr(m*d[0], m*d[1], 0, 0, w, h, r) < 0: lo = m
        else: hi = m
    return lo
def rr_poly(cx, cz, w, h, r, n=96):
    out = []
    for k in range(n): th = 2*math.pi*(k+.5)/n; rr = rr_radius(th, w, h, r); out.append((cx+rr*math.cos(th), cz+rr*math.sin(th)))
    return out
def poly_radial(poly, c, th):
    """distance from c along direction th to a convex polygon"""
    d = np.array([math.cos(th), math.sin(th)]); best = 1e9; c = np.array(c)
    for i in range(len(poly)):
        a, b_ = np.array(poly[i])-c, np.array(poly[(i+1) % len(poly)])-c; e = b_-a
        try: t, s = np.linalg.solve(np.array([[d[0], -e[0]], [d[1], -e[1]]]), a)
        except np.linalg.LinAlgError: continue
        if t > 0 and -1e-9 <= s <= 1+1e-9: best = min(best, t)
    return best
def hull_polar(grow, n=96, c=(0., 0.)):
    H = [tuple(p) for p in P.hull_outline(grow)]; return [(c[0]+poly_radial(H, c, 2*math.pi*(k+.5)/n)*math.cos(2*math.pi*(k+.5)/n), c[1]+poly_radial(H, c, 2*math.pi*(k+.5)/n)*math.sin(2*math.pi*(k+.5)/n)) for k in range(n)]
def squircle(u, v, cx, cz, w, h, r):
    """unit square (u, v in -1..1) -> rounded rectangle, the border of the square lands on the outline"""
    a, b_ = w/2*u, h/2*v; n = math.hypot(a, b_)
    if n < 1e-12: return cx, cz
    th = math.atan2(b_, a); rect = min((w/2)/max(abs(math.cos(th)), 1e-9), (h/2)/max(abs(math.sin(th)), 1e-9)); k = rr_radius(th, w, h, r)/rect; return cx+a*k, cz+b_*k
def grid_xz(nu, nv, f, flip=False):
    """quad grid, f(u, v) -> 3d point, u, v in 0..1"""
    b = bmesh.new(); W = [[b.verts.new(f(i/nu, j/nv)) for j in range(nv+1)] for i in range(nu+1)]
    for i in range(nu):
        for j in range(nv):
            q = (W[i][j], W[i+1][j], W[i+1][j+1], W[i][j+1]); b.faces.new(q[::-1] if flip else q)
    b.normal_update(); return b

# =================================================================== the fender of the rig: measure, cut out
def load_rig():
    bpy.ops.import_scene.gltf(filepath=RIG)
    R = M.Rotation(-math.pi/2, 4, 'X')
    for o in list(bpy.data.objects):
        if o.type == 'MESH': o.data.transform(R@o.matrix_world); o.matrix_world = M.Identity(4)
    return {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
RIGOBJ = load_rig()
PAINT = RIGOBJ['car-paint']
pv = np.array([v.co[:] for v in PAINT.data.vertices]); pf = np.array([p.vertices[:] for p in PAINT.data.polygons])
SEL, OUTER, FLIP = P.select_fender(pv, pf)
print('FENDER selected', int(SEL.sum()), 'triangles, outer skin', int(OUTER.sum()), 'of them wound the wrong way', int(FLIP.sum()))
OT = pv[pf[OUTER]].copy()      # (n, 3, 3) the triangles of the outer skin
_fl = FLIP[OUTER]; OT[_fl] = OT[_fl][:, [0, 2, 1]]
def facet_y(x, z):
    """y of the outer skin of the original (flat triangles) at (x, z)"""
    x = np.atleast_1d(np.asarray(x, float)); z = np.atleast_1d(np.asarray(z, float)); y = np.full(len(x), np.nan)
    A, B, C = OT[:, 0], OT[:, 1], OT[:, 2]; den = (B[:, 2]-C[:, 2])*(A[:, 0]-C[:, 0])+(C[:, 0]-B[:, 0])*(A[:, 2]-C[:, 2])
    for i in range(len(x)):
        l1 = ((B[:, 2]-C[:, 2])*(x[i]-C[:, 0])+(C[:, 0]-B[:, 0])*(z[i]-C[:, 2]))/den; l2 = ((C[:, 2]-A[:, 2])*(x[i]-C[:, 0])+(A[:, 0]-C[:, 0])*(z[i]-C[:, 2]))/den; l3 = 1-l1-l2
        k = np.nonzero((l1 >= -1e-9) & (l2 >= -1e-9) & (l3 >= -1e-9))[0]
        if len(k): j = k[0]; y[i] = l1[j]*A[j, 1]+l2[j]*B[j, 1]+l3[j]*C[j, 1]
    return y
def sy(x, z):
    """skin used for everything: the original where it is flat, smooth fit as the fall back"""
    y = facet_y(x, z); bad = np.isnan(y)
    if bad.any(): y[bad] = P.surf_y(np.atleast_1d(x)[bad], np.atleast_1d(z)[bad])
    return y
_t = np.array([[x, z] for x in np.linspace(.74, .88, 15) for z in np.linspace(.65, .76, 12)]); _d = facet_y(_t[:, 0], _t[:, 1])-P.surf_y(_t[:, 0], _t[:, 1])
print('FENDER facets against fit: max', round(float(np.nanmax(np.abs(_d)))*1000, 2), 'mm  rms', round(float(np.sqrt(np.nanmean(_d**2)))*1000, 2), 'mm  holes', int(np.isnan(_d).sum()))

FX, FZ = P.FLAP_C
# ---------------- patch: the removed outer triangles, cut finer, solid, hole cut out
def clip_keep(poly, h, keep_outside):
    """Sutherland-Hodgman for one half plane: h(point) <= 0 is the inside of the hole; keep_outside keeps h >= 0"""
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i+1) % len(poly)]; hp, hq = h(p), h(q)
        if keep_outside: hp, hq = -hp, -hq
        if hp <= 0: out.append(p)
        if (hp < 0) != (hq < 0) and hp != hq:
            t = hp/(hp-hq); out.append(tuple(p[k]+(q[k]-p[k])*t for k in range(3)))
    return out
def patch(K=3, name='fender-paint', tris=None):
    tris = OT if tris is None else tris; V_, F_ = [], []
    HOLE = rr_poly(FX, FZ, P.CUT_W, P.CUT_H, P.CUT_R, 192); HOLE = [(x-0., z) for x, z in HOLE]       # counter clockwise in (x, z); rr_poly gives (cx+..., cz+...)
    HOLE = [(x, z) for x, z in rr_poly(FX, FZ, P.CUT_W, P.CUT_H, P.CUT_R, 192)]
    edges = [(HOLE[i], HOLE[(i+1) % len(HOLE)]) for i in range(len(HOLE))]
    hf = [(lambda q, a=a, b=b: -((b[0]-a[0])*(q[2]-a[1])-(b[1]-a[1])*(q[0]-a[0]))) for a, b in edges]       # h <= 0: left of the edge = inside
    x_lo, x_hi, z_lo, z_hi = FX-P.CUT_W/2, FX+P.CUT_W/2, FZ-P.CUT_H/2, FZ+P.CUT_H/2
    def emit(poly):
        for k in range(1, len(poly)-1):
            tri = (poly[0], poly[k], poly[k+1]); ar = np.linalg.norm(np.cross(np.subtract(tri[1], tri[0]), np.subtract(tri[2], tri[0])))
            if ar < 1e-10: continue
            base = len(V_); V_.extend(tri); F_.append((base, base+1, base+2))
    for t in tris:
        for i in range(K):
            for j in range(K-i):
                subs = [(t[0]+(t[1]-t[0])*(i+a_)/K+(t[2]-t[0])*(j+b_)/K) for a_, b_ in (((0, 0), (1, 0), (0, 1)) if True else ())]
                pa, pb, pc = (t[0]+(t[1]-t[0])*i/K+(t[2]-t[0])*j/K), (t[0]+(t[1]-t[0])*(i+1)/K+(t[2]-t[0])*j/K), (t[0]+(t[1]-t[0])*i/K+(t[2]-t[0])*(j+1)/K)
                cand = [(pa, pb, pc)]
                if j < K-i-1: cand.append(((t[0]+(t[1]-t[0])*(i+1)/K+(t[2]-t[0])*j/K), (t[0]+(t[1]-t[0])*(i+1)/K+(t[2]-t[0])*(j+1)/K), (t[0]+(t[1]-t[0])*i/K+(t[2]-t[0])*(j+1)/K)))
                for tri in cand:
                    tri = [tuple(map(float, q)) for q in tri]; xs_ = [q[0] for q in tri]; zs_ = [q[2] for q in tri]
                    if max(xs_) < x_lo or min(xs_) > x_hi or max(zs_) < z_lo or min(zs_) > z_hi: emit(tri); continue
                    sdv = sdrr(np.array(xs_), np.array(zs_), FX, FZ, P.CUT_W, P.CUT_H, P.CUT_R)
                    if (sdv >= 2e-6).all(): emit(tri); continue
                    if (sdv <= -2e-6).all(): continue
                    rem = tri
                    for h in hf:
                        out = clip_keep(rem, h, True)
                        if len(out) >= 3: emit(out)
                        rem = clip_keep(rem, h, False)
                        if len(rem) < 3: break
    V_ = np.array(V_); key = np.round(V_*2e4).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); Vn = V_[first]; Fn = inv[np.array(F_)]
    Fn = Fn[(Fn[:, 0] != Fn[:, 1]) & (Fn[:, 1] != Fn[:, 2]) & (Fn[:, 0] != Fn[:, 2])]
    b = bmesh.new(); vs = [b.verts.new(p) for p in Vn]
    for f in Fn:
        try: b.faces.new([vs[i] for i in f])
        except ValueError: pass
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if np.mean([f.normal.y for f in b.faces]) < 0: bmesh.ops.reverse_faces(b, faces=b.faces[:])
    bw = b.edges.layers.float.new('bevel_weight_edge'); nh = 0
    for e_ in b.edges:
        if len(e_.link_faces) == 1 and all(abs(float(sdrr(v.co.x, v.co.z, FX, FZ, P.CUT_W, P.CUT_H, P.CUT_R))) < 3e-4 for v in e_.verts): e_[bw] = 1.; nh += 1
    top = list(b.faces); bound = [e for e in b.edges if len(e.link_faces) == 1]; inn = {v: b.verts.new(v.co-V((0, P.PANEL_T, 0))) for v in b.verts if v.link_faces}
    for f in top: b.faces.new([inn[v] for v in f.verts][::-1])
    for e in bound: b.faces.new((e.verts[0], e.verts[1], inn[e.verts[1]], inn[e.verts[0]]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); o = obj(b, name, 'paint', 'fender', 30)
    modify(o, ('BEVEL', dict(width=.0009, segments=3, limit_method='WEIGHT')))
    o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(30)); print('FENDER patch', name, len(o.data.polygons), 'faces, hole edges', nh); return o
PO = patch()
_v = np.array([q.co[:] for q in PO.data.vertices]); print('PATCH bounds', _v.min(0).round(3), _v.max(0).round(3), 'verts', len(_v))


# =================================================================== flap, ledge, well, socket
HX = P.HINGE_X; FW, FH = P.FLAP_W, P.FLAP_H
def rr_grid(w, h, r, nu, nv, dy):
    """quad grid on the skin of the fender, its border on the rounded rectangle (w, h, r) around the middle of the flap; dy(x, z) moves it along y"""
    uv = [squircle(-1+2*i/nu, -1+2*j/nv, FX, FZ, w, h, r) for i in range(nu+1) for j in range(nv+1)]; xs = np.array([q[0] for q in uv]); zs = np.array([q[1] for q in uv]); ys = sy(xs, zs)+dy(xs, zs)
    b = bmesh.new(); vs = [b.verts.new((x, y, z)) for x, y, z in zip(xs, ys, zs)]; k = nv+1
    for i in range(nu):
        for j in range(nv): b.faces.new((vs[i*k+j], vs[(i+1)*k+j], vs[(i+1)*k+j+1], vs[i*k+j+1]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if np.mean([f.normal.y for f in b.faces]) < 0: bmesh.ops.reverse_faces(b, faces=b.faces[:])
    return b
def ledge_y(x, z): return sy(x, z)-P.LEDGE_D
DX, DZ = FX-FW/2+.0125, FZ                                       # finger dimple at the rear edge of the flap, 1.4 mm deep
dimple = lambda x, z: -.0014*np.exp(-(((x-DX)/.0075)**2+((z-DZ)/.0125)**2))
flap = obj(rr_grid(FW, FH, P.FLAP_R, 36, 32, dimple), 'flap-paint', 'paint', 'flap', 30); solid(flap, P.FLAP_T, -1); bevel(flap, .0011, 3, 40)
ins = .0023
liner = obj(rr_grid(FW-2*ins, FH-2*ins, P.FLAP_R-ins, 24, 20, lambda x, z: -P.FLAP_T-.0003+0*x), 'flap-liner', 'plastic', 'flap', 30); solid(liner, P.LINER_T, -1); bevel(liner, .0005, 2, 40)
# hinge: axis parallel to the skin, 2.5 mm under it, along x = HX
zb, zt = FZ-FH/2+.004, FZ+FH/2-.004; _zs = np.linspace(zb, zt, 15); _ys = sy(np.full(15, HX), _zs); _c = np.polyfit(_zs, _ys, 1); yb_, yt_ = float(np.polyval(_c, zb))-P.HINGE_DEPTH, float(np.polyval(_c, zt))-P.HINGE_DEPTH
HA, HB = V((HX, yb_, zb)), V((HX, yt_, zt)); HD = (HB-HA).normalized()
def on_axis(t): return HA+(HB-HA)*t
for t0 in (.18, .62):                      # knuckles of the flap with the tab that joins them to the liner
    p0, p1 = on_axis(t0), on_axis(t0+.2); obj(cyl(p0, p1, .0011, n=12), 'knuckle', 'steel', 'flap')
    q = (p0+p1)/2; yl = float(sy(q.x-.0025, q.z)[0])-P.FLAP_T-P.LINER_T; obj(rbox((q.x-.0105, min(q.y, yl)-.0002, p0.z), (q.x-.0005, max(q.y, yl)+.0002, p1.z), .0004, 1), 'tab', 'steel', 'flap')
cx_ = FX-FW/2+.0105; cy_ = float(sy(cx_, FZ)[0])-P.FLAP_T-P.LINER_T; obj(rbox((cx_-.0035, cy_-.0042, FZ-.007), (cx_+.0035, cy_+.0002, FZ+.007), .0006, 2), 'catch', 'steel', 'flap')      # catch at the rear edge
# the recess: wall of the hole down to the ledge, ledge, well, back plate
LW, LH, LR = P.CUT_W-.0006, P.CUT_H-.0006, P.CUT_R
N_ = 144
def rr_xz(w, h, r, k, n=N_): th = 2*math.pi*(k+.5)/n; rad = rr_radius(th, w, h, r); return FX+rad*math.cos(th), FZ+rad*math.sin(th)
def outward_check(b, f_out):
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if np.mean([f_out(f) for f in b.faces]) < 0: bmesh.ops.reverse_faces(b, faces=b.faces[:])
def wall(w, h, r, ytop, ybot, rows=3, to_middle=True):
    """vertical (along y) wall on a rounded rectangle; faces look to the middle (or away)"""
    b = bmesh.new(); xz = np.array([rr_xz(w, h, r, k) for k in range(N_)]); xs, zs = xz[:, 0], xz[:, 1]; yt = ytop(xs, zs); yb = ybot(xs, zs) if callable(ybot) else np.full(N_, ybot)
    W_ = [[b.verts.new((xs[k], yt[k]+(yb[k]-yt[k])*j/rows, zs[k])) for k in range(N_)] for j in range(rows+1)]
    for j in range(rows):
        for k in range(N_): b.faces.new((W_[j][k], W_[j][(k+1) % N_], W_[j+1][(k+1) % N_], W_[j+1][k]))
    def f_out(f): c = f.calc_center_median(); return (f.normal.x*(FX-c.x)+f.normal.z*(FZ-c.z))*(1 if to_middle else -1)
    outward_check(b, f_out); return b
def ring_mesh(a, b_, yfun, rows=3):
    """flat-ish band between two rounded rectangles a = (w, h, r), b_; y by function; looks to +y"""
    b = bmesh.new(); R = [[rr_radius(2*math.pi*(k+.5)/N_, *a)+(rr_radius(2*math.pi*(k+.5)/N_, *b_)-rr_radius(2*math.pi*(k+.5)/N_, *a))*j/rows for k in range(N_)] for j in range(rows+1)]
    xs = np.array([FX+R[j][k]*math.cos(2*math.pi*(k+.5)/N_) for j in range(rows+1) for k in range(N_)]); zs = np.array([FZ+R[j][k]*math.sin(2*math.pi*(k+.5)/N_) for j in range(rows+1) for k in range(N_)])
    ys = yfun(xs, zs); vs = [b.verts.new((x, y, z)) for x, y, z in zip(xs, ys, zs)]
    for j in range(rows):
        for k in range(N_): b.faces.new((vs[j*N_+k], vs[j*N_+(k+1) % N_], vs[(j+1)*N_+(k+1) % N_], vs[(j+1)*N_+k]))
    outward_check(b, lambda f: f.normal.y); return b
obj(wall(LW, LH, LR, lambda x, z: sy(x, z)-P.PANEL_T, ledge_y, 2), 'step', 'plastic', 'recess')
obj(ring_mesh((LW, LH, LR), (P.WELL_W, P.WELL_H, P.WELL_R), ledge_y), 'ledge', 'plastic', 'recess')
YPL = P.SOCKET_Y-P.PLATE_BEHIND
obj(wall(P.WELL_W, P.WELL_H, P.WELL_R, ledge_y, YPL, 6), 'well', 'plastic', 'recess')
# back plate: ring between the outline of the well and the outline of the housing of the socket (the bores stay open)
WELL_POLY = rr_poly(FX, FZ, P.WELL_W, P.WELL_H, P.WELL_R, 192); HULL0 = [tuple(q) for q in P.hull_outline(-.0002)]
bp = bmesh.new(); RR = []
for j in range(3):
    row = []
    for k in range(N_):
        th = 2*math.pi*(k+.5)/N_; ri = poly_radial(HULL0, (0., 0.), th); ro = poly_radial([(x-P.SOCKET_X, z-P.SOCKET_ZC) for x, z in WELL_POLY], (0., 0.), th); rad = ri+(ro-ri)*j/2; row.append(bp.verts.new((P.SOCKET_X+rad*math.cos(th), YPL, P.SOCKET_ZC+rad*math.sin(th))))
    RR.append(row)
for j in range(2):
    for k in range(N_): bp.faces.new((RR[j][k], RR[j][(k+1) % N_], RR[j+1][(k+1) % N_], RR[j+1][k]))
outward_check(bp, lambda f: f.normal.y); obj(bp, 'plate', 'black', 'recess')
sp = []                                                     # seal: rubber bead on the ledge, in the middle of it
for k in range(N_):
    th = 2*math.pi*(k+.5)/N_; rad = (rr_radius(th, LW, LH, LR)+rr_radius(th, P.WELL_W, P.WELL_H, P.WELL_R))/2; x, z = FX+rad*math.cos(th), FZ+rad*math.sin(th); sp.append((x, float(sy(x, z)[0])-P.LEDGE_D+.0019, z))
obj(tube(sp[::2], .0021, 8, closed=True, up=V((0, 1, 0))), 'seal', 'rubber', 'recess', 60)
obj(cyl(on_axis(-.04), on_axis(1.04), .0009, n=10), 'pin', 'steel', 'recess')      # hinge pin and brackets on the ledge
for t0 in (-.02, .40, .82):
    p0, p1 = on_axis(t0), on_axis(t0+.2); obj(cyl(p0, p1, .0011, n=12), 'knuckle', 'steel', 'recess'); q = (p0+p1)/2; yl = float(ledge_y(q.x+.0012, q.z)[0]); obj(rbox((q.x+.0002, yl-.0002, p0.z), (q.x+.0042, q.y+.0002, p1.z), .0004, 1), 'bracket', 'steel', 'recess')
obj(rbox((cx_-.0030, float(ledge_y(cx_, FZ+.016)[0])-.0003, FZ-.014), (cx_+.0030, float(ledge_y(cx_, FZ+.016)[0])+.0045, FZ-.004), .0006, 2), 'keeper', 'steel', 'recess')       # keeper of the catch (on the ledge, bottom edge)
# drain: hose stub in the plate at the lowest point (axis along y)
dz_ = FZ-P.WELL_H/2+.0075
Rd = M(((1, 0, 0, FX), (0, 1, 0, YPL), (0, 0, 1, dz_), (0, 0, 0, 1)))
obj(lathe([(0, .0046), (-.0006, .0046), (-.0006, .0038), (-.0050, .0038), (-.0050, .0018), (-.0008, .0018)], 20, M(((0, 0, 1, FX), (1, 0, 0, YPL), (0, 1, 0, dz_), (0, 0, 0, 1)))), 'drain', 'rubber', 'recess')
# ---------------- socket CCS2, local frame: a = into the car, b = rig x, c = up
def FR(b): b.transform(M(((0, 1, 0, P.SOCKET_X), (-1, 0, 0, P.SOCKET_Y), (0, 0, 1, P.SOCKET_ZC), (0, 0, 0, 1)))); return b
def sock_lathe(prof, by=0., cz=0., n=16): b = lathe(prof, n); b.transform(M.Translation((0, by, cz))); return FR(b)
N2 = 96
H0 = hull_polar(0., N2); house = obj(FR(prism(H0, 0., P.HOUSING_DEPTH, lambda s, p: V((s, p[0], p[1])))), 'socket-housing', 'plastic', 'socket', 30)
cut_objs = [obj(FR(cyl((-.002, 0, 0), (P.BORE_DEPTH, 0, 0), P.T2_BORE, n=64)), 'c', 'plastic', 'tmp')]
for s_ in (1, -1): cut_objs.append(obj(FR(cyl((-.002, s_*P.DC_XY[0], P.DC_XY[1]), (P.BORE_DEPTH, s_*P.DC_XY[0], P.DC_XY[1]), P.DC_BORE, n=40)), 'c', 'plastic', 'tmp'))
bool_diff(house, cut_objs); bevel(house, .0007, 2, 50)
for (by, cz) in P.AC_PINS: obj(sock_lathe([(P.BORE_DEPTH-.001, P.AC_PIN_R), (P.PIN_TIP+.0012, P.AC_PIN_R), (P.PIN_TIP+.0005, P.AC_PIN_R*.86), (P.PIN_TIP, P.AC_PIN_R*.55), (P.PIN_TIP, 0)], by, cz), 'pin', 'contact_alu', 'socket')
for s_ in (1, -1): obj(sock_lathe([(P.BORE_DEPTH-.001, P.DC_PIN_R), (P.PIN_TIP+.0012, P.DC_PIN_R), (P.PIN_TIP+.0005, P.DC_PIN_R*.86), (P.PIN_TIP, P.DC_PIN_R*.55), (P.PIN_TIP, 0)], s_*P.DC_XY[0], P.DC_XY[1], 20), 'pin', 'contact_alu', 'socket')
for (by, cz) in P.AC_PINS: obj(sock_lathe([(P.BORE_DEPTH-.0003, .0046), (P.BORE_DEPTH-.0013, .0046), (P.BORE_DEPTH-.0013, 0)], by, cz, 14), 'base', 'black', 'socket')
# light ring round the collar on the back plate
RO, RI = hull_polar(P.RING_OFF+P.RING_W, N2), hull_polar(P.RING_OFF, N2); a0, a1 = P.PLATE_BEHIND+.0003, P.PLATE_BEHIND-P.RING_H
rb = bmesh.new(); L = {k: [rb.verts.new((a, p[0], p[1])) for p in poly] for k, (poly, a) in dict(ot=(RO, a1), it=(RI, a1), ob=(RO, a0), ib=(RI, a0)).items()}
for k in range(N2):
    j = (k+1) % N2
    for q in ((L['it'][k], L['ot'][k], L['ot'][j], L['it'][j]), (L['ot'][k], L['ob'][k], L['ob'][j], L['ot'][j]), (L['ib'][k], L['it'][k], L['it'][j], L['ib'][j])): rb.faces.new(q)
rb.normal_update(); bmesh.ops.recalc_face_normals(rb, faces=rb.faces[:])
if np.mean([(f.calc_center_median().x-a0)*f.normal.x for f in rb.faces]) < 0: bmesh.ops.reverse_faces(rb, faces=rb.faces[:])
obj(FR(rb), 'ring', 'light', 'socket', 60)
# latch keeper: small bump on top of the collar, the hook of the plug catches behind it
obj(FR(rbox((.0010, -.0050, P.T2_OUT-.0008), (.0070, .0050, P.T2_OUT+.0020), .0008, 2)), 'keeper', 'plastic', 'socket')


# =================================================================== plug CCS2, frame of the plug: origin middle of the grip, +x = insertion, z = button side, y sideways
def loft(stations, n=96, close_front=True, close_back=False):
    """stations: [(x, poly of n points (y, z))]; quads between them, ends closed as polygons"""
    b = bmesh.new(); R_ = [[b.verts.new((x, p[0], p[1])) for p in poly] for x, poly in stations]
    for i in range(len(R_)-1):
        for k in range(n): b.faces.new((R_[i][k], R_[i][(k+1) % n], R_[i+1][(k+1) % n], R_[i+1][k]))
    if close_back: b.faces.new(R_[0][::-1])
    if close_front: b.faces.new(R_[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); return b
def circ(R_, n=96, c=(0., 0.)): return [(c[0]+R_*math.cos(2*math.pi*(k+.5)/n), c[1]+R_*math.sin(2*math.pi*(k+.5)/n)) for k in range(n)]
def mixp(a, b_, t): return [(p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t) for p, q in zip(a, b_)]
HEAD = hull_polar(P.HEAD_GROW, 96); HEADs = [(y*.93, z*.93+(-.0104)*(1-.93)*0) for y, z in HEAD]
neck_c = circ(P.GRIP_R+.0004, 96)
def head_station(t): return mixp(neck_c, HEAD, t)
st = [(.0560, head_station(0.)), (.0640, head_station(.28)), (.0720, head_station(.62)), (.0800, head_station(.88)), (.0900, head_station(1.)), (.1200, HEAD), (.1275, HEAD), (.1300, [(y*.965, z*.965) for y, z in HEAD])]
head = obj(loft(st), 'head', 'plastic', 'plug', 40); bevel(head, .0014, 3, 35)
# the grip: slightly barrel shaped with fine ridges every 6 mm, rubber
def grip_r(x): return P.GRIP_R-.0010*(x/.060)**2+.00035*math.sin(2*math.pi*(x+.060)/.006)
obj(lathe([(x, grip_r(x)) for x in np.linspace(-.062, .060, 74)], 32), 'grip', 'rubber_grip', 'plug', 60)
# ring between grip and head
obj(lathe([(.0536, .0170), (.0540, .0196), (.0560, .0204), (.0590, .0204), (.0606, .0198), (.0610, .0182)], 40), 'ring', 'alu', 'plug', 40)
# strain relief: collar, long taper with ribs, clamp ring
def boot_r(x):
    t = (-.064-x)/(.150-.064); base = .0176-.0040*t**.9; return base+.0011*max(0., math.sin(2*math.pi*(x+.064)/.0155))**.7*(1-.5*t)
obj(lathe([(-.0605, .0170), (-.0640, .0172)]+[(x, boot_r(x)) for x in np.linspace(-.066, -.142, 44)]+[(-.1445, .0136), (-.1445, 0)], 28), 'boot', 'rubber', 'plug', 50)
obj(lathe([(-.1420, .0128), (-.1420, .0149), (-.1435, .0155), (-.1500, .0155), (-.1500, .0136), (-.1480, .0130), (-.1500, 0)], 36), 'clamp', 'alu', 'plug', 40)
# nose: round part (Type 2) and two round parts of the DC contacts, with holes for the pins
nose = []
nose_ac = lathe([(P.SHOULDER_X-.003, P.PLUG_AC_SHROUD), (P.NOSE_X-.0035, P.PLUG_AC_SHROUD), (P.NOSE_X-.0008, P.PLUG_AC_SHROUD-.0020), (P.NOSE_X, P.PLUG_AC_SHROUD-.0032), (P.NOSE_X, 0)], 72, cap0=True)
nose_obj = obj(nose_ac, 'nose', 'plastic', 'plug', 40)
for s_ in (1, -1):
    b_ = lathe([(P.SHOULDER_X-.003, P.PLUG_DC_SHROUD), (P.NOSE_X-.0030, P.PLUG_DC_SHROUD), (P.NOSE_X-.0006, P.PLUG_DC_SHROUD-.0014), (P.NOSE_X, P.PLUG_DC_SHROUD-.0024), (P.NOSE_X, 0)], 40); b_.transform(M.Translation((0, s_*P.DC_XY[0], P.DC_XY[1]))); obj(b_, 'nose2', 'plastic', 'plug', 40)
nose_parts = [o for o in parts['plug'] if o.name.startswith('nose')]
act(nose_parts[0])
for q in nose_parts: q.select_set(True)
bpy.ops.object.join(); nose_obj = bpy.context.view_layer.objects.active; parts['plug'] = [o for o in parts['plug'] if o not in nose_parts]+[nose_obj]
holes = [obj(cyl((P.NOSE_X-P.PLUG_HOLE_DEPTH, by, cz), (P.NOSE_X+.002, by, cz), P.PLUG_HOLE_AC, n=20), 'h', 'plastic', 'tmp') for by, cz in P.AC_PINS]
for s_ in (1, -1): holes.append(obj(cyl((P.NOSE_X-P.PLUG_HOLE_DEPTH, s_*P.DC_XY[0], P.DC_XY[1]), (P.NOSE_X+.002, s_*P.DC_XY[0], P.DC_XY[1]), P.PLUG_HOLE_DC, n=24), 'h', 'plastic', 'tmp'))
bool_diff(nose_obj, holes, join=True)
# release button (teal) on the grip, and the lever with the hook that closes behind the keeper of the socket
bx, by_, bz = P.BUTTON_AT; obj(rbox((bx-.0125, -.0075, bz-.0045), (bx+.0125, .0075, bz+.0020), .0020, 3), 'button', 'button', 'plug', 50)
obj(rbox((bx-.0150, -.0095, bz-.0035), (bx+.0150, .0095, bz-.0010), .0010, 2), 'buttonseat', 'black', 'plug', 50)
obj(rbox((.0600, -.0042, .0300), (.1415, .0042, .0325), .0008, 2), 'lever', 'plastic', 'plug', 50); obj(rbox((.1385, -.0042, .0278), (.1415, .0042, .0325), .0006, 2), 'hook', 'plastic', 'plug', 50)
obj(rbox((.0440, -.0042, .0270), (.0640, .0042, .0305), .0008, 2), 'leverfoot', 'plastic', 'plug', 50)
# symbol of TaniWorld on both sides of the head
MKs = .0170/41
def sym(side):
    for poly in ([(4, 3), (41, 3), (36.7, 10.5), (0, 10.5)], [(14, 14), (22, 14), (12.2, 34), (2.8, 34)], [(25, 14), (33.2, 14), (38.7, 34), (30.5, 34)]):
        pts = [(-(x-20.5)*MKs*side+0.0 + .098, -(y-18.5)*MKs-.001) for x, y in poly]      # (x along the plug, z)
        b = prism([(p[0], p[1]) for p in pts], 0., 1., lambda s, p: V((p[0], side*(.0292-.0016+s*.0020), p[1]))); b.normal_update()
        bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); obj(b, 'symbol', 'logo', 'plug', 60)
sym(1); sym(-1)

# =================================================================== charging station, own frame L (x = front towards the robot, y sideways, z up), placed in the rig at the end
SG = 'station'; N6 = 64
def rrp(w, h, r, n=N6): return rr_poly(0., 0., w, h, r, n)      # (u, v) points around the middle
def loft_to(stations, to3, n=N6, cap0=True, cap1=True):
    """stations: [(s, poly)], to3(s, p) -> point"""
    b = bmesh.new(); R_ = [[b.verts.new(to3(s, p)) for p in poly] for s, poly in stations]
    for i in range(len(R_)-1):
        for k in range(n): b.faces.new((R_[i][k], R_[i][(k+1) % n], R_[i+1][(k+1) % n], R_[i+1][k]))
    if cap0: b.faces.new(R_[0][::-1])
    if cap1: b.faces.new(R_[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); return b
zz = lambda s, p: V((p[0], p[1], s))                      # polygon in the floor plane (x, y), s = z
xx = lambda s, p: V((s, p[0], p[1]))                      # polygon in the plane (y, z), s = x
W_, D_, H_ = P.ST_W, P.ST_D, P.ST_H
# base plate with four bolts, plinth
obj(rbox((-.165, -.235, 0), (.165, .235, .013), .004, 2), 'plate', 'dark_paint', SG)
for sx in (1, -1):
    for sy_ in (1, -1):
        cx, cy = sx*.132, sy_*.198; b = cyl((cx, cy, .013), (cx, cy, .0215), .0085, n=6); obj(b, 'bolt', 'steel', SG, 40); obj(cyl((cx, cy, .013), (cx, cy, .0145), .0128, n=24), 'washer', 'steel', SG, 40)
obj(rbox((-.128, -.190, .013), (.128, .190, .080), .012, 3), 'plinth', 'dark_paint', SG)
# housing: rounded, slightly narrower towards the top and the rim; z .074 to 1.20
st = [(.074, rrp(D_-.012, W_-.012, .030)), (.090, rrp(D_, W_, .036)), (.60, rrp(D_, W_, .038)), (1.10, rrp(D_-.004, W_-.004, .040)), (1.172, rrp(D_-.014, W_-.014, .040)), (1.195, rrp(D_-.040, W_-.040, .034)), (1.200, rrp(D_-.050, W_-.050, .030))]
body = obj(loft_to(st, zz), 'body', 'body_paint', SG, 35); bevel(body, .0016, 2, 40)
# two-tone: dark skirt at the foot and a thin line of the colour of TaniWorld over it
skirt = obj(loft_to([(.092, rrp(D_+.003, W_+.003, .0375)), (.100, rrp(D_+.003, W_+.003, .0375)), (.290, rrp(D_+.003, W_+.003, .0385)), (.298, rrp(D_+.0015, W_+.0015, .0385))], zz), 'skirt', 'dark_paint', SG, 40); bevel(skirt, .0012, 2, 40)
obj(loft_to([(.298, rrp(D_+.0040, W_+.0040, .0388)), (.3035, rrp(D_+.0040, W_+.0040, .0388))], zz), 'accent', 'logo', SG, 40)
# openings (boolean): glass window in the upper front, pocket for the holder, vent slots at the sides
GW, GZ0, GZ1 = .300, .868, 1.158; FACE = P.ST_FACE
def front_prism(w, h, r, z, depth, x0=None, n=N6):
    """cutter on the front face: rounded rectangle (w wide, h high) around z, from the face inwards by depth"""
    pts = rr_poly(0., z, w, h, r, n); return obj(prism(pts, FACE-depth, FACE+.03, lambda s, p: V((s, p[0], p[1]))), 'c', 'plastic', 'tmp')
cut = [front_prism(GW, GZ1-GZ0, .030, (GZ0+GZ1)/2, .0060), front_prism(.150, .205, .026, P.HOLSTER_Z-.006, .0040)]
for sgn in (1, -1):
    for k in range(7): z = .30+.030*k; cut.append(obj(rbox((-.070, sgn*(W_/2-.0070), z), (.070, sgn*(W_/2+.02), z+.0120), .0055, 3), 'c', 'plastic', 'tmp'))
bool_diff(body, cut)
# vents: dark plates behind the slots
for sgn in (1, -1): obj(rbox((-.0725, sgn*(W_/2-.0074), .286), (.0725, sgn*(W_/2-.0060), .506), .0006, 1), 'vent', 'black', SG)
# glass window: black glass with an opening for the display, in the window; flush with the housing
gl = obj(prism(rr_poly(0., (GZ0+GZ1)/2, GW-.0014, GZ1-GZ0-.0014, .0295, N6), FACE-.0056, FACE-.0003, lambda s, p: V((s, p[0], p[1]))), 'glass', 'glass', SG, 30)
dc = obj(prism(rr_poly(0., P.DISPLAY_Z, P.DISPLAY_W+.012, P.DISPLAY_H+.012, .008, N6), FACE-.02, FACE+.02, lambda s, p: V((s, p[0], p[1]))), 'c', 'plastic', 'tmp'); bool_diff(gl, [dc]); bevel(gl, .0004, 2, 40)
obj(prism(rr_poly(0., P.DISPLAY_Z, P.DISPLAY_W+.016, P.DISPLAY_H+.016, .0095, N6), FACE-.0062, FACE-.0040, lambda s, p: V((s, p[0], p[1]))), 'inner', 'black', SG)      # black ground behind the display
# display: flat quad with uv 0..1, u to the right (+y of the station as seen by the robot), v up, 3 mm behind the glass
dsp = bmesh.new(); uvl = dsp.loops.layers.uv.new('uv'); xd = FACE-.0034
f_ = dsp.faces.new([dsp.verts.new(V((xd, y, z))) for y, z in ((-P.DISPLAY_W/2, P.DISPLAY_Z-P.DISPLAY_H/2), (P.DISPLAY_W/2, P.DISPLAY_Z-P.DISPLAY_H/2), (P.DISPLAY_W/2, P.DISPLAY_Z+P.DISPLAY_H/2), (-P.DISPLAY_W/2, P.DISPLAY_Z+P.DISPLAY_H/2))])
for l_, c_ in zip(f_.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l_[uvl].uv = c_
dsp.normal_update(); bmesh.ops.recalc_face_normals(dsp, faces=dsp.faces[:])
if f_.normal.x < 0: bmesh.ops.reverse_faces(dsp, faces=dsp.faces[:])
obj(dsp, 'display', 'display', SG, 0, smooth=False)
# status light: strip under the top rim of the glass, one flat bar with rounded ends (colour set by the page)
obj(prism(rr_poly(0., P.LED_Z, .190, .0085, .00425, 40), FACE-.0042, FACE-.0008, lambda s, p: V((s, p[0], p[1]))), 'led', 'status_led', SG, 30)
# holder: insert plate, collar with bores like the socket of the car (no pins), a lip round it
obj(prism(rr_poly(0., P.HOLSTER_Z-.006, .150-.0012, .205-.0012, .0255, N6), FACE-.0040, FACE-.0004, lambda s, p: V((s, p[0], p[1]))), 'insert', 'dark_paint', SG, 30)
def holder_frame(): ex = V((-1, 0, 0)); ez = V((0, 0, 1)); ey = ez.cross(ex); return M(((ex.x, ey.x, ez.x, P.HOLSTER_COLLAR), (ex.y, ey.y, ez.y, 0), (ex.z, ey.z, ez.z, P.HOLSTER_Z), (0, 0, 0, 1)))
HF = holder_frame()
hs = obj(prism(hull_polar(.0035, N2), -.0085, P.HOUSING_DEPTH, lambda s, p: V((s, p[0], p[1]))), 'holderhousing', 'plastic', SG, 30); hs.data.transform(HF)
cutters_h = [obj(cyl((-.002, 0, 0), (P.BORE_DEPTH, 0, 0), P.T2_BORE+.0004, n=64), 'c', 'plastic', 'tmp')]
for s_ in (1, -1): cutters_h.append(obj(cyl((-.002, s_*P.DC_XY[0], P.DC_XY[1]), (P.BORE_DEPTH, s_*P.DC_XY[0], P.DC_XY[1]), P.DC_BORE+.0004, n=40), 'c', 'plastic', 'tmp'))
for c_ in cutters_h: c_.data.transform(HF)
bool_diff(hs, cutters_h); bevel(hs, .0008, 2, 50)
# cable lift: foot with spring housing, the arm (tube), strut, bell at the tip. Frame L.
FOOT = V(P.ARM_BASE)
foot = lathe([(0, .042), (.010, .046), (.060, .046), (.076, .038), (.082, .020), (.082, 0)], 48); foot.transform(M(((0, 0, 1, FOOT.x), (1, 0, 0, 0), (0, 1, 0, FOOT.z-.006), (0, 0, 0, 1)))); obj(foot, 'foot', 'dark_paint', SG, 40)
ARM = curve(P.ARM_KEYS, 10)
obj(tube(ARM, [.0155]*len(ARM), 24, flat=.85, up=V((0, 0, 1))), 'arm', 'dark_paint', SG, 50)
_s = ARM[int(len(ARM)*.42)]; obj(tube([V((FOOT.x+.020, 0, 1.235)), V((_s.x*.45, _s.y*.45, 1.285)), V((_s.x, _s.y, _s.z-.010))], .0060, 12), 'strut', 'alu', SG)
obj(rbox((FOOT.x-.016, -.020, 1.236), (FOOT.x+.040, .020, 1.255), .008, 3), 'saddle', 'dark_paint', SG)
obj(lathe([(0, .0215), (.0050, .0215), (.0350, .0160), (.0420, .0158), (.0420, 0)], 36, M(((0, 1, 0, P.ARM_TIP[0]), (0, 0, 1, P.ARM_TIP[1]), (-1, 0, 0, P.ARM_TIP[2]+.004), (0, 0, 0, 1)))), 'bell', 'rubber', SG, 50)
obj(lathe([(.0003, .0236), (.0060, .0236), (.0062, .0200), (.0003, .0200)], 36, M(((0, 1, 0, P.ARM_TIP[0]), (0, 0, 1, P.ARM_TIP[1]), (-1, 0, 0, P.ARM_TIP[2]+.004), (0, 0, 0, 1)))), 'bellring', 'alu', SG, 50)
# lettering: symbol and name of TaniWorld above the glass, text on the lower front
def text_mesh(body_, size, x_extrude, align='CENTER'):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = body_; cu.size = size; cu.extrude = x_extrude; cu.space_character = 1.10; cu.resolution_u = 2; cu.align_x = align; cu.align_y = 'CENTER'
    to = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(to); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(to.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(to); bpy.data.curves.remove(cu)
    b = bmesh.new(); b.from_mesh(me); bpy.data.meshes.remove(me); return b
def text_on_front(body_, size, y, z, m='logo', ex=.0008):
    b = text_mesh(body_, size, ex/2); b.transform(M(((0, 0, 1, FACE-.0002), (1, 0, 0, y), (0, 1, 0, z), (0, 0, 0, 1)))); return obj(b, 'text', m, SG, 40)
MKs2 = .0165/41
def sym_front(y0, z0, k=MKs2, m='logo'):
    for poly in ([(4, 3), (41, 3), (36.7, 10.5), (0, 10.5)], [(14, 14), (22, 14), (12.2, 34), (2.8, 34)], [(25, 14), (33.2, 14), (38.7, 34), (30.5, 34)]):
        pts = [(y0-(x-20.5)*k*-1, z0-(y-18.5)*k) for x, y in poly]; b = prism(pts, FACE-.0004, FACE+.0007, lambda s, p: V((s, p[0], p[1]))); obj(b, 'symbol', m, SG, 60)
sym_front(-.058, 1.1765); text_on_front('TaniWorld', .0145, .014, 1.1765)
text_on_front('DC 150 kW', .0085, -.040, .735, 'logo', .0006)
text_on_front('CCS 2', .0075, .045, .735, 'logo', .0006)
# NFC reader: ring and black disc on the lower front
obj(lathe([(0, .0155), (.0010, .0155), (.0010, .0125), (0, .0125)], 40, M(((0, 0, 1, FACE+.0000), (1, 0, 0, .062), (0, 1, 0, .940), (0, 0, 0, 1)))), 'nfc', 'alu', SG, 50)
obj(lathe([(0, .0126), (.0006, .0126)], 40, M(((0, 0, 1, FACE-.0012), (1, 0, 0, .062), (0, 1, 0, .940), (0, 0, 0, 1)))), 'nfcdisc', 'black', SG, 50)
# the whole station: move from frame L into the rig
Ls = [o for o in parts[SG]]
Tst = M(((math.cos(math.radians(P.ST_YAW)), -math.sin(math.radians(P.ST_YAW)), 0, P.ST_ORIGIN[0]), (math.sin(math.radians(P.ST_YAW)), math.cos(math.radians(P.ST_YAW)), 0, P.ST_ORIGIN[1]), (0, 0, 1, 0), (0, 0, 0, 1)))
for o in Ls: o.data.transform(Tst)
# ---------------- parking place: lines, symbol, wheel stops, bollard (rig frame, floor z = 0)
PG = 'parking'; ZL = .0012
def flat(poly, z0, z1, m, name='line'): return obj(prism(poly, z0, z1, lambda s, p: V((p[0], p[1], s))), name, m, PG, 60)
LW_ = .075
flat([(-.75, .665), (2.05, .665), (2.05, .665+LW_), (-.75, .665+LW_)], 0, .0010, 'line_paint'); flat([(-.75, -1.275-LW_), (2.05, -1.275-LW_), (2.05, -1.275), (-.75, -1.275)], 0, .0010, 'line_paint')
flat([(2.05-LW_, -1.275-LW_), (2.05, -1.275-LW_), (2.05, .665+LW_), (2.05-LW_, .665+LW_)], 0, .0010, 'line_paint')
# charge symbol in the front part of the bay: ring and lightning bolt
def ringpoly(r0, r1, n=64): return [(r0*math.cos(2*math.pi*k/n), r0*math.sin(2*math.pi*k/n)) for k in range(n)], [(r1*math.cos(2*math.pi*k/n), r1*math.sin(2*math.pi*k/n)) for k in range(n)]
SX, SY = 1.835, -.30
for k in range(64):
    a0, a1 = 2*math.pi*k/64, 2*math.pi*(k+1)/64; r0, r1 = .165, .190
    flat([(SX+r0*math.cos(a0), SY+r0*math.sin(a0)), (SX+r1*math.cos(a0), SY+r1*math.sin(a0)), (SX+r1*math.cos(a1), SY+r1*math.sin(a1)), (SX+r0*math.cos(a1), SY+r0*math.sin(a1))], 0, .0011, 'symbol_paint', 'symbol')
bolt = [(-.020, .135), (-.075, -.015), (-.018, -.015), (-.048, -.135), (.075, .030), (.015, .030), (.052, .135)]
b = bmesh.new(); vs = [b.verts.new((SX+p[1], SY-p[0], .0011)) for p in bolt]; b.faces.new(vs); bmesh.ops.triangulate(b, faces=b.faces[:], ngon_method='EAR_CLIP'); b.normal_update(); bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); obj(b, 'symbol', 'symbol_paint', PG, 0)
# wheel stops under the front wheels
for y0, y1 in ((.115, .675-.015), (-1.275+.015, -.715)):
    obj(rbox((1.435, y0, 0), (1.565, y1, .078), .018, 3), 'stop', 'stop_paint', PG, 40)
    for yy in (y0+.06, y1-.06): obj(cyl((1.50, yy, .078), (1.50, yy, .0825), .011, n=6), 'screw', 'steel', PG, 40)
    for k in range(5): xs_ = y0+.035+k*(y1-y0-.07)/4; obj(rbox((1.446, xs_-.013, .0775), (1.554, xs_+.013, .0792), .0004, 1, ), 'stripe', 'stop_black', PG, 40)
# bollard beside the station on the side of the car
bx_, by2 = st_xy = (P.st_to_rig((.045, .300, 0))[0], P.st_to_rig((.045, .300, 0))[1])
BOLLARD = (bx_, by2)
obj(cyl((bx_, by2, 0), (bx_, by2, .55), .042, n=40), 'bollard', 'stop_paint', PG, 40); obj(cyl((bx_, by2, .22), (bx_, by2, .30), .0425, n=40), 'bollardband', 'stop_black', PG, 40); obj(cyl((bx_, by2, .36), (bx_, by2, .44), .0425, n=40), 'bollardband', 'stop_black', PG, 40)
obj(cyl((bx_, by2, .55), (bx_, by2, .563), .036, .028, n=40), 'bollardcap', 'stop_paint', PG, 40); obj(cyl((bx_, by2, 0), (bx_, by2, .010), .060, n=40), 'bollardbase', 'steel', PG, 40)

# =================================================================== finish: join per material, light versions, write
def finish():
    names = {}
    for g, L in list(parts.items()):
        if g == 'tmp': continue
        by = {}
        for o in L: by.setdefault(o.data.materials[0].name, []).append(o)
        for m, Q in by.items():
            act(Q[0])
            for q in Q: q.select_set(True)
            if len(Q) > 1: bpy.ops.object.join()
            o = bpy.context.view_layer.objects.active; o.name = g+'-'+m; o.data.name = o.name; names[o.name] = sum(len(p.vertices)-2 for p in o.data.polygons)
    return names
# light versions: patch from the light rig (low_car-paint) with the same rule, the rest decimated
LOWR = dict(fender=0, flap=dict(paint=.06, plastic=.04), recess=dict(plastic=.06), socket=dict(plastic=.06, light=.15),
            plug=dict(plastic=.12, rubber_grip=.05, rubber=.04), station=dict(dark_paint=.08, body_paint=.25, black=.2, glass=.10, display=1., status_led=.3, plastic=.05),
            parking=dict(line_paint=1., symbol_paint=.1, stop_paint=.25))      # what is not listed is left out of the light version (0)
def make_low(budget=5800):
    lo = RIGOBJ.get('low_car-paint'); out = {}
    if lo is not None:
        lv = np.array([v_.co[:] for v_ in lo.data.vertices]); lf = np.array([p_.vertices[:] for p_ in lo.data.polygons]); s_, o_, f_ = P.select_fender(lv, lf); T_ = lv[lf[o_]].copy(); T_[f_[o_]] = T_[f_[o_]][:, [0, 2, 1]]
        if len(T_): q = patch(1, 'low_fender-paint', T_); q['low'] = True; out['fender'] = q
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or o.name.startswith('low_') or '-' not in o.name or o.get('low'): continue
        g, m = o.name.split('-', 1)
        if g == 'fender': continue
        r = LOWR.get(g, {}).get(m, 0)
        if r == 0: continue
        q = o.copy(); q.data = o.data.copy(); q.name = 'low_'+o.name; q.data.name = q.name; bpy.context.scene.collection.objects.link(q)
        if r < 1: act(q); d_ = q.modifiers.new('d', 'DECIMATE'); d_.ratio = r; d_.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    tot = sum(sum(len(p_.vertices)-2 for p_ in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('low_'))
    return tot
NAMES_ = finish()
for g_ in [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(('low_', 'car-', 'door-', 'wheel-', 'column-', 'glass', 'eye', 'cluster', 'center')) and o.name not in NAMES_ and False]: pass
for n_, o_ in list(RIGOBJ.items()):
    if n_ != 'low_car-paint': bpy.data.objects.remove(o_)
LOWTOT = make_low()
if 'low_car-paint' in RIGOBJ: bpy.data.objects.remove(RIGOBJ['low_car-paint'])
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith('low_fender'): o.name = 'low_fender-paint'; o.data.name = o.name
LOWN = {o.name: sum(len(p_.vertices)-2 for p_ in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('low_')}
print('CHARGE', sum(NAMES_.values()), 'triangles near,', LOWTOT, 'light', NAMES_)
print('LIGHT', LOWN)
LOWTOT = sum(LOWN.values())
INFO = dict(hinge_a=list(HA), hinge_b=list(HB), dimple=[DX, float(sy(DX, DZ)[0]), DZ], ledge_y_centre=float(ledge_y(FX, FZ)[0]), plate_y=YPL, triangles=NAMES_, triangles_light=LOWTOT,
            skin_y_centre=float(sy(FX, FZ)[0]), skin_y_bottom=float(sy(FX, FZ-FH/2)[0]), skin_y_top=float(sy(FX, FZ+FH/2)[0]))
json.dump(INFO, open(OUT+'.info.json', 'w'), indent=1)
if SAVE: bpy.ops.wm.save_as_mainfile(filepath=SAVE)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=False, export_apply=True, export_animations=False, export_texcoords=True, export_normals=True, export_materials='EXPORT')
