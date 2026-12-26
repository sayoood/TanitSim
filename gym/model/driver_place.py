"""Driver place of TanitRLGym, modelled in Blender around the physics geometry in g1.json.
  blender --background --python driver_place.py -- g1.json public/gym-place.glb [preview.png]
Axes as in the engine (x forward, y left, z up, metres). Nodes: static, wheel, throttle, brake, screen, bar (reward light), belt."""
import bpy, bmesh, json, sys, math
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--')+1:]; G = json.load(open(A[0])); V = Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = {}
def mat(n, c, m=0., r=.5, e=None, coat=0.):
    x = bpy.data.materials.new(n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r
    if e: b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = 1
    if coat: b.inputs['Coat Weight'].default_value = coat
    MAT[n] = x
mat('alu', (.045, .047, .052), .85, .36); mat('silver', (.62, .64, .67), 1, .28); mat('black', (.018, .019, .021), .1, .5); mat('leather', (.022, .022, .024), 0, .62); mat('fabric', (.035, .037, .041), 0, .92); mat('accent', (.02, .42, .36), 0, .5)
mat('rubber', (.012, .012, .013), 0, .85); mat('white', (.72, .73, .74), 0, .4); mat('screen', (.01, .01, .012), 0, .2); mat('bar', (.9, .9, .9), 0, .3, (1, 1, 1)); mat('stitch', (.05, .55, .47), 0, .7); mat('red', (.55, .03, .025), 0, .4)
parts = {k: [] for k in ('static', 'wheel', 'throttle', 'brake', 'screen', 'bar')}
def add(me, m, part, M=Matrix(), bevel=0., seg=2, smooth=30):
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o); o.matrix_world = M; me.materials.append(MAT[m])
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .6; b.harden_normals = False; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth)); o.select_set(False); parts[part].append(o); return o
def mesh(bm): me = bpy.data.meshes.new('m'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return me
def T(p, R=None): return Matrix.Translation(p) @ (R.to_4x4() if R else Matrix())
def Ry(a): return Matrix.Rotation(a, 3, 'Y')
def Rx(a): return Matrix.Rotation(a, 3, 'X')
def Rz(a): return Matrix.Rotation(a, 3, 'Z')
def box(p, s, m, part='static', R=None, bevel=.003, seg=2): bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=V(s), verts=bm.verts); return add(mesh(bm), m, part, T(p, R), bevel, seg)
def cyl(a, b, r, m, part='static', n=24, r2=None, bevel=0.): a, b = V(a), V(b); d = b-a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length); return add(mesh(bm), m, part, Matrix.Translation((a+b)/2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), bevel)
def profile(a, b, w=.04, h=.04, roll=0., m='alu'):
    """T-slot aluminium profile from a to b"""
    a, b = V(a), V(b); d = b-a; bm = bmesh.new(); s, t = .0042, .006; out = []
    def side(L, W2):  # points of one side from corner to corner, with slots every 40 mm
        n = max(1, round(2*L/.04)); pts = [(-L, W2)]
        for k in range(n): c = -L+(k+.5)*2*L/n; pts += [(c-s, W2), (c-s, W2-t), (c+s, W2-t), (c+s, W2)]
        return pts
    hx, hy = w/2, h/2; out += [(x, y) for x, y in side(hx, hy)]; out += [(y, -x) for x, y in side(hy, hx)]; out += [(-x, -y) for x, y in side(hx, hy)]; out += [(-y, x) for x, y in side(hy, hx)]
    v0 = [bm.verts.new((x, y, 0)) for x, y in out]; v1 = [bm.verts.new((x, y, d.length)) for x, y in out]; n = len(out)
    for i in range(n): bm.faces.new((v0[i], v0[(i+1) % n], v1[(i+1) % n], v1[i]))
    bm.faces.new(v0[::-1]); bm.faces.new(v1); q = d.to_track_quat('Z', 'X') if abs(d.normalized().z) < .9 else d.to_track_quat('Z', 'Y'); o = add(mesh(bm), m, 'static', Matrix.Translation(a) @ q.to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, 'Z'), smooth=20)
    for p, s_ in ((a, -1), (b, 1)): box(p+d.normalized()*s_*.0015, (w*.98, h*.98, .003), 'black', R=q.to_matrix() @ Matrix.Rotation(roll, 3, 'Z'), bevel=0)
    return o
def loft(rings, m, part='static', close=True, cap=True, smooth=60, M=Matrix()):
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rings]; n = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(n if close else n-1): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    return add(mesh(bm), m, part, M, smooth=smooth)
def superring(cx, cy, hx, hy, z, n=28, p=3.2): return [(cx+math.copysign(abs(math.cos(t))**(2/p), math.cos(t))*hx, cy+math.copysign(abs(math.sin(t))**(2/p), math.sin(t))*hy, z) for t in (2*math.pi*k/n for k in range(n))]

W = G['wheel']; C = V(W['center']); tilt = W['tilt']; Rw = Ry(tilt); R_, r_ = W['R'], W['r']
# ---------------------------------------------------------------- wheel (its own frame: x = axis, pointing away from the driver)
bm = bmesh.new(); N, K = 96, 18
g = [[bm.verts.new((r_*math.cos(b)*1.0, (R_+r_*math.sin(b))*math.cos(a), (R_+r_*math.sin(b))*math.sin(a))) for b in (2*math.pi*k/K for k in range(K))] for a in (2*math.pi*k/N for k in range(N))]
for i in range(N):
    for k in range(K): bm.faces.new((g[i][k], g[(i+1) % N][k], g[(i+1) % N][(k+1) % K], g[i][(k+1) % K]))
add(mesh(bm), 'leather', 'wheel', smooth=80)
for i in range(120): a = 2*math.pi*i/120; p = V((-r_*.2, (R_-r_*.99)*math.cos(a), (R_-r_*.99)*math.sin(a))); cyl(p+V((-.003, 0, 0)), p+V((.003, .0015*-math.sin(a), .0015*math.cos(a))), .0007, 'stitch', 'wheel', 5)
bm = bmesh.new()   # centre mark at twelve
for k in range(7):
    a = math.pi/2+(k-3)*.018
    for b in range(K): t = 2*math.pi*b/K; bm.verts.new(((r_+.0006)*math.cos(t), (R_+(r_+.0006)*math.sin(t))*math.cos(a), (R_+(r_+.0006)*math.sin(t))*math.sin(a)))
bm.verts.ensure_lookup_table()
for k in range(6):
    for b in range(K): bm.faces.new((bm.verts[k*K+b], bm.verts[(k+1)*K+b], bm.verts[(k+1)*K+(b+1) % K], bm.verts[k*K+(b+1) % K]))
add(mesh(bm), 'accent', 'wheel', smooth=80)
for a in (-34, 214, 270):          # spokes where the hands never are: a closed hand needs 25 degrees to each side
    t = math.radians(a); d = V((0, math.cos(t), math.sin(t))); s = V((0, -math.sin(t), math.cos(t))); w0, w1 = (.019, .013) if a != 270 else (.021, .017); rg = []
    for u, x, w, h in ((.03, .016, w0, .004), (.06, .013, w0*.86, .0035), (.09, .008, w1, .0032), (.118, .002, w1*1.05, .003), (.128, .0, w1*1.3, .003)): c = d*u+V((x, 0, 0)); rg.append([tuple(c+s*w*a_+V((h*b_, 0, 0))) for a_, b_ in ((-1, -.4), (-.7, -1), (.7, -1), (1, -.4), (1, .4), (.7, 1), (-.7, 1), (-1, .4))])
    loft(rg, 'silver', 'wheel', smooth=35)
cyl((.004, 0, 0), (.034, 0, 0), .046, 'black', 'wheel', 48, bevel=.004); cyl((-.0005, 0, 0), (.005, 0, 0), .030, 'alu', 'wheel', 48, bevel=.0015); cyl((-.0012, 0, 0), (.0, 0, 0), .024, 'black', 'wheel', 48)
for y, z in ((.034, .026), (-.034, .026), (.040, .004), (-.040, .004), (.030, -.026), (-.030, -.026)): cyl((-.004, y, z), (.006, y, z), .0055, 'alu', 'wheel', 20, bevel=.001); cyl((-.0055, y, z), (-.004, y, z), .0042, 'accent' if z > .02 else 'white' if z > 0 else 'red', 'wheel', 20)
for a in (0, 1, 2): t = math.pi/2+a*2*math.pi/3; box((-.0018, .0095*math.cos(t), .0095*math.sin(t)), (.001, .0052, .016), 'accent', 'wheel', Rx(t-math.pi/2), 0)
for s in (1, -1): box((.026, s*.070, .018), (.004, .052, .034), 'silver', 'wheel', Rx(s*.25), .004, 3)   # shift paddles behind the spokes
# ---------------------------------------------------------------- wheel base: direct drive motor with cooling fins
def wb(p): return C+Rw @ V(p)
def wbox(p, s, m, bevel=.003, R=None): return box(wb(p), s, m, R=Rw @ R if R else Rw, bevel=bevel)
cyl(wb((.034, 0, 0)), wb((.085, 0, 0)), .021, 'silver', n=40); cyl(wb((.05, 0, 0)), wb((.074, 0, 0)), .030, 'black', n=40, bevel=.003); cyl(wb((.083, 0, 0)), wb((.095, 0, 0)), .052, 'alu', n=48, bevel=.003)
wbox((.185, 0, 0), (.17, .138, .122), 'black', .012)
for k in range(11): wbox((.106+k*.0155, 0, .002), (.0055, .158, .142), 'alu', .0022)
wbox((.1, 0, .061), (.012, .12, .018), 'black', .003); wbox((.0935, 0, .061), (.002, .07, .005), 'accent', 0); wbox((.185, 0, -.075), (.2, .11, .012), 'silver', .002)
# ---------------------------------------------------------------- cockpit frame
YF, z0 = .235, .055; X0, X1 = -.42, .93
for s in (1, -1): profile((X0, s*YF, z0), (X1, s*YF, z0), .04, .08, 0)
for x in (X0+.02, .16, X1-.02): profile((x, -YF+.02, z0), (x, YF-.02, z0))
ux = C.x+.20
for s in (1, -1):
    profile((ux+.03, s*YF, z0+.04), (ux+.03, s*YF, C.z+.03), .04, .08)
    for q_ in (1, -1):                                             # corner plates between post and rail
        bm = bmesh.new(); pts = [(0, 0), (.075, 0), (.075, .012), (.012, .075), (0, .075)]; f0 = [bm.verts.new((ux+.03+q_*(.04+x), s*YF-.014, z0+.04+z)) for x, z in pts]; f1 = [bm.verts.new((v_.co.x, s*YF+.014, v_.co.z)) for v_ in f0]; bm.faces.new(f0); bm.faces.new(f1[::-1]); [bm.faces.new((f0[i], f1[i], f1[(i+1) % 5], f0[(i+1) % 5])) for i in range(5)]; add(mesh(bm), 'silver', 'static', bevel=.0015)
    box((ux+.03, s*(YF-.024), C.z-.115), (.09, .008, .11), 'silver', bevel=.002)
q = wb((.185, 0, -.1)); profile((q.x, -YF+.02, q.z), (q.x, YF-.02, q.z), .04, .08, math.pi/2); wbox((.185, 0, -.086), (.16, .13, .01), 'alu', .002)
for x in (X0+.05, .2, X1-.05):
    for s in (1, -1): cyl((x, s*YF, 0), (x, s*YF, .006), .024, 'rubber', n=24); cyl((x, s*YF, .006), (x, s*YF, .02), .006, 'silver', n=12)
# ---------------------------------------------------------------- pedals
px, _, pz = G['pivot']; ty, by = G['pedalY']; F = V(G['face']); fh = G['faceHalf']; Rf = Ry(G['faceTilt'])
hz = G['heelZ']
box((px-.20, -.02, hz-.004), (.34, .40, .008), 'silver', bevel=.002)
for k in range(15): box((px-.345+k*.020, -.02, hz+.0006), (.004, .37, .0014), 'rubber', bevel=0)
for y in (-.2, .16): box((px-.20, y, (hz+.012)/2), (.31, .012, hz-.02), 'alu', bevel=.002)
box((px+.02, -.02, pz-.021), (.24, .40, .010), 'alu', bevel=.003)            # base plate of the pedal set
for nm, y in (('throttle', ty), ('brake', by)):
    for s in (1, -1): box((px, y+s*.017, pz-.002), (.044, .005, .046), 'silver', bevel=.006)
    d = V((F.x, 0, F.z)); top = F+Rf @ V((.016, 0, 0)); M = top.normalized().to_track_quat('Z', 'Y').to_matrix(); L = top.length    # moving parts: frame = pivot
    box(top*.5, (.013, .016, L), 'alu', nm, M, .003); cyl((0, -.014, 0), (0, .014, 0), .009, 'silver', nm, 24)
    for z in (.35, .55, .75): cyl(top*z+V((0, -.0085, 0)), top*z+V((0, .0085, 0)), .0045, 'black', nm, 16)                       # holes of the light arm
    box(F+Rf @ V((.011, 0, 0)), (.012, .034, 1.75*fh[2]), 'alu', nm, Rf, .003)                                                         # bracket behind the plate
    box(F, (2*fh[0], 2*fh[1], 2*fh[2]), 'silver' if nm == 'throttle' else 'black', nm, Rf, .003, 3)
    for k in range(8): box(F+Rf @ V((-fh[0]-.0004, 0, (k-3.5)*.02)), (.0012, fh[1]*1.5, .006), 'rubber' if nm == 'throttle' else 'silver', nm, Rf, 0)
    a, b = V((px+.105, y, pz+.012)), top*.52+V((px+.006, y, pz)); ax = b-a; L = ax.length; ax.normalize(); u = ax.orthogonal().normalized(); v = ax.cross(u)   # damper and spring (static: they move only a few mm)
    cyl(a, b, .0035, 'silver', n=10); cyl(a, a+ax*L*.55, .0065, 'black', n=16); box(a, (.018, .022, .018), 'silver', bevel=.004)
    pts = [a+ax*L*(.14+.74*t/110)+(u*math.cos(t*.62)+v*math.sin(t*.62))*.0105 for t in range(111)]
    loft([[tuple(p+(u*math.cos(q_)+v*math.sin(q_))*.0016) for q_ in (0, 1.57, 3.14, 4.71)] for p in pts], 'red' if nm == 'brake' else 'white', smooth=80)
Rr = Matrix([G['restR'][0:3], G['restR'][3:6], G['restR'][6:9]]); rp = V(G['restP']); n = Rr @ V((0, 0, 1))
box(rp-n*.005, (.24, .11, .010), 'silver', R=Rr, bevel=.003)
for k in range(9): box(rp+Rr @ V((-.10+k*.025, 0, .0002)), (.006, .095, .0014), 'rubber', R=Rr, bevel=0)
for s in (1, -1): cyl(rp-n*.012+Rr @ V((.07, s*.04, 0)), (px+.13, rp.y+s*.04, pz-.016), .008, 'alu', n=12); cyl(rp-n*.012+Rr @ V((-.06, s*.04, 0)), (px-.03, rp.y+s*.04, pz-.016), .008, 'alu', n=12)
# ---------------------------------------------------------------- bucket seat
bp, bn = V(G['backP']), V(G['backN']); upb = V((-bn.z, 0, bn.x)).normalized(); cz = G['cushionZ']; rec = G['recline']
def back(u, y, d): return bp+upb*u+V((0, y, 0))+bn*d         # u up along the back, d towards the driver
rg = []
for u, w, th, wing in ((-.30, .165, .045, .055), (-.22, .185, .05, .085), (-.10, .195, .05, .095), (.02, .195, .046, .085), (.12, .185, .042, .060), (.20, .150, .038, .030), (.26, .105, .036, .010), (.34, .095, .038, .006), (.41, .088, .036, .004), (.445, .065, .026, 0)):
    pts = []
    for k in range(17): y = (k/8-1)*w; q_ = abs(k/8-1); pts.append(tuple(back(u, y, wing*max(0, q_-.55)**1.5/.45**1.5 - .004)))
    for k in range(17): y = (1-k/8)*(w+.012); q_ = abs(k/8-1); pts.append(tuple(back(u, y, wing*max(0, q_-.55)**1.5/.45**1.5*.92 - th)))
    rg.append(pts)
loft(rg, 'fabric', smooth=70)
for s in (1, -1): loft([[tuple(back(u, s*(w-.004)+a_*.010, wg+b_*.010)) for a_, b_ in ((-1, 0), (-.7, .7), (0, 1), (.7, .7), (1, 0), (.7, -.7), (0, -1), (-.7, -.7))] for u, w, wg in ((-.29, .165, .05), (-.22, .185, .08), (-.10, .195, .09), (.02, .195, .08), (.12, .185, .055), (.20, .150, .026), (.26, .108, .008))], 'accent', smooth=80)
loft([[tuple(back(u, y, -.001+.006*math.sin(math.pi*max(0, min(1, (y/w+1)/2))))) for y in (-w, -w*.6, 0, w*.6, w)]+[tuple(back(u, y, -.012)) for y in (w, 0, -w)] for u, w in ((-.24, .075), (-.05, .085), (.12, .08), (.2, .07))], 'leather', smooth=80)
rg = []; x0 = bp.x-.05
for x, w, zt, th, wing in ((x0-.02, .165, cz-.045, .06, .05), (x0+.06, .185, cz-.05, .07, .065), (x0+.16, .195, cz-.04, .07, .065), (x0+.27, .195, cz-.018, .065, .05), (x0+.35, .19, cz-.004, .055, .03), (x0+.40, .18, cz-.008, .04, .014), (x0+.415, .165, cz-.025, .02, .004)):
    pts = []
    for k in range(17): y = (k/8-1)*w; q_ = abs(k/8-1); pts.append((x, y, zt+wing*max(0, q_-.62)**1.5/.38**1.5))
    for k in range(17): y = (1-k/8)*(w+.012); q_ = abs(k/8-1); pts.append((x, y, zt-th+wing*max(0, q_-.62)**1.5/.38**1.5*.7))
    rg.append(pts)
loft(rg, 'fabric', smooth=70)
for s in (1, -1):          # side plates on slide rails
    ys = s*.212; pts = [(x0+.04, .137), (x0+.33, .137), (x0+.33, .16), (x0+.27, .20), (x0+.27, cz-.085), (x0+.10, cz-.085), (x0+.10, .20), (x0+.04, .16)]
    bm = bmesh.new(); a = [bm.verts.new((x, ys-.003, z)) for x, z in pts]; b = [bm.verts.new((x, ys+.003, z)) for x, z in pts]; bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], b[i], b[(i+1) % 8], a[(i+1) % 8])) for i in range(8)]; add(mesh(bm), 'silver', 'static', bevel=.0012)
    for x, z in ((x0+.13, cz-.10), (x0+.24, cz-.10), (x0+.07, .15), (x0+.30, .15)): cyl((x, ys-s*.002, z), (x, ys+s*.007, z), .006, 'alu', n=12)
    profile((x0+.0, s*.212, z0+.06), (x0+.37, s*.212, z0+.06))
for x in (x0+.12, x0+.25): box((x, 0, cz-.118), (.03, .42, .006), 'silver', bevel=.001)
# shoulder belts over the back rest and lap belt
for s in (1, -1):
    pts = [back(.30, s*.05, -.055), back(.285, s*.055, .0), back(.24, s*.07, .015)]
    loft([[tuple(p+V((0, a_*.022, 0))+bn*b_*.0012) for a_, b_ in ((-1, 0), (0, 1), (1, 0), (0, -1))] for p in pts], 'accent', smooth=40)
# ---------------------------------------------------------------- monitor on its own stand: 34 inch, curved
MX, MZ, MW, MH, RAD = 1.12, .94, .86, .36, 1.5
def scr(y, z, d=0): a = y/RAD; return V((MX-RAD*(1-math.cos(a))-d*math.cos(a), (RAD-d)*math.sin(a), MZ+z))
n = 24; bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); vs = [[bm.verts.new(scr(-MW/2+MW*i/n, zz*MH/2, .0015)) for zz in (-1, 1)] for i in range(n+1)]
for i in range(n):
    f = bm.faces.new((vs[i+1][0], vs[i][0], vs[i][1], vs[i+1][1]))
    for l, (a, b) in zip(f.loops, ((i+1, 0), (i, 0), (i, 1), (i+1, 1))): l[uv].uv = (1-a/n, b)
me = bpy.data.meshes.new('screen'); bm.to_mesh(me); bm.free(); add(me, 'screen', 'screen', smooth=80)
hw, hh = MW/2+.008, MH/2+.008
loft([[tuple(scr(y, zz*hh, dd)) for zz, dd in ((-1, .004), (-1, -.022), (-.75, -.04), (.75, -.04), (1, -.022), (1, .004), (.957, .004), (.957, .001), (-.957, .001), (-.957, .004))] for y in [-hw+2*hw*i/n for i in range(n+1)]], 'black', smooth=35)
loft([[tuple(scr(y, hh+.006+a_*.0045, -.008+b_*.006)) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y in [-hw+2*hw*i/n for i in range(n+1)]], 'bar', 'bar', smooth=40)
box((MX+.055, 0, MZ), (.03, .12, .12), 'black', bevel=.004); profile((MX+.09, 0, .06), (MX+.09, 0, MZ+.1), .04, .08, math.pi/2); profile((MX+.09, -.36, .035), (MX+.09, .36, .035)); 
for s in (1, -1): profile((MX-.13, s*.34, .035), (MX+.24, s*.34, .035))
# computer: a small box under the monitor
box((MX+.02, .2, .17), (.2, .09, .2), 'black', bevel=.006); box((MX-.0815, .2, .24), (.002, .06, .003), 'accent', bevel=0); box((MX+.02, .2, .062), (.22, .1, .012), 'alu', bevel=.002)
def cable(p, r=.0035, m='rubber'):
    p = [V(x) for x in p]; P = []
    for i in range(len(p)-1):
        a, b, c, d = p[max(i-1, 0)], p[i], p[i+1], p[min(i+2, len(p)-1)]
        for k in range(8): t = k/8; P.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    P.append(p[-1]); rg = []
    for i, q_ in enumerate(P): t = (P[min(i+1, len(P)-1)]-P[max(i-1, 0)]).normalized(); u = t.orthogonal().normalized(); v = t.cross(u); rg.append([tuple(q_+(u*math.cos(k)+v*math.sin(k))*r) for k in (0, 1.05, 2.1, 3.14, 4.19, 5.24)])
    loft(rg, m, smooth=80)
b0 = wb((.275, .03, -.03)); cable([b0, b0+V((.06, .01, -.03)), (ux+.10, .10, .45), (ux+.12, .19, .2), (MX-.1, .22, .12), (MX-.08, .2, .13)]); cable([(px+.09, -.1, .09), (px+.16, -.06, .03), (MX-.14, .1, .02), (MX-.09, .19, .1)]); cable([(MX+.07, .03, MZ-.05), (MX+.13, .05, .7), (MX+.12, .1, .35), (MX+.1, .19, .24)])
# ---------------------------------------------------------------- join and export
for k, o in parts.items():
    if not o: continue
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in o]; bpy.context.view_layer.objects.active = o[0]
    if len(o) > 1: bpy.ops.object.join()
    x = bpy.context.view_layer.objects.active; x.name = k; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); m = x.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); print('part', k, len(x.data.polygons), 'triangles')
for k in ('static', 'wheel'):
    o = bpy.data.objects[k]; c = o.copy(); c.data = o.data.copy(); c.name = k+'_low'; bpy.context.collection.objects.link(c); bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); bpy.context.view_layer.objects.active = c
    bm = bmesh.new(); bm.from_mesh(c.data); seen = set(); drop = []      # small loose parts vanish at a distance
    for f in bm.faces:
        if f in seen: continue
        st, comp = [f], []; seen.add(f)
        while st:
            q = st.pop(); comp.append(q)
            for e in q.edges:
                for g_ in e.link_faces:
                    if g_ not in seen: seen.add(g_); st.append(g_)
        vs_ = {v.co.to_tuple(5) for q in comp for v in q.verts}; ext = [max(v[i] for v in vs_)-min(v[i] for v in vs_) for i in range(3)]
        if V(ext).length < (.07 if k == 'static' else .03) or (ext[1] > .8 and .3 < ext[2] < .5): drop += comp      # also the curved monitor housing: made new below, because a thinned one covers the picture
    bmesh.ops.delete(bm, geom=drop, context='FACES'); bm.to_mesh(c.data); bm.free(); n0 = len(c.data.polygons)
    m = c.modifiers.new('d', 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(12); bpy.ops.object.modifier_apply(modifier='d'); m = c.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    n1 = len(c.data.polygons); m = c.modifiers.new('c', 'DECIMATE'); m.ratio = min(1, (2600 if k == 'static' else 420)/n1); bpy.ops.object.modifier_apply(modifier='c'); bpy.ops.object.shade_smooth_by_angle(angle=.6)
    if k == 'static':
        loft([[tuple(scr(y, zz*hh, dd)) for zz, dd in ((-1, -.003), (-1, -.022), (-.75, -.04), (.75, -.04), (1, -.022), (1, -.003))] for y in [-hw+2*hw*i/12 for i in range(13)]], 'black', smooth=35)
        h = parts['static'][-1]; bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); c.select_set(True); bpy.context.view_layer.objects.active = c; bpy.ops.object.join(); m = c.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    print('low', k, n0, n1, len(c.data.polygons))
bpy.ops.export_scene.gltf(filepath=A[1], export_format='GLB', export_yup=False, export_apply=False, export_animations=False, export_texcoords=True, export_normals=True)
import os; print('file', os.path.getsize(A[1])//1024, 'KB')
