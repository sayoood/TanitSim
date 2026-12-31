"""The operation center: building, yard, control room, incident room, scenario room. Own work, made with tools/ops-shape.py.
Axes: x east, y north, z up, origin in the middle of the hall on the floor. Metres. The places are those of src/ops-plan.js.
  blender -b -P tools/ops-hall.py -- <folder> [--bake size samples] [--picture name ...]
Files: ops-hall.glb (outside, inside with baked light), ops-desk.glb (desk and chair, set by the page)."""
import bpy, sys, math, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib; import importlib.util as iu
sp = iu.spec_from_file_location('shape', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ops-shape.py')); B = iu.module_from_spec(sp); sp.loader.exec_module(B)
args = sys.argv[sys.argv.index('--')+1:]; out = args[0]; pi = math.pi; sin, cos = math.sin, math.cos
HX, HY, H = 38., 21., 11.5
B.clear(); M = B.material
# outside
M('x_panel', '#3b4147', .42, .55); M('x_fin', '#94775a', .5, .2); M('x_dark', '#15181b', .5, .4); M('x_white', '#d9dcdd', .45, .1); M('x_steel', '#9aa1a6', .32, .9); M('x_pv', '#0c1526', .12, .5, coat=1.); M('x_wood', '#8b6238', .55)
M('x_roof', '#5b6063', .85); M('x_led', '#ffffff', .4, emit='#e8fbff', power=6.); M('x_sign', '#ffffff', .4, emit='#eafffb', power=5.); M('x_teal', '#0c5f56', .45, .2); M('x_glow', '#ffffff', .4, emit='#58ffd9', power=5.); M('x_green', '#2f5a25', .9); M('x_soil', '#33291f', .95)
M('x_paint', '#e6e8e6', .7); M('x_blue', '#1b5fb8', .7); M('x_glass', '#0e1a20', .04, .5, alpha=.32); M('x_pave', '#a9aaa6', .8)
# inside
M('i_floor', '#6b7278', .16); M('i_carpet', '#2c3742', .92); M('i_wall', '#c9ccca', .7); M('i_dark', '#22272c', .6); M('i_wood', '#9c8168', .5); M('i_slat', '#86705c', .55); M('i_ceil', '#1b1f23', .85); M('i_metal', '#868d92', .35, .85); M('i_white', '#eceeed', .4); M('i_teal', '#0e6b60', .55)
M('i_led', '#ffffff', .4, emit='#fff1dc', power=22.); M('i_line', '#ffffff', .4, emit='#64ffe0', power=5.); M('i_cool', '#ffffff', .4, emit='#fff8ee', power=8.); M('i_glass', '#bfe0dc', .03, .0, alpha=.13); M('i_leaf', '#2f6a2c', .7); M('i_seat', '#39424a', .85); M('i_red', '#b3261e', .5); M('i_yellow', '#d6a21c', .55)
SCREEN = {}
def screen(name, V, uv=None, power=1.1):
    m = M('s_'+name, '#0a1418', .25, emit='#3d6f7c', power=power); o = B.obj('screen_'+name, V, [tuple(range(4))] if len(V) == 4 else uv[0], 's_'+name, 0); l = o.data.uv_layers.new(name='UVMap'); co = [(0, 0), (1, 0), (1, 1), (0, 1)] if len(V) == 4 else uv[1]
    for p in o.data.polygons:
        for k in p.loop_indices: l.data[k].uv = co[o.data.loops[k].vertex_index]
    SCREEN[name] = o; return o
box = lambda n, s, a, m, r=0., rot=None: B.rbox(n, s, a, m, r, 2, rot)
def bx(n, x0, x1, y0, y1, z0, z1, m, r=0.): return box(n, (x1-x0, y1-y0, z1-z0), ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2), m, r)
def quads(name, Q, mat):
    V, F = [], []
    for q in Q: F.append(tuple(range(len(V), len(V)+4))); V += q
    return B.obj(name, V, F, mat, 0)
def boxes(name, L, mat):
    """many plain boxes in one mesh: (x0,x1,y0,y1,z0,z1) or with a turn (cx,cy,cz,sx,sy,sz,angle)"""
    V, F = [], []
    for b in L:
        if len(b) == 6: x0, x1, y0, y1, z0, z1 = b; P = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        else:
            cx, cy, cz, sx, sy, sz, a = b; c, s = cos(a), sin(a); P = [(cx+x*c-y*s, cy+x*s+y*c, cz+z) for z in (-sz/2, sz/2) for x, y in ((-sx/2, -sy/2), (sx/2, -sy/2), (sx/2, sy/2), (-sx/2, sy/2))]
        k = len(V); V += P; F += [(k+3, k+2, k+1, k), (k+4, k+5, k+6, k+7)]+[(k+i, k+(i+1) % 4, k+(i+1) % 4+4, k+i+4) for i in range(4)]
    return B.obj(name, V, F, mat, 0)
def arc(name, C, r0, r1, z0, z1, a0, a1, mat, n=48):
    """piece of a ring with a box section. Angle 0 looks to -y (south), plus is east"""
    V, F = [], []; P = lambda r, a, z: (C[0]+r*sin(a), C[1]-r*cos(a), z)
    for i in range(n+1):
        a = a0+(a1-a0)*i/n; V += [P(r0, a, z0), P(r1, a, z0), P(r1, a, z1), P(r0, a, z1)]
    for i in range(n):
        for k in range(4): F.append((i*4+k, i*4+(k+1) % 4, i*4+4+(k+1) % 4, i*4+4+k))
    F += [(3, 2, 1, 0), (n*4, n*4+1, n*4+2, n*4+3)]; return B.flip(B.obj(name, V, F, mat, 30))
# ==================================================================== outside
def outside():
    t = .3
    # walls: panels with fins, plinth, light line
    P, FN = [], []
    def side(x0, y0, x1, y1, nx, ny):
        L = math.hypot(x1-x0, y1-y0); n = round(L/1.2); ux, uy = (x1-x0)/L, (y1-y0)/L; a = math.atan2(uy, ux)
        for i in range(n):
            u = (i+.5)*L/n; k = (i*7 % 5); P.append((x0+ux*u-nx*.1, y0+uy*u-ny*.1, 5.95, L/n-.03, .2, 11.1, a))
            if k < 3: FN.append((x0+ux*u+nx*.13, y0+uy*u+ny*.13, 6.1+k*.35, .09, .26, 9.2-k*.7, a))
    side(-HX, HY, HX, HY, 0, 1); side(HX, -HY, HX, HY, 1, 0); side(-HX, -HY, -HX, HY, -1, 0)
    for a, b in ((-HX, -31.2), (31.2, HX)): side(a, -HY, b, -HY, 0, -1)
    o = [boxes('panel', P, 'x_panel'), boxes('fins', FN, 'x_fin')]
    o += [boxes('plinth', [(-HX-.12, HX+.12, HY-.05, HY+.12, -.3, .5), (-HX-.12, -HX+.05, -HY, HY, -.3, .5), (HX-.05, HX+.12, -HY, HY, -.3, .5), (-HX-.35, HX+.35, HY-.1, HY+.35, 11.4, 11.95), (-HX-.35, -HX+.1, -HY-.3, HY, 11.4, 11.95), (HX-.1, HX+.35, -HY-.3, HY, 11.4, 11.95), (-HX-.35, HX+.35, -HY-.35, -HY+.1, 11.4, 11.95)], 'x_dark')]
    o += [boxes('line', [(-HX-.2, HX+.2, HY+.14, HY+.2, 11.2, 11.27), (-HX-.2, -HX-.14, -HY, HY, 11.2, 11.27), (HX+.14, HX+.2, -HY, HY, 11.2, 11.27)], 'x_led')]
    # glass front with steel posts, portal, upper wall with the name
    D = 3.6; f = -HY; L = []
    for x in np.arange(-31.2, 31.21, 2.4):
        if abs(x) > D+.1: L.append((x-.05, x+.05, f-.12, f+.1, .0, 8.6))
    for z in (.12, 4.3, 8.55): L += [(-31.2, -D, f-.1, f+.08, z-.06, z+.06), (D, 31.2, f-.1, f+.08, z-.06, z+.06)]
    L += [(-D, D, f-.1, f+.08, 8.49, 8.61), (-D-.45, -D, f-.75, f+.2, 0, 4.9), (D, D+.45, f-.75, f+.2, 0, 4.9), (-D-.45, D+.45, f-.75, f+.2, 4.4, 4.9), (-.04, .04, f-.05, f+.05, 0, 4.4), (-1.84, -1.76, f-.05, f+.05, 0, 4.4), (1.76, 1.84, f-.05, f+.05, 0, 4.4)]
    o += [boxes('posts', L, 'x_dark'), boxes('portal line', [(-D-.02, -D+.03, f-.78, f-.74, 0, 4.4), (D-.03, D+.02, f-.78, f-.74, 0, 4.4), (-D, D, f-.78, f-.74, 4.37, 4.42)], 'x_glow')]
    o += [quads('glass front', [[(-31.2, f, .1), (-D, f, .1), (-D, f, 8.5), (-31.2, f, 8.5)], [(D, f, .1), (31.2, f, .1), (31.2, f, 8.5), (D, f, 8.5)], [(-D, f, 0), (D, f, 0), (D, f, 4.4), (-D, f, 4.4)], [(-D, f, 4.9), (D, f, 4.9), (D, f, 8.5), (-D, f, 8.5)]], 'x_glass')]
    o += [boxes('top wall', [(-31.2, 31.2, f-.12, f+.1, 8.6, 11.5)], 'x_dark')]
    o += [B.text('name', 'TANIT OPERATION CENTER', 1.55, (0, f-.2, 10.05), B.Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))), 'x_sign', .05)]
    # canopy with wooden underside on V columns
    o += [boxes('canopy', [(-33, 33, f-4.6, f-.1, 8.72, 9.02)], 'x_white'), boxes('soffit', [(x, x+.17, f-4.5, f-.2, 8.64, 8.73) for x in np.arange(-32.9, 32.8, .2)], 'x_wood'), boxes('downlight', [(x-.09, x+.09, f-2.4-.09, f-2.4+.09, 8.6, 8.645) for x in np.arange(-30, 30.1, 3)], 'x_led')]
    for x in (-27, -13.5, 13.5, 27):
        for d in (-1.3, 1.3): o.append(B.tube('col', [(x, f-3.7, 0), (x+d, f-3.7, 8.65)], .13, 'x_steel', 14))
    # roof: solar rows, plant, masts for radio and GNSS
    o += [boxes('roof', [(-HX, HX, -HY, HY, 11.35, 11.5)], 'x_roof')]; pv = []
    for y in np.arange(-17, 13, 2.4):
        for x in np.arange(-34, 16, 2.15): pv.append((x, y, 12.0, 2.05, 1.6, .05))
    V, F = [], []
    for x, y, z, w, d, h in pv:
        k = len(V); V += [(x-w/2, y-d/2, z-.28), (x+w/2, y-d/2, z-.28), (x+w/2, y+d/2, z+.28), (x-w/2, y+d/2, z+.28)]; F.append((k, k+1, k+2, k+3))
    o += [B.obj('solar', V, F, 'x_pv', 0), boxes('plant', [(22, 28, -12, -8, 11.5, 13.2), (22, 26, -4, 0, 11.5, 13), (30, 34, -12, -4, 11.5, 12.8), (22, 33, 6, 9, 11.5, 12.6)], 'x_steel')]
    for x, y, h in ((-34, 17, 10), (-30, 17, 6.5), (33, 16, 8)): o.append(B.tube('mast', [(x, y, 11.4), (x, y, 11.5+h)], [.12, .05], 'x_steel', 10))
    for i, a in enumerate((0, 2.1, 4.2)): o.append(box('sector', (.32, .16, 1.9), (-34+.35*cos(a), 17+.35*sin(a), 19.6), 'x_white', .03, ('Z', a+pi/2)))
    o.append(B.lathe('dish', [(.0, 0), (.5, .06), (1., .24), (1.4, .5)], 'x_white', 40, 'x', (-29.6, 17, 17.5))); o.append(B.lathe('gnss', [(0, .2), (.16, .17), (.2, .05), (.2, 0), (0, 0)], 'x_white', 24, 'z', (33, 16, 19.5)))
    return o
def yard():
    o = []; y = lambda v: v-1158.; F = 0.
    # solar roof over the charging bays
    x0, x1, y0, y1, h = -43, 43, y(1101.6), y(1120.4), 4.6; m = (y0+y1)/2; o.append(boxes('yard roof', [(x0, x1, y0, y1, h, h+.16), (x0, x1, m-.3, m+.3, h-.35, h)]+[(x-.12, x+.12, y0+.2, y1-.2, h-.3, h) for x in (-42, -21, 0, 21, 42)], 'x_white'))
    V, Fc = [], []
    for x in np.arange(x0+.5, x1-1, 1.18):
        for yy in np.arange(y0+.4, y1-1.6, 1.83): k = len(V); V += [(x, yy, h+.2), (x+1.13, yy, h+.2), (x+1.13, yy+1.76, h+.2), (x, yy+1.76, h+.2)]; Fc.append((k, k+1, k+2, k+3))
    o.append(B.obj('yard solar', V, Fc, 'x_pv', 0)); o.append(boxes('yard light', [(x0+1, x1-1, v-.04, v+.04, h-.03, h-.004) for v in (y0+3.6, y1-3.6)], 'x_led')); o.append(boxes('yard edge', [(x0-.05, x1+.05, y0-.07, y0-.02, h+.03, h+.12), (x0-.05, x1+.05, y1+.02, y1+.07, h+.03, h+.12)], 'x_glow'))
    for x in (-42, -21, 0, 21, 42):
        for v in (1103.4, 1118.6): o.append(B.tube('yard column', [(x, y(v), 0), (x, y(v), h)], .15, 'x_steel', 18))
    # chargers between the rows, painted bays with numbers
    bx_ = [39-i*3.4+.1-(1. if i > 11 else 0) for i in range(24)]; ax_ = [x for x in (-39+i*3.4-.1+(1. if i > 11 else 0) for i in range(24)) if x < -8.4 or x > 14]
    o.append(boxes('charger', [(x-.26, x+.26, y(1111)-.2, y(1111)+.2, 0, 1.75) for x in bx_], 'x_dark')); o.append(boxes('charger face', [(x-.2, x+.2, y(1111)+s*.2-.012, y(1111)+s*.2+.012, .9, 1.6) for x in bx_ for s in (-1, 1)], 'x_white')); o.append(boxes('charger light', [(x-.27, x+.27, y(1111)-.21, y(1111)+.21, 1.75, 1.8) for x in bx_], 'x_glow'))
    L = []; w = .06
    for x in bx_: L += [(x-1.62, x-1.62+w, y(1114.2), y(1119.6), .012, .016), (x+1.62-w, x+1.62, y(1114.2), y(1119.6), .012, .016)]
    for x in ax_: L += [(x-1.62, x-1.62+w, y(1102.4), y(1107.8), .012, .016), (x+1.62-w, x+1.62, y(1102.4), y(1107.8), .012, .016)]
    o.append(boxes('paint bays', L, 'x_paint'))
    for i, x in enumerate(bx_): o.append(B.text('no', str(i+1), .75, (x, y(1120.6), .014), B.Matrix.Rotation(pi, 3, 'Z'), 'x_paint', .0))
    for i, x in enumerate(ax_): o.append(B.text('no', str(i+25), .75, (x, y(1101.5), .014), B.Matrix.Identity(3), 'x_paint', .0))
    # docks at the front: rail with lights, paint
    P1 = y(1137); b = [(-9-i*1.45-(1-r)*.725, P1-(1.05 if r else 3.0)) for r in range(2) for i in range(20)]; g = [(10+i*1.7+(1-r)*.85, P1-(.9 if r else 2.8)) for r in range(2) for i in range(15)]
    o.append(boxes('dock plate', [(x-.42, x+.42, v-.5, v+.5, .004, .02) for x, v in b]+[(x-.35, x+.35, v-.35, v+.35, .004, .02) for x, v in g], 'x_dark')); o.append(boxes('dock light', [(x-.42, x+.42, v+.5, v+.53, .004, .026) for x, v in b]+[(x-.35, x+.35, v+.35, v+.38, .004, .026) for x, v in g], 'x_glow'))
    o.append(boxes('dock post', [(x-.05, x+.05, v+.56, v+.64, 0, .62) for x, v in b]+[(x-.05, x+.05, v+.42, v+.5, 0, 1.1) for x, v in g], 'x_dark'))
    # planters, benches, bollards
    o.append(boxes('planter', [(-52, -40.5, P1-2.1, P1-.9, 0, .5), (38.5, 52, P1-2.1, P1-.9, 0, .5), (-50, -8, y(1097.8)-6.4, y(1097.8)-5.2, -.1, .42)], 'x_pave')); o.append(boxes('soil', [(-51.9, -40.6, P1-2., P1-1, .5, .52), (38.6, 51.9, P1-2, P1-1, .5, .52), (-49.9, -8.1, y(1097.8)-6.3, y(1097.8)-5.3, .42, .44)], 'x_soil'))
    rng = np.random.default_rng(3); V, Fc = [], []
    for x0_, x1_, yc, z in ((-51.6, -41, P1-1.5, .5), (39, 51.6, P1-1.5, .5), (-49.6, -8.4, y(1097.8)-5.8, .42)):
        for x in np.arange(x0_, x1_, .055):
            for _ in range(7):
                a, r, hh = rng.uniform(0, 6.3), rng.uniform(0, .42), rng.uniform(.25, .62); px, py = x+.05*cos(a), yc+r*(1 if rng.random() < .5 else -1); d = rng.uniform(-.1, .1, 2); k = len(V); V += [(px-.018*cos(a), py-.018*sin(a), z), (px+.018*cos(a), py+.018*sin(a), z), (px+d[0], py+d[1], z+hh)]; Fc.append((k, k+1, k+2))
    o.append(B.obj('grass', V, Fc, 'x_green', 0)); o.append(boxes('bench', [(-38.9+dx, -38.45+dx, 0, .5, 0, .01) for dx in (0,)], 'x_wood'))
    o += [B.tube('bollard', [(x, P1-5.6, 0), (x, P1-5.6, .9)], .08, 'x_steel', 14) for x in (-6.2, -4.2, 4.2, 6.2)]
    # sign at the road
    e = y(1068.2); o.append(boxes('pylon', [(-10.2, -7.8, e+6.8, e+7.3, -.6, 6.2)], 'x_dark')); R1, R2 = B.Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))), B.Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))
    for R, v in ((R1, e+6.78), (R2, e+7.32)): o += [B.text('py', 'TANIT', .62, (-9, v, 5.2), R, 'x_sign', .01), B.text('py', 'Operation Center', .245, (-9, v, 4.62), R, 'x_sign', .008), B.text('py', 'Robotaxis  Bots  Robots', .165, (-9, v, 4.2), R, 'x_glow', .006)]
    o.append(boxes('pylon light', [(-10.22, -10.17, e+6.78, e+7.32, -.4, 6.2), (-7.83, -7.78, e+6.78, e+7.32, -.4, 6.2)], 'x_glow'))
    for x, v, a in ((-5.8, 1077.2, 0), (7.2, 1085.2, pi), (-56.6, 1102, 0), (-56.6, 1120, 0), (59, 1102, pi), (59, 1120, pi)):
        d = 1 if a == 0 else -1; o += [B.tube('lamp', B.bend([(x, y(v), -.3), (x, y(v), 6.3), (x+d*1.5, y(v), 6.45)], .5), .06, 'x_dark', 10), boxes('lamp head', [(min(x+d*.7, x+d*1.6), max(x+d*.7, x+d*1.6), y(v)-.12, y(v)+.12, 6.4, 6.5)], 'x_dark'), boxes('lamp light', [(min(x+d*.8, x+d*1.55), max(x+d*.8, x+d*1.55), y(v)-.09, y(v)+.09, 6.385, 6.4)], 'x_led')]
    return o
# ==================================================================== inside
C = (0., 30.); ROWS = [(22.0, 7, 0.), (26.4, 8, .35), (30.8, 9, .70)]; LEAD = (35.4, 3, 1.05); PITCH = 2.95
def chairs():
    t = 29.9; return [(t-2.05, v, -pi/2) for v in (8.6, 11, 13.4)]+[(t+2.05, v, pi/2) for v in (8.6, 11, 13.4)]+[(t, 6.75, 0.)]
def seats():
    L = []
    for r, n, z in ROWS+[LEAD]:
        for i in range(n): a = (i-(n-1)/2)*(PITCH if r < 35 else 3.6)/r; L.append((C[0]+r*sin(a), C[1]-r*cos(a), z, a))
    return L
def inside():
    o = []; IX, IY, IH = HX-.35, HY-.3, 10.3
    o.append(quads('floor', [[(-IX, -IY, 0), (IX, -IY, 0), (IX, IY, 0), (-IX, IY, 0)]], 'i_floor'))
    # outer walls and ceiling (the south side is the glass front with a wall above)
    o.append(quads('walls', [[(-IX, IY, 0), (-IX, IY, IH), (IX, IY, IH), (IX, IY, 0)][::-1], [(-IX, -IY, 0), (-IX, IY, 0), (-IX, IY, IH), (-IX, -IY, IH)][::-1], [(IX, IY, 0), (IX, -IY, 0), (IX, -IY, IH), (IX, IY, IH)][::-1], [(-IX, -IY, 8.6), (IX, -IY, 8.6), (IX, -IY, IH), (-IX, -IY, IH)], [(-IX, -IY, 0), (-31.2, -IY, 0), (-31.2, -IY, 8.6), (-IX, -IY, 8.6)], [(31.2, -IY, 0), (IX, -IY, 0), (IX, -IY, 8.6), (31.2, -IY, 8.6)]], 'i_wall'))
    o.append(quads('ceiling', [[(-IX, IY, IH), (IX, IY, IH), (IX, -IY, IH), (-IX, -IY, IH)][::-1]], 'i_ceil'))
    # tiers with a light line at each step
    lim = lambda r: min(.72, math.asin(min(.999, 21.6/r)))
    for (r0, r1, z) in ((24.2, 28.6, .35), (28.6, 33.0, .70), (33.0, 38.2, 1.05)):
        a = lim(r1); o.append(arc('tier', C, r0, r1, 0, z, -a, a, 'i_carpet', 40)); o.append(arc('edge', C, r0-.03, r0+.05, z-.02, z+.012, -a, a, 'i_metal', 40)); o.append(arc('step light', C, r0-.028, r0-.01, z-.07, z-.045, -a, a, 'i_line', 40)); s = lim(r0)*.985
        for sg in (-1, 1): o.append(arc('half step', C, r0-.36, r0-.02, 0 if z < .4 else z-.35, z-.175, sg*s-(.045 if sg > 0 else 0), sg*s+(.045 if sg < 0 else 0), 'i_metal', 6))
    o.append(arc('carpet', C, 13.6, 24.2, .001, .012, -.72, .72, 'i_carpet', 40))
    # rail behind the lead desks
    a = lim(38.2); o += [arc('rail', C, 38.0, 38.06, 2.02, 2.1, -a, a, 'i_metal', 40), arc('rail glass', C, 38.02, 38.035, 1.1, 2.02, -a, a, 'i_glass', 40)]
    # video wall
    W, R, A = (0., -21.3), 40., .455; P = lambda a, z, d=0.: (W[0]+(R-d)*sin(a), W[1]+(R-d)*cos(a), z)
    def wallpiece(name, a0, a1, z0, z1, n=18):
        V = [P(a0+(a1-a0)*i/n, z) for z in (z0, z1) for i in range(n+1)]; F = [(i, i+1, n+2+i, n+1+i) for i in range(n)]; uv = [(i/n, k) for k in (0, 1) for i in range(n+1)]; return screen(name, V, (F, uv), 1.5)
    e = .003; wallpiece('wall_l', -A, -.182-e, 2.1, 8.5); wallpiece('wall_m', -.182+e, .182-e, 2.1, 8.5, 20); wallpiece('wall_r', .182+e, A, 2.1, 8.5)
    def back(name, a0, a1, z0, z1, d0, d1, mat, n=40):
        V, F = [], []
        for i in range(n+1): q = a0+(a1-a0)*i/n; V += [P(q, z0, d0), P(q, z0, d1), P(q, z1, d1), P(q, z1, d0)]
        for i in range(n):
            for k in range(4): F.append((i*4+k, i*4+(k+1) % 4, i*4+4+(k+1) % 4, i*4+4+k))
        F += [(3, 2, 1, 0), (n*4, n*4+1, n*4+2, n*4+3)]; return B.flip(B.obj(name, V, F, mat, 30))
    o += [back('wall back', -A-.02, A+.02, 1.9, 8.7, -.5, -.03, 'i_dark'), back('wall frame', -A-.02, A+.02, 1.86, 2.08, -.4, .08, 'i_dark'), back('wall top', -A-.02, A+.02, 8.52, 8.7, -.4, .08, 'i_dark'), back('wall light', -A-.015, A+.015, 1.83, 1.86, -.2, .05, 'i_line'), back('wall base', -A-.02, A+.02, 0, 1.6, -.6, -.2, 'i_slat'), back('wall shelf', -A-.02, A+.02, 1.6, 1.66, -.6, -.1, 'i_metal')]
    # ceiling: wooden blades in arcs, light arcs above the rows
    for i, r in enumerate(np.arange(15.2, 40.5, .62)): a = min(.82, math.asin(min(.999, 21.4/r))); o.append(arc('blade', C, r-.03, r+.03, 9.05+.25*sin(i*.35), 9.45+.25*sin(i*.35), -a, a, 'i_slat', 26))
    for r in (19.4, 23.8, 28.2, 32.6): a = min(.7, math.asin(min(.999, 18.6/r))); o += [arc('ring', C, r-.2, r+.2, 8.42, 8.5, -a, a, 'i_dark', 40), arc('ring light', C, r-.15, r+.15, 8.405, 8.42, -a, a, 'i_led', 40)]
    # side walls of the control room: glass below, slats above; rooms with own ceiling
    slat, post, gl, lin = [], [], [], []
    for sg in (-1, 1):
        x = sg*22.8; slat += [(x-.12, x+.12, v, v+.1, 3.75, 10.2) for v in np.arange(-8.4, 20.4, .22)]; post += [(x-.05, x+.05, v-.035, v+.035, 0, 3.6) for v in np.arange(-8.4, 20.5, 2.4)]+[(x-.08, x+.08, -8.5, 20.6, 3.6, 3.75), (x-.08, x+.08, -8.5, 20.6, 0, .06)]; lin.append((x-.14, x+.14, -8.4, 20.5, 3.755, 3.78))
        door = (4.2, 5.4) if True else None
        for v in np.arange(-8.4, 20.3, 2.4):
            if door[0]-2.4 < v < door[0]+.1 and False: continue
            gl.append([(x, v, .05), (x, v+2.4, .05), (x, v+2.4, 3.6), (x, v, 3.6)])
        o.append(bx('upper', min(sg*22.95, sg*IX), max(sg*22.95, sg*IX), -8.5, IY, 3.62, 3.74, 'i_white')); o.append(bx('upper wall', x-.03+sg*.18, x+.03+sg*.18, -8.5, IY, 3.7, 10.3, 'i_dark'))
        o.append(bx('between', min(sg*22.8, sg*IX), max(sg*22.8, sg*IX), .4, .6, 0, 3.7, 'i_wall')); o.append(bx('south wall', min(sg*22.8, sg*IX), max(sg*22.8, sg*IX), -8.6, -8.4, 0, 10.3, 'i_wall')); o.append(bx('south slat', min(sg*22.9, sg*30), max(sg*22.9, sg*30), -8.68, -8.61, .1, 8.4, 'i_slat'))
    o += [boxes('slats', slat, 'i_slat'), boxes('mullions', post, 'i_dark'), quads('glass rooms', gl, 'i_glass'), boxes('side line', lin, 'i_line')]
    # room lamps
    lamp = []
    for sg in (-1, 1):
        for v in (3.2, 6.3, 9.4, 12.5, 15.6, 18.7, -2.2, -4.4, -6.6): lamp.append((min(sg*25, sg*35.5), max(sg*25, sg*35.5), v-.09, v+.09, 3.25, 3.3))
    o.append(boxes('room light', lamp, 'i_cool')); o.append(boxes('lobby light', [(x-.12, x+.12, -19.6, -9.6, 8.9, 8.94) for x in np.arange(-28, 28.1, 5.6)], 'i_led')); o.append(boxes('lobby bar', [(x-.18, x+.18, -19.7, -9.5, 8.94, 9.05) for x in np.arange(-28, 28.1, 5.6)], 'i_dark'))
    # incident room, east
    t = 29.9; o += [box('table', (3.0, 7.0, .07), (t, 11, .76), 'i_dark', .03), box('table foot', (1., 4.6, .7), (t, 11, .37), 'i_wood', .02), boxes('table line', [(t-1.42, t+1.42, 7.62, 7.64, .797, .80), (t-1.42, t+1.42, 14.36, 14.38, .797, .80)], 'i_line')]
    screen('incident_table', [(t-1.25, 7.9, .803), (t+1.25, 7.9, .803), (t+1.25, 14.1, .803), (t-1.25, 14.1, .803)], power=.8)
    X = IX-.06; screen('incident_a', [(X, 15.4, 1.0), (X, 6.6, 1.0), (X, 6.6, 3.3), (X, 15.4, 3.3)]); o.append(bx('frame a', X+.005, X+.05, 6.5, 15.5, .9, 3.4, 'i_dark'))
    Y = IY-.06; screen('incident_b', [(25.2, Y, 1.0), (34.8, Y, 1.0), (34.8, Y, 3.3), (25.2, Y, 3.3)]); o.append(bx('frame b', 25.1, 34.9, Y+.005, Y+.05, .9, 3.4, 'i_dark')); o.append(bx('rug', 26.2, 33.6, 5.4, 16.6, .001, .014, 'i_carpet')); o.append(bx('sideboard', 32.2, 36.2, .7, 1.2, 0, .85, 'i_wood', .01))
    # incident room: wood wall with lockers for sealed data recorders, chairs come from the page (places in src/ops-plan.js)
    o += [boxes('ir slats', [(IX-.09, IX-.02, v, v+.09, .1, 3.5) for v in np.arange(.8, 6.3, .18)]+[(IX-.09, IX-.02, v, v+.09, .1, 3.5) for v in np.arange(15.8, 20.5, .18)], 'i_slat'), boxes('lockers', [(24.0+k*.92, 24.0+k*.92+.88, .62, 1.12, .12+n*.62, .12+n*.62+.58) for k in range(8) for n in range(4)], 'i_metal'), boxes('locker base', [(23.9, 31.5, .6, 1.16, 0, .1), (23.9, 31.5, .6, 1.16, 2.6, 2.66)], 'i_dark'),
          boxes('locker light', [(24.0+k*.92+.7, 24.0+k*.92+.8, 1.12, 1.126, .12+n*.62+.47, .12+n*.62+.5) for k in range(8) for n in range(4)], 'i_line'), boxes('locker handle', [(24.0+k*.92+.1, 24.0+k*.92+.3, 1.12, 1.15, .12+n*.62+.1, .12+n*.62+.13) for k in range(8) for n in range(4)], 'i_dark'),
          boxes('acoustic', [(23.6+k*2.3, 25.7+k*2.3, 1.6+n*3.1, 4.4+n*3.1, 3.52, 3.6) for k in range(6) for n in range(6)]+[(-25.7-k*2.3, -23.6-k*2.3, 1.6+n*3.1, 4.4+n*3.1, 3.52, 3.6) for k in range(6) for n in range(6)], 'i_carpet')]
    o += [boxes('sr slats', [(-IX+.02, -IX+.09, v, v+.09, .1, 3.5) for v in np.arange(.8, 4.1, .18)]+[(-IX+.02, -IX+.09, v, v+.09, .1, 3.5) for v in np.arange(18., 20.5, .18)]+[(v, v+.09, IY-.09, IY-.02, .1, 3.5) for v in np.arange(-24.8, -23., .18)]+[(v, v+.09, IY-.09, IY-.02, .1, 3.5) for v in np.arange(23.2, 25., .18)], 'i_slat')]
    # scenario room, west: round table for the replay, wall of cards
    q = (-30., 11.); o += [B.lathe('holo', [(0, 0), (1.5, 0), (1.55, .05), (1.3, .5), (1.9, .78), (1.95, .84), (1.9, .88), (1.72, .88), (1.7, .86), (0, .86)], 'i_dark', 72, 'z', (*q, 0)), B.lathe('holo line', [(1.86, .884), (1.9, .89), (1.86, .896), (1.82, .89), (1.86, .884)], 'i_line', 72, 'z', (*q, 0))]
    n = 64; V = [(q[0], q[1], .872)]+[(q[0]+1.7*cos(2*pi*i/n), q[1]+1.7*sin(2*pi*i/n), .872) for i in range(n)]; screen('scenario_top', V, ([(0, 1+i, 1+(i+1) % n) for i in range(n)], [(.5, .5)]+[(.5+.5*cos(2*pi*i/n), .5+.5*sin(2*pi*i/n)) for i in range(n)]), .8)
    screen('scenario_wall', [(-X, 4.4, .9), (-X, 17.6, .9), (-X, 17.6, 3.4), (-X, 4.4, 3.4)]); o.append(bx('frame c', -X-.05, -X-.005, 4.3, 17.7, .8, 3.5, 'i_dark')); screen('scenario_b', [(-34.8, Y, 1.0), (-25.2, Y, 1.0), (-25.2, Y, 3.3), (-34.8, Y, 3.3)]); o.append(bx('frame d', -34.9, -25.1, Y+.005, Y+.05, .9, 3.4, 'i_dark')); o.append(B.lathe('rug2', [(0, .012), (3.6, .012), (3.6, 0), (0, 0)], 'i_carpet', 64, 'z', (*q, 0)))
    # bench along the glass of the scenario room
    o += [box('bench', (.6, 7.5, .12), (-24, 12, .45), 'i_seat', .05), box('bench foot', (.4, 7., .4), (-24, 12, .2), 'i_wood', .01)]
    # workshop, west south: bench, tool wall, stand; training room, east south
    o += [box('work bench', (.85, 5.6, .06), (-36.6, -4, .92), 'i_wood', .01), boxes('work legs', [(-37.0, -36.2, v-.05, v+.05, 0, .9) for v in (-6.6, -4, -1.4)], 'i_metal'), bx('tool wall', -37.6, -37.55, -6.6, -1.4, 1.3, 2.9, 'i_metal')]
    tools = []; rg = np.random.default_rng(5)
    for v in np.arange(-6.4, -1.5, .28):
        for z in (1.6, 2.1, 2.55): tools.append((-37.55, -37.5, v, v+rg.uniform(.05, .2), z, z+rg.uniform(.1, .32)))
    o += [boxes('tools', tools, 'i_yellow'), boxes('mark', [(-33.8, -26.2, v-.04, v+.04, .002, .006) for v in (-6.9, -1.0)]+[(u-.04, u+.04, -6.9, -1.0, .002, .006) for u in (-33.8, -26.2)], 'i_yellow'), box('cabinet', (.6, 3.2, 1.5), (-23.6, -4, .75), 'i_red', .02)]
    screen('train', [(X, -1.6, 1.0), (X, -7.4, 1.0), (X, -7.4, 3.2), (X, -1.6, 3.2)]); o.append(bx('frame e', X+.005, X+.05, -7.5, -1.5, .9, 3.3, 'i_dark'))
    # entrance: counter, lounge, stands for the exhibits, law wall
    o += [B.prism('counter', [(8, -14.4), (14, -14.4), (14.6, -13.2), (13.8, -13.2), (13.5, -13.7), (8.5, -13.7), (8.2, -13.2), (7.4, -13.2)], 'z', 0, 1.02, 'i_wood', .02), B.prism('counter top', [(7.9, -14.55), (14.1, -14.55), (14.8, -13.1), (13.7, -13.1), (13.4, -13.6), (8.6, -13.6), (8.3, -13.1), (7.2, -13.1)], 'z', 1.02, 1.07, 'i_white', .01), boxes('counter line', [(8, 14, -14.43, -14.405, .1, .14)], 'i_line')]
    for x in (-11, -17.5): o += [B.lathe('stand', [(0, 0), (1.05, 0), (1.05, .16), (1., .2), (0, .2)], 'i_white', 64, 'z', (x, -14.2, 0)), B.lathe('stand line', [(1.052, .05), (1.06, .06), (1.052, .07)], 'i_line', 64, 'z', (x, -14.2, 0))]
    for x in (20, 22.6, 25.2): o += [box('sofa', (2.2, .85, .4), (x, -11.4, .22), 'i_seat', .08), box('sofa back', (2.2, .25, .5), (x, -11., .62), 'i_seat', .08)]
    o.append(B.lathe('small table', [(0, 0), (.25, 0), (.25, .02), (.04, .03), (.04, .4), (.5, .41), (.5, .44), (0, .44)], 'i_wood', 40, 'z', (21.4, -13, 0)))
    screen('law', [(-7.4, -8.72, 2.0), (7.4, -8.72, 2.0), (7.4, -8.72, 7.4), (-7.4, -8.72, 7.4)]); o += [bx('law back', -7.6, 7.6, -8.7, -8.45, 1.85, 7.55, 'i_dark'), bx('law wall', -9.4, 9.4, -8.45, -8.3, 1.06, 9., 'i_wall')]
    # plants
    rng = np.random.default_rng(9); V, F = [], []; pots = []
    for x, yv in ((-20.9, 19.2), (20.9, 19.2), (-21, -10.4), (17.2, -10.2), (36.6, 1.4), (-36.6, 19.8), (36.6, 19.8), (-29, -10.2), (29.6, -10.4), (6.3, -13.4)):
        pots.append(B.lathe('pot', [(0, 0), (.2, 0), (.27, .5), (.25, .5), (.23, .46), (0, .46)], 'i_white', 28, 'z', (x, yv, 0)))
        for _ in range(44):
            a, l, s = rng.uniform(0, 2*pi), rng.uniform(.6, 1.15), rng.uniform(.25, .8); p0 = np.array([x+.06*cos(a), yv+.06*sin(a), .46]); prev = None
            for k in range(6): u = k/5; c = p0+np.array([cos(a)*s*u**1.3, sin(a)*s*u**1.3, l*1.5*u*(1-.42*u)]); w_ = .055*math.sin(pi*min(.97, .12+.85*u)); n_ = np.array([-sin(a), cos(a), 0])*w_; V += [tuple(c-n_), tuple(c+n_)]
            k0 = len(V)-12; F += [(k0+2*i, k0+2*i+1, k0+2*i+3, k0+2*i+2) for i in range(5)]
    o += pots+[B.obj('leaves', V, F, 'i_leaf', 60)]
    return o
def desk():
    """desk with three screens and a touch panel; the operator sits at -y and looks to +y"""
    o = []; w = 1.24
    top = [(-w, .42), (-w, -.12), (-.95, -.3), (-.5, -.2), (0, -.16), (.5, -.2), (.95, -.3), (w, -.12), (w, .42)]
    o += [B.prism('top', top, 'z', .715, .75, 'd_top', .008), box('panel', (2.36, .03, .62), (0, .36, .38), 'd_side', .005), box('legl', (.05, .5, .7), (-1.16, .12, .36), 'd_side', .008), box('legr', (.05, .5, .7), (1.16, .12, .36), 'd_side', .008), box('line', (2.3, .012, .014), (0, .379, .66), 'd_line', 0.), box('rail', (2.1, .05, .05), (0, .33, .79), 'd_metal', .01)]
    def monitor(x, y, z, a, sw, sh, tilt=.06):
        R = B.Matrix.Rotation(a, 3, 'Z') @ B.Matrix.Rotation(-tilt, 3, 'X'); b = B.rbox('mon', (sw+.018, .028, sh+.018), (0, 0, 0), 'd_dark', .006, 2); b.data.transform(B.Matrix.Translation((x, y, z)) @ R.to_4x4()); arm = box('arm', (.05, .05, z-.76), (x*.96, .33, (z+.76)/2-.02), 'd_metal', .01)
        P = [B.Vector((x, y, z))+R @ B.Vector((u*sw/2, -.0148, v*sh/2)) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; return [b, arm], P
    SC = []; parts = [(-.84, .16, 1.08, .52, .66, .40, (0, .5, .33, 1)), (0, .27, 1.08, 0., .98, .42, (.33, .5, .67, 1)), (.84, .16, 1.08, -.52, .66, .40, (.67, .5, 1, 1)), (0, .31, 1.44, 0., .98, .26, (.25, 0, .75, .5))]
    V, F, UV = [], [], []
    for x, y, z, a, sw, sh, (u0, v0, u1, v1) in parts: m, P = monitor(x, y, z, a, sw, sh, .06 if z < 1.3 else -.18); o += m; k = len(V); V += P; F.append((k, k+1, k+2, k+3)); UV += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    k = len(V); V += [B.Vector(p) for p in ((.36, -.12, .764), (.74, -.17, .764), (.74, .03, .80), (.36, .08, .80))]; F.append((k, k+1, k+2, k+3)); UV += [(.75, 0), (1, 0), (1, .5), (.75, .5)]; o.append(box('touch', (.42, .24, .012), (.55, -.045, .772), 'd_dark', .004, ('X', .17)))
    s = B.obj('desk_screen', V, F, 'd_screen', 0); l = s.data.uv_layers.new(name='UVMap')
    for p in s.data.polygons:
        for q in p.loop_indices: l.data[q].uv = UV[s.data.loops[q].vertex_index]
    keys = [(x-.0075, x+.0075, y-.0075, y+.0075, .765, .772) for x in np.arange(-.2, .2, .019) for y in np.arange(-.14, -.04, .019)]
    o += [box('kb', (.42, .13, .014), (0, -.09, .758), 'd_dark', .004), boxes('keys', keys, 'd_side'), box('mouse', (.06, .1, .03), (.28, -.09, .765), 'd_dark', .013), B.lathe('mug', [(0, .752), (.036, .752), (.04, .84), (.036, .84), (.033, .76), (0, .76)], 'd_mug', 28, 'z', (-.62, .02, 0)), B.lathe('stopb', [(0, .752), (.05, .752), (.05, .775), (0, .775)], 'd_yellow', 28, 'z', (-.36, -.04, 0)), B.lathe('stop', [(0, .8), (.024, .8), (.032, .79), (.02, .775), (0, .775)], 'd_red', 28, 'z', (-.36, -.04, 0))]
    hs = B.tube('headset', [(-.95, .1+.075*cos(t), .92+.09*sin(t)) for t in np.linspace(-.3, pi+.3, 16)], .008, 'd_dark', 8); o += [hs, box('hs1', (.05, .03, .07), (-.95, .172, .89), 'd_dark', .012), box('hs2', (.05, .03, .07), (-.95, .028, .89), 'd_dark', .012), box('hsfoot', (.03, .03, .16), (-.95, .1, .83), 'd_metal', .005)]
    lamp = B.tube('lamp', B.bend([(1.05, .3, .75), (1.05, .3, 1.25), (.86, .12, 1.36)], .06), .009, 'd_metal', 8); o += [lamp, box('lamphead', (.2, .035, .012), (.84, .1, 1.355), 'd_line', .003)]
    d = B.join('desk', o); c = []
    c += [B.lathe('hub', [(0, .06), (.035, .06), (.035, .28), (.028, .28), (.028, .42), (0, .42)], 'd_metal', 20, 'z', (0, -.62, 0))]
    for i in range(5): a = i*2*pi/5+.3; c += [B.tube('leg', [(0, -.62, .1), (.18*cos(a), -.62+.18*sin(a), .1), (.31*cos(a), -.62+.31*sin(a), .075)], [.024, .02, .014], 'd_metal', 8), B.lathe('cast', [(0, -.02), (.028, -.02), (.028, .02), (0, .02)], 'd_dark', 14, 'x', (.31*cos(a), -.62+.31*sin(a), .03))]
    c += [box('seat', (.54, .52, .1), (0, -.6, .47), 'd_seat', .045), box('back', (.5, .1, .62), (0, -.87, .86), 'd_seat', .045, ('X', .12)), box('head', (.3, .08, .18), (0, -.935, 1.29), 'd_seat', .038, ('X', .12)), box('spine', (.09, .05, .7), (0, -.93, .74), 'd_dark', .02, ('X', .12))]
    for s_ in (-1, 1): c += [box('armpost', (.03, .05, .22), (s_*.3, -.66, .58), 'd_dark', .01), box('armrest', (.08, .27, .035), (s_*.3, -.6, .70), 'd_dark', .015)]
    ch = B.join('chair', c); return d, s, ch
def light_bake(objs, size, samples):
    """light of the lamps on the surfaces without their colour, one picture for the whole inside"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 5; sc.cycles.sample_clamp_indirect = 6
    img = bpy.data.images.new('light', size, size, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True); u = o.data.uv_layers.get('light') or o.data.uv_layers.new(name='light'); u.active = True; u.active_render = True
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0012, area_weight=0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    for m in {m for o in objs for m in o.data.materials}: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'light'; m.node_tree.nodes.active = n
    sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = .25
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3); a = np.empty(size*size*4, np.float32); img.pixels.foreach_get(a); return a.reshape(size, size, 4)[..., :3]
if __name__ == '__main__':
    pics = [a for a in args if a.startswith('+')]
    for n, c, r, m in (('d_top', '#6b4a2e', .5, 0), ('d_side', '#30363b', .55, .2), ('d_metal', '#9aa0a4', .3, .9), ('d_dark', '#101315', .45, .1), ('d_seat', '#2d363d', .85, 0), ('d_mug', '#e8e8e6', .3, 0), ('d_red', '#c4201a', .35, 0), ('d_yellow', '#d8b01a', .45, 0)): M(n, c, r, m)
    M('d_line', '#ffffff', .4, emit='#64ffe0', power=3.); M('d_screen', '#0a1418', .2, emit='#4a8894', power=1.)
    import time; T0 = time.time(); X = outside(); Y = yard(); I = inside(); of = lambda L, *n: [o for o in L if o.data.materials[0].name in n]; no = lambda L, *n: [o for o in L if o.data.materials[0].name not in n]; GL = ('i_led', 'i_line', 'i_cool')
    xg, xo, ig, il, io_ = of(X, 'x_glass'), no(X, 'x_glass'), of(I, 'i_glass'), of(I, *GL), no(I, 'i_glass', *GL); XG, XO, YO, IG, IL, IO = B.join('glass front', xg), B.join('outside', xo), B.join('yard', Y), B.join('glass inside', ig), B.join('lights inside', il), B.join('inside', io_); print('triangles', {o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in (XO, XG, YO, IG, IL, IO)})
    D, S, CH = desk(); print('desk', sum(len(p.vertices)-2 for o in (D, S, CH) for p in o.data.polygons)); copies = []
    for x, y, z, a in seats():
        for src in (D, S, CH): q = src.copy(); bpy.context.scene.collection.objects.link(q); q.location = (x, y, z); q.rotation_euler = (0, 0, a); copies.append(q)
    for x, y, a in chairs(): q = CH.copy(); bpy.context.scene.collection.objects.link(q); q.location = (x+.62*-sin(a)*0, y, 0); q.rotation_euler = (0, 0, a); copies.append(q)
    for o in (D, S, CH): o.hide_render = True
    print('built', round(time.time()-T0))
    B.bpy.context.view_layer.update()
    for p in pics:
        name = p[1:]; hide = name in ('front', 'yard')
        eye, look, lens, ev = {'front': ((-52, -78, 13), (2, -18, 4.5), 30, 0), 'yard': ((40, -72, 5.5), (-8, -40, 3), 24, 0), 'control': ((-13, -6.4, 5.6), (3, 14, 3.0), 18, .4), 'row': ((-10.5, 5.2, 2.3), (6, 14, 3.2), 22, .4), 'incident': ((23.6, 2.0, 2.5), (33, 14, 1.4), 20, .4), 'scenario': ((-23.6, 2.0, 2.5), (-33, 14, 1.3), 20, .4), 'lobby': ((14, -19.5, 2.2), (-6, -8.5, 3.4), 19, .4), 'desk': ((1.6, 5.4, 1.9), (0, 8.2, 1.0), 32, .4)}[name]
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.resolution_x, sc.render.resolution_y = 960, 540; sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = ev; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9 if hide else .3
        made = []
        if hide: l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4; l.angle = .01; q = bpy.data.objects.new('sun', l); sc.collection.objects.link(q); q.rotation_euler = (.8, .2, -.6); g = quads('ground', [[(-90, -95, -.02), (90, -95, -.02), (90, 60, -.02), (-90, 60, -.02)]], 'x_pave'); made += [q, g]
        c = bpy.data.cameras.new('cam'); c.lens = lens; k = bpy.data.objects.new('cam', c); sc.collection.objects.link(k); k.location = eye; k.rotation_euler = (B.Vector(look)-B.Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = k; sc.render.filepath = os.path.join(out, f'hall-{name}.png'); bpy.ops.render.render(write_still=True)
        for m in made: bpy.data.objects.remove(m)
    if '--bake' in args:
        i = args.index('--bake'); size, samples = int(args[i+1]), int(args[i+2]); a = light_bake([IO], size, samples); np.save(os.path.join(out, 'light.npy'), a); print('light', a.min(), a.max(), a.mean())
        for m in IO.data.materials: m.node_tree.nodes.remove(m.node_tree.nodes['light'])
        for q in copies: bpy.data.objects.remove(q)
        keep = [XO, XG, YO, IG, IL, IO, *SCREEN.values()]
        def save(objs, name):
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs: o.hide_render = False; o.select_set(True)
            bpy.ops.export_scene.gltf(filepath=os.path.join(out, name), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_tangents=False, export_animations=False)
        save(keep, 'ops-hall-raw.glb'); save([D, S, CH], 'ops-desk-raw.glb')
