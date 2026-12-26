"""The cabin that a driver looks at (hall 4): steering wheel with the TaniWorld badge, hood with instruments, centre display, dashboard, console, headliner.
Runs inside car_visual.py (exec), after its helpers and its body parts. Axes as there: x forward, y left, z up, metres, car at 78 %.

The rim of the wheel keeps radius and thickness of the physics (R .135, r .015), and the arms reach it only where no hand can be (34 degrees below the middle, and below).
Groups: car, column as before; wheel: its own frame, x = axis away from the driver; eye: closed roof, only drawn for the camera in the eyes; cluster, center: displays with uv."""
R_, r_ = .135, .015; CAR_Y = CUT['right']
for n, c, r, m in (('skin', (.030, .031, .034), .62, 0.), ('rimskin', (.022, .023, .025), .55, 0.), ('piano', (.006, .007, .008), .06, 0.), ('alu', (.55, .56, .58), .30, 1.), ('logo', (.36, .93, .80), .22, .6), ('lining', (.42, .41, .39), .92, 0.), ('amb', (.1, .8, .6), .5, 0.), ('icon', (1, 1, 1), .5, 0.), ('marker', (.05, .45, .36), .5, 0.), ('lamp', (1, .95, .85), .5, 0.), ('letter', (.8, .8, .8), .3, 1.)): mat(n, c, r, m)
for g_ in ('wheel', 'eye', 'cluster', 'center'): parts.setdefault(g_, [])
def smooth_loop(P2, n=8):
    """closed smooth line through points of a plane"""
    m = len(P2); o = []
    for i in range(m):
        a, b_, c, d = (V((*P2[(i+k) % m], 0)) for k in (-1, 0, 1, 2))
        for j in range(n): t = j/n; q = .5*((2*b_)+(c-a)*t+(2*a-5*b_+4*c-d)*t*t+(3*b_-a-3*c+d)*t**3); o.append((q.x, q.y))
    return o
def plate(P2, x0, x1, m, group, bevel=.0012, seg=3, at=None, angle=35):
    """flat piece with this outline in the plane y, z between x0 (driver) and x1; at: moves the points"""
    b = bmesh.new(); area = sum(P2[i][0]*P2[(i+1) % len(P2)][1]-P2[(i+1) % len(P2)][0]*P2[i][1] for i in range(len(P2))); P2 = P2 if area < 0 else P2[::-1]; A = [b.verts.new((x0, y, z)) for y, z in P2]; B_ = [b.verts.new((x1, y, z)) for y, z in P2]; n = len(P2); f0 = b.faces.new(A); b.faces.new(B_[::-1])
    for i in range(n): b.faces.new((A[(i+1) % n], A[i], B_[i], B_[(i+1) % n]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.verts[0] in A and e.verts[1] in A], offset=bevel, segments=seg, profile=.6, affect='EDGES')
    if at:
        for v in b.verts: v.co = at(v.co)
    return obj(b, m, m, group, angle)
def quad_uv(P4, UV4, m, group):
    b = bmesh.new(); uv = b.loops.layers.uv.new('uv'); f = b.faces.new([b.verts.new(p) for p in P4]); [setattr(l[uv], 'uv', c) for l, c in zip(f.loops, UV4)]; b.normal_update(); return obj(b, m, m, group)
def icon(c, u, v, w, h, k, group):
    """picture k (0..15) of the atlas, 8 x 2 fields; u, v: directions right and up as the driver sees them"""
    x, y = k % 8, k//8; a, d = V(u)*w/2, V(v)*h/2; c = V(c); e = .06; quad_uv([c-a-d, c+a-d, c+a+d, c-a+d], [((x+e)/8, 1-(y+1-e)/2), ((x+1-e)/8, 1-(y+1-e)/2), ((x+1-e)/8, 1-(y+e)/2), ((x+e)/8, 1-(y+e)/2)], 'icon', group)

# ================================================================ steering wheel
D2 = math.pi/180
def section(a):
    """thickness of the rim at angle a: small thumb rests at ten and two"""
    d = min(abs(a-t*D2) for t in (40, 140, 400, 500)); return r_+.0011*math.exp(-(d/(9*D2))**2)
def rimpart(a0, a1, m, d=0., n=None, off=0.):
    n = n or max(2, int((a1-a0)/D2/1.7)); return grid(n, 22, lambda u, v: (lambda a, b_, q: V((q*math.cos(b_), (R_+q*math.sin(b_))*math.cos(a), (R_+q*math.sin(b_))*math.sin(a))))(a0+(a1-a0)*u, 2*math.pi*v, section(a0+(a1-a0)*u)-d), m, 'wheel', angle=80)
SPLIT = [-24, 66, 88.6, 91.4, 114, 204, 336]
for i, m in enumerate(('rimskin', 'rimskin', 'marker', 'rimskin', 'rimskin', 'rimskin')): g_ = .16; rimpart((SPLIT[i]+g_)*D2, (SPLIT[i+1]-g_)*D2, m)
rimpart(0, 2*math.pi, 'black', .0007, 150)      # ground of the seams between the pieces of leather
for i in range(150):      # cross stitch on the inner side
    a = 2*math.pi*(i+.5)/150; w = 2*math.pi/150*.36; q = lambda a_, b_: V(((r_+.0003)*math.cos(b_), (R_+(r_+.0003)*math.sin(b_))*math.cos(a_), (R_+(r_+.0003)*math.sin(b_))*math.sin(a_))); b0, b1 = math.pi*1.5-.155, math.pi*1.5-.415
    for s in (1, -1): obj(tube([q(a-w*s, b0), q(a, (b0+b1)/2), q(a+w*s, b1)], .00046, 5, up=V((1, 0, 0))), 'stitch', 'stitch', 'wheel')
# airbag cover: a soft shield with a dome, a seam around it and two lines where it opens
SH = [(0, .0470), (.030, .0458), (.0455, .0385), (.0510, .0200), (.0500, -.0010), (.0440, -.0230), (.0330, -.0430), (.0180, -.0535), (0, -.0560)]; SH += [(-y, z) for y, z in SH[-2:0:-1]]; LOOP = smooth_loop(SH, 6)
def shield(k, th):
    n = len(LOOP); f = (th % 1)*n; i = int(f); t = f-i; a, b_ = LOOP[i % n], LOOP[(i+1) % n]; return (a[0]+(b_[0]-a[0])*t)*k, -.002+(a[1]+.002+(b_[1]-a[1])*t)*k
def hub(u, v):
    if u < .78: k = u/.78; x = -.0150+.0052*k**2.6; y, z = shield(k*.985, v); x += .0013*math.exp(-((k-.90)/.018)**2)
    else: k = (u-.78)/.22; y, z = shield(.985+.015*math.sin(min(1, k*3)*math.pi/2), v); x = -.0098+.0338*k**1.5
    x += .0009*math.exp(-((z+.0205-.10*abs(y))/.0010)**2)*(1 if u < .70 and abs(y) > .004 else 0); return V((x, y, z))
grid(60, 108, hub, 'skin', 'wheel', flip=True, angle=60)
obj(tube([(-.0068, *shield(1.004, i/72)) for i in range(72)], .00085, 8, closed=True, up=V((1, 0, 0))), 'trim', 'alu', 'wheel', 60); plate([shield(1.05, i/48) for i in range(48)], .010, .034, 'black', 'wheel', .003)
for i in range(96):
    a, c_ = shield(.862, (i+.18)/96), shield(.862, (i+.82)/96); fx = lambda p: -.0150+.0052*(.862/.985)**2.6-.0002; obj(tube([(fx(0), *a), (fx(0)-.0003, (a[0]+c_[0])/2, (a[1]+c_[1])/2), (fx(0), *c_)], .00036, 4, up=V((1, 0, 0))), 'stitch', 'stitch', 'wheel')
# the badge: the symbol of TaniWorld (public/mark.svg) in a round frame
BZ = .0065; ring = lambda r, x, q, m: obj(tube([(x, r*math.cos(i*D2*5), BZ+r*math.sin(i*D2*5)) for i in range(72)], q, 10, closed=True, up=V((1, 0, 0))), 'ring', m, 'wheel', 60)
b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=72, radius1=.0205, radius2=.0212, depth=.0034); b.transform(M.Translation((-.0158, 0, BZ))@M.Rotation(math.pi/2, 4, 'Y')); obj(b, 'badge', 'piano', 'wheel', 30); ring(.0208, -.0172, .00125, 'chrome')
MK = .0300/42; mk = lambda P_: [(-(x-20.5)*MK, BZ-(y-18.5)*MK) for x, y in P_]
for P_ in ([(4, 3), (41, 3), (36.7, 10.5), (0, 10.5)], [(14, 14), (22, 14), (12.2, 34), (2.8, 34)], [(25, 14), (33.2, 14), (38.7, 34), (30.5, 34)]): plate(mk(P_), -.0190, -.0170, 'logo', 'wheel', .00045, 3)
# side arms: level on top, falling to the rim below the hands. Black glass with keys in a frame of aluminium
ARM = [(.0440, .0205), (.0640, .0195), (.0800, .0135), (.0905, -.0030), (.0990, -.0260), (.1105, -.0525), (.1160, -.0610), (.1000, -.0880), (.0900, -.0800), (.0745, -.0610), (.0600, -.0440), (.0400, -.0330)]
xarm = lambda y, z: (lambda q: .0010+.0040*max(0, min(1, (q-.095)/.03)))(math.hypot(y, z))
for s in (1, -1):
    A2 = [(s*y, z) for y, z in smooth_loop(ARM, 4)]; cy = sum(p[0] for p in A2)/len(A2); cz = sum(p[1] for p in A2)/len(A2); bend_ = lambda p: V((p.x+xarm(p.y, p.z), p.y, p.z))
    plate(A2, -.0005, .0095, 'alu', 'wheel', .0022, 4, bend_); inn = [(y+(cy-y)*.085, z+(cz-z)*.10) for y, z in A2]; keep = [(y, z) if math.hypot(y, z) < .101 else (y*.101/math.hypot(y, z), z*.101/math.hypot(y, z)) for y, z in inn]; plate(keep, -.0016, .004, 'piano', 'wheel', .0008, 3, bend_)
    # keys: a roller and four fields with pictures
    ax_ = [(-.0044, s*.0705, .0088-.0010*i) for i in (0, 1)]; b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=40, radius1=.0046, radius2=.0046, depth=.0125); b.transform(M.Translation((-.0008, s*.0700, -.0135))@M.Rotation(math.pi/2, 4, 'X')); obj(b, 'roller', 'alu', 'wheel', 20)
    for i in range(20): a = 2*math.pi*i/20; obj(rbox((-.0008+.0046*math.cos(a)-.0004, s*.0700-.0058, -.0135+.0046*math.sin(a)-.0004), (-.0008+.0046*math.cos(a)+.0004, s*.0700+.0058, -.0135+.0046*math.sin(a)+.0004), 0), 'knurl', 'black', 'wheel')
    for i, (y, z) in enumerate(((.0585, .0075), (.0780, .0035), (.0640, -.0345), (.0830, -.0345))): obj(rbox((-.0030, s*y-.0075, z-.0056), (.0002, s*y+.0075, z+.0056), .0016, 3), 'key', 'black', 'wheel', 40); icon((-.0033, s*y, z), (0, -1, 0), (0, 0, 1), .0105, .0105, (0 if s > 0 else 4)+i, 'wheel')
    pad = smooth_loop([(s*.050, .0300), (s*.066, .0390), (s*.0800, .0400), (s*.0865, .0330), (s*.0850, .0180), (s*.0780, .0060), (s*.060, .0100)], 5); plate(pad, .0300, .0330, 'piano', 'wheel', .0012, 3, lambda p, s=s: V((p.x+.10*max(0, abs(p.y)-.07), p.y, p.z)))      # shift paddles
# lower arm: a fork
for s in (1, -1): plate([(s*y, z) for y, z in smooth_loop([(.0060, -.0480), (.0190, -.0470), (.0215, -.0800), (.0235, -.1130), (.0250, -.1235), (.0130, -.1255), (.0125, -.1130), (.0095, -.0800)], 5)], .0010, .0085, 'alu', 'wheel', .0018, 3, lambda p: V((p.x+xarm(p.y, p.z), p.y, p.z)))
b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=40, radius1=.036, radius2=.029, depth=.040); b.transform(M.Translation((.050, 0, 0))@M.Rotation(math.pi/2, 4, 'Y')); obj(b, 'neck', 'plastic', 'wheel', 40)

# ================================================================ steering column
ax = M.Rotation(TILT, 3, 'Y')@V((1, 0, 0)); c = WHEEL; RT = M.Rotation(TILT, 3, 'Y')
def shroud(u, v):
    a = 2*math.pi*v; s_ = lambda w, p: math.copysign(abs(w)**p, w); w_ = .040+.014*u; h = .030+.012*u; return c+RT@V((.056+.135*u, w_*s_(math.cos(a), .62), -.004+h*s_(math.sin(a), .62)))
grid(20, 48, shroud, 'plastic', 'column', flip=True, angle=45); b = bmesh.new(); b.faces.new([b.verts.new(shroud(0, i/48)) for i in range(47, -1, -1)]); obj(b, 'cap', 'plastic', 'column')
obj(tube([shroud(i/12, 0)+RT@V((0, .0004, 0)) for i in range(13)], .0007, 5), 'line', 'black', 'column'); obj(tube([shroud(i/12, .5)-RT@V((0, .0004, 0)) for i in range(13)], .0007, 5), 'line', 'black', 'column')
for s in (1, -1):
    q = lambda x, y, z: c+RT@V((x, s*y, z)); obj(tube([q(.072, .036, .006), q(.070, .060, .009), q(.066, .078, .012), q(.062, .092, .0135)], [.0050, .0056, .0066, .0070], 14, flat=.62), 'stalk', 'black', 'column', 50); obj(tube([q(.0620, .0922, .0135), q(.0614, .0950, .0137)], .0071, 14, flat=.62), 'stalk', 'alu', 'column', 50); obj(tube([q(.0612, .0955, .0137), q(.0600, .1010, .0141)], [.0070, .0060], 14, flat=.62), 'stalk', 'black', 'column', 50)
if FULL:
    # ============================================================ dashboard
    YL, YR = .330, 2*CP-.330; bell = lambda y: sm(-.186, -.150, y)*(1-sm(.150, .186, y)); PRO = [(.866, .828, 0, 0), (.810, .841, 0, 0), (.740, .849, 0, .004), (.670, .847, 0, .017), (.612, .839, -.004, .029), (.578, .828, -.010, .038), (.561, .814, -.012, .049), (.555, .799, -.007, .060), (.558, .787, -.003, .068)]
    def end(y): return min(1, max(0, min(YL-y, y-YR)/.030))      # the ends are round
    def dash_(u, v):
        y = YL+(YR-YL)*v; e = bell(y); f = u*(len(PRO)-1); i = min(int(f), len(PRO)-2); t = f-i; P4 = [PRO[max(0, min(len(PRO)-1, i+k))] for k in (-1, 0, 1, 2)]; cr = lambda k: .5*((2*P4[1][k])+(P4[2][k]-P4[0][k])*t+(2*P4[0][k]-5*P4[1][k]+4*P4[2][k]-P4[3][k])*t*t+(3*P4[1][k]-P4[0][k]-3*P4[2][k]+P4[3][k])*t**3); x = cr(0)+e*cr(2); z = cr(1)+e*cr(3); q = end(y); q = math.sqrt(max(0, 1-(1-q)**2)); return V((x+(1-q)*.012, y, .787+(z-.787)*(.35+.65*q)))
    grid(46, 210, dash_, 'skin', 'car', angle=70)
    def seam(u, du, r, m, off=.0003):      # stitches along the front edge
        n = 205
        for i in range(n):
            v0, v1 = (i+.20)/n, (i+.80)/n; a, b_ = dash_(u, v0), dash_(u, v1); nrm = (dash_(u+.01, v0)-dash_(u-.01, v0)).cross(V((0, 1, 0))).normalized(); nrm = nrm if nrm.z > 0 else -nrm; obj(tube([a+nrm*off*.2, (a+b_)/2+nrm*off*2.2, b_+nrm*off*.2], r, 4, cap=False), m, m, 'car')
    seam(.545, 0, .00042, 'stitch'); seam(.590, 0, .00042, 'stitch'); obj(tube([dash_(.5675, i/200)-V((0, 0, .0002)) for i in range(201)], .0006, 5), 'seam', 'black', 'car')
    # slot for the air to the windscreen
    for y0, y1 in ((.250, -.250), (-.350, -.850)): obj(rbox((.800, y1, .8385), (.822, y0, .8430), .001, 1), 'slot', 'black', 'car'); [obj(rbox((.801, y1+.004+k*.010, .8425), (.821, y1+.0055+k*.010, .8440), 0), 'slot', 'plastic', 'car') for k in range(int((y0-y1)/.010))]
    # front, from top to bottom: blade of aluminium, air vent over the whole width, leather, light, knee pad
    span = lambda z0, z1, x0, x1, m, r=.0012, a=YL-.012, b_=YR+.012: obj(rbox((x0, b_, z0), (x1, a, z1), r, 3), m, m, 'car', 40)
    span(.7805, .7870, .5470, .5700, 'alu', .0022); span(.7480, .7815, .5660, .5800, 'black', 0); span(.7440, .7490, .5480, .5700, 'alu', .0018)
    for k in range(int((YL-YR-.03)/.0125)): y = YR+.016+k*.0125; obj(rbox((.5545, y, .7490), (.5680, y+.0011, .7805), 0), 'fin', 'black', 'car')
    span(.7638, .7656, .5505, .5640, 'steel', .0006)
    for y in (.262, -.225, -.395, -.845): obj(rbox((.5480, y-.0060, .7585), (.5560, y+.0060, .7710), .0015, 2), 'vane', 'alu', 'car')
    PAD = [(.5530, .7440), (.5475, .7360), (.5470, .7240), (.5510, .7060), (.5620, .6900)]; pad_ = lambda u, v: (lambda f: (lambda i, t: V((PAD[i][0]+(PAD[i+1][0]-PAD[i][0])*t, YL-.014+(YR-YL+.028)*v, PAD[i][1]+(PAD[i+1][1]-PAD[i][1])*t)))(min(int(f), 3), f-min(int(f), 3)))(u*4)
    grid(16, 60, pad_, 'leather', 'car', angle=80)
    for i in range(205): a, b_ = pad_(.20, (i+.2)/205), pad_(.20, (i+.8)/205); obj(tube([a, (a+b_)/2-V((.0007, 0, 0)), b_], .00042, 4, cap=False), 'stitch', 'stitch', 'car')
    obj(tube([(.5600, YL-.02+(YR-YL+.04)*i/30, .6890) for i in range(31)], .0013, 8), 'amb', 'amb', 'car')
    extrude([(.5640, .6900), (.5700, .6750), (.6000, .6550), (.6900, .6100), (.752, .560), (XF, .560), (XF, .70), (.5900, .70)], 'y', YR+.02, YL-.02, 'plastic', 'car', '', 35)
    # name of the car in front of the passenger
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = 'TaniWorld'; cu.size = .021; cu.extrude = .0006; cu.space_character = 1.12; cu.align_x = 'CENTER'; to = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(to); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(to.evaluated_get(bpy.context.evaluated_depsgraph_get())); b = bmesh.new(); b.from_mesh(me); b.transform(M(((0, 0, -1, .5462), (-1, 0, 0, -.640), (0, 1, 0, .7170), (0, 0, 0, 1)))); bpy.data.objects.remove(to); obj(b, 'name', 'letter', 'car')
    # instruments under the hood
    def panel(at, w, h, tilt, turn, group, frame=.006, thick=.011):
        Q = M.Rotation(turn, 3, 'Z')@M.Rotation(-tilt, 3, 'Y'); at = V(at); r = .010; o_ = []
        for sy, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for k in range(7): a = (a0+k*15)*D2; o_.append((sy*(w/2+frame-r)+r*math.cos(a), sz*(h/2+frame-r)+r*math.sin(a)))
        plate(o_, 0, thick, 'piano', 'car', .0016, 4, lambda p: at+Q@V(p)); obj(tube([at+Q@V((.0022, y, z)) for y, z in o_], .0008, 6, closed=True, up=Q@V((1, 0, 0))), 'frame', 'alu', 'car', 60)
        quad_uv([at+Q@V((-.0003, y, z)) for y, z in ((w/2, -h/2), (-w/2, -h/2), (-w/2, h/2), (w/2, h/2))], ((0, 0), (1, 0), (1, 1), (0, 1)), 'screen', group); return at, Q
    panel((.5570, 0, .8230), .268, .080, .34, 0, 'cluster'); panel((.5180, -.338, .8620), .262, .150, .20, -.12, 'center', .005, .009)
    obj(rbox((.5560, -.350, .795), (.640, -.286, .835), .006), 'arm', 'plastic', 'car')
    # ============================================================ console between the seats
    BR_ = [(.5650, .7020), (.5200, .6750), (.4300, .6050), (.3450, .5380), (.2700, .5080), (.1500, .4960), (.0200, .4930)]; line_ = curve([(x, 0, z) for x, z in BR_], 8); W_ = lambda f: .046-.004*math.sin(math.pi*f); NL = len(line_)-1
    def bridge(u, v): f = u*NL; i = min(int(f), NL-1); p = line_[i].lerp(line_[i+1], f-i); a = math.pi*v; w_ = W_(u); s_ = lambda w, p_: math.copysign(abs(w)**p_, w); return V((p.x, CP+w_*s_(math.cos(a), .35), p.z-.016+.016*s_(math.sin(a), .35)))
    grid(48, 28, bridge, 'piano', 'car', flip=False, angle=50)
    for s in (1, -1): obj(tube([(p.x, CP+s*(W_(i/NL)+.0004), p.z-.013) for i, p in enumerate(line_)], .0013, 6), 'edge', 'alu', 'car', 60); extrude([(p.x, p.z-.014) for p in line_[::4]]+[(.02, .40), (.62, .40), (.62, .70)], 'y', CP+s*.043, CP+s*.0405, 'plastic', 'car', '', 40)
    top_ = lambda f: (lambda i: line_[i])(int(f*NL)); sl = lambda f: (line_[min(NL, int(f*NL)+1)]-line_[max(0, int(f*NL)-1)]).normalized()
    def key(f, y, w, l, h, m, k=None, r=.0022):
        p = top_(f); t = sl(f); n_ = V((t.z, 0, -t.x)); n_ = n_ if n_.z > 0 else -n_; Q = M((-t, V((0, 1, 0)), n_)).transposed(); o_ = V((p.x, CP+y, p.z)); obj(rbox((-l/2, -w/2, -.002), (l/2, w/2, h), r, 3, Q, o_), 'key', m, 'car', 40)
        if k is not None: icon(o_+n_*(h+.0003), (0, -1, 0), -t, .012, .012, k, 'car')
    for i in range(4): key(.115, .027-.018*i, .0155, .013, .0010, 'black', 8+i)
    key(.36, 0, .030, .034, .0100, 'alu', None, .005); key(.36, 0, .022, .004, .0112, 'black', None, .001)
    for i, y in enumerate((.027, -.027)): key(.30, y, .017, .015, .0014, 'black', 12+i)
    p = top_(.235); b = bmesh.new(); t = sl(.235); n_ = V((-t.z, 0, t.x)); n_ = n_ if n_.z > 0 else -n_
    key(.235, 0, .024, .024, .0030, 'alu', None, .009); key(.235, 0, .020, .020, .0038, 'piano', 14, .008)
    obj(rbox((.075, CP-.036, .4925), (.255, CP+.036, .5040), .006, 3), 'tray', 'rubber', 'car')
    obj(rbox((-.290, CP-.040, .470), (.005, CP+.040, .5130), .012, 5), 'armrest', 'skin', 'car', 60)
    for s in (1, -1): [obj(tube([(-.270+.0068*i, CP+s*.031, .5128), (-.2655+.0068*i, CP+s*.031, .5131)], .00042, 4, cap=False), 'stitch', 'stitch', 'car') for i in range(38)]
    # ============================================================ closed roof, only for the camera in the eyes of the robot
    ZR = [(-.440, 1.226), (-.15, 1.228), (.07, 1.219), (.215, 1.176)]; YRL = [(-.440, .205), (-.15, .215), (.07, .218), (.215, .236)]
    def lin(T_, x): i = max(0, min(len(T_)-2, sum(x > p[0] for p in T_)-1)); a, c_ = T_[i], T_[i+1]; return a[1]+(c_[1]-a[1])*(x-a[0])/(c_[0]-a[0])
    def roof(u, v): x = -.440+.655*u; w = lin(YRL, x)-CP; s_ = 2*v-1; return V((x, CP+w*s_, lin(ZR, x)+.016*(1-s_*s_)-.004))
    grid(24, 40, roof, 'lining', 'eye', flip=True, angle=80)
    for s in (1, -1):
        yc = CP+s*.265; V_ = lambda u, v: None; b = rbox((.075, yc-.150, -.0045), (.196, yc+.150, .0045), .0044, 4); [setattr(v, 'co', V((v.co.x, v.co.y, v.co.z+lin(ZR, v.co.x)+.016*(1-((v.co.y-CP)/.52)**2)-.012))) for v in b.verts]; obj(b, 'visor', 'lining', 'eye', 60); obj(tube([(.199, yc+k*.0375, lin(ZR, .199)-.008) for k in range(-4, 5)], .0036, 8), 'rod', 'plastic', 'eye')
    obj(rbox((-.046, -.080, -.011), (.044, .080, .010), .009, 5, M.Rotation(.467, 3, 'Y'), V((.243, CP+.018, 1.1420))), 'sensor', 'plastic', 'eye', 50)      # cover of the cameras behind the windscreen
    obj(rbox((.050, CP-.060, 1.2130), (.180, CP+.060, 1.2330), .008, 4), 'console', 'lining', 'eye', 50)
    for s in (1, -1): obj(rbox((.085, CP+s*.032-.018, 1.2115), (.125, CP+s*.032+.018, 1.2140), .003, 3), 'lamp', 'lamp', 'eye', 50)
    for i in range(3): obj(rbox((.140, CP-.030+.022*i, 1.2115), (.156, CP-.014+.022*i, 1.2140), .002, 2), 'button', 'black', 'eye')
