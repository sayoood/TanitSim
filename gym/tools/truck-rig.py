"""TanitRLGym hall 5: the two cabs of the vehicle family, built from curves. Runs inside Blender:

  blender -b --factory-startup -P gym/tools/truck-rig.py -- --style truck|van --out <folder> [--low] [--rays 40]

Writes <out>/<style>.npz (or <style>-low.npz) with one entry per group and material; truck-pack.py joins them to public/truck-rig.bin.
Axes of the rig as in halls 2 to 4: x forward, y left, z up, metres at 78 %. The hips of the driver are at x = 0, y = 0, the floor of the cab at z = .20; the ground lies "lift" below z = 0.
Groups: cab (bends with the vehicle), fix (driver place, always the same), wheel, column (axes of the steering wheel), tyre (one front wheel, axes of its hub), mirL, mirR, mirF (from the middle of the main glass).
Everything here is our own work: no scanned or downloaded model. Seat, floor, pedal room and wheel follow the collision shapes of gym/model/car_rig.py."""
import argparse, importlib.util, os, sys, time, numpy as np, bpy
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('shape', os.path.join(HERE, 'truck-shape.py')); S = importlib.util.module_from_spec(sp); sp.loader.exec_module(S)
from mathutils.bvhtree import BVHTree
A = S.A; unit = S.unit; rbox = S.rbox; K = .78; EYE = A(-.035, 0, 1.); T0 = time.time()
ap = argparse.ArgumentParser(); ap.add_argument('--style', required=True); ap.add_argument('--out', required=True); ap.add_argument('--low', action='store_true'); ap.add_argument('--rays', type=int, default=40); O = ap.parse_args(sys.argv[sys.argv.index('--')+1:])
TRUCK, LOW = O.style == 'truck', O.low; lam = 1. if TRUCK else .375; L = lambda a, b: a+(b-a)*lam
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
W = L(1., 1.275)*K; MID = -L(.385, .62)*K; LIFT = (L(1.28, 2.45)-1.28)*K; RW = (.50 if TRUCK else .345)*K; Q = 1 if LOW else 2                       # half width, middle of the cab, height of the rig above the ground, radius of the tyres
G = {}
def add(group, mat, part, both=False):
    """both: the same on the other side of the cab"""
    G.setdefault((group, mat), []).append(part)
    if both: V, N, F = part; m = S.mirror((V-[0, MID, 0], N, F)); G[(group, mat)].append((m[0]+[0, MID, 0], m[1], m[2]))
near = not LOW                                                               # small things that only the close views need
Y = lambda w: MID+w
# ================================================================ outlines
if TRUCK:
    LO, REAR, SPLIT, DARK = -.66, -.60, -.41, .13
    side = S.round_poly([(-1.3, -.80), (-1.3, 1.545), (.47, 1.505), (.645, 1.37), (.805, .80), (.905, .64), (.945, .20), (.968, -.20), (.960, -.56), (.90, -.80)], [0, 0, .10, .10, .10, .12, .3, .2, .10, .05])
    fv = [(-W+.012, -.80), (-W, .05), (-W+.012, .82), (-W+.085, 1.40), (-W+.20, 1.535)]; front = S.round_poly(fv+[(-x, z) for x, z in fv[::-1]], [0, .5, .5, .10, .10]+[.10, .10, .5, .5, 0]); sh = S.Shell(side, front, MID, W, .055, .165)
    door = S.round_poly([(-.300, .165), (-.300, 1.330), (.372, 1.330), (.520, .820), (.655, .60), (.700, .165)], [.03, .06, .05, .15, .25, .03]); glassR = S.round_poly([(-.235, .800), (-.235, 1.285), (.335, 1.285), (.470, .800)], [.04, .05, .05, .04]); screen = S.round_poly([(-W+.055, .845), (-W+.130, 1.350), (W-.130, 1.350), (W-.055, .845)], [.05, .06, .06, .05], 6)
    arch = (-.19, RW-LIFT); solid = ((-1.35, MID-1.25, -.85), (1.15, MID+1.25, 1.65), ((-1.0, MID-.55, -.25), (.38, MID+.55, 1.15)))
else:
    LO, REAR, SPLIT, DARK = -.185, -.60, .035, .035
    side = S.round_poly([(-1.3, -.30), (-1.3, 1.385), (.20, 1.345), (.40, 1.255), (.925, .765), (1.24, .665), (1.345, .50), (1.385, .16), (1.372, -.12), (1.28, -.30)], [0, 0, .12, .14, .16, .22, .20, .14, .08, .05])
    fv = [(-W+.02, -.30), (-W, .22), (-W+.012, .72), (-W+.135, 1.24), (-W+.26, 1.372)]; front = S.round_poly(fv+[(-x, z) for x, z in fv[::-1]], [0, .4, .4, .10, .10]+[.10, .10, .4, .4, 0]); sh = S.Shell(side, front, MID, W, .075, .15)
    door = S.round_poly([(-.300, .080), (-.300, 1.215), (.105, 1.215), (.520, .790), (.640, .60), (.655, .080)], [.03, .06, .10, .15, .25, .05]); glassR = S.round_poly([(-.235, .780), (-.235, 1.170), (.070, 1.170), (.455, .780)], [.04, .05, .06, .04]); screen = S.round_poly([(-W+.055, .800), (-W+.170, 1.215), (W-.170, 1.215), (W-.055, .800)], [.05, .06, .06, .05], 6)
    arch = (.985, RW-LIFT); solid = ((-1.35, MID-1.10, -.33), (1.55, MID+1.10, 1.48), ((-1.0, MID-.50, -.02), (.62, MID+.50, .52)))
print(f'{O.style}: half width {W:.3f}, middle {MID:.3f}, ground {-LIFT:.3f}, tyre {RW:.3f}')
AR = RW+(.062 if TRUCK else .045); archO = [(arch[0]+AR*np.cos(t), arch[1]+AR*np.sin(t)) for t in np.linspace(np.pi+.35, -.35, 26)]; archC = [(archO[0][0], LO-.06)]+archO+[(archO[-1][0], LO-.06)]      # archC: the cut goes on below the cab, or a thin strip stays under the arch
# ================================================================ skin with its openings
THICK = .016; V, F = sh.solid((.075 if TRUCK else .055) if LOW else .040, THICK, *solid); cutters = [S.cube((-2, -4, -3), (REAR, 4, 3)), S.cube((-3, -4, -3), (3, 4, LO)), S.prism(screen, 'front', .15, 2.2, MID), S.prism(door, 'side', MID+.40, MID+2), S.prism(glassR, 'side', MID-2, MID-.40), S.prism(archC, 'side', MID-2, MID+2)]
if TRUCK:
    grille = S.round_poly([(-.60, .06), (-.68, .50), (.68, .50), (.60, .06)], .05); lower = S.round_poly([(-.50, -.36), (-.56, -.05), (.56, -.05), (.50, -.36)], .04); lamp = S.round_poly([(.605, -.345), (.655, -.150), (.955, -.110), (.945, -.300)], [.03, .04, .03, .05]); wells = [((.300, .775, -.575), (.655, 1.3, -.320)), ((.315, .800, -.235), (.655, 1.3, .070))]
else:
    grille = S.round_poly([(-.38, .315), (-.44, .470), (.44, .470), (.38, .315)], .035); lower = S.round_poly([(-.46, .075), (-.50, .235), (.50, .235), (.46, .075)], .03); lamp = S.round_poly([(.510, .330), (.470, .470), (.760, .560), (.775, .400)], [.03, .03, .05, .04]); wells = []
cutters += [S.prism(q, 'front', .5, 2.2, MID) for q in (grille, lower, lamp, lamp*[-1, 1])]
for lo, hi in wells: cutters += [S.cube((lo[0], Y(lo[1]), lo[2]), (hi[0], Y(hi[1]), hi[2])), S.cube((lo[0], Y(-hi[1]), lo[2]), (hi[0], Y(-lo[1]), hi[2]))]
DX = .72 if TRUCK else .70
V, F = S.cut(S.obj(V, F), cutters, [((0, 0, SPLIT), (0, 0, 1)), ((0, 0, DARK), (0, 0, 1)), ((DX, 0, 0), (1, 0, 0)), ((0, 0, .78), (0, 0, 1))])
d = sh.f(V); out = d[F].min(1) > -.3*THICK; ins = d[F].max(1) < -.7*THICK; c = V[F].mean(1); cutf = (np.abs(V[F][:, :, 0]-REAR) < 2e-4).all(1); fn = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]; to = (fn*sh.n(c)).sum(1)
out |= ~cutf & ~ins & (to > .7); ins |= ~cutf & ~out & (to < -.7)      # flat triangles of the simplified model cut the round corners and lie deeper than the limit. Their direction shows that they are skin and not a cut edge; without this the vans had black teeth beside the windscreen
wall = ~(out | ins | cutf); dark = (c[:, 2] < SPLIT) | ((c[:, 2] < DARK) & (c[:, 0] < DX))
def skin(mask, sign):
    f = F[mask]; u, i = np.unique(f, return_inverse=True); v = V[u]; return v, sign*sh.n(v), i.reshape(-1, 3)
add('cab', 'paint', skin(out & ~dark, 1)); add('cab', 'plastic', skin(out & dark, 1)); add('cab', 'lining', skin(ins & (c[:, 2] > .78), -1)); add('cab', 'soft', skin(ins & (c[:, 2] <= .78), -1)); add('cab', 'black', S.smooth(V, F[wall]))
lip = S.sweep(sh.on('left', S.dense([(REAR+.005, 1.30), (REAR+.005, LO+.01)], .06), .008), S.rect(.012, .012, .003)) if 0 else None
v, f = V, F[cutf]; add('cab', 'cut', S.smooth(v, f)); print(f'skin {len(F)} triangles, {time.time()-T0:.1f} s')
# a wider line of light round the cut, so that it reads from far away
arcs = []
for q in np.linspace(0, 1, 40 if LOW else 90): t = np.pi*q; dirs = A(REAR+.004, MID+3*np.cos(t), .55+3*np.sin(t)); arcs.append(dirs)
arcs = sh.solve(np.tile(A(REAR+.004, MID, .55), (len(arcs), 1)), np.array(arcs), -.004); low_ = [sh.on(v_, [(REAR+.004, z) for z in np.linspace(LO+.01, .54, 8)], .004) for v_ in ('right', 'left')]; path = np.vstack([low_[1], arcs, low_[0][::-1]]); keep = ~((path[:, 2] < arch[1]+AR) & (np.abs(REAR-arch[0]) < AR) & (path[:, 2] < arch[1]+np.sqrt(max(0, AR**2-(REAR-arch[0])**2)))); add('cab', 'cut', S.sweep(path[keep], S.rect(.010, .022, .004), up=np.tile([1., 0, 0], (keep.sum(), 1))))
# ================================================================ glass, seals, seams
g = .05 if not LOW else .12
add('glass', 'glass', sh.patch('front', S.round_poly(screen, 0), .006, g)); add('glass', 'glass', sh.patch('right', glassR, .006, g))
add('cab', 'black', sh.line('front', screen, closed=True, inset=.004, flat=(.022, .008), step=.05)); add('cab', 'rubber', sh.line('left', door, .0095, True, .004, .05, 4*Q)); add('cab', 'black', sh.line('right', glassR, closed=True, inset=.004, flat=(.018, .008), step=.05)); add('cab', 'rubber', sh.line('left', archO, .008, False, .002, .05, 4*Q), both=True)
if near:
    seam = lambda view, p, closed=False, r=.0030, both=False: add('cab', 'gap', sh.line(view, p, r, closed, .0012, .025, 6), both)
    seam('right', S.round_poly(door*[1, 1]+[0, .0], 0), True)
    if TRUCK:
        seam('front', [(-W+.03, .755), (W-.03, .755)]); seam('front', [(-W+.02, SPLIT), (W-.02, SPLIT)]); seam('front', [(-.74, .755), (-.70, .02), (-.64, -.115)], both=True); seam('front', [(-.60, -.005), (.60, -.005)]); seam('front', [(-.86, 1.385), (.86, 1.385)]); seam('left', [(-.42, .165), (-.42, 1.30)], both=True); seam('left', [(-.595, DARK+.002), (-.31, DARK+.002)], both=True); seam('left', [(DX+.004, DARK), (DX-.02, -.64)], both=True)
    else:
        seam('front', [(-.80, .30), (-.46, .30)], both=True); seam('front', S.spline([(-.77, .66), (-.62, .60), (0, .575), (.62, .60), (.77, .66)], 6)); seam('front', [(-W+.02, SPLIT+.002), (W-.02, SPLIT+.002)]); seam('left', [(1.05, .62), (.70, .70)], both=True); seam('left', [(-.42, .08), (-.42, 1.20)], both=True)
# ================================================================ front: grille, lamps, bumper, wipers, badge
def recess(o, deep, bars, w0, w1):
    add('cab', 'black', sh.patch('front', o, deep, .10)); P = S.dense(o, .06, True); a, b = sh.on('front', P, .001), sh.on('front', P, deep); k = len(P); v = np.vstack([a, b]); i = np.arange(k); j = np.roll(i, -1); f = np.vstack([np.stack([i, j, i+k], 1), np.stack([j, j+k, i+k], 1)]); m = v.mean(0); n = S.face_normals(v, f); f = f if (n*(m-v[f[:, 0]])).sum() > 0 else f[:, ::-1]; add('cab', 'black', S.smooth(v, f))
    for z, h in bars: x = np.linspace(w0(z), w1(z), 6 if LOW else 14); add('cab', 'plastic', S.sweep(sh.on('front', np.stack([x, 0*x+z], 1), .016), S.rect(.020, h, .005), up=np.tile([0, 0, 1.], (len(x), 1))))
    if near: add('cab', 'chrome', sh.line('front', o, closed=True, inset=.0015, flat=(.007, .006), step=.05))
if TRUCK:
    recess(grille, .075, [(z, .030) for z in np.linspace(.115, .445, 6)], lambda z: -.585-.16*(z-.06), lambda z: .585+.16*(z-.06)); recess(lower, .070, [(z, .024) for z in np.linspace(-.315, -.095, 4)], lambda z: -.49-.16*(z+.36), lambda z: .49+.16*(z+.36))
    if near:                      # fine mesh behind the bars
        for w in np.linspace(-.57, .57, 39): add('cab', 'gap', S.sweep(sh.on('front', [(w, .09), (w, .47)], .040), S.rect(.004, .004, .001, 1), up=(0, 1, 0)))
    add('cab', 'black', sh.patch('front', S.dense(S.round_poly([(-.66, .550), (-.70, .720), (.70, .720), (.66, .550)], .035), .05, True), -.0035, .04 if near else .08))
else:
    recess(grille, .060, [(z, .016) for z in np.linspace(.345, .440, 3)], lambda z: -.37-.38*(z-.315), lambda z: .37+.38*(z-.315)); recess(lower, .055, [(z, .018) for z in np.linspace(.105, .205, 3)], lambda z: -.455-.25*(z-.075), lambda z: .455+.25*(z-.075))
for sg in (1, -1):
    o = lamp*[sg, 1]; o = o if sg > 0 else o[::-1]; add('glass', 'lens', sh.patch('front', o, .001, .03 if near else .1)); add('cab', 'black', sh.patch('front', o, .055, .04 if near else .1)); add('cab', 'black', sh.line('front', o, closed=True, inset=.003, flat=(.010, .010), step=.05))
    m = lamp.mean(0); s = [sh.on('front', [(sg*(m[0]+dx), m[1]+dz)], .040)[0] for dx, dz in ((-.055, .0), (.055, .012))]
    for p in s: add('cab', 'chrome', S.lathe([(-.03, .012), (.006, .034), (.012, .036)], 12*Q, t=p)); add('cab', 'lens', S.lathe([(.010, .026), (.017, .018), (.021, .0)], 12*Q, t=p-A(.012, 0, 0)))
    e = lamp[lamp[:, 0].argsort()]; bot = [(sg*(.632 if TRUCK else .530), -.310 if TRUCK else .356), (sg*(.690 if TRUCK else .585), -.318 if TRUCK else .352), (sg*(.915 if TRUCK else .745), -.285 if TRUCK else .418)]; add('cab', 'drl', S.sweep(sh.on('front', S.dense(bot, .03), .010), S.rect(.010, .012, .004), up=(0, 0, 1))); add('cab', 'drl', S.sweep(sh.on('front', S.dense([bot[0], (sg*(.672 if TRUCK else .492), -.180 if TRUCK else .452)], .03), .010), S.rect(.010, .010, .004), up=(0, sg*1., .2)))
    fog = sh.on('front', [(sg*(.70 if TRUCK else .66), -.525 if TRUCK else .130)], 0)[0]; add('cab', 'chrome', S.lathe([(-.03, .020), (-.002, .036), (.004, .034)], 10*Q, t=fog)); add('cab', 'lens', S.lathe([(-.004, .032), (.000, .0)], 10*Q, t=fog+A(.001, 0, 0)))
if near:
    b = S.text('TANIT', .105 if TRUCK else .070, .004); p = sh.on('front', np.stack([b[0][:, 0], b[0][:, 1]+(.632 if TRUCK else .545)], 1), -.003)+np.stack([b[0][:, 2]*1.0+.002, 0*b[0][:, 0], 0*b[0][:, 0]], 1); add('cab', 'letter', (p, np.stack([b[1][:, 2], b[1][:, 0], b[1][:, 1]], 1), b[2]))
    add('cab', 'white', S.move(rbox((-.002, -.20, -.043), (.004, .20, .043), .003, 1), S.Ry(-.03), sh.on('front', [(0, -.475 if TRUCK else -.045)], -.004)[0]))
    for w0, w1, z0 in ((.62, .05, .0), (-.02, -.60, .0)):                     # wipers at rest
        zb = screen[:, 1].min()+.018; a = sh.on('front', [(w0, zb-.030)], -.012)[0]; q = sh.on('front', S.dense([(w0-.03, zb+.012), (w1, zb+.030)], .06), -.008); add('cab', 'black', S.sweep(q, S.rect(.006, .014, .002), up=sh.n(q))); add('cab', 'black', S.tube(np.vstack([a, a*.6+q[len(q)//3]*.4+A(.012, 0, .004), q[len(q)//3]+A(.008, 0, .0)]), .006, 8)); add('cab', 'black', rbox(a-A(.016, .018, .012), a+A(.012, .018, .012), .008, 2))
if TRUCK:
    # tinted visor above the windscreen, five lamps on the roof, deflectors at the corners
    v2 = np.linspace(-.80, .80, 9 if LOW else 25); base = sh.on('front', np.stack([v2, 0*v2+1.392], 1), 0); tip = base+A(.135, 0, -.030)-np.outer(np.abs(v2/.80)**3, [.07, 0, 0]); sec = np.stack([base, base+A(.05, 0, .012), tip+A(0, 0, .010), tip, base+A(.05, 0, .000), base+A(0, 0, -.012)], 1); add('cab', 'visor', S.loft(sec))
    for w in (-.66, -.33, 0, .33, .66): p = sh.on('top', [(.40, w)], 0)[0]; add('cab', 'black', rbox(p+A(-.045, -.030, -.012), p+A(.030, .030, .014), .010, Q)); add('cab', 'amber', rbox(p+A(.012, -.022, -.002), p+A(.034, .022, .012), .005, 1))
# door handle on the right, lamps on the sides, grab rail behind the door
h = sh.on('right', [(-.205, .640)], 0)[0]; add('cab', 'black', rbox(h+A(-.065, -.006, -.024), h+A(.065, .010, .024), .012, Q)); add('cab', 'chrome', rbox(h+A(-.058, -.020, -.008), h+A(.058, -.009, .010), .005, Q))
p = sh.on('left', [(-.50, DARK-.045 if TRUCK else .18)], 0)[0]; add('cab', 'amber', rbox(p+A(-.030, -.006, -.011), p+A(.030, .006, .011), .005, 1), both=True)
rail = lambda a, b, off, y: S.spline([A(*a), A(*a)+A(0, off, .02), A(*b)+A(0, off, -.02), A(*b)], 5)
for sg in ((1,) if TRUCK else (1,)):
    x0 = -.345; a, b = sh.on('left', [(x0, .42), (x0, 1.02)], 0); add('cab', 'black', S.tube(rail(a, b, .045, 0), .0105, 5*Q), both=True)
# ================================================================ steps, wheel arch, chassis
if TRUCK:
    for lo, hi in wells:
        x0, w0, z0 = lo; x1, _, z1 = hi; box = [((x0, w0, z0), (x1, w0+.008, z1)), ((x0-.006, w0, z0), (x0+.002, .975, z1)), ((x1-.002, w0, z0), (x1+.006, .975, z1)), ((x0, w0, z1-.004), (x1, .975, z1+.004)), ((x0, w0, z0-.006), (x1, .985, z0+.004))]
        for a, b in box: add('cab', 'plastic', rbox((a[0], Y(a[1]), a[2]), (b[0], Y(b[1]), b[2]), .002, 1), both=True)
        add('cab', 'alu', rbox((x0+.012, Y(w0+.030), z0+.004), (x1-.012, Y(.972), z0+.022), .006, Q), both=True)
        if near:
            for i in range(9):
                for j in range(4): cx, cy = x0+.045+i*(x1-x0-.09)/8, w0+.058+j*.034; add('cab', 'alu', S.move(rbox((-.011, -.003, -.002), (.011, .003, .003), .0025, 1), S.Rz(.7 if (i+j) % 2 else -.7), (cx, Y(cy), z0+.022)), both=True)
# shield of the wheel arch
a = np.linspace(np.pi+.30, .02, 9 if LOW else 22); o = np.stack([arch[0]+(AR+.004)*np.cos(a), arch[1]+(AR+.004)*np.sin(a)], 1); sec = [[(x, Y(w), z) for x, z in o] for w in (W-.018, .50)]; v = A(*sec); add('cab', 'plastic', S.loft(v, closed=False)); r = S.loft(v, closed=False); add('cab', 'plastic', (r[0], -r[1], r[2][:, ::-1])); add('cab', 'plastic', S.mirror((v_ := S.loft(v-A(0, MID, 0), closed=False))[0:3]) and (lambda m: (m[0]+A(0, MID, 0), m[1], m[2]))(S.mirror(v_))); add('cab', 'plastic', (lambda m: (m[0]+A(0, MID, 0), -m[1], m[2][:, ::-1]))(S.mirror(v_)))
rz, rx = ((-.235, -.085), (-1.02, .80)) if TRUCK else ((-.075, .045), (-1.02, 1.12))
for sg in (1, -1):
    w = .33 if TRUCK else .36; add('cab', 'steel', rbox((rx[0], Y(sg*w-.006), rz[0]), (rx[1], Y(sg*w+.006), rz[1]), .003, 1))
    for z in rz: zz = z-(.004 if z == rz[1] else -.004); add('cab', 'steel', rbox((rx[0], Y(sg*w-.045*(sg > 0)), zz-.005), (rx[1], Y(sg*w+.045*(sg < 0)), zz+.005), .003, 1))
    for x in (-.94,): add('cab', 'steel', rbox((x-.030, Y(sg*w)-.030, -LIFT+.012), (x+.030, Y(sg*w)+.030, rz[0]), .006, 1)); add('cab', 'steel', rbox((x-.085, Y(sg*w)-.085, -LIFT), (x+.085, Y(sg*w)+.085, -LIFT+.012), .004, 1))
    if near:
        for x in np.linspace(rx[0]+.05, -.62, 5): add('cab', 'black', S.lathe([(-.010, .0), (-.010, .010), (.0, .010), (.0, .013)], 6, S.Rz(sg*np.pi/2), (x, Y(sg*(w+.007)), np.mean(rz))))
    spring = S.spline([(arch[0]-.40, Y(sg*w), rz[0]-.02), (arch[0]-.2, Y(sg*w), arch[1]+.06), (arch[0], Y(sg*w), arch[1]+.035), (arch[0]+.2, Y(sg*w), arch[1]+.06), (arch[0]+.40, Y(sg*w), rz[0]-.02)], 4)
    for i in range(1 if LOW else 3): add('cab', 'steel', S.sweep(spring[i*2:len(spring)-i*2]-A(0, 0, .013*i), S.rect(.055, .010, .003, 1), up=(0, 0, 1)))
for x in ((-1.0, -.62) if TRUCK else (-1.0, -.62, .35)): add('cab', 'steel', rbox((x-.02, Y(-w), rz[0]+.01), (x+.02, Y(w), rz[1]-.01), .004, 1))
add('cab', 'steel', S.tube([(arch[0], Y(-W+.20), arch[1]), (arch[0], Y(-.40), arch[1]), (arch[0], Y(-.32), arch[1]-.03), (arch[0], Y(.32), arch[1]-.03), (arch[0], Y(.40), arch[1]), (arch[0], Y(W-.20), arch[1])], .038, 6*Q))
# light line of the family on the plate below the cab comes from the page
# ================================================================ inside: floor, tunnel, walls, dashboard
xf = .845 if TRUCK else .93; zu = .125 if TRUCK else .085
xa = xf if arch[1]+AR < zu else arch[0]-AR-.012; add('cab', 'plastic', rbox((REAR+.004, Y(-W+.02), zu), (xa, Y(W-.02), .186), .012, 1))      # in the van the plate gets narrow between the wheels
if xa < xf: add('cab', 'plastic', rbox((xa-.03, Y(-W+.34), zu), (xf, Y(W-.34), .186), .012, 1))
add('cab', 'carpet', rbox((REAR+.006, Y(-W+.03), .180), (xf-.02, Y(W-.075), .1985), .008, 1)); add('cab', 'alu', rbox((-.29, Y(W-.078), .172), (.66 if TRUCK else .62, Y(W-.018), .204), .008, 1))
fw = [(xf-.07, .19), (xf-.02, .40), (xf-.03, .62)]; ys = np.linspace(-W+.05, W-.05, 7); add('cab', 'carpet', S.loft([[(x-.10*(abs(y)/W)**4, Y(y), z) for y in ys] for x, z in fw], closed=False)); r = G[('cab', 'carpet')][-1]; G[('cab', 'carpet')].append((r[0], -r[1], r[2][:, ::-1]))
tun = S.round_poly([(-.775, .18), (-.755, .360), (-.300, .360), (-.266, .18)], [0, .06, .05, 0]); add('cab', 'soft', S.loft([[(x, y, z) for y, z in tun] for x in (REAR+.006, .50, .60)])); add('cab', 'soft', rbox((-.40, -.700, .35), (.16, -.335, .425), .025, Q)); add('cab', 'rubber', rbox((-.34, -.665, .418), (.10, -.370, .432), .010, Q))
for y in ((-.45, -.59) if near else ()): add('cab', 'black', S.lathe([(-.03, .034), (.004, .036), (.004, .040), (.010, .040), (.010, .030)], 24, S.Ry(-np.pi/2), (.24, y, .352)))
# dashboard: outline (x, z) along the width; it turns towards the driver
def dash(y):
    k = lambda c, w: np.exp(-((y-c)/w)**2); mid = 1/(1+np.exp(-(y+.735)/.022))*1/(1+np.exp((y+.285)/.022)); drv = 1/(1+np.exp(-(y+.27)/.02)); f = .575-.165*mid*(1+.55*(y+.51))-.055*drv; top = .795+.030*mid+.060*k(0, .20); bot = .60-.16*mid+.02*drv; b = (.80 if TRUCK else .90)-.10*(abs(y-MID)/W)**3
    return S.round_poly([(b, .60), (.64, bot-.01 if mid > .3 else bot), (f+.030, bot), (f, bot+.05), (f+.028, top-.045), (f+.065, top), (b, .80 if TRUCK else .775)], [0, .03, .025, .03, .03, .03, 0], 3, True)
ys = np.linspace(Y(-W+.035), Y(W-.035), 34 if LOW else 90); D = np.array([[(x, y, z) for x, z in dash(y)] for y in ys])
for _ in range(4): q = D.reshape(-1, 3); D = (q-sh.n(q)*np.maximum(0, sh.f(q)+THICK+.008)[:, None]).reshape(D.shape)      # the ends stay inside the round corners of the cab
add('cab', 'soft', S.loft(D, angle=50)); print(f'dashboard: {-sh.f(D.reshape(-1, 3)).max()*1000:.0f} mm below the outer skin')
def face(y, u):
    """point and turn on the front of the dashboard: u 0 lower edge, 1 upper edge"""
    q = lambda yy: (lambda P: P[(P[:, 0] < .64)][:])(dash(yy)); a = dash(y); i = a[:, 0].argmin(); lo = A(a[:, 0].min(), .60-.0, 0); f = a[:, 0].min(); bot = a[(a[:, 0] < f+.004), 1].min(); top = a[:, 1].max()-.045; z = bot+(top-bot)*u; x = f+.028*u; dy = (dash(y+.01)[:, 0].min()-dash(y-.01)[:, 0].min())/.02; n = unit(A(-1, dy, .028/max(top-bot, .05))); return A(x, y, z), S.frame(n)
if near:
    P, R = face(-.51, .60); R = S.frame(unit(R[:, 0]+A(0, .28, .10)*1.0)); add('cab', 'piano', S.move(rbox((-.022, -.118, -.060), (.004, .118, .062), .008, 2), R, P)); CENTRE = (P+R[:, 0]*.0046, R, .108, .053)
    for i in range(8): p, r = face(-.345-.047*i, .13); add('cab', 'black', S.move(rbox((-.008, -.019, -.012), (.006, .019, .012), .003, 1), r, p)); add('cab', 'marks', S.move(rbox((.0055, -.005, .001), (.0068, .005, .003), .0005, 1), r, p))
    for y, u in ((-.335, .72), (-.70, .72), (-.90, .60), (-1.22 if TRUCK else -.98, .60), (.30, .55)):
        p, r = face(y, u); add('cab', 'black', S.move(rbox((-.010, -.046, -.030), (.003, .046, .030), .006, 1), r, p))
        for k in range(4): add('cab', 'chrome' if k == 0 else 'plastic', S.move(rbox((-.002, -.040, -.022+.0145*k), (.0055, .040, -.0185+.0145*k), .001, 1), r, p))
    p, r = face(-1.05 if TRUCK else -.85, .12); add('cab', 'chrome', S.move(rbox((-.002, -.06, -.004), (.006, .06, .004), .002, 1), r, p))
    p, r = face(-.285, .30); add('cab', 'black', S.move(rbox((-.02, -.022, -.045), (.004, .022, .045), .006, 1), r, p)); add('cab', 'red', S.move(rbox((.004, -.012, .005), (.020, .012, .030), .004, 2), r, p)); add('cab', 'black', S.tube([p+r@A(.004, 0, -.02), p+r@A(.035, 0, -.010), p+r@A(.050, 0, .010)], .007, 10))
else: CENTRE = None
# instruments: hood, screen, seen through the wheel
fx = dash(0)[:, 0].min(); zt = dash(0)[:, 1].max(); add('cab', 'soft', S.loft([[(x+dx, y, z+dz) for x, z, dz in ((fx+.055, zt-.006, 0), (fx-.005, zt+.012, 0), (fx-.035, zt+.010, 0), (fx-.032, zt+.001, 0), (fx+.055, zt-.020, 0))] for y, dx, dz in ((-.175, .06, -.02), (-.155, .012, .0), (-.08, 0, .003), (0, -.003, .004), (.08, 0, .003), (.155, .012, .0), (.175, .06, -.02))], angle=50)); add('cab', 'piano', S.move(rbox((-.01, -.150, -.046), (.003, .150, .046), .008, Q), S.frame((-1, 0, .33)), (fx+.012, 0, zt-.040))); CLUSTER = (A(fx+.0110, 0, zt-.0390)+A(-.0032, 0, .001), S.frame((-1, 0, .33)), .130, .036)
# doors and side walls inside (right door, trim below the windows), shelf above the windscreen, handles, passenger seat
zw = glassR[:, 1].min(); arm = sh.on('right', [(-.20, .56), (.42, .56)], .05); add('cab', 'leather', S.sweep(arm, S.rect(.060, .045, .015), up=(0, 0, 1))); add('cab', 'soft', S.sweep(sh.on('right', S.dense([(-.27, zw-.10), (.50, zw-.10)], .1), .030), S.rect(.028, .17, .012), up=(0, 0, 1))); add('cab', 'soft', S.sweep(sh.on('right', S.dense([(-.27, .32), (.60, .32)], .1), .034), S.rect(.040, .16, .015), up=(0, 0, 1)))
if TRUCK:
    top = sh.on('front', [(w_, 1.375) for w_ in np.linspace(-.78, .78, 11)], .02); add('cab', 'lining', S.loft([[tuple(p+A(a, 0, b)) for a, b in ((-.02, .0), (-.25, .012), (-.27, .040), (-.26, .115), (-.10, .125))] for p in top], angle=40))
    for y in ((-.02, -.36, -.72) if near else ()): p = A(top[5][0]-.268, y, 1.375+.060); add('cab', 'black', rbox(p+A(-.004, -.105, -.024), p+A(.01, .105, .024), .006, 1)); add('cab', 'marks', rbox(p+A(-.0052, -.07, -.004), p+A(-.003, -.02, .004), .0005, 1))
for w_, view in ((W, 'left'), (-W, 'right')):
    q = [(.46, .86), (.40, 1.10)] if TRUCK else [(.44, .86), (.27, 1.02)]; a, b = sh.on(view, q, .022); s = 1 if w_ > 0 else -1; add('cab', 'black', S.tube(S.spline([a, a+A(-.030, -s*.030, .015), b+A(-.030, -s*.030, -.015), b], 5), .010, 5*Q))
def seat(group, y0, driver):
    m = lambda *a, **k: rbox(*a, **k); at = lambda p: S.move(p, None, (0, y0, 0)); bR = S.Ry(-np.radians(12)); bP = A(-.150, 0, .72); on = lambda p: S.move(S.move(p, bR, bP), None, (0, y0, 0)); add(group, 'black', at(m((-.20, -.17, .196), (.22, .17, .215), .008, 1)))
    for i in range(1 if LOW else 5): z = .222+i*.0135; e = .012*(i % 2); add(group, 'rubber', at(m((-.17+e, -.150+e, z-.008), (.19-e, .150-e, z+.008), .0075, 1)))
    if LOW: add(group, 'rubber', at(m((-.17, -.15, .21), (.19, .15, .29), .01, 1)))
    add(group, 'plastic', at(m((-.215, -.215, .284), (.255, .215, .330), .018, Q)))
    pan = [[(x, y, z) for y, z in S.round_poly([(-.232, zt_-.105), (-.236, zt_+.012), (-.165, zt_+.012), (-.120, zt_), (.120, zt_), (.165, zt_+.012), (.236, zt_+.012), (.232, zt_-.105)], [.03, .035, .03, .06, .06, .03, .035, .03], 3, True)] for x, zt_ in ((-.205, .355), (-.190, .382), (-.10, .392), (.05, .394), (.17, .408), (.275, .424), (.320, .414), (.338, .385))]; q = S.loft(pan, angle=85); add(group, 'fabric', at(q))
    prof = lambda h: np.interp(h, [-.33, -.12, .05, .20, .33], [.020, .030, .012, .004, -.012]); wid = lambda h: np.interp(h, [-.34, -.1, .12, .26, .345], [.205, .232, .225, .200, .165])
    back = [[(prof(h)*.6-(.0 if abs(y) < .13 else -.022*min(1, (abs(y)-.13)/.05)) if fr else -.112+.02*(abs(y)/.2)**2, y, h) for y, fr in [(-wid(h), 1), (-wid(h)*.80, 1), (-.13, 1), (-.06, 1), (0, 1), (.06, 1), (.13, 1), (wid(h)*.80, 1), (wid(h), 1), (wid(h)*.96, 0), (wid(h)*.5, 0), (0, 0), (-wid(h)*.5, 0), (-wid(h)*.96, 0)]] for h in ([-.335, -.29, -.1, .1, .25, .325, .345] if LOW else [-.340, -.325, -.28, -.2, -.1, 0, .1, .18, .25, .30, .33, .345])]; q = S.loft(back, angle=85); add(group, 'fabric', on(q))
    hd = [[(x+dx, y*s, h) for x, y in S.round_poly([(-.090, -.105), (-.004, -.118), (-.004, .118), (-.090, .105)], .030, 3)] for h, s, dx in ((.352, .92, -.005), (.375, 1, 0), (.47, 1, 0), (.505, .94, -.004), (.518, .80, -.015))]; add(group, 'leather', on(S.loft(hd, angle=85)))
    for y in (-.05, .05): add(group, 'steel', on(S.tube([(-.045, y, .33), (-.045, y, .37)], .008, 8)))
    if near:
        for y in (-.127, .127): add(group, 'stitch', on(S.tube([(prof(h)*.6+.0008, y, h) for h in np.linspace(-.30, .31, 24)], .0016, 5))); add(group, 'stitch', at(S.tube([(x, y, np.interp(x, [-.19, -.10, .05, .17, .275, .315], [.382, .392, .394, .408, .424, .416])+.0012) for x in np.linspace(-.185, .312, 24)], .0016, 5)))
        add(group, 'black', at(m((-.12, -.285, .335), (-.055, -.262, .430), .008, 2))); add(group, 'red', at(m((-.108, -.284, .426), (-.068, -.264, .438), .004, 2))); add(group, 'plastic', at(m((-.10, .232, .30), (.20, .252, .352), .010, 2)))
        for i in range(3): add(group, 'black', at(m((-.06+i*.07, .250, .318), (-.02+i*.07, .258, .336), .003, 1)))
        s_ = np.linspace(0, 1, 16)
        if not driver: b = [bP+bR@A(.012+.004, .165-.30*u, .30-.56*u) for u in s_]; add(group, 'belt', S.move(S.sweep(b, S.rect(.040, .003, .001, 1), up=bR[:, 0]), None, (0, y0, 0)))
seat('fix', 0., True); seat('cab', 2*MID, False)
# belt of the driver: from the pillar over the shoulder, as it hangs before use beside the seat back
a = sh.on('left', [(-.36, 1.06 if TRUCK else 1.0)], .03)[0]; add('cab', 'black', rbox(a-A(.016, .012, .03), a+A(.016, .008, .03), .006, 1)); add('cab', 'belt', S.sweep(S.dense([a+A(0, -.010, 0), A(-.335, a[1]-.020, .60), A(-.33, a[1]-.03, .26)], .1), S.rect(.040, .003, .001, 1), up=(0, 1, 0)))
# ================================================================ steering wheel and column (x along the axis, away from the driver)
RIM, r0 = .1605, .015
if TRUCK:
    t = np.linspace(0, 2*np.pi, 33 if LOW else 97)[:-1]; ring = np.stack([0*t, RIM*np.cos(t), RIM*np.sin(t)], 1); add('wheel', 'rimskin', S.sweep(ring, S.circle(r0, 8 if LOW else 16), True, up=(1, 0, 0)))
    def spoke(a, wide, thin=1.): d = A(0, np.cos(a), np.sin(a)); s = A(0, -np.sin(a), np.cos(a)); add('wheel', 'black', S.loft([[tuple(d*r+s*u*w+A(x+h*thin, 0, 0)) for u, h in ((-1, .000), (-.8, -.007), (.8, -.007), (1, .000), (.8, .007), (-.8, .007))] for r, w, x in ((.030, wide*1.25, .012), (.070, wide, .010), (.110, wide*.92, .004), (.150, wide*1.1, .000))], angle=40))
    spoke(np.radians(-20), .021); spoke(np.radians(200), .021); spoke(np.radians(256), .010); spoke(np.radians(284), .010)
    hub = S.round_poly([(-.050, -.052), (-.062, .030), (-.040, .046), (.040, .046), (.062, .030), (.050, -.052)], .016, 3); add('wheel', 'skin', S.loft([[(x, y*k, z*k) for y, z in hub] for x, k in ((.034, .90), (.020, 1.0), (-.004, 1.0), (-.012, .93), (-.0155, .78), (-.0165, .3))], angle=50))
    b = S.text('T', .034, .001); add('wheel', 'logo', (np.stack([-.0172-b[0][:, 2], -b[0][:, 0], b[0][:, 1]+.002], 1), np.stack([-b[1][:, 2], -b[1][:, 0], b[1][:, 1]], 1), b[2]))
    for s in (1, -1):
        for i, (u, v_) in enumerate(((.078, .004), (.098, -.003), (.078, -.016), (.098, -.023))): add('wheel', 'alu' if i % 3 else 'piano', rbox((-.0085, s*u-.0085, v_-.0075-.012), (.0, s*u+.0085, v_+.0075-.012), .003, 1))
    a = np.radians(np.linspace(84, 96, 6)); add('wheel', 'marker', S.sweep(np.stack([0*a, RIM*np.cos(a), RIM*np.sin(a)], 1), S.circle(r0+.0008, 14), up=(1, 0, 0)))
    if near:
        q = np.linspace(0, 2*np.pi, 97)[:-1]; add('wheel', 'stitch', S.tube(np.stack([.0*q+.0, (RIM-r0-.0004)*np.cos(q), (RIM-r0-.0004)*np.sin(q)], 1), .0011, 5, True))
    add('column', 'plastic', S.loft([[(x, y*k, z*k-dz) for y, z in S.rect(.088, .080, .022, 3)] for x, k, dz in ((.036, .80, 0), (.046, 1.0, 0), (.105, 1.08, .004), (.17, 1.0, .010), (.30, .80, .016))], angle=50))
    for s, l_ in ((1, .150), (-1, .150)): add('column', 'black', S.tube([(.052, s*.035, .012), (.050, s*.09, .022), (.044, s*l_, .030)], .0070, 5*Q)); add('column', 'black', rbox((.034, s*l_-.016, .021), (.052, s*l_+.016, .040), .006, Q))
    # ============================================================ tyre with rim: x along the axle, outwards; radius 1 m stands for the tyre radius
    tw = .30; prof = [(-tw*.5, .60), (-tw*.62, .72), (-tw*.60, .88), (-tw*.50, .965)]
    for i in range(1 if LOW else 5): x = -tw*.5+tw*(i+.0)/5 if not LOW else -tw*.5; w_ = tw/5 if not LOW else tw; prof += [(x+.004, 1.0), (x+w_-.012, 1.0)]+([(x+w_-.010, .970), (x+w_, .970)] if near and i < 4 else [])
    prof += [(tw*.50, .965), (tw*.60, .88), (tw*.62, .72), (tw*.5, .60)]; add('tyre', 'rubber', S.lathe(prof, 32 if LOW else 72)); n = 32 if LOW else 64
    add('tyre', 'alu', S.lathe([(tw*.46, .60), (tw*.54, .585), (tw*.50, .56), (tw*.10, .53), (tw*.02, .48), (tw*.10, .40), (tw*.34, .34), (tw*.38, .30), (tw*.38, .20)], n)); add('tyre', 'steel', S.lathe([(tw*.36, .20), (tw*.62, .19), (tw*.70, .165), (tw*.72, .0)], n//2)); add('tyre', 'black', S.lathe([(-tw*.5, .60), (-tw*.45, .55), (-tw*.44, .0)], n//2))
    for i in range(0 if LOW else 10): a = 2*np.pi*i/10; add('tyre', 'chrome', S.lathe([(tw*.34, .030), (tw*.58, .028), (tw*.62, .018), (tw*.62, .0)], 6, None, (0, .262*np.cos(a), .262*np.sin(a)))); b = a+.314; add('tyre', 'black', S.lathe([(tw*.085, .046), (tw*.125, .046), (tw*.125, .0)], 12, None, (0, .425*np.cos(b), .425*np.sin(b))))
# ================================================================ mirrors
MA = dict(l=(51.6, 10.07, 1.3), r=(-72.4, -7.5, 1.3), lw=(51.1, 29.9, .35), rw=(-72.2, -27., .35)); mir = [(L(.6, 2.57)-L(.09, 1.92))*K+EYE[0], L(1., 1.45)*K, L(1.17, 2.35)-L(1.28, 2.45)]; info = {}
def glassat(name, s, w, h, z, turn, down):
    c = A(mir[0], s*mir[1]+MID, 1+z); v = unit(c-EYE); a = np.radians((180-turn) if s > 0 else (-180-turn)); d = unit(A(np.cos(a), np.sin(a), down)); n = unit(d-v); return c, S.frame(n), w, h
for s, k in ((1, 'l'), (-1, 'r')):
    grp = 'mirL' if s > 0 else 'mirR'; c, R, w, h = glassat(k, s, .20*K, .40*K, mir[2]*K, MA[k][1], -.045); c2, R2, w2, h2 = glassat(k+'w', s, .20*K, .20*K, mir[2]*K-.33*K, MA[k+'w'][1], -.16); org = c; mp = lambda p, R_, c_: S.move(p, R_, c_-org)
    H = unit(R[:, 0]+R2[:, 0]); RH = S.frame(H); m = (c+c2)/2*.0+c*.62+c2*.38; hw, hh = w/2+.016, (h/2+h2/2+abs(c[2]-c2[2]))/2+.022; o = S.round_poly([(-hw, -hh), (-hw, hh), (hw, hh), (hw, -hh)], .030, 3 if LOW else 5); add(grp, 'plastic', mp(S.loft([[(x, y*q, z*q2) for y, z in o] for x, q, q2 in ((.004, 1.0, 1.0), (-.004, 1.03, 1.01), (-.030, 1.0, 1.0), (-.058, .86, .95), (-.074, .60, .84), (-.078, .2, .6))], angle=50), RH, m)); info[grp] = org
    for c_, R_, w_, h_, nm, rad in ((c, R, w, h, k, 1.3*K), (c2, R2, w2, h2, k+'w', .35*K)):
        o = S.rect(w_, h_, .018, 3 if LOW else 5)[::-1]; v2, f2 = S.fill(o, 0 if LOW else .03); up = .0115 if nm == k else .0155; q = (v2**2).sum(1); half = (w_/2)**2+(h_/2)**2; v3 = np.stack([up+0*q, v2[:, 0], v2[:, 1]], 1); f2 = f2 if S.face_normals(v3, f2)[:, 0].sum() > 0 else f2[:, ::-1]; add(grp, 'mirror', mp((v3, np.tile([1., 0, 0], (len(v3), 1)), f2), R_, c_)); add(grp, 'black', mp(S.sweep(np.stack([0*o[:, 0]+up-.003, o[:, 0], o[:, 1]], 1), S.rect(.008, .012, .002, 1), True, up=(1, 0, 0)), R_, c_)); info[nm] = np.concatenate([c_+R_[:, 0]*up, R_[:, 0], [rad]])
    if near: add(grp, 'black', mp(rbox((.000, -hw+.006, -.012), (.008, hw-.006, .012), .003, 1), RH, m*.0+c*.5+c2*.5+A(0, 0, .0)))
    for z in (.10*K*2, -.36*K): p = c+A(-.0, 0, z)-RH[:, 0]*.055; q = sh.on('left' if s > 0 else 'right', [(np.interp(1+mir[2]*K+z, *((lambda e: (e[:, 1][::-1], e[:, 0][::-1]))(A((.44, 1.33), (.60, .82), (.70, .60)) if TRUCK else A((.18, 1.2), (.60, .79), (.68, .60))))), 1+mir[2]*K+z)], .006)[0]; add(grp, 'black', S.move(S.sweep(S.spline([q, q+A(.02, s*.05, 0), p], 4), S.rect(.026, .034, .009, 2), up=(0, 0, 1)), None, -org)); add(grp, 'black', rbox(q-org-A(.035, .012, .035), q-org+A(.035, .012, .035), .010, Q))
# front and kerb mirror (UN R46 classes V and VI) at the top right corner: only from 7.5 t
if TRUCK:
    c = A((3.15-1.92)*K+EYE[0], (-1.0-.62)*K, 1+.10*K); v = unit(c-EYE); g_ = A(c[0]+.35, c[1]-.40, -LIFT); d = unit(g_-c); n = unit(d-v); R = S.frame(n); info['f'] = np.concatenate([c, n, [.30*K]]); add('mirF', 'mirror', S.move(S.lathe([(.006, .076), (.013, .058), (.018, .036), (.020, .0)], 16*Q), R)); add('mirF', 'plastic', S.move(S.lathe([(-.054, .0), (-.052, .030), (-.040, .066), (-.012, .086), (.008, .084), (.005, .078)], 16*Q), R)); p = sh.on('front', [(-.70, 1.372)], -.002)[0]; q = -R[:, 0]*.045; add('mirF', 'black', S.tube(S.spline([p-c, p-c+A(.06, -.02, .03), q+A(.0, .03, .07), q], 5), .010, 5*Q)); add('mirF', 'black', rbox(p-c-A(.02, .03, .02), p-c+A(.02, .03, .02), .008, Q)); info['mirF'] = c
# ================================================================ soft light in corners: rays on the finished shape, then save
M = {k: S.join(v) for k, v in G.items()}
def place(group, V, N):
    if group in ('wheel', 'column'): R = S.Ry(np.radians(35)); return V@R.T+A(.285, 0, .7681), N@R.T
    if group in ('mirL', 'mirR', 'mirF'): return V+info[group], N
    if group == 'tyre': R = S.Rz(np.pi/2); return (V*RW)@R.T+A(arch[0], Y(W-.17), arch[1]), N@R.T
    return V, N
B = [(place(g, v, n), f) for (g, m), (v, n, f) in M.items() if g != 'glass' and m != 'visor']; V = np.vstack([b[0][0] for b in B]); o = np.cumsum([0]+[len(b[0][0]) for b in B]); F = np.vstack([b[1]+k for b, k in zip(B, o)])
gv = A((-9, -9, -LIFT), (9, -9, -LIFT), (9, 9, -LIFT), (-9, 9, -LIFT)); tree = BVHTree.FromPolygons(np.vstack([V, gv]).tolist(), F.tolist()+[[len(V), len(V)+1, len(V)+2], [len(V), len(V)+2, len(V)+3]]); rng = np.random.default_rng(5)
def occ(P, N, n, far=.55, off=.003):                                        # off: the rays start this far above the surface. On the skin above the seals, or every seal draws a dark saw into the panel beside it
    t = np.where(np.abs(N[:, :1]) > .7, A((0, 1, 0)), A((1, 0, 0))); u = unit(np.cross(N, t)); v = np.cross(N, u); s = np.zeros(len(P)); cast = tree.ray_cast
    for k in range(n):
        r = np.sqrt((k+rng.random(len(P)))/n); a = 2*np.pi*(k*.618034+rng.random(len(P))*.25); d = u*(r*np.cos(a))[:, None]+v*(r*np.sin(a))[:, None]+N*np.sqrt(np.maximum(0, 1-r*r))[:, None]; q = P+N*off+d*.0005; h = np.array([(lambda e: far if e is None else e)(cast(a_, b_, far)[3]) for a_, b_ in zip(q.tolist(), d.tolist())]); s += np.clip(h/far, 0, 1)**.7
    return s/n
save = {}; nt = 0
for (g_, m), (v, n, f) in M.items():
    p, q = place(g_, v, n); ao = np.ones(len(v)) if g_ == 'glass' or m in ('cut', 'drl', 'visor') else .08+.92*occ(p, unit(q), O.rays, off=.014 if m in ('paint', 'plastic') else .003); k = f'{g_}-{m}'; save[k+'/v'], save[k+'/n'], save[k+'/f'], save[k+'/a'] = v.astype('f4'), n.astype('f4'), f.astype('u4'), ao.astype('f4'); nt += len(f)
for nm, q in (('centre', CENTRE), ('cluster', CLUSTER)):
    if q: P, R, a, b = q; save[f'cab-{nm}/v'] = np.array([P+R@A(0, s*a, t*b) for s, t in ((1, -1), (-1, -1), (-1, 1), (1, 1))], 'f4'); save[f'cab-{nm}/n'] = np.tile(R[:, 0], (4, 1)).astype('f4'); save[f'cab-{nm}/f'] = np.array([[0, 1, 2], [0, 2, 3]], 'u4'); save[f'cab-{nm}/a'] = np.ones(4, 'f4')
save.update({'info/'+k: np.asarray(v, 'f4') for k, v in info.items()}); save['info/dims'] = A(lam, W, MID, LIFT, RW, arch[0], arch[1], LO).astype('f4'); os.makedirs(O.out, exist_ok=True); np.savez(os.path.join(O.out, O.style+('-low' if LOW else '')+'.npz'), **save); print(f'done: {nt} triangles, {sum(len(v[0]) for v in M.values())} points, {time.time()-T0:.1f} s')
