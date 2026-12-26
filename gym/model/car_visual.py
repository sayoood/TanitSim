"""TanitRLGym hall 2 and 3: the visible car rig, a slice of the Audi Q4 of TaniWorld at 78 % with one working door.

  blender -b --python car_visual.py -- <public/q4-body.glb> <out.glb> [--save rig.blend] [--front]

--front (hall 4): the whole front half of the car with both doors, both mirrors, windscreen, bonnet, lights and front wheels. The left half
is mirrored; the middle of the car is stretched by 105 mm, because two seats of this width do not fit side by side in the Q4 at 78 %.

From the Q4: door skin, outer handle, window, frame, trims, mirror, front fender, roof edge, A pillar, rear door edge, windscreen.
Built here: everything a person sees only with the door open: inner door, seals, hinges, latch, sill, B pillar inside, belt, seat, dashboard, floor with battery.
Axes as in the physics (car_rig.py): x forward, y left, z up, metres. Object 'door' turns about HINGE, all others stand still."""
import bpy, bmesh, sys, math, os
from mathutils import Vector as V, Matrix as M
argv = sys.argv[sys.argv.index('--')+1:]; SRC, OUT = argv[:2]; SAVE = argv[argv.index('--save')+1] if '--save' in argv else None
K = .78; HINGE = V((.62, .400, 0)); LIFT = .0881; WHEEL = V((.345, 0, .7881)); TILT = .24434609527920614; RECL = .20943951023931956
FULL = '--front' in argv; MID, CP = -.2476, -.300      # middle of the Q4 and of the wider car of hall 4
CUT = dict(front=1.75, rear=-.440, right=CP, top=CP) if FULL else dict(front=.790, rear=-.440, right=-.42, top=.075)                      # planes where the car is cut
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC)
R0 = M(((0, K, 0, -.105), (-K, 0, 0, -.2476), (0, 0, K, 0), (0, 0, 0, 1)))
MAT = {}
def mat(n, col, rough=.5, metal=0.):
    m = MAT.get(n) or bpy.data.materials.new(n); MAT[n] = m; m.use_nodes = True; b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
for a in (('paint', (.10, .32, .30), .28, .3), ('black', (.012, .013, .014), .35), ('plastic', (.030, .032, .035), .62), ('chrome', (.62, .64, .66), .18, 1.), ('glass', (.02, .03, .03), .05), ('rubber', (.008, .008, .009), .8), ('fabric', (.055, .058, .064), .85), ('leather', (.23, .095, .042), .5), ('stitch', (.5, .52, .52), .7), ('steel', (.33, .34, .36), .35, 1.), ('mirror', (.8, .82, .84), .03, 1.), ('cut', (.05, 1., .62), .4), ('glow', (.6, 1., .9), .4), ('cell', (.45, .30, .16), .35, .9), ('carpet', (.022, .023, .026), .95), ('belt', (.02, .02, .022), .7), ('screen', (0, 0, 0), .2)): mat(*a)
parts = {'car': [], 'door': [], 'glassCar': [], 'glassDoor': [], 'column': [], 'screen': []}; cuts = []
# ---- parts of the Q4
src = {}; USED = set(); ONCE = set()      # ONCE: parts that already cover both sides
def wide(p): t = min(1, max(0, (MID+.28-p.y)/.56)); return V((p.x, p.y+2*(CP-MID)*t*t*(3-2*t), p.z))
for o in list(bpy.data.objects):
    if o.type == 'MESH' and (o.name.startswith('Body_') or FULL and o.name.startswith(('Wheel0', 'Caliper0'))):
        o.data.transform(o.matrix_world); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00005); me = bpy.data.meshes.new('w'); bm.to_mesh(me); bm.free(); q = bpy.data.objects.new(o.name+'#', me); bpy.context.scene.collection.objects.link(q); bpy.ops.object.select_all(action='DESELECT'); q.select_set(True); bpy.context.view_layer.objects.active = q; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
        for w in list(bpy.context.selected_objects):
            v = [c.co for c in w.data.vertices]; src.setdefault(o.name[5:].split('.')[0] if o.name.startswith('Body_') else 'W_'+o.name.split('_')[1].split('.')[0], []).append((w, [min(c[i] for c in v) for i in range(3)], [max(c[i] for c in v) for i in range(3)]))
def find(kind, lo, hi, n):
    """loose part of the Q4 by material and size (names change with the Blender version, sizes do not)"""
    best = min(src[kind], key=lambda r: sum(abs(a-b) for a, b in zip(r[1]+r[2], lo+hi))+abs(len(r[0].data.polygons)-n)*1e-4); USED.add(id(best[0])); e = sum(abs(a-b) for a, b in zip(best[1]+best[2], lo+hi)); assert e < .03, (kind, n, e); return best[0]
def bm_of(o, sharp=40): b = bmesh.new(); b.from_mesh(o.data); b.transform(R0); return b
def slice_(b, planes, mark=True):
    done = []
    for k in planes:
        if FULL and k in ('top', 'right', 'front'): continue
        co, no = {'front': ((CUT['front'], 0, 0), (1, 0, 0)), 'rear': ((CUT['rear'], 0, 0), (-1, 0, 0)), 'right': ((0, CUT['right'], 0), (0, -1, 0)), 'top': ((0, CUT['top'], 0), (0, -1, 0))}[k]
        bmesh.ops.bisect_plane(b, geom=b.verts[:]+b.edges[:]+b.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True); done.append((V(co), V(no), k))
    if mark: cuts.extend((e.verts[0].co.copy(), e.verts[1].co.copy(), k) for e in b.edges for co, no, k in done if len(e.link_faces) == 1 and all(abs((v.co-co).dot(no)) < 2e-5 for v in e.verts))
def obj(b, name, m, group, angle=38, shell=0., weld=False):
    if weld: bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4)
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.clear(); me.materials.append(MAT[m])
    for p in me.polygons: p.material_index = 0
    if shell: q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = shell; q.offset = -1; q.use_even_offset = False; bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='s')
    o.data.shade_smooth(); o.data.set_sharp_from_angle(angle=math.radians(angle)); parts[group].append(o); return o
def q4(kind, lo, hi, n, m, group, planes=(), shell=0., move=None, mark=True):
    """move: function that changes each point"""
    b = bm_of(find(kind, lo, hi, n)); both = FULL and lo[0] < -.2 and hi[0] > .2; slice_(b, planes, mark)
    if both: [setattr(v, 'co', wide(v.co)) for v in b.verts]
    if both and 'top' in planes and kind == P: bmesh.ops.bisect_plane(b, geom=b.verts[:]+b.edges[:]+b.faces[:], dist=1e-5, plane_co=(.075, 0, 0), plane_no=(-1, 0, 0), clear_outer=True)      # of the roof only a band above the windscreen stays, so that everybody can look in
    if move:
        for v in b.verts: v.co = move(v.co)
    if len(b.faces):
        o = obj(b, kind, m, group, shell=shell); ONCE.add(o.name) if both else None; return o
P = 'Pebble_Stone'; B = 'BlackChrome'; C = 'ChromeTrims'; BR = 'BrakeRotors2'
SKIN = find(P, [-.92, -.218, .361], [-.777, .956, 1.13], 2077); CLAD = find(B, [-.907, -.192, .234], [-.813, .913, .401], 1040)
out_ = lambda p: V((p.x, max(p.y, .392 if p.z < .60 else p.y), p.z))                       # the folded lower edges must not come through the inner panel
q4(P, [-.92, -.218, .361], [-.777, .956, 1.13], 2077, 'paint', 'door', shell=.0025, move=out_); q4(B, [-.907, -.192, .234], [-.813, .913, .401], 1040, 'plastic', 'door', shell=.002, move=out_)
q4(P, [-.924, -.149, .932], [-.864, .086, .991], 895, 'paint', 'door', move=lambda p: V((p.x+(.017 if p.x > -.128 else -.017)*min(1, abs(p.x+.128)/.026), .428+(p.y-.428)*(1+.62*min(1, max(0, (p.y-.436)/.02))), p.z)))      # the bow stands 2 cm further out and its opening is 34 mm longer (104 mm): the hand of the robot is 88 mm wide
q4(C, [-.906, -.164, .355], [-.872, .902, .482], 779, 'chrome', 'door'); q4(C, [-.811, -.221, 1.085], [-.783, .664, 1.143], 411, 'chrome', 'door')
q4('Windows', [-.795, -.269, 1.095], [-.634, .886, 1.522], 560, 'glass', 'glassDoor')
for a in (([-.755, -.284, 1.191], [-.621, .855, 1.531], 842), ([-.741, -.285, 1.213], [-.62, .844, 1.539], 512), ([-.783, -.221, 1.14], [-.624, -.121, 1.513], 314), ([-.785, -.282, 1.14], [-.636, -.126, 1.515], 411)): q4(B, *a, 'black', 'door', shell=.004)
q4(BR, [-1.053, .541, 1.091], [-.811, .648, 1.256], 2731, 'black', 'door'); q4(BR, [-1.054, .555, 1.088], [-.834, .731, 1.167], 1877, 'black', 'door'); q4(BR, [-.95, .647, 1.071], [-.797, .817, 1.135], 1190, 'black', 'door'); q4(P, [-1.054, .555, 1.124], [-.809, .782, 1.256], 1539, 'paint', 'door'); q4('Mirrors', [-1.041, .551, 1.102], [-.825, .651, 1.24], 308, 'mirror', 'door'); q4('MirrorDRL0', [-1.054, .556, 1.155], [-.882, .76, 1.183], 542, 'glow', 'door'); q4(B, [-.827, .568, 1.074], [-.764, .904, 1.148], 1171, 'black', 'door')
# standing parts, cut like a museum piece
q4(P, [-.924, .887, .359], [-.718, 1.988, 1.124], 1988, 'paint', 'car', ('front',), .003); q4(B, [-.924, .951, .358], [-.873, 1.679, .861], 994, 'plastic', 'car', ('front',), .003); q4(B, [-.898, .896, .233], [-.818, 1.006, .361], 367, 'plastic', 'car', ('front',), .002)
q4(P, [-.918, -1.186, .43], [-.745, -.153, 1.167], 2293, 'paint', 'car', ('rear',), .003); q4(B, [-.905, -.832, .249], [-.808, -.156, .431], 1028, 'plastic', 'car', ('rear',), .002); q4(C, [-.904, -.767, .401], [-.865, -.156, .498], 732, 'chrome', 'car', ('rear',))
q4(P, [-.775, -1.462, 1.085], [-.521, 1.156, 1.586], 1321, 'paint', 'car', ('front', 'rear'), .004); q4(P, [-.622, -1.432, 1.475], [.622, .447, 1.615], 1467, 'paint', 'car', ('rear', 'top'), .004); q4(C, [-.584, -1.307, 1.529], [-.485, .21, 1.614], 1526, 'black', 'car', ('rear',))
q4('Windows', [-.775, .38, .962], [.775, 1.47, 1.51], 1835, 'glass', 'glassCar', ('front', 'top')); q4('Windows', [-.778, -1.079, 1.137], [-.62, -.241, 1.523], 400, 'glass', 'glassCar', ('rear',))
for a in (([-.777, -.29, 1.144], [-.62, -.219, 1.541], 238), ([-.783, -.346, 1.144], [-.633, -.224, 1.516], 425), ([-.778, -.35, 1.148], [-.621, -.32, 1.516], 317), ([-.753, .379, 1.08], [-.619, 1.169, 1.489], 488), ([-.785, .834, 1.064], [-.722, 1.129, 1.232], 277)): q4(B, *a, 'black', 'car', ('front', 'rear'), .004)
q4('UnderCarrier', [-.85, -.882, .207], [-.78, 1.008, .264], 503, 'plastic', 'car', ('front', 'rear'), .002)
# ---- hall 4: everything else in front of the doors
if FULL:
    look = {'Pebble_Stone': 'paint', 'BlackChrome': 'black', 'BrakeRotors2': 'black', 'ChromeTrims': 'chrome', 'HeadLightsGlass': 'lens', 'FrontDRL0': 'drl', 'lambert1': 'plastic', 'UnderCarrier': 'plastic', 'WindowsTrims': 'black', 'W_BlackChrome': 'black', 'W_BrakeRotors1': 'steel', 'W_BrakeRotors2': 'steel', 'W_Rims1': 'chrome', 'W_Tires': 'rubber', 'W_Calipers': 'paint'}
    for n, c, r, m in (('lens', (.6, .65, .7), .03, 0.), ('drl', (1, 1, 1), .4, 0.)): mat(n, c, r, m)
    for kind, L in list(src.items()):
        for o, lo, hi in L:
            if id(o) in USED or kind not in look or len(o.data.polygons) < 6 or hi[1] < (.30 if lo[0] < -.2 and hi[0] > .2 else .97) or lo[0] > -.01 and hi[0] > .02 and lo[0] > .0: continue
            b = bm_of(o); both = hi[0] > .01; bmesh.ops.bisect_plane(b, geom=b.verts[:]+b.edges[:]+b.faces[:], dist=1e-5, plane_co=(CUT['rear'], 0, 0), plane_no=(-1, 0, 0), clear_outer=True)
            if not b.faces: b.free(); continue
            if both: [setattr(v, 'co', wide(v.co)) for v in b.verts]
            q = obj(b, kind, look[kind], 'car'); USED.add(id(o)); ONCE.add(q.name) if both else None
# ---- own parts
def rbox(lo, hi, r=.008, seg=3, R=None, at=None):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1.); lo, hi = V(lo), V(hi)
    for v in b.verts: v.co = V(((v.co[i]+.5)*(hi[i]-lo[i])+lo[i]) for i in range(3))
    if r > 0: bmesh.ops.bevel(b, geom=b.edges[:]+b.verts[:], offset=min(r, .49*min(hi-lo)), segments=seg, profile=.5, affect='EDGES')
    if R is not None: b.transform(M.Translation(at or V((0, 0, 0)))@R.to_4x4())
    return b
def tube(pts, r, n=12, closed=False, flat=1., up=V((0, 0, 1)), cap=True):
    """round or flat band along points"""
    b = bmesh.new(); P_ = [V(p) for p in pts]; rings = []; N = len(P_)
    for i, p in enumerate(P_):
        t = (P_[(i+1) % N]-P_[i-1]) if closed else (P_[min(i+1, N-1)]-P_[max(i-1, 0)]); t.normalize(); x = t.cross(up); x = x.normalized() if x.length > .05 else t.cross(V((0, 1, 0))).normalized(); y = x.cross(t); q = r[i] if isinstance(r, (list, tuple)) else r; rings.append([b.verts.new(p+x*math.cos(2*math.pi*k/n)*q+y*math.sin(2*math.pi*k/n)*q*flat) for k in range(n)])
    for i in range(N if closed else N-1):
        a, c = rings[i], rings[(i+1) % N]
        for k in range(n): b.faces.new((a[k], a[(k+1) % n], c[(k+1) % n], c[k]))
    if cap and not closed: b.faces.new(rings[0][::-1]); b.faces.new(rings[-1])
    b.normal_update(); return b
def curve(keys, n):
    """smooth line through points"""
    K_ = [V(k) for k in keys]; out = []
    for i in range(len(K_)-1):
        a, b_, c, d = K_[max(i-1, 0)], K_[i], K_[i+1], K_[min(i+2, len(K_)-1)]
        for j in range(n): t = j/n; out.append(.5*((2*b_)+(c-a)*t+(2*a-5*b_+4*c-d)*t*t+(3*b_-a-3*c+d)*t**3))
    return out+[K_[-1]]
def extrude(profile, axis, a, b_, m, group, outline=(), angle=30):
    """profile: closed list of two coordinates in the plane across the axis; ends are cut faces with a light line"""
    b = bmesh.new(); mk = (lambda s, p: V((s, p[0], p[1]))) if axis == 'x' else (lambda s, p: V((p[0], s, p[1]))); A = [b.verts.new(mk(a, p)) for p in profile]; B_ = [b.verts.new(mk(b_, p)) for p in profile]; n = len(profile)
    for i in range(n): b.faces.new((A[i], A[(i+1) % n], B_[(i+1) % n], B_[i]))
    b.faces.new(A[::-1]); b.faces.new(B_); bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    for e, R in (('a', A), ('b', B_)):
        if e in outline: cuts.extend((R[i].co.copy(), R[(i+1) % n].co.copy(), 'own') for i in range(n))
    return obj(b, m, m, group, angle)
def grid(nu, nv, f, m, group, flip=False, angle=50, shell=0., only=None):
    b = bmesh.new(); W = [[b.verts.new(f(i/nu, j/nv)) for j in range(nv+1)] for i in range(nu+1)]
    for i in range(nu):
        for j in range(nv):
            if only and not only((i+.5)/nu, (j+.5)/nv): continue
            q = (W[i][j], W[i+1][j], W[i+1][j+1], W[i][j+1]); b.faces.new(q[::-1] if flip else q)
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    b.normal_update(); return obj(b, m, m, group, angle, shell=shell)
sm = lambda a, b_, x: (lambda t: t*t*(3-2*t))(min(1, max(0, (x-a)/(b_-a))))
# outline of the door from its own skin: front and rear edge at each height
edge = {}
for o in (SKIN, CLAD):
    for e in o.data.edges:
        a, c = (R0@o.data.vertices[i].co for i in e.vertices)
        for k in range(int(math.ceil(min(a.z, c.z)/.01)), int(max(a.z, c.z)//.01)+1):
            t = 0 if abs(c.z-a.z) < 1e-9 else (k*.01-a.z)/(c.z-a.z); p = a+(c-a)*t; q = edge.setdefault(k, [p.copy(), p.copy()]); q[0] = p.copy() if p.x < q[0].x else q[0]; q[1] = p.copy() if p.x > q[1].x else q[1]
Z0, Z1 = min(edge)*.01+.005, .868
def rim(z, side): k = z/.01; i = max(min(edge), min(max(edge)-1, int(k))); return edge[i][side].lerp(edge[i+1][side], k-i)
def trimY(x, z):
    """inner face of the door: pocket and speaker below, arm rest in the middle, soft panel above"""
    y = .374-.020*sm(.655, .705, z); y += .014*(1-sm(.0, .05, abs(z-.33)-.055))*(1-sm(.10, .24, abs(x-.30)))                # pocket
    r = math.hypot(x-.455, (z-.42)); y += .006*(1-sm(.055, .064, r)); y += .010*sm(.700, .712, z)*(1-sm(.728, .742, z)); y += .020*sm(.84, .872, z); return y
IN = .016
def inner(u, v): z = Z0+.018+(Z1-Z0-.018)*v; a, c = rim(z, 0).x+IN, rim(z, 1).x-IN-.012; x = a+(c-a)*u; return V((x, trimY(x, z), z))
soft = lambda u, v: .706 < inner(u, v).z < .838
grid(96, 72, inner, 'plastic', 'door', only=lambda u, v: not soft(u, v)); grid(96, 72, inner, 'leather', 'door', only=soft)
for s in (0, 1): grid(36, 6, lambda u, v, s=s: (lambda z: rim(z, s).lerp(inner(s, max(0, min(1, (z-Z0-.018)/(Z1-Z0-.018)))), v))(Z0+(Z1-Z0)*u), 'paint', 'door', flip=s == 1, shell=.0015)        # painted edge of the door
grid(60, 5, lambda u, v: rim(Z0+.001, 0).lerp(rim(Z0+.001, 1), u).lerp(inner(u, 0), v), 'paint', 'door', flip=True)
grid(60, 6, lambda u, v: (lambda a, b_: a.lerp(b_, v))(inner(u, 1), V((inner(u, 1).x, .398, .874+.004*math.sin(math.pi*v)))), 'plastic', 'door')
def on(x, z, d=0.): return V((x, trimY(x, z)-d, z))
obj(tube([on(-.235+.80*i/40, .735+.012*math.sin(i/40*3.1), .0025) for i in range(41)], .0032, 8), 'line', 'glow', 'door')                 # ambient light
obj(tube([on(-.245+.82*i/40, .690, .0012) for i in range(41)], .0022, 6), 'line', 'chrome', 'door')
g = [(.150, .292, .600), (.215, .292, .750)]; d = V(g[1])-V(g[0]); a0, a1 = V(g[0])-d*.10, V(g[1])+d*.10
obj(tube(curve([on(a0.x, a0.z, -.004), a0+V((0, .022, .004)), V(g[0]), V(g[0])+d*.5, V(g[1]), a1+V((0, .022, -.004)), on(a1.x, a1.z, -.004)], 9), .0112, 16, up=V((0, 1, .02))), 'pull', 'steel', 'door', 60)      # pull handle
obj(tube([V(g[0])+d*t for t in (.06, .09, .3, .5, .7, .91, .94)], [.0114, .0132, .0136, .0136, .0136, .0132, .0114], 16), 'pull', 'fabric', 'door', 60)
for i in range(3):                                                                                                                # speaker
    r = .048-.014*i; obj(tube([on(.455+r*math.cos(t*math.pi/18), .42+r*math.sin(t*math.pi/18), -.003) for t in range(36)], .0022, 6, closed=True, up=V((0, 1, 0))), 'spk', 'steel' if i == 0 else 'black', 'door')
for i in range(4): obj(rbox((.32+.030*i, .345, .668), (.342+.030*i, .372, .678), .002), 'btn', 'black' if i else 'chrome', 'door')
obj(rbox((.235, .346, .775), (.300, .360, .797), .004), 'release', 'chrome', 'door')                                                 # inner opener
S_ = [inner(0, i/24)+V((-.002, -.001, 0)) for i in range(25)]+curve([(-.292, .352, .885), (-.330, .238, 1.178), (.055, .246, 1.170), (.36, .282, 1.052), (.600, .342, .922), (.622, .372, .868)], 10)+[inner(1, 1-i/24)+V((.002, -.001, 0)) for i in range(1, 25)]
obj(tube(S_, .0062, 8, closed=True, up=V((0, 1, .1))), 'seal', 'rubber', 'door')                                                       # seal
FR = [(-.288, .358, .885), (-.326, .244, 1.180), (.06, .250, 1.170), (.363, .287, 1.051), (.605, .347, .923)]; obj(tube(curve(FR, 8), .0105, 8, flat=1.5), 'frame', 'black', 'door', 60)      # inner frame of the window
p = rim(.62, 0); obj(rbox((p.x+.002, p.y-.052, .585), (p.x+.012, p.y-.012, .665), .003), 'latch', 'steel', 'door'); obj(rbox((p.x-.001, p.y-.042, .612), (p.x+.006, p.y-.024, .640), .002), 'latch', 'black', 'door')
for z in (.34, .70): obj(rbox((.585, .375, z-.030), (.640, .398, z+.030), .004), 'hinge', 'steel', 'door'); b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=20, radius1=.012, radius2=.012, depth=.075); b.transform(M.Translation((HINGE.x, HINGE.y, z))); obj(b, 'pin', 'steel', 'car'); obj(rbox((.628, .355, z-.028), (.690, .392, z+.028), .004), 'hinge', 'steel', 'car')
# sill, floor with battery, pillars
XR, XF = CUT['rear'], .86 if FULL else CUT['front']
extrude([(.255, .100), (.255, .244), (.262, .254), (.300, .257), (.338, .250), (.352, .232), (.360, .190), (.372, .160), (.372, .125), (.340, .100)], 'x', XR, XF, 'paint', 'car', 'ab', 25)
extrude([(.268, .2565), (.268, .2590), (.332, .2555), (.332, .2525)], 'x', -.27, .56, 'steel', 'car', '', 10); obj(tube([(-.24, .300, .2592), (.53, .300, .2592)], .0024, 8), 'line', 'glow', 'car')
extrude([(CUT['right'], .182), (CUT['right'], .200), (.250, .200), (.256, .225), (.256, .182)], 'x', XR+.04, XF, 'carpet', 'car', 'b', 40); extrude([(CUT['right'], .094), (CUT['right'], .182), (.250, .182), (.250, .094)], 'x', XR+.04, XF, 'plastic', 'car', 'ab', 30)
for i in range(0 if FULL else 19):                                                                                                               # battery cells in the cut faces
    x = XR+.075+.0605*i; obj(rbox((x, CUT['right']-.006, .108), (x+.050, CUT['right']+.02, .170), .006, 2), 'cell', 'cell', 'car'); obj(rbox((x+.010, CUT['right']-.0085, .164), (x+.040, CUT['right']-.004, .168), .001, 1), 'bus', 'cut', 'car')
for i in range(0 if FULL else 10): y = CUT['right']+.025+.063*i; obj(rbox((XF-.02, y, .108), (XF+.006, y+.052, .170), .006, 2), 'cell', 'cell', 'car'); obj(rbox((XF+.004, y+.010, .164), (XF+.0085, y+.042, .168), .001, 1), 'bus', 'cut', 'car')
extrude([(.700, .200), (.700, .235), (.752, .400), (.752, .560), (XF, .560), (XF, .200)], 'y', CUT['right'], .250, 'carpet', 'car', 'a', 25)       # bulkhead
obj(rbox((.662, .245, .200), (.780, .383, .826 if FULL else .900), .014, 4), 'hingepillar', 'plastic' if FULL else 'paint', 'car')
def bp(z): return V((-.350, .335, 0)).lerp(V((-.385, .215, 0)), max(0, (z-.88)/.325))
def pillar(z0, z1, m, wx, wy, n=20, out=0.):
    def f(u, v): z = z0+(z1-z0)*v; c = bp(z); a = 2*math.pi*u; s = lambda w: math.copysign(abs(w)**.45, w); k = 1+.55*(1-sm(.20, .42, z)); return V((c.x+wx*k*s(math.cos(a)), c.y+out+wy*s(math.sin(a)), z))
    return grid(40, n, f, m, 'car', flip=True)
pillar(.205, .875, 'paint', .038, .036); pillar(.86, 1.215, 'paint', .033, .030); pillar(.60, 1.205, 'plastic', .031, .020, out=-.022)
obj(rbox((-.318, .340, .592), (-.308, .372, .660), .003), 'striker', 'steel', 'car'); obj(tube([(-.312, .352, .612), (-.296, .352, .612), (-.296, .352, .642), (-.312, .352, .642)], .004, 8, up=V((0, 1, 0))), 'striker', 'chrome', 'car')
RL = [(-.440, .198, 1.224), (-.385, .203, 1.226), (-.15, .210, 1.226), (.07, .213, 1.216), (.22, .232, 1.165), (.37, .253, 1.095), (.54, .290, 1.012), (.70, .323, .925), (.775, .335, .880)]; obj(tube(curve(RL, 7), .026, 12, flat=.85), 'rail', 'plastic', 'car', 60)      # inner trim of roof edge and A pillar
SL = [V(p)+V((0, .020, -.006)) for p in RL[1:]]; seal = [V((-.322, .352, .262)), V((-.322, .352, .86))]+curve([(-.330, .345, .90), (-.352, .245, 1.196)], 4)+curve(SL[1:7], 7)+[V((.655, .352, .88)), V((.655, .362, .30)), V((.60, .352, .262))]
obj(tube(seal, .0068, 8, closed=True, up=V((0, 1, .1))), 'seal', 'rubber', 'car')
belt = curve([(-.366, .268, 1.10), (-.352, .262, .98), (-.340, .266, .80), (-.335, .285, .60), (-.336, .300, .36)], 8); obj(tube(belt, .021, 8, flat=.07, up=V((0, 1, 0))), 'belt', 'belt', 'car'); obj(rbox((-.385, .240, 1.075), (-.345, .275, 1.125), .008), 'belt', 'plastic', 'car'); obj(rbox((-.352, .250, .700), (-.330, .274, .748), .004), 'tongue', 'chrome', 'car')
# seat: surfaces lie 3 mm over the collision shapes
def groove(x, at, w=.0045, d=.006): return -sum(d*math.exp(-((x-a)/w)**2) for a in at)
def cushion(u, v):
    a = 2*math.pi*u; s = lambda w, p: math.copysign(abs(w)**p, w); x0, x1 = -.150, .345; t = v; x = x0+(x1-x0)*t; W_ = .238-.016*sm(.7, 1., t)-.02*(1-sm(0, .12, t)); top = .396+.030*sm(.42, .80, t)-.055*sm(.93, 1., t)**2; bot = .290+.02*sm(.8, 1., t)
    cy, cz = s(math.cos(a), .42), s(math.sin(a), .42); y = W_*cy; z = (top+bot)/2+(top-bot)/2*cz
    if cz > .2: z += (.020*sm(.165, .222, abs(y))+groove(abs(y), (.158,))+(groove(x, (-.03, .04, .11, .18, .25), .004, .0045) if abs(y) < .156 else 0))*min(1, (cz-.2)/.4)
    return V((x, y, z))
mid = lambda f, w: (lambda u, v: abs(f(u, v).y) < w and .02 < u < .48)
for m_, t_ in (('leather', True), ('fabric', False)): grid(120, 96, cushion, m_, 'car', flip=True, only=lambda u, v, t_=t_: mid(cushion, .158)(u, v) == t_)
for v in (0, 1): b = bmesh.new(); b.faces.new([b.verts.new(cushion(i/48, v)) for i in (range(48) if v else range(47, -1, -1))]); obj(b, 'end', 'fabric', 'car')
RB = M.Rotation(-RECL, 3, 'Y'); PB = V((-.150, 0, .720))
def back(u, v):
    a = 2*math.pi*u; s = lambda w, p: math.copysign(abs(w)**p, w); z = -.335+.70*v; W_ = .222-.055*sm(.70, 1., v)-.012*(1-sm(0, .2, v)); th = .062+.018*(1-sm(0, .5, v)); cy, cx = s(math.cos(a), .45), s(math.sin(a), .45); y = W_*cy; x = -th+th*cx
    if cx > .2: x += (.030*sm(.150, .205, abs(y))*(1-sm(.62, .85, v))+groove(abs(y), (.146,))+(groove(z, (-.24, -.17, -.10, -.03, .04, .11, .18), .004, .0045) if abs(y) < .144 else 0)-.030*sm(.90, 1., v))*min(1, (cx-.2)/.4)
    return PB+RB@V((x+.003, y, z))
for m_, t_ in (('leather', True), ('fabric', False)): grid(120, 110, back, m_, 'car', only=lambda u, v, t_=t_: (mid(back, .146)(u, v) and v < .93) == t_)
for v in (0, 1): b = bmesh.new(); b.faces.new([b.verts.new(back(i/48, v)) for i in (range(47, -1, -1) if v else range(48))]); obj(b, 'end', 'fabric', 'car')
obj(rbox((-.085, -.105, .405), (-.022, .105, .545), .026, 5, RB, PB), 'headrest', 'leather', 'car', 60)
for y in (.045, -.045): obj(tube([PB+RB@V((-.055, y, .34)), PB+RB@V((-.055, y, .43))], .006, 10, up=V((0, 1, 0))), 'post', 'chrome', 'car')
for s in (1, -1):
    obj(tube([cushion(0, 0)+V((.02+.022*i, 0, 0)) and V((-.12+.0215*i, s*.1585, cushion(.25-.0+s*0, 0).z*0+.396+.030*sm(.42, .80, (.03+.0215*i)/.495)-.001)) for i in range(20)], .0014, 5), 'stitch', 'stitch', 'car')
    extrude([(s*.205, .200), (s*.205, .232), (s*.175, .232), (s*.175, .200)], 'x', -.24, .30, 'steel', 'car')
obj(rbox((-.165, -.215, .228), (.285, .215, .300), .018), 'base', 'plastic', 'car'); obj(rbox((-.13, .236, .262), (.17, .252, .330), .010), 'switches', 'plastic', 'car')
for i in range(3): obj(rbox((-.02+.055*i, .250, .292), (.02+.055*i, .2555, .304), .002), 'switch', 'chrome', 'car')
BEFORE = {o.name for L in parts.values() for o in L}
if FULL:
    exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cabin_fine.py'), encoding='utf8').read(), 'cabin_fine.py', 'exec'))
    ONCE.update(o.name for g in ('car', 'column', 'eye') for o in parts[g] if o.name not in BEFORE)
else:
    # centre console and dashboard, cut on the right
    extrude(([(CP, .200), (CP, .470), (-.285, .470)] if FULL else [(-.42, .200), (-.42, .455), (-.395, .470), (-.285, .470)])+[(-.262, .452), (-.256, .200)], 'x', -.30, .62, 'plastic', 'car', '', 30); obj(rbox((-.10, CP if FULL else -.402, .468), (.30, -.272 if FULL else -.280, .474), .003), 'decor', 'black', 'car'); obj(tube([(-.28, -.259, .440), (.60, -.259, .440)], .0022, 6), 'line', 'glow', 'car')
    dash = [(.560, .705), (.535, .735), (.532, .775), (.548, .800), (.585, .822), (.655, .846), (.730, .853), (XF, .835), (XF, .560), (.752, .560), (.735, .600), (.690, .655), (.620, .690)]
    extrude(dash, 'y', CUT['right'], .238, 'plastic', 'car', 'a', 35); obj(tube([(.5305, CUT['right']+(.53 if FULL else .65)*i/20, .755) for i in range(21)], .0026, 6), 'line', 'glow', 'car'); extrude([(.533, .765), (.527, .770), (.527, .790), (.541, .797)], 'y', CUT['right'], .238, 'steel', 'car', '', 20)
    for y in (.180, -.200, -.345)[:2 if FULL else 3]: obj(rbox((.522, y-.045, .716), (.540, y+.045, .744), .004), 'vent', 'black', 'car'); [obj(rbox((.519, y-.041, .7205+.0065*k), (.526, y+.041, .7230+.0065*k), .0008, 1), 'vent', 'steel', 'car') for k in range(4)]
    T = M.Rotation(-.34, 3, 'Y')
    obj(rbox((-.009, -.340, -.052), (.007, .150, .056), .006, 3, T, V((.560, 0, .876))), 'display', 'black', 'car'); ONCE.add(parts['car'][-1].name)
    b = bmesh.new(); uv = b.loops.layers.uv.new('uv'); f = b.faces.new([b.verts.new(V((.560, 0, .876))+T@V((-.0098, y, z))) for y, z in ((.144, -.046), (-.334, -.046), (-.334, .050), (.144, .050))]); [setattr(l[uv], 'uv', c) for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1)))]; b.normal_update(); obj(b, 'screen', 'screen', 'screen')
    # steering column: moves with the wheel (easy entry)
    ax = M.Rotation(TILT, 3, 'Y')@V((1, 0, 0)); c = WHEEL
    obj(tube([c+ax*.030, c+ax*.060, c+ax*.065, c+ax*.150, c+ax*.260], [.026, .030, .036, .041, .044], 20, flat=.85, up=V((0, 1, 0))), 'column', 'plastic', 'column', 40)
    for s in (1, -1): obj(tube([c+ax*.052+V((0, s*.028, .004)), c+ax*.046+V((0, s*.085, .012))], [.006, .0085], 10, flat=.5), 'stalk', 'black', 'column')
if FULL:
    for g in ('car', 'door', 'glassCar', 'glassDoor'):
        for o in list(parts[g]):
            if o.name in ONCE: continue
            q = o.copy(); q.data = o.data.copy(); q.data.transform(M(((1, 0, 0, 0), (0, -1, 0, 2*CP), (0, 0, 1, 0), (0, 0, 0, 1)))); q.data.flip_normals(); bpy.context.scene.collection.objects.link(q); parts[g].append(q)
    keep = [(a, c, k) for a, c, k in cuts if max(a.x, c.x) < XR+.06 and (k == 'rear' or k == 'own' and max(a.y, c.y) > CP+.002)]; seen = set(); cuts[:] = []
    for a, c, k in keep+[(V((a.x, 2*CP-a.y, a.z)), V((c.x, 2*CP-c.y, c.z)), k) for a, c, k in keep]:
        e = frozenset((round(p.x, 4), round(p.y, 4), round(p.z, 4)) for p in (a, c))
        if e not in seen: seen.add(e); cuts.append((a, c, k))
# light lines along all cut edges
def chains(E):
    key = lambda p: (round(p.x, 4), round(p.y, 4), round(p.z, 4)); N = {}; pos = {}
    for a, c_, _ in E:
        k, l = key(a), key(c_)
        if k == l: continue
        pos[k], pos[l] = a, c_; N.setdefault(k, set()).add(l); N.setdefault(l, set()).add(k)
    out = []
    while N:
        s = next((k for k in N if len(N[k]) == 1), next(iter(N))); c_ = [s]
        while N.get(c_[-1]):
            k = c_[-1]; l = next(iter(N[k])); N[k].discard(l); N.get(l, set()).discard(k); c_.append(l)
            for w in (k, l):
                if not N.get(w): N.pop(w, None)
        N.pop(s, None); out.append([pos[k] for k in c_])
    return out
for ch in chains(cuts):
    L = sum((a-b_).length for a, b_ in zip(ch, ch[1:]))
    if L < .03: continue
    loop = (ch[0]-ch[-1]).length < 1e-4; q = [ch[0]]
    for p in ch[1:]:
        if (p-q[-1]).length > .006: q.append(p)
    if loop and len(q) > 3: q = q[:-1] if (q[0]-q[-1]).length < .004 else q
    if len(q) > 1: obj(tube(q, .0021, 6, closed=loop and len(q) > 3), 'cut', 'cut', 'car', 80)
# ---- join by object and material, clean, write
FINE = dict(black=.38, fabric=.40, chrome=.5, plastic=.6, paint=.75, leather=.7, glow=.6) if FULL else {}      # hall 4 has twice the car, so its fine version is thinned out as well
for o in list(bpy.data.objects):
    if not any(o in L for L in parts.values()): bpy.data.objects.remove(o)
names = {}
for g, L in parts.items():
    by = {}
    for o in L: by.setdefault(o.data.materials[0].name, []).append(o)
    for m, Q in by.items():
        bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in Q]; bpy.context.view_layer.objects.active = Q[0]
        if len(Q) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        if m in FINE: d_ = o.modifiers.new('f', 'DECIMATE'); d_.ratio = FINE[m]; d_.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='f')
        o.name = g+'-'+m; o.data.name = o.name; names[o.name] = len(o.data.loop_triangles) or sum(len(p.vertices)-2 for p in o.data.polygons)
for o in list(bpy.data.objects):
    if o.name.startswith(('car-', 'door-', 'column-', 'wheel-')) and not o.name.endswith('-icon'):
        q = o.copy(); q.data = o.data.copy(); q.name = 'low_'+o.name; bpy.context.scene.collection.objects.link(q); d_ = q.modifiers.new('d', 'DECIMATE'); d_.ratio = dict(fabric=.05, leather=.05, cut=.4, cell=.2, black=.10, plastic=.10, paint=.16, chrome=.12, steel=.2, glow=.3, rubber=.35, belt=.3, skin=.10, rimskin=.16, stitch=.12, alu=.2, piano=.25, logo=.6, marker=.5).get(o.name.split('-')[1], .5); d_.use_collapse_triangulate = True
        bpy.ops.object.select_all(action='DESELECT'); q.select_set(True); bpy.context.view_layer.objects.active = q; bpy.ops.object.modifier_apply(modifier='d'); names[q.name] = sum(len(p.vertices)-2 for p in q.data.polygons)
print('RIG', sum(v for k, v in names.items() if not k.startswith('low_')), 'triangles, low', sum(v for k, v in names.items() if k.startswith('low_')), names)
if SAVE: bpy.ops.wm.save_as_mainfile(filepath=SAVE)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=False, export_apply=True, export_animations=False, export_texcoords=True, export_normals=True, export_materials='EXPORT')
