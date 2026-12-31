"""TanitTaxi: the robotaxi of the operation center. Own design, own work. Run:
  blender -b --factory-startup -P tools/ops-taxi.py -- <out folder> [--picture] [--low] [--open]
4.70 x 1.96 x 2.02 m, wheelbase 3.10 m, four seats face to face, no steering wheel, two sliding doors on each side.
Axes: x forward, y left, z up. Moving parts: door_l1, door_l2, door_r1, door_r2 (out 7 cm, then along x), wheel_fl, fr, rl, rr. Lights: front, drl, rear, brake, ind_l, ind_r, ads (turquoise), cabin, sign."""
import sys, os, math, importlib.util, numpy as np, bpy
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('shape', os.path.join(HERE, 'ops-shape.py')); S = importlib.util.module_from_spec(sp); sp.loader.exec_module(S)
arg = sys.argv[sys.argv.index('--')+1:]; OUT = arg[0]; PIC, LOW, OPEN = '--picture' in arg, '--low' in arg, '--open' in arg; q = .34 if LOW else 1; N = lambda n: max(4, int(n*q)//2*2)
S.clear(); M = S.material
M('paint', '#e9edee', .22, .0, coat=1); M('lower', '#23282d', .5); M('accent', '#0f8f86', .3, 0, coat=.8); M('dark', '#14171a', .45); M('glass', '#0b1214', .03, 0, alpha=.34); M('black', '#040506', .12); M('chrome', '#b9bec4', .22, 1.); M('rubber', '#131518', .85); M('rim', '#7d848a', .3, 1.)
M('front', '#ffffff', .2, emit='#ffffff', power=5); M('drl', '#ffffff', .2, emit='#eaf6ff', power=3); M('rear', '#3a0508', .25, emit='#ff1e28', power=1.6); M('brake', '#3a0508', .25, emit='#ff1e28', power=.3); M('ind', '#3a2203', .3, emit='#ff9a1a', power=.2); M('ads', '#06302d', .3, emit='#14e0cc', power=3); M('cabin', '#fff4e2', .4, emit='#ffe9c8', power=1.6); M('screen', '#06141a', .2, emit='#2bb7c9', power=.6); M('sign', '#06302d', .3, emit='#d8fffa', power=2.5)
M('seat', '#3c4a50', .8); M('seat2', '#c9c2b4', .8); M('floor', '#4a4f52', .85); M('lining', '#d6d8d6', .7); M('yellow', '#f0b41c', .45); M('red', '#c81e1e', .4); M('white', '#f4f6f6', .4)
def curve(zs, vs):
    zs, vs = np.array(zs, float), np.array(vs, float); h = np.diff(zs); d = np.diff(vs)/h; m = np.zeros(len(zs)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(zs)-1): m[i] = 0 if d[i-1]*d[i] <= 0 else 3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i])
    def f(z):
        z = min(max(z, zs[0]), zs[-1]); i = min(len(h)-1, max(0, int(np.searchsorted(zs, z)-1))); t = (z-zs[i])/h[i]; return float((2*t**3-3*t*t+1)*vs[i]+(t**3-2*t*t+t)*h[i]*m[i]+(-2*t**3+3*t*t)*vs[i+1]+(t**3-t*t)*h[i]*m[i+1])
    return f
Z0, ZB, ZG, ZR, ZT = .215, .90, .94, 1.70, 1.90                                 # floor of the skin, belt, glass from, glass to, top
f = curve([Z0, .40, .62, .90, 1.30, 1.70, 1.82, ZT], [2.24, 2.325, 2.35, 2.325, 2.20, 1.985, 1.86, 1.66])
B = S.Body(f, f, curve([Z0, .40, .66, .90, 1.30, 1.70, 1.82, ZT], [.925, .965, .980, .975, .945, .895, .845, .74]), curve([Z0, .6, 1., 1.7, ZT], [6.4, 6.6, 6.4, 5.6, 4.8]), 900)
root = S.empty('TanitTaxi'); G = {}
def add(o, k='body'): G.setdefault(k, []).extend(o if isinstance(o, list) else [o]); return o
u_ = lambda x, z, s: B.x_to_u(x, z, s > 0)
DX, GAP = .735, .006; DZ0, DZ1 = .300, 1.742                                     # doors: half width of the opening (two leaves), heights
# ---------------------------------------------------------------- skin without the doors, in bands
nz = lambda a, b, n: list(np.linspace(a, b, max(2, N(n))))
def round_x(z, r=.07): d = max(0, DZ0+r-z, z-(DZ1-r)); return DX-r+math.sqrt(max(0, r*r-d*d))
def band(name, rows, mat, thick=.028, parts=((1, -1),), door=True, nu=70, off=0.):
    out = []
    for end in (1, -1):                                                          # front half and rear half, from door to door
        if end > 0: L, R = (lambda z: u_(round_x(z)+GAP if door else 0, z, 1)), (lambda z: u_(round_x(z)+GAP if door else 0, z, -1))
        else: L, R = (lambda z: 2*B.half(z)+u_(-(round_x(z)+GAP if door else 0), z, -1)), (lambda z: u_(-(round_x(z)+GAP if door else 0), z, 1))
        out.append(B.patch(name, rows, L, R, mat, N(nu) if not LOW else 34, off, thick, 40))
    return out
corner = [DZ0+.07*(1-math.cos(t)) for t in np.linspace(0, np.pi/2, 6 if not LOW else 3)]; top = [DZ1-.07*(1-math.cos(t)) for t in np.linspace(np.pi/2, 0, 6 if not LOW else 3)]
sill = band('sill', nz(Z0, DZ0, 6), 'lower', door=False); low1 = band('low1', corner+nz(.38, .42, 3), 'lower'); low2 = band('low2', nz(.42, ZB, 18), 'paint')
arches = []
for x in (1.55, -1.55): arches.append(S.lathe('arch', [(0, -1.4), (.405, -1.4), (.405, 1.4), (0, 1.4)], 'dark', 64 if not LOW else 28, 'y', (x, 0, .355), 0))
low = [S.cut(o, arches, True) for o in sill+low1+low2]; add(low)
for a in arches: bpy.data.objects.remove(a)
for x in (1.55, -1.55):
    for s in (1, -1):
        t = np.linspace(-.42, math.pi+.42, 34 if not LOW else 14); V = []; r = .405
        for a in t:
            for y in (.985, .955, .60): V.append((x+r*math.cos(a), s*min(y, B.b(max(Z0, .355+r*math.sin(a)))-.004 if y > .9 else y), .355+r*math.sin(a)))
        m = 3; F = [(i*m+j, i*m+j+1, (i+1)*m+j+1, (i+1)*m+j) for i in range(len(t)-1) for j in range(2)]; F += [f_[::-1] for f_ in F]; add(S.obj('well', V, F, 'dark', 40)); W_ = [(x+r*math.cos(a), s*.60, .355+r*math.sin(a)) for a in t]; w_ = tuple(range(len(W_))); add(S.obj('wellin', W_, [w_, w_[::-1]], 'dark', 0))
        lip = []
        for a in np.linspace(-.36, math.pi+.36, 40 if not LOW else 16): z = .355+.418*math.sin(a); lip.append((x+.418*math.cos(a), s*(B.b(max(Z0, z))+.004), z))
        add(S.tube('lip', lip, .016, 'lower', 8 if not LOW else 5))
add(band('belt', nz(ZB, ZG, 3), 'black'));  add(band('glassband', nz(ZG, ZR, 14), 'glass', .006, off=-.006), 'glass'); add(band('header', nz(ZR, DZ1-.07, 2)[:1]+top, 'black')); hd = band('header2', nz(DZ1, 1.80, 4), 'black', door=False); add(hd)
rows = nz(1.80, ZT, 8); add(B.ring('roof', rows, 'paint', N(220), cap=[(.965, ZT+.018), (.90, ZT+.038), (.78, ZT+.055), (.6, ZT+.068), (.35, ZT+.076)], smooth=45))
# black pillars behind the glass at the corners and beside the doors
for s in (1, -1):
    for e in (1, -1):
        for x0, x1 in ((DX+.008, DX+.085), (1.60, 1.70)):
            z_ = nz(ZG-.004, ZR+.004, 8); add(B.patch('pillar', z_, (lambda z: max(u_(e*x0, z, s), u_(e*x1, z, s))), (lambda z: min(u_(e*x0, z, s), u_(e*x1, z, s))), 'black', 6, -.013, .03))
# floor plate, underbody
pl = [(x, y) for x, y in zip(*B.loop(Z0)[:2])][::(12 if not LOW else 36)]; add(S.prism('under', [(x*.985, y*.985) for x, y in pl[:-1]], 'z', .185, Z0+.004, 'dark')); add(S.rbox('battery', (2.1, 1.5, .13), (0, 0, .255), 'dark', .03, 2)); add(S.rbox('floorplate', (3.3, 1.74, .03), (0, 0, .345), 'floor', .01, 1))
for s in (1, -1): add(S.rbox('step', (1.46, .10, .012), (0, s*.905, .352), 'chrome', .004, 2)); add(S.rbox('stepline', (1.40, .02, .004), (0, s*.930, .3595), 'yellow', .001, 1))
# cover over the luggage behind the benches
for e in (1, -1):
    P = [(x*.985, y*.975) for x, y in zip(*B.loop(.93)[:2]) if x*e > 1.60][::(10 if not LOW else 30)]; P = sorted(P, key=lambda p: math.atan2(p[1], (p[0]-e*1.6)*e+.01)); add(S.prism('cover', P, 'z', .905, .925, 'lower'))
# ---------------------------------------------------------------- doors: two leaves on each side
for s, side in ((1, 'l'), (-1, 'r')):
    for e, no in ((1, 1), (-1, 2)):
        d = []; lim = lambda z: round_x(z)
        def leaf(rows, mat, thick, a=0., b=0., nu=22, off=0., z0=None):
            A_ = lambda z: u_(e*(.004+a), z, s); C_ = lambda z: u_(e*(lim(z)-b), z, s); return B.patch('leaf', rows, lambda z: max(A_(z), C_(z)), lambda z: min(A_(z), C_(z)), mat, N(nu), off, thick)
        d.append(leaf([z for z in corner]+nz(.38, .42, 2), 'lower', .035)); d.append(leaf(nz(.42, ZB, 16), 'paint', .035)); d.append(leaf(nz(ZB, ZG, 2), 'black', .035)); d.append(leaf(nz(ZG, ZR, 10), 'glass', .006, .03, .035, 14, -.004)); d.append(leaf(nz(ZG, ZR, 8), 'black', .03, 0, .705, 3)); d.append(leaf(nz(ZG, ZR, 8), 'black', .03, .700, 0, 3)); d.append(leaf([ZR]+top, 'black', .035))
        d.append(S.rbox('grip', (.018, .030, .30), (e*.075, s*(B.b(1.05)-.045), 1.10), 'yellow', .008, 2)); d.append(S.rbox('seal', (.010, .03, 1.30), (e*.004, s*(B.b(1.)-.028), 1.02), 'dark', .004, 1))
        if e > 0: u0 = lambda z: u_(.13, z, s); d.append(B.patch('btn', nz(.985, 1.045, 5), lambda z: u0(z)+math.sqrt(max(1e-6, .03**2-(z-1.015)**2)), lambda z: u0(z)-math.sqrt(max(1e-6, .03**2-(z-1.015)**2)), 'ads', 8, .003, .004))
        o = S.join(f'door_{side}{no}', d, root)
        if OPEN: o.location = (e*.70, s*.075, 0)
# ---------------------------------------------------------------- lights and face
def lamp(name, mat, x_end, z0, z1, w, uc=0., r=None, off=.004, nu=40, mat2=None):
    r = r or (z1-z0)*.49; rows, h = S.rounded(z0, z1, w, r, 5 if not LOW else 3); return B.patch(name, rows, lambda z: uc+h(z), lambda z: uc-h(z), mat, N(nu), off, .012)
hb = B.half(.75)
add([lamp('facef', 'black', 1, .66, .865, .90, 0, .06, .003, 90), lamp('facer', 'black', -1, .66, .865, .90, hb, .06, .003, 90)])
def group(name, objs): S.join(name, objs, root)
group('drl', [lamp('d', 'drl', 1, .828, .844, .84, 0, None, .006, 80)]+[lamp('d', 'drl', 1, .700, .828, .008, s*.832, .007, .006, 4) for s in (1, -1)])
group('front', [lamp('h', 'front', 1, .722, .792, .052, s*(.70+i*0-.125*i), .02, .006, 12) for s in (1, -1) for i in range(2)])
group('rear', [lamp('r', 'rear', -1, .828, .844, .84, hb, None, .006, 80)]+[lamp('r', 'rear', -1, .700, .828, .008, hb+s*.832, .007, .006, 4) for s in (1, -1)])
group('brake', [lamp('b', 'brake', -1, .722, .792, .115, hb+s*.64, .02, .006, 20) for s in (1, -1)])
for s, n in ((1, 'ind_l'), (-1, 'ind_r')): group(n, [lamp('i', 'ind', 1, .690, .708, .115, s*.64, None, .006, 20), lamp('i', 'ind', 1, .690, .708, .115, hb-s*.64, None, .006, 20), lamp('i', 'ind', 1, .640, .656, .05, u_(1.02, .648, s), None, .004, 10)])
group('ads', [lamp('a', 'ads', 1, .765, .780, .075, u, None, .007, 12) for u in (0, hb)]+[lamp('a', 'ads', 1, 1.758, 1.768, .30, u, None, .004, 30) for u in (B.half(1.76), 0)])
for e, t in ((1, 'TT 26'), (-1, 'TT 26')):
    x = e*(B.f(.50)+.004); add(S.rbox('plate', (.008, .52, .11), (x, 0, .50), 'white', .008, 2)); R = ((0, 0, 1), (1, 0, 0), (0, 1, 0)) if e > 0 else ((0, 0, -1), (-1, 0, 0), (0, 1, 0)); add(S.text('pt', 'TT 2026', .085, (x+e*.0045, 0, .50), R, 'dark', .0006))
    add(S.rbox('radar', (.012, .20, .06), (e*(B.f(.40)+.002), 0, .385), 'black', .01, 2))
# ---------------------------------------------------------------- sensors: four corner pods on the roof, two side pods, one roof bar
def pod(x, y):
    o = [S.lathe('p', [(.098, 0), (.104, .012), (.104, .030), (.098, .038)], 'lower', N(40), 'z', (x, y, 0)), S.lathe('p', [(.092, .038), (.092, .100), (.086, .106)], 'black', N(40), 'z', (x, y, 0)), S.lathe('p', [(.098, .104), (.098, .118), (.088, .130), (.05, .138), (0, .140)], 'paint', N(40), 'z', (x, y, 0)), S.lathe('p', [(.0925, .044), (.0932, .050), (.0925, .056)], 'ads', N(40), 'z', (x, y, 0))]
    return o
for x in (1.60, -1.60):
    for y in (.60, -.60):
        P = pod(x, y); z = 1.874
        for o in P: o.data.transform(Matrix.Translation((0, 0, z)))
        add(P)
        for a in (0, math.pi/2*(1 if y > 0 else -1)): d = (math.cos(a)*(1 if x > 0 else -1), math.sin(a), 0); c = S.lathe('c', [(0, .010), (.012, .009), (.014, .004), (.020, .004), (.022, -.004)], 'chrome' if 0 else 'black', N(20), 'x'); c.data.transform(Matrix.Translation((x+d[0]*.100, y+d[1]*.100, z+.020)) @ Vector(d).to_track_quat('X', 'Z').to_matrix().to_4x4()); add(c)
for s in (1, -1):
    for x in (2.10, -2.10): o = S.rbox('sp', (.13, .07, .10), (x, s*(B.at(u_(x, .56, s), .56)[0][1]*s+.012), .56), 'black', .03, 3); add(o); add(S.lathe('sc', [(0, .012), (.014, .010), (.018, .002), (.024, .002), (.026, -.006)], 'chrome', N(20), 'y', (0, 0, 0))); k = G['body'][-1]; k.data.transform(Matrix.Translation((x, s*(abs(o.data.vertices[0].co.y)+.0 if 0 else B.at(u_(x, .56, s), .56)[0][1]*s+.046), .56)) @ (Matrix() if s > 0 else Matrix.Rotation(math.pi, 4, 'X')))
add(S.prism('fin', [(-.13, 0), (.10, 0), (.03, .055), (-.10, .075)], 'y', -.012, .012, 'paint', .006)); G['body'][-1].data.transform(Matrix.Translation((-.6, 0, ZT+.066)))
add(S.rbox('signbox', (.10, .52, .11), (0, 0, ZT+.118), 'black', .03, 4)); group('sign', [S.text('s', 'TanitTaxi', .088, (.0515, 0, ZT+.118), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), 'sign', .0006), S.text('s', 'TanitTaxi', .088, (-.0515, 0, ZT+.118), ((0, 0, -1), (-1, 0, 0), (0, 1, 0)), 'sign', .0006)])
# name and line on the side, sign of Tanit
for s in (1, -1):
    R = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))) if s > 0 else Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    for e in (1, -1):
        x = e*1.18*-s if 0 else e*1.0
    for z0, z1, x0, x1, m in ((.455, .470, DX+.03, 1.10, 'accent'), (.455, .470, -1.10, -DX-.03, 'accent')):
        add(B.patch('ln', nz(z0, z1, 3), lambda z: max(u_(x0, z, s), u_(x1, z, s)), lambda z: min(u_(x0, z, s), u_(x1, z, s)), m, 12, .0015, .003))
    y = s*(B.b(.62)+.0005); cx = -.40*s
# ---------------------------------------------------------------- cabin: two benches face to face, belts, screens, light
def bench(e):
    x = e*1.30; o = []
    for y in (.40, -.40):
        o.append(S.rbox('cushion', (.50, .56, .13), (x-e*.18, y, .735), 'seat', .05, 4)); o.append(S.rbox('front', (.10, .56, .10), (x-e*.385, y, .725), 'seat', .045, 4))
        k = S.rbox('back', (.13, .56, .62), (0, 0, 0), 'seat', .05, 4); k.data.transform(Matrix.Translation((x+e*.105, y, 1.065)) @ Matrix.Rotation(e*.20, 4, 'Y')); o.append(k)
        for d in (-.215, .215): k = S.rbox('side', (.10, .10, .56), (0, 0, 0), 'seat2', .045, 3); k.data.transform(Matrix.Translation((x+e*.075, y+d, 1.05)) @ Matrix.Rotation(e*.20, 4, 'Y')); o.append(k)
        k = S.rbox('head', (.09, .27, .17), (0, 0, 0), 'seat2', .04, 4); k.data.transform(Matrix.Translation((x+e*.185, y, 1.455)) @ Matrix.Rotation(e*.12, 4, 'Y')); o.append(k)
        if not LOW:
            for d in (-.06, .06): o.append(S.tube('post', [(x+e*.175, y+d, 1.33), (x+e*.185, y+d, 1.42)], .006, 'chrome', 8))
            b = [(x+e*.10, y+.24, 1.40), (x+e*.035, y+.20, 1.33), (x-e*.045, y+.05, 1.10), (x-e*.09, y-.16, .87), (x-e*.02, y-.27, .80)]; k = S.tube('belt', S.bend(b, .1), .0035, 'dark', 6); k.data.transform(Matrix.Translation((0, 0, 0))); o.append(k); o.append(S.rbox('buckle', (.03, .02, .07), (x-e*.03, y-.265, .80), 'red', .006, 2))
    o.append(S.rbox('box', (.46, 1.62, .30), (x-e*.12, 0, .51), 'lining', .03, 3)); o.append(S.rbox('arm', (.36, .11, .06), (x-e*.18, 0, .90), 'seat2', .025, 3)); o.append(S.rbox('wall', (.05, 1.66, .58), (x+e*.27, 0, .92), 'lining', .02, 2))
    o.append(S.rbox('scr', (.018, .40, .23), (x+e*.215, 0, 1.63), 'black', .012, 3)); return o
for e in (1, -1): add(bench(e), 'cabin_parts')
for e in (1, -1): k = S.rbox('scr2', (.004, .37, .20), (e*1.504, 0, 1.63), 'screen', .002, 1); G.setdefault('scr', []).append(k)
group('screens', G.pop('scr'))
add([S.rbox('ceil', (3.0, 1.52, .02), (0, 0, 1.80), 'lining', .008, 1)], 'cabin_parts'); group('cabin', [S.rbox('c', (1.9, .025, .012), (0, s*.52, 1.786), 'cabin', .005, 2) for s in (1, -1)]+[S.rbox('c', (.025, 1.04, .012), (e*.95, 0, 1.786), 'cabin', .005, 2) for e in (1, -1)])
for s in (1, -1):
    for e in (1, -1): add([S.tube('pole', S.bend([(e*.80, s*.70, 1.79), (e*.80, s*.70, 1.20), (e*.92, s*.74, .92)], .1), .014, 'yellow', N(12))], 'cabin_parts')
add([S.lathe('stopb', [(0, .012), (.024, .010), (.028, 0), (.036, 0), (.036, -.012)], 'red', N(24), 'z', (0, 0, 0))], 'cabin_parts'); G['cabin_parts'][-1].data.transform(Matrix.Translation((.98, 0, .945)))
S.join('cabin_mesh', G.pop('cabin_parts'), root)
# ---------------------------------------------------------------- wheels
def wheel(n, x, s):
    e = S.empty('wheel_'+n, (x, s*.845, .355), root); w = [S.lathe('tyre', [(.235, -.105), (.262, -.118), (.310, -.120), (.340, -.108), (.352, -.090), (.355, -.060), (.355, .060), (.352, .090), (.340, .108), (.310, .120), (.262, .118), (.235, .105)], 'rubber', N(72))]
    if not LOW:
        for r_ in (-.045, 0, .045): w.append(S.lathe('groove', [(.3555, r_-.006), (.3562, r_), (.3555, r_+.006)], 'dark', 72))
    w.append(S.lathe('rimw', [(.238, -.10), (.228, -.095), (.222, .06), (.236, .100), (.243, .104), (.240, .108)], 'rim', N(64))); w.append(S.lathe('disc', [(0, s*.058), (.16, s*.056), (.165, s*.050), (.165, s*.036), (0, s*.036)], 'chrome', N(48)))
    for k in range(5):
        a = 2*np.pi*k/5; P = [(-.048, .045), (-.026, .232), (.040, .232), (.034, .045)]; o = S.prism('sp', P, 'y', s*.070, s*.098, 'rim' if 1 else 'paint', .006, 2); o.data.transform(Matrix.Rotation(-a, 4, 'Y')); w.append(o)
        k_ = S.prism('sp2', [(-.018, .07), (-.012, .225), (.022, .225), (.016, .07)], 'y', s*.098, s*.1015, 'accent', .002, 1); k_.data.transform(Matrix.Rotation(-a, 4, 'Y')); w.append(k_)
    w.append(S.lathe('hub', [(0, s*.110), (.045, s*.108), (.055, s*.100), (.06, s*.07), (0, s*.07)], 'lower', N(32))); S.join('wheel_'+n+'_mesh', w).parent = e
for n, x, s in (('fl', 1.55, 1), ('fr', 1.55, -1), ('rl', -1.55, 1), ('rr', -1.55, -1)): wheel(n, x, s)
S.join('body', G['body'], root); S.join('glass', G['glass'], root); bpy.context.view_layer.update()
if LOW:
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        if len(o.data.polygons) > 300: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .45; S.apply(o)
P_ = np.array([o.matrix_world @ v.co for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices]); print('triangles', S.count(), 'size', np.ptp(P_, axis=0).round(3), 'low', P_.min(0).round(3))
name = 'ops-taxi-low' if LOW else 'ops-taxi'
if PIC:
    g = bpy.data.materials['glass']; g.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .28
    views = [((5.6, 4.3, 2.4), (0, 0, .92), 46), ((-5.2, 4.6, 2.2), (0, 0, .92), 46), ((.2, 4.4, 1.7), (0, 0, 1.02), 32)]; i = int(arg[arg.index('--picture')+1]) if arg[-1].isdigit() else None
    for j, (e, l, f_) in enumerate(views):
        if i is None or i == j: S.studio(os.path.join(OUT, f'{name}-{j}.png'), e, l, f_, (960, 640), 20)
else:
    if not LOW: S.bake_ao(1024, 32, .5, ('front', 'drl', 'rear', 'brake', 'ind', 'ads', 'sign', 'glass', 'cabin.', 'screens'))
    S.export(os.path.join(OUT, name+'.glb'))
