"""TanitBot: the delivery bot of the operation center. Own design, own work. Run:
  blender -b --factory-startup -P tools/ops-bot.py -- <out folder> [--picture] [--low]
Sizes follow real pavement bots (0.70 x 0.57 m, 35 kg, 10 kg load, 6 km/h). Six wheels on rockers climb a kerb of 12 cm.
Axes: x forward, y left, z up, metres. Parts that move: lid, wheel_0..5, rocker_l/r, bogie_l/r. Lights: eyes, front, rear, ind_l, ind_r, ring."""
import sys, os, math, importlib.util, numpy as np, bpy
from mathutils import Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('shape', os.path.join(HERE, 'ops-shape.py')); S = importlib.util.module_from_spec(sp); sp.loader.exec_module(S)
arg = sys.argv[sys.argv.index('--')+1:]; OUT = arg[0]; PIC, LOW = '--picture' in arg, '--low' in arg; q = .3 if LOW else 1; N = lambda n: max(8, int(n*q)//2*2)
S.clear(); M = S.material
M('paint', '#eef1f2', .28, 0, coat=.8); M('accent', '#0f8f86', .3, 0, coat=.8); M('dark', '#1b1f23', .55); M('soft', '#2a2f34', .8); M('glass', '#020304', .10); M('metal', '#aeb4ba', .32, 1.); M('rubber', '#15171a', .85); M('inside', '#d9dcdd', .6)
M('eyes', '#0a1216', .3, emit='#7ff5e6', power=3); M('front', '#ffffff', .2, emit='#ffffff', power=4); M('rear', '#3a0508', .25, emit='#ff1e28', power=2.2); M('ind', '#3a2203', .3, emit='#ff9a1a', power=.2); M('ring', '#06302d', .3, emit='#19e0cf', power=2.5); M('red', '#c81e1e', .4); M('white', '#f4f6f6', .4); M('flag', '#ff7a1a', .6); M('contact', '#c69a4a', .3, 1.)
lerp = lambda z, zs, vs: float(np.interp(z, zs, vs))
def curve(zs, vs):
    from numpy.polynomial import polynomial as P
    zs, vs = np.array(zs), np.array(vs); h = np.diff(zs); d = np.diff(vs)/h; m = np.zeros(len(zs)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(zs)-1): m[i] = 0 if d[i-1]*d[i] <= 0 else 3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i])
    def f(z):
        z = min(max(z, zs[0]), zs[-1]); i = min(len(h)-1, max(0, int(np.searchsorted(zs, z)-1))); t = (z-zs[i])/h[i]; return float((2*t**3-3*t*t+1)*vs[i]+(t**3-2*t*t+t)*h[i]*m[i]+(-2*t**3+3*t*t)*vs[i+1]+(t**3-t*t)*h[i]*m[i+1])
    return f
Z0, ZL, ZT = .165, .478, .560
B = S.Body(curve([Z0, .22, .34, .44, .52, ZT], [.300, .338, .350, .338, .305, .262]), curve([Z0, .22, .36, .48, ZT], [.300, .335, .345, .338, .300]), curve([Z0, .22, .34, .46, .52, ZT], [.205, .232, .243, .238, .224, .198]), curve([Z0, .3, .5, ZT], [4.6, 5., 4.8, 4.2]))
root = S.empty('TanitBot'); parts = []; add = parts.append
# ---------------------------------------------------------------- tub, body, lid
add(B.ring('tub', np.linspace(Z0, .215, N(6)), 'dark', N(180), floor=[(.98, Z0-.006), (.9, Z0-.010)]))
add(B.ring('skirt', [.212, .216, .232, .236], 'accent', N(180), off=.0015))
body = B.ring('shell', [.236]+list(np.linspace(.240, ZL-.004, N(16)))+[ZL-.001], 'paint', N(200)); add(body)
add(B.ring('seal', [ZL-.004, ZL+.006], 'soft', N(180), off=-.006))
# rim and box inside
inner = S.Body(lambda z: .262, lambda z: .272, lambda z: .186, lambda z: 7.)
def rim():
    n = N(200); h, k = B.half(ZL-.001), inner.half(.3); P = B.at(np.linspace(-h, h, n, endpoint=False), ZL-.001); R = inner.at(np.linspace(-k, k, n, endpoint=False), ZL-.004); D = inner.at(np.linspace(-k, k, n, endpoint=False), .225)*[.96, .96, 1]
    V = list(P)+list(R)+list(D); F = [(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]+[(i+n, (i+1) % n+n, (i+1) % n+2*n, i+2*n) for i in range(n)]+[tuple(range(2*n, 3*n))]; return S.obj('box', V, F, 'inside', 40)
add(rim())
hinge = (-.322, 0, ZL+.012); lid = S.empty('lid', hinge, root); L = []
top = [(.965, ZT+.0075), (.92, ZT+.0140), (.85, ZT+.0205), (.74, ZT+.0265), (.60, ZT+.0310), (.40, ZT+.0345), (.2, ZT+.0355)]
L.append(B.ring('lidskin', [ZL+.004, ZL+.007]+list(np.linspace(ZL+.012, ZT, N(10))), 'paint', N(200), cap=top, floor=[(.93, ZL+.004), (.90, ZL+.02), (.5, ZL+.045)]))
# Raised dark field on the lid with the sign of Tanit: circle, bar, triangle
fld = [(.62*math.copysign(abs(math.cos(t))**.5, math.cos(t))*.27, .62*math.copysign(abs(math.sin(t))**.5, math.sin(t))*.21) for t in np.linspace(0, 2*np.pi, N(72), endpoint=False)]
L.append(S.prism('field', fld, 'z', ZT+.020, ZT+.0375, 'glass', .002)); zt = ZT+.0378
L.append(S.lathe('sun', [(.017, zt), (.017, zt+.0012), (.026, zt+.0012), (.026, zt)], 'ring', N(40), 'z', (.060, 0, 0))); L.append(S.rbox('bar', (.010, .094, .0014), (.020, 0, zt+.0006), 'ring', .0004, 1))
tri = [(.012, 0), (-.075, .046), (-.075, -.046)]; tr2 = [(-.012, 0), (-.066, .030), (-.066, -.030)]
V = [(a, b, zt+.0012) for a, b in tri]+[(a, b, zt+.0012) for a, b in tr2]; L.append(S.obj('tri', V, [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'ring', 0))
L.append(S.rbox('handle', (.018, .15, .012), (.292, 0, ZL+.026), 'dark', .005, 2))
for y in (-.13, .13): L.append(S.tube('arm', [(-.30, y, ZL+.012), (-.316, y, ZL+.022), (-.326, y, ZL+.016)], .006, 'metal', 8))
lo = S.join('lid_mesh', L); lo.data.transform(Matrix.Translation([-v for v in hinge])); lo.parent = lid
# ---------------------------------------------------------------- face: black glass visor with cameras, eyes, lidar slot
def window(name, z0, z1, w, r, mat, off, thick, nu=40, uc=0, sm=40): rows, h = S.rounded(z0, z1, w, r, 7 if not LOW else 4); return B.patch(name, rows, lambda z: uc+h(z), lambda z: uc-h(z), mat, N(nu), off, thick, sm)
add(window('visor', .300, .452, .262, .055, 'glass', .0035, .009, 64)); add(window('visorrim', .294, .458, .268, .060, 'dark', .0016, .006, 64))
eyes = []
for s in (-1, 1):
    for i in range(5):
        for j in range(4):
            if (i in (0, 4)) and (j in (0, 3)): continue
            eyes.append(window('e', .3585+j*.0125, .3685+j*.0125, .005, .0022, 'eyes', .0045, .0008, 4, s*.062+(i-2)*.0125))
E_ = S.join('eyes', eyes, root)
def camera(name, u, z, r=.014):
    p, n = B.at(u, z, .003)[0], None; n = B.at(u, z, .02)[0]-B.at(u, z, 0)[0]; n /= np.linalg.norm(n); o = S.lathe(name, [(0, .0062), (r*.45, .0056), (r*.62, .0030), (r*.80, .0032), (r, .0014), (r*1.04, -.006)], 'glass', N(28), 'x'); rr = S.lathe(name+'r', [(r*.98, .001), (r*1.02, .0044), (r*1.22, .0040), (r*1.28, -.004)], 'metal', N(28), 'x')
    R = S.Vector(n).to_track_quat('X', 'Z').to_matrix().to_4x4()
    for k in (o, rr): k.data.transform(Matrix.Translation(p) @ R)
    return [o, rr]
for u, z in ((.155, .378), (-.155, .378), (0, .432), (.205, .330), (-.205, .330)): parts += camera('cam', u, z, .0125 if z != .432 else .010)
for s in (-1, 1):
    u = B.x_to_u(.08, .41, s > 0); parts += camera('camside', u, .418, .012); add(window('camfield', .392, .444, .050, .02, 'glass', .0022, .006, 10, u))
ub = B.half(.40)
for d in (-.09, .09): parts += camera('camrear', ub+d, .408, .012)
add(window('rearfield', .384, .432, .135, .02, 'glass', .0022, .006, 24, ub))
# ultrasonic discs in the tub: front 4, rear 4, sides 2 each
for z, us in ((.196, [-.21, -.07, .07, .21, ub-.21-.02, ub-.07, ub+.07, ub+.23]), (.196, [B.x_to_u(x, .196, s) for x in (.02, -.10) for s in (True, False)])):
    for u in us:
        p = B.at(u, z, .0005)[0]; n = B.at(u, z, .02)[0]-B.at(u, z, 0)[0]; n /= np.linalg.norm(n); o = S.lathe('us', [(0, .0024), (.0068, .0024), (.0078, .0016), (.0080, 0), (.0104, .0006), (.0112, -.003)], 'soft', N(20), 'x'); o.data.transform(Matrix.Translation(p) @ S.Vector(n).to_track_quat('X', 'Z').to_matrix().to_4x4()); add(o)
# ---------------------------------------------------------------- lights
F_ = [window('lf', .262, .276, .150, .007, 'front', .003, .006, 40)]
S.join('front', F_, root); S.join('rear', [window('lr', .262, .278, .165, .008, 'rear', .003, .006, 40, ub), *[window('lr2', .330, .352, .010, .005, 'rear', .003, .005, 4, ub+d) for d in (-.17, .17)]], root)
for s, n in ((1, 'ind_l'), (-1, 'ind_r')): S.join(n, [window('i', .262, .276, .030, .007, 'ind', .003, .006, 10, s*.200), window('i', .262, .278, .022, .007, 'ind', .003, .006, 10, ub+s*-.198), window('i', .300, .312, .018, .005, 'ind', .002, .005, 6, B.x_to_u(.235, .30, s > 0))], root)
# ---------------------------------------------------------------- rear: emergency stop, charging contacts, plate, speaker
xr = -B.r(.33)
add(S.lathe('stopring', [(0, 0), (.019, 0), (.019, -.004), (.016, -.005)], 'metal', N(28), 'x', (xr-.0015, .115, .335))); add(S.lathe('stop', [(.009, -.003), (.0095, -.009), (.014, -.011), (.0145, -.016), (.012, -.019), (0, -.0205)], 'red', N(28), 'x', (xr, .115, .335)))
add(S.rbox('plate', (.003, .13, .042), (xr-.0025, -.02, .325), 'white', .003, 2)); add(S.text('platetext', 'TB 26', .030, (xr-.0044, -.02, .325), ((0, 0, -1), (-1, 0, 0), (0, 1, 0)), 'dark', .0004))
for y in (-.03, .0, .03): add(S.rbox('contact', (.006, .016, .030), (-B.r(.19)-.0015, y, .190), 'contact', .002, 2))
for i in range(5): add(S.rbox('slot', (.003, .034, .0025), (xr-.0012, -.135, .312+i*.0075), 'dark', .001, 1))
# side: accent line and name
for s in (True, False):
    u = B.x_to_u(-.05, .36, s); rows, h = S.rounded(.355, .362, .205, .003, 3); add(B.patch('line', rows, lambda z: u+h(z), lambda z: u-h(z), 'accent', N(30), .0008, .002))
    y = (1 if s else -1)*(B.b(.325)+.0016); R = ((-1, 0, 0), (0, 0, 1), (0, 1, 0)) if s else ((1, 0, 0), (0, 0, -1), (0, 1, 0)); t = S.text('name', 'TanitBot', .044, (-.075, y, .325), R, 'accent', .0006); add(t)
# ---------------------------------------------------------------- flag mast, beside the lid
MX, MY = -.235, -.2485
add(S.lathe('mastfoot', [(0, .012), (.009, .012), (.013, .004), (.016, 0), (.016, -.008)], 'dark', N(20), 'z', (MX, MY, .452))); add(S.rbox('bracket', (.030, .030, .014), (MX, MY+.010, .448), 'dark', .004, 2)); mast = [(MX, MY, .455+t*.685) for t in np.linspace(0, 1, 8)]; add(S.tube('mast', mast, np.linspace(.0042, .0022, 8), 'dark', 8))
fl = [(0, 0), (-.135, -.045), (0, -.10)]; n = 9; V = []; F = []
for i in range(n):
    f = i/(n-1); w = math.sin(f*5.)*.012*f; V += [(MX-.135*f, MY+w, 1.125-.045*f), (MX-.135*f, MY+w, 1.025+.055*f)]
F = [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(n-1)]; F += [f[::-1] for f in F]; add(S.obj('flag', V, F, 'flag', 60)); S.join('beacon', [S.lathe('b', [(0, .016), (.005, .0145), (.008, .008), (.008, 0), (0, 0)], 'ring', N(18), 'z', (MX, MY, 1.14))], root)
# ---------------------------------------------------------------- wheels on rockers
R, W = .108, .062
def wheel(i, x, y, z, parent):
    s = 1 if y > 0 else -1; e = S.empty(f'wheel_{i}', (x, y, z), parent); w = []
    w.append(S.lathe('tyre', [(.076, -.028), (.090, -.030), (.100, -.027), (.1055, -.018), (.1065, 0), (.1055, .018), (.100, .027), (.090, .030), (.076, .028)], 'rubber', N(56)))
    if not LOW:
        for k in range(26):
            a = 2*np.pi*k/26
            for side, da in ((-.0135, 0), (.0135, np.pi/26)): w.append(S.rbox('t', (.0155, .024, .006), (0, side, 0), 'rubber', .0018, 1, Matrix.Rotation(.35 if side > 0 else -.35, 3, 'Z'))); w[-1].data.transform(Matrix.Rotation(-(a+da), 4, 'Y') @ Matrix.Translation((0, 0, .1065)))
    w.append(S.lathe('rim', [(.078, -.026), (.074, -.027), (.071, -.020), (.0705, .020), (.074, .027), (.078, .026)], 'dark', N(48)))
    for k in range(7):  # curved spokes give way over stones: no air in the tyre
        a = 2*np.pi*k/7; P = []
        for t in np.linspace(0, 1, 6): r = .030+.0425*t; b = a+.55*math.sin(t*np.pi/2); P.append((r*math.cos(b), 0, r*math.sin(b)))
        o = S.tube('sp', P, .0058, 'accent' if k % 7 == 0 and 0 else 'soft', 6 if LOW else 8); o.data.transform(Matrix.Scale(2.7, 4, (0, 1, 0))); w.append(o)
    w.append(S.lathe('hub', [(0, s*.030), (.014, s*.030), (.020, s*.0275), (.030, s*.024), (.034, s*.016), (.034, -s*.024), (.026, -s*.030), (0, -s*.030)], 'metal', N(32))); w.append(S.lathe('cap', [(0, s*.0335), (.010, s*.033), (.012, s*.030)], 'accent', N(20)))
    o = S.join(f'wheel_{i}_mesh', w); o.parent = e
yw = .254
for s, n in ((1, 'l'), (-1, 'r')):
    y = s*yw; piv = (.060, s*.214, .185); ro = S.empty('rocker_'+n, piv, root); bo = S.empty('bogie_'+n, (-.108-piv[0], 0, .170-piv[2]), ro)
    k = S.tube('ra', S.bend([(.225-piv[0], s*.006, R-piv[2]+.004), (.150-piv[0], s*.006, .176-piv[2]), (-.02-piv[0], s*.006, .188-piv[2]), (-.108-piv[0], s*.006, .170-piv[2])], .04), .0095, 'metal', N(10)); k2 = S.lathe('rp', [(0, s*.016), (.016, s*.016), (.018, s*.012), (.018, -s*.014)], 'dark', N(24)); S.join('rocker_'+n+'_mesh', [k, k2]).parent = ro
    k = S.tube('ba', S.bend([(.106, s*.006, R-.170+.004), (.050, s*.006, .012), (0, s*.006, .018), (-.060, s*.006, .010), (-.117, s*.006, R-.170+.004)], .03), .0085, 'metal', N(10)); k2 = S.lathe('bp', [(0, s*.015), (.013, s*.015), (.015, s*.011), (.015, -s*.012)], 'dark', N(24)); S.join('bogie_'+n+'_mesh', [k, k2]).parent = bo
    j = 0 if s > 0 else 3; wheel(j, .225-piv[0], y-piv[1], R-piv[2], ro); wheel(j+1, -.002+.0-(-.108), y-piv[1], R-.170, bo); wheel(j+2, -.225-(-.108), y-piv[1], R-.170, bo)
S.join('body', parts, root); bpy.context.view_layer.update()
if LOW:
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .34 if len(o.data.polygons) > 400 else 1; S.apply(o)
print('triangles', S.count(), 'size', [round(v, 3) for v in np.ptp(np.array([o.matrix_world @ v.co for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices]), axis=0)])
if '--lid' in arg: lid.rotation_euler = (0, -1.25, 0)
name = 'ops-bot-low' if LOW else 'ops-bot'
if PIC:
    bpy.data.materials['ind'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .3
    for i, (e, l, f) in enumerate([((1.55, 1.05, .82), (-.02, 0, .40), 52), ((-1.5, -1.15, 1.0), (0, 0, .38), 52), ((.1, 2.1, .5), (0, 0, .52), 55)]): S.studio(os.path.join(OUT, f'{name}-{i}.png'), e, l, f, (900, 660), 24)
else:
    if not LOW: S.bake_ao(1024, 48, .18, ('eyes', 'front', 'rear', 'ind', 'beacon'))
    S.export(os.path.join(OUT, name+'.glb'))
