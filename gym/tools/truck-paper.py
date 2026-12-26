"""Hall 5: numbers, tables and figures of the paper (docs/notes-truck/paper), made from the engine and from results.json of gym/tools/truck-log.py. Nothing is typed in by hand.
  python gym/tools/truck-paper.py --exe gym/bin/truck-look.exe --cabs <folder of truck-family.py> [--results results.json] [--extra extra.json] [--shots <folder with f-front, f-seat, f-eye.jpg>]
Without --results only the family of vehicles (figure and table) is made. extra.json: single tests that are not part of the comparison (best possible driver, sharpness of the eye, ...), see numbers()"""
import argparse, json, math, os, re, subprocess
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, FancyBboxPatch, Polygon
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../docs/notes-truck/paper')); FIG = os.path.join(OUT, 'figures')
INK, MUT, GRID = '#1F2A30', '#5F6E75', '#DDE3E6'; COL = dict(morph='#1baf7a', free='#1baf7a', plain='#2a78d6', scratch='#eb6834', zero='#7d898f', best='#1F2A30')
NAME = dict(morph='growing', free='growing, no hold', plain='truck at once', scratch='from zero', zero='car driver'); LONG = {0: 'car', 4: r'$\lambda$=.25', 8: r'$\lambda$=.5', 12: r'$\lambda$=.75', 16: 'road train', 17: 'van', 18: 'city bus', 19: 'tractor alone', 20: 'longer trailer'}
plt.rcParams.update({'font.family': 'sans-serif', 'font.sans-serif': ['Arial', 'Helvetica', 'DejaVu Sans'], 'font.size': 7.5, 'axes.edgecolor': MUT, 'axes.labelcolor': INK, 'xtick.color': MUT, 'ytick.color': MUT, 'text.color': INK, 'axes.linewidth': .6, 'xtick.major.width': .6, 'ytick.major.width': .6, 'pdf.fonttype': 42, 'axes.spines.top': False, 'axes.spines.right': False, 'mathtext.fontset': 'dejavusans'})
def save(f, name): f.savefig(os.path.join(FIG, name), bbox_inches='tight', pad_inches=.02); f.savefig(os.path.join(FIG, name.replace('.pdf', '.png')), dpi=170, bbox_inches='tight', pad_inches=.02); plt.close(f)
def fleet(exe):
    """the vehicles as the engine has them"""
    t = subprocess.run([exe, 'fleet', '-'], capture_output=True, text=True, timeout=60).stdout; o = {}
    for l in t.splitlines():
        m = re.match(r'\s*(\d+) lam\s+(\S+) length\s+(\S+) width (\S+) wheelbase (\S+) trailer (\S+) \| start (\S+) m/s2 brake (\S+) delay (\S+) s \| eye (\S+) m, mirrors (\d+) \| right turn: cycle path (\S+) to (\S+) m', l)
        if m: k = int(m[1]); o[k] = dict(zip(('lam', 'length', 'width', 'base', 'trailer', 'start', 'brake', 'delay', 'eye'), map(float, m.groups()[1:10])), mirrors=m[11], turnIn=float(m[12]), turnOut=float(m[13]))
    assert len(o) == 21, t; return o
# ---------------------------------------------------------------- the family, from the side
def side(ax, x0, v, k):
    """a simple side view in metres, front to the right; returns the length"""
    L = v['length']; g = 0 if v['lam'] < 0 else v['lam']; body = '#C9D2D6'; dark = '#8896A0'; glass = '#EAF1F4'; acc = COL['morph'] if k < 17 else COL['plain']; wheel = lambda x, r: (ax.add_patch(Circle((x, r), r, fc=INK, ec='none', zorder=4)), ax.add_patch(Circle((x, r), r*.5, fc='#D5DCDF', ec='none', zorder=5)))
    P = lambda q, c, z=2: ax.add_patch(Polygon(q, closed=True, fc=c, ec='none', zorder=z, joinstyle='round')); x1 = x0+L
    if k == 18:
        ax.add_patch(FancyBboxPatch((x0+.1, .42), L-.2, 2.6, boxstyle='round,pad=.0,rounding_size=.3', fc=acc, ec='none', zorder=2)); ax.add_patch(FancyBboxPatch((x0+.45, 1.45), L-.8, 1.15, boxstyle='round,pad=0,rounding_size=.12', fc=glass, ec='none', zorder=3)); wheel(x1-2.7, .5); wheel(x1-2.7-v['base'], .5); return L
    if k == 0 or k == 17 or (k < 8 and g < .3):
        h = 1.5+(1.1 if k == 17 else 2.2*g); r = .34+.1*g; b = v['base']; f = x1-.9
        if k == 0: P([(x0, .35), (x0, .95), (x0+.45, 1.02), (x0+1.15, 1.48), (x0+2.55, 1.48), (x0+3.35, .98), (x1-.1, .82), (x1, .35)], acc); P([(x0+.75, 1.02), (x0+1.25, 1.38), (x0+2.45, 1.38), (x0+3.05, .98)], glass, 3)
        else: P([(x0, .4), (x0, h-.12), (x0+.12, h), (x1-1.75, h), (x1-.75, 1.25), (x1-.05, 1.05), (x1, .4)], acc); P([(x1-2.3, 1.3), (x1-2.3, h-.25), (x1-1.8, h-.25), (x1-.98, 1.3)], glass, 3)
        wheel(f, r); wheel(f-b, r); return L
    h = 2.3+1.6*max(g, .5 if k < 17 and g < .5 else g) if k < 16 else 3.75; h = min(h, 3.75); r = .4+.11*g if k < 17 else .5; b = v['base']; f = x1-1.35*(.75+.25*g); cab = 1.9+.35*g; P([(x1-cab, .62), (x1-cab, h-.35), (x1-cab+.35, h), (x1-.5, h), (x1-.05, h*.52), (x1, .4), (x1-cab, .4)], acc); P([(x1-1.15, h*.5), (x1-1.15, h*.8), (x1-.36, h*.8), (x1-.1, h*.5)], glass, 3); P([(f-b-.6, .55), (f-b-.6, .85), (x1-cab, .85), (x1-cab, .55)], dark, 1); wheel(f, r); wheel(f-b, r)
    if v['trailer'] > 0:
        top = 2.6+1.4*min(1, g) if k < 17 else 4.; e = x1-cab-.45; P([(x0, 1.12), (x0, top), (e, top), (e, 1.12)], body); P([(x0+.1, .98), (x0+.1, 1.12), (e-.2, 1.12), (e-.2, .98)], dark, 2); T = v['trailer']; c = f-b+(.6 if k > 7 else 0); n = 3 if g > .7 or k == 20 else 2 if g > .55 else 1
        for i in range(n): wheel(c-T+(i-(n-1)/2)*1.31*(.7+.3*min(1, g if k < 17 else 1)), .42 if g < .7 and k < 17 else .5)
    elif k < 16 and v['lam'] >= 0: P([(x0, .9), (x0, h-.1), (x1-cab-.12, h-.1), (x1-cab-.12, .9)], body)
    return L
def family(F):
    f, A = plt.subplots(2, 1, figsize=(7.16, 1.95), gridspec_kw=dict(hspace=.42))
    for ax, ks, gap in ((A[0], (0, 4, 8, 12, 16), 2.9), (A[1], (17, 18, 19, 20), 4.4)):
        x = 0
        for k in ks:
            v = F[k]; L = side(ax, x, v, k); ax.plot([x, x+L], [-.42, -.42], color=MUT, lw=.7, solid_capstyle='butt'); n = 'car, λ = 0' if k == 0 else 'road train, λ = 1' if k == 16 else f"λ = {v['lam']:g}" if k < 17 else {17: 'delivery van', 18: 'city bus', 19: 'tractor alone', 20: 'longer trailer'}[k]
            ax.text(x+L/2, -.75, n, ha='center', va='top', fontsize=7.2, color=INK); ax.text(x+L/2, -2.2, f"{L:.1f} m", ha='center', va='top', fontsize=6.6, color=MUT); x += L+gap
        ax.set_xlim(-.3, 55.2); ax.set_ylim(-3.4, 4.3); ax.set_aspect('equal'); ax.axis('off')
    A[0].text(-.2, 5.1, 'Training: 17 vehicles between car and road train, five are shown', fontsize=7.2, color=COL['morph'], weight='bold'); A[1].text(-.2, 5.1, 'Test only: never seen in any training', fontsize=7.2, color=COL['plain'], weight='bold'); save(f, 'fig-family.pdf')
def familyTable(F, cabs):
    ks = (0, 4, 8, 12, 16); C = {k: json.load(open(os.path.join(cabs, f'cab-{k//2}', 'cab.json'))) for k in ks}; from math import exp
    mass = lambda k: 1-(1-k/16)**2; heavy = lambda k: k > 0 and mass(k) > .3; views = lambda m: sum(c == '1' for c in m); row = lambda n, g: n+' & '+' & '.join(g(k) for k in ks)+r'\\'
    t = [r'\begin{table}[t]', r'\centering\small', r'\caption{The family of vehicles, five of 17 steps. Upper part in real size, lower part at the scale of the robot (78\,\%, forces $\times0.47$, torques $\times0.37$).}', r'\label{tab:family}', r'\setlength{\tabcolsep}{3.6pt}\begin{tabular}{@{}lccccc@{}}', r'\toprule', r'$\lambda$ & 0 & .25 & .5 & .75 & 1\\', r'\midrule',
         row('Length (m)', lambda k: f"{F[k]['length']:.1f}"), row('Width (m)', lambda k: f"{F[k]['width']:.2f}"), row('Trailer $L_t$ (m)', lambda k: f"{F[k]['trailer']:.1f}" if F[k]['trailer'] else '--'), row('Height of the eyes (m)', lambda k: f"{F[k]['eye']:.2f}"), row(r'Best start (m/s$^2$)', lambda k: f"{F[k]['start']:.1f}"), row(r'Full braking (m/s$^2$)', lambda k: f"{F[k]['brake']:.1f}"), row(r'Delay of the brake (s)', lambda k: f"{F[k]['delay']:.2f}"), row('Way on the cycle path (m)$^*$', lambda k: f"{F[k]['turnOut']-F[k]['turnIn']:.1f}"), row('Mirrors', lambda k: str(views(F[k]['mirrors']))), r'\midrule',
         row('Wheel, outside (mm)', lambda k: f"{C[k]['wheel_mm']:.0f}"), row(r'Tilt of the wheel ($^\circ$)', lambda k: f"{C[k]['tilt']:.0f}"), row(r'Wheel inertia (g\,m$^2$)', lambda k: f"{1000*C[k]['inertia']:.0f}"), row(r'Wheel friction (mN\,m)', lambda k: f"{1000*C[k]['friction']:.0f}"), row(r'Wheel spring (N\,m/rad)', lambda k: f"{C[k]['spring']:.2f}"), row(r'Throttle (N\,m/rad)', lambda k: f"{C[k]['throttle']:.1f}"), row(r'Brake, start (N\,m/rad)', lambda k: f"{C[k]['brake']:.1f}"), row(r'Brake, end (N\,m/rad)', lambda k: f"{C[k]['brake']*(1+k/16):.1f}"), r'\bottomrule', r'\end{tabular}', r'\\[2pt]\footnotesize $^*$\,Metres of a right turn during which some part of the vehicle covers the cycle path.', r'\end{table}', '']
    open(os.path.join(OUT, 'tab-family.tex'), 'w', encoding='utf8', newline='\n').write('\n'.join(t)); return C
def forces():
    """wheel and brake pedal at the size of the real truck, against curves that others measured: figure and table. Laws and points come from truck-real.py"""
    import importlib.util, numpy as np
    s = importlib.util.spec_from_file_location('truck_real', os.path.join(os.path.dirname(__file__), 'truck-real.py')); Q = importlib.util.module_from_spec(s); s.loader.exec_module(Q); law, at, _ = Q.laws(); truck, car = Q.load()(1.), Q.load()(0.); deg = math.pi/180; f, A = plt.subplots(1, 3, figsize=(7.16, 2.05), gridspec_kw=dict(wspace=.34)); g, c, dot = COL['morph'], COL['zero'], dict(ls='', marker='o', ms=3.4, color=INK, zorder=6, clip_on=False)
    for a in A: a.grid(color=GRID, lw=.5); a.set_axisbelow(True); a.tick_params(length=0)
    a = A[0]; x = np.linspace(-60, 60, 121); go = lambda q, h, k, up: [math.copysign(1, t)*Q.wheel(q, law, abs(t)*deg, 22.2, k, h)[0 if (t >= 0) == up else 1] for t in x]
    a.fill_between(x[60:], go(truck, 1, .5, True)[60:], go(truck, 1, 4, True)[60:], color=g, alpha=.16, lw=0); a.plot(x, go(truck, 1, 2.25, True), color=g, lw=1.5); a.plot(x, go(truck, 1, 2.25, False), color=g, lw=1.5); a.plot(x[60:], go(car, 0, 2.25, True)[60:], color=c, lw=1.1)
    for L, u in ((Q.OUT, 1), (Q.BACK, 1)): a.plot([p[0] for p in L]+[-p[0] for p in L], [p[1] for p in L]+[-p[1] for p in L], **dot)
    a.set_xlabel(r'hand wheel ($^\circ$)'); a.set_ylabel('torque (N m)'); a.set_title('Wheel at 80 km/h', fontsize=7.6, loc='left', color=INK); a.set_xticks([-60, -30, 0, 30, 60]); a.set_xlim(-60, 60)
    a = A[1]; h = np.linspace(0, 149, 80); W, r0, r1 = 2.6, 5., 7.7; road = lambda t, r: -np.log(1-np.minimum(t*deg, W*.985)/W)/r/deg; a.axhspan(*Q.TURN, color=INK, alpha=.13, lw=0); a.text(30, Q.TURN[1]+.2, 'measured in tight turns', fontsize=6.4, color=MUT, ha='right')
    a.fill_between(road(h, r1), [Q.wheel(truck, law, t*deg, 3, .5)[0] for t in h], [Q.wheel(truck, law, t*deg, 3, 4)[0] for t in h], color=g, alpha=.16, lw=0); a.plot(road(h, r1), [Q.wheel(truck, law, t*deg, 3)[0] for t in h], color=g, lw=1.5); a.plot(road(h, r0), [Q.wheel(car, law, t*deg, 3, 2.25, 0)[0] for t in h], color=c, lw=1.1)
    a.set_xlabel(r'road wheels ($^\circ$)'); a.set_title('Wheel in a turn, 11 km/h', fontsize=7.6, loc='left', color=INK); a.set_ylim(0, 10); a.set_xlim(0, 31)
    a = A[2]; x = np.linspace(0, 109, 80); a.plot(x, [Q.brake(truck, at, t) for t in x], color=g, lw=1.5, label='truck of this work'); a.plot(x, [Q.brake(car, at, t, 0) for t in x], color=c, lw=1.1, label='car of the start'); a.plot([p[0] for p in Q.PEDAL], [p[1] for p in Q.PEDAL], label='measured in trucks', **dot); a.set_xlabel('way of the pedal (mm)'); a.set_ylabel('force (N)'); a.set_title('Brake pedal', fontsize=7.6, loc='left', color=INK); a.set_xlim(0, 110); a.set_ylim(0, 480)
    a.legend(loc='upper left', frameon=False, fontsize=6.4, handlelength=1.4, borderaxespad=.2); save(f, 'fig-forces.pdf')
    R = {r['what']: r for r in Q.rows()}; one = lambda r: f"{r['own']:.0f}" if r['own'] >= 20 else f"{r['own']:.1f}" if r['own'] >= 1 else f"{r['own']:.2f}"; cite = dict(P=r'\cite{peter}', T=r'\cite{tagesson}', A=r'\cite{sae}', D=r'\cite{peter}')
    pick = [('Wheel, outside', 'Wheel, outside (mm)'), ('Wheel friction', r'Wheel friction (N\,m)'), ('Wheel at 80 km/h, turned 30 deg', r'Wheel torque, 80\,km/h, $30^\circ$ (N\,m)'), ('the same on the way back, 30 deg', r'\quad on the way back (N\,m)'), ('Wheel in a tight turn, 3 m/s', r'Wheel torque, tight turn (N\,m)'), ('Brake pedal at 42 mm', r'Brake pedal at 42\,mm (N)'), ('Brake pedal at 109 mm', r'\quad at the end (N)'), ('Throttle, full', 'Throttle, full (N)'), ('Tractor: understeer gradient', r'Understeer, tractor (rad/$g$)'), ('Lateral acceleration for 100 deg at 50 km/h', r'Lat.\ acc.\ for $100^\circ$, 50\,km/h ($g$)'), ('Speed 12 s after pulling away', 'Speed after 12 s (m/s)'), ('Time for the first 25 m', r'Time for the first 25\,m (s)')]
    write('tab-real.tex', [r'\begin{table}[t]', r'\centering\small', r'\caption{The truck of this work, converted to real size, and real trucks. Values from curves were read off by eye.}', r'\label{tab:real}', r'\setlength{\tabcolsep}{3.6pt}\begin{tabular}{@{}lccl@{}}', r'\toprule', r' & ours & measured & \\', r'\midrule']+[f"{n} & {one(R[k])} & {R[k]['real'].replace(' to ', '--')} & {cite[R[k]['src']]}"+r'\\' for k, n in pick]+[r'\bottomrule', r'\end{tabular}', r'\end{table}', ''])
def numbers(C, X, tries):
    """single numbers of the text. Wheel from the driver places, steering ratio from truck.h, mirrors from the rays of truck-mirrors.py"""
    import runpy, sys
    h = open(os.path.join(os.path.dirname(__file__), '../engine/truck.h'), encoding='utf8').read(); W = float(re.search(r'WMAX = ([\d.]+)f, RK = ([\d.]+)f', h)[1]); r0, r1 = map(float, re.search(r'v\.RK = L\(([\d.]+)f, ([\d.]+)f\)', h).groups())
    j = os.path.join(OUT, 'mirrors.tmp.json'); keep = sys.argv; sys.argv = ['truck-mirrors.py', '--json', j]
    try:
        import contextlib, io
        with contextlib.redirect_stdout(io.StringIO()): runpy.run_path(os.path.join(os.path.dirname(__file__), 'truck-mirrors.py'), run_name='__main__')
        M = json.load(open(j))
    finally:
        sys.argv = keep
        if os.path.exists(j): os.remove(j)
    main_ = max(v['small'] for k, v in M.items() if 'main' in k); wide = max(v['small'] for k, v in M.items() if 'wide' in k); b = X.get('best', {}); one = lambda q: f'{q:.1f}' if q is not None else '??'
    V = dict(vShrink=f'{main_:.1f}', vShrinkWide=f'{wide:.0f}', vWheelTruck=f"{C[16]['wheel_mm']:.0f}", vWheelCar=f"{C[0]['wheel_mm']:.0f}", vRatioTruck=f'{W*r1:.0f}', vRatioCar=f'{W*r0:.0f}', vTries=f'{tries:,}'.replace(',', '{,}'), vOracleCar=one(b.get('0')), vOracleTruck=one(b.get('16')))
    write('numbers.tex', [r'\newcommand{'+'\\'+k+'}{'+v+'}' for k, v in V.items()]+['']); miss = [k for k, v in V.items() if '??' in v]
    if miss: print('still missing:', ', '.join(miss))
def rig(folder):
    """three pictures of the page side by side: cab, hands on the wheel, view of the driver"""
    from PIL import Image
    H = 900; q = []
    for n, box in (('f-front', (.10, .16, .90, .97)), ('f-seat', (.16, .16, .96, .97)), ('f-eye', (.04, .12, .84, .93))):
        m = Image.open(os.path.join(folder, n+'.jpg')).convert('RGB'); w, h = m.size; m = m.crop((int(box[0]*w), int(box[1]*h), int(box[2]*w), int(box[3]*h))); q.append(m.resize((round(m.width*H/m.height), H), Image.LANCZOS))
    gap = 14; o = Image.new('RGB', (sum(m.width for m in q)+gap*2, H), 'white'); x = 0
    for m in q: o.paste(m, (x, 0)); x += m.width+gap
    o.save(os.path.join(FIG, 'fig-rig.jpg'), quality=88, optimize=True)
# ---------------------------------------------------------------- results
S = ['follow', 'left', 'right', 'merge', 'cross', 'turn', 'turnleft', 'zebra', 'pass', 'round', 'rescue']; SN = ['Follow', 'Lane left', 'Lane right', 'Merge', 'Cross', 'Turn right', 'Turn left', 'Zebra', 'Pass', 'Roundabout', 'Ambulance']
PLACE = ['left window', 'left mirrors', 'road', 'cabin mirror', 'right mirrors', 'right window']; ORDER = ['morph', 'free', 'plain', 'scratch', 'zero']
def at(t, v): return t.get(str(v), t.get(v))
def spread(q): r = q['runs']; return (min(r), max(r)) if len(r) > 1 else (q['right']-q['error'], q['right']+q['error'])
def apart(y, gap):
    """moves labels at line ends so that they do not touch"""
    o = sorted(range(len(y)), key=lambda i: y[i]); z = [y[i] for i in o]
    for _ in range(200):
        for a in range(len(z)-1):
            d = gap-(z[a+1]-z[a])
            if d > 1e-6: z[a] -= d/2; z[a+1] += d/2
    r = [0]*len(y)
    for k, i in enumerate(o): r[i] = z[k]
    return r
def vehicles(R, best):
    """situations done right: along the family and in the strangers"""
    L = R['look']; ways = [w for w in ORDER if w in L]; fam = [v for v in (0, 4, 8, 12, 16) if at(L[ways[0]], v)]; new = [v for v in (17, 18, 19, 20) if at(L[ways[0]], v)]
    f, (a, b) = plt.subplots(1, 2, figsize=(7.16, 2.35), sharey=True, gridspec_kw=dict(width_ratios=[1.45, 1], wspace=.46)); a.set_ylim(50, 100); a.set_xlim(-.05, 1.03)
    for x in (a, b): x.grid(axis='y', color=GRID, lw=.5); x.set_axisbelow(True); x.tick_params(length=0); x.spines['left'].set_visible(False)
    ends = []
    for w in ways:
        q = [at(L[w], v) for v in fam]; y = [r['right'] for r in q]; a.plot([v/16 for v in fam], y, color=COL[w], lw=1.6 if w == 'morph' else 1.1, ls=(0, (3, 2)) if w == 'free' else '-', marker='o', ms=4, mfc='white' if w == 'free' else COL[w], mew=.9, zorder=5 if w == 'morph' else 3, clip_on=False); ends.append(y[-1])
        for v, r in zip(fam, q): lo, hi = spread(r); a.plot([v/16]*2, [lo, hi], color=COL[w], lw=.8, zorder=2)
    if best: k = sorted(int(v) for v in best if int(v) <= 16); [b.plot([j-.38, j+.38], [best[str(v)]]*2, color=INK, lw=.8, ls=(0, (1, 1.6))) for j, v in enumerate(new) if str(v) in best]; a.plot([v/16 for v in k], [best[str(v)] for v in k], color=INK, lw=.8, ls=(0, (1, 1.6))); a.text(k[0]/16, best[str(k[0])]+1.4, 'best possible: looks into the future', fontsize=6.4, color=MUT)
    for w, y0, y1 in zip(ways, ends, apart(ends, 3.5)): a.annotate(NAME[w], (1, y0), (1.085, y1), textcoords='data', fontsize=7, color=INK, va='center', annotation_clip=False, arrowprops=dict(arrowstyle='-', color=COL[w], lw=.7, shrinkA=1, shrinkB=3))
    a.set_xticks([v/16 for v in fam]); a.set_xticklabels(['car\n0', '\n.25', '\n.5', '\n.75', 'road train\n1'][:len(fam)] if len(fam) == 5 else [f'{v/16:g}' for v in fam]); a.set_xlabel(r'vehicle $\lambda$'); a.set_ylabel('situations done right (%)'); a.set_title('Vehicles of the training', fontsize=7.6, loc='left', color=INK)
    n = len(ways)
    for i, w in enumerate(ways):
        for j, v in enumerate(new): r = at(L[w], v); x = j+(i-(n-1)/2)*.15; lo, hi = spread(r); b.plot([x, x], [lo, hi], color=COL[w], lw=.8); b.plot([x], [r['right']], 'o', ms=4, color=COL[w], mfc='white' if w == 'free' else COL[w], mew=.9)
    b.set_xticks(range(len(new))); b.set_xticklabels([LONG[v].replace(' ', '\n') for v in new]); b.set_title('Never trained', fontsize=7.6, loc='left', color=INK); b.set_xlim(-.55, len(new)-.45); save(f, 'fig-vehicles.pdf')
def frontier(R, seed):
    """how the training walks through the family: success of every vehicle over the decisions"""
    import numpy as np
    from matplotlib.colors import LinearSegmentedColormap
    q = R['front'][str(seed)]; t = [r[0]/1e6 for r in q]; Z = np.array([[100*x if x >= 0 else np.nan for x in r[1][:17]] for r in q]).T; f, a = plt.subplots(figsize=(3.45, 1.95)); c = LinearSegmentedColormap.from_list('g', ['#F2FAF6', '#8FDDBB', '#1baf7a', '#0B5E40']); e = np.concatenate([[0], t]); m = a.pcolormesh(e, np.arange(18)-.5, Z, cmap=c, vmin=40, vmax=100, rasterized=True, linewidth=0)
    a.set_yticks([0, 4, 8, 12, 16]); a.set_yticklabels(['car 0', '.25', '.5', '.75', 'road train 1']); a.set_ylabel(r'vehicle $\lambda$'); a.set_xlabel('million decisions'); a.tick_params(length=2); b = f.colorbar(m, ax=a, pad=.02, aspect=14); b.outline.set_visible(False); b.set_label('tries done right (%)', fontsize=6.8); b.ax.tick_params(length=0, labelsize=6.6); save(f, 'fig-frontier.pdf')
def gaze(R):
    """where the grown brain looked in the 3 s before it started, per situation and vehicle"""
    import numpy as np
    from matplotlib.colors import LinearSegmentedColormap
    L = R['look']['morph']; fam = [v for v in (0, 4, 8, 12, 16) if at(L, v)]; pick = [(1, 'Change to the left lane'), (2, 'Change to the right lane'), (5, 'Turn right'), (9, 'Enter a roundabout')]; c = LinearSegmentedColormap.from_list('b', ['#F4F8FD', '#9CC3F0', '#2a78d6', '#123F78']); f, A = plt.subplots(1, 4, figsize=(7.16, 1.6), sharey=True, gridspec_kw=dict(wspace=.09))
    for a, (k, name) in zip(A, pick):
        Z = np.array([[at(L, v)['places'][k][i] for v in fam] for i in range(6)]); a.imshow(Z, cmap=c, vmin=0, vmax=100, aspect='auto'); a.set_title(name, fontsize=7.4, loc='left', color=INK); a.set_xticks(range(len(fam))); a.set_xticklabels(['car' if v == 0 else 'truck' if v == 16 else f'{v/16:g}'.lstrip('0') for v in fam]); a.set_yticks(range(6)); a.set_yticklabels(PLACE); a.tick_params(length=0)
        for s_ in a.spines.values(): s_.set_visible(False)
        a.set_xticks(np.arange(len(fam)-1)+.5, minor=True); a.set_yticks(np.arange(5)+.5, minor=True); a.grid(which='minor', color='white', lw=1.4); a.tick_params(which='minor', length=0)
        for i in range(6):
            for j in range(len(fam)): a.text(j, i, '–' if i == 3 and fam[j] >= 3 and Z[i, j] < .5 else f'{Z[i, j]:.0f}', ha='center', va='center', fontsize=6.3, color='white' if Z[i, j] > 52 else INK)
    save(f, 'fig-gaze.pdf')
def number(q): return f"{q['right']:.1f}"
def tables(R, X):
    L = R['look']; ways = [w for w in ORDER if w in L]; vs = [v for v in (0, 4, 8, 12, 16, 17, 18, 19, 20) if at(L[ways[0]], v)]; top = {v: max(at(L[w], v)['right'] for w in ways) for v in vs}; bold = lambda w, v: (lambda r: r'\best{'+number(r)+'}' if r['right'] > top[v]-.05 else number(r))(at(L[w], v)); pm = lambda r: r'{\scriptsize$\pm$'+f"{r['error']:.1f}"+'}'
    head = {0: 'car', 4: '.25', 8: '.5', 12: '.75', 16: 'road train', 17: 'van', 18: 'bus', 19: 'tractor', 20: 'longer'}
    t = [r'\begin{table*}[t]', r'\centering\small', r'\caption{Looking brain: situations done right (\%), mean and standard error of three seeds, '+f"{R.get('tries', 4224):,}".replace(',', r'{,}')+r' tries per vehicle and seed. The car driver is one network; its error is that of the tries.}', r'\label{tab:look}', r'\setlength{\tabcolsep}{5pt}\begin{tabular}{@{}l'+'c'*len(vs)+'@{}}', r'\toprule', ' & '+' & '.join(head[v] for v in vs)+r'\\', r'\midrule']+[NAME[w].capitalize()+' & '+' & '.join(bold(w, v)+pm(at(L[w], v)) for v in vs)+r'\\' for w in ways]+[r'\bottomrule', r'\end{tabular}', r'\end{table*}', '']; write('tab-look.tex', t)
    v = 16; W = [w for w in ('zero', 'scratch', 'plain', 'morph') if w in L]; t = [r'\begin{table}[t]', r'\centering\small', r'\caption{Looking brain alone in the road train, by situation (\% right). Last column: the growing one in the car.}', r'\label{tab:situations}', r'\setlength{\tabcolsep}{3.6pt}\begin{tabular}{@{}l'+'c'*(len(W)+1)+'@{}}', r'\toprule', ' & '+' & '.join(r'\shortstack{'+NAME[w].replace(' ', r'\\', 1)+'}' for w in W)+r' & \shortstack{growing,\\in the car}\\', r'\midrule']
    for k, n in enumerate(SN): q = [at(L[w], v)['per'][k] for w in W]; m = max(q); t.append(n+' & '+' & '.join((r'\best{%.0f}' if x > m-.5 else '%.0f') % x for x in q)+f" & {at(L['morph'], 0)['per'][k]:.0f}"+r'\\')
    write('tab-situations.tex', t+[r'\bottomrule', r'\end{tabular}', r'\end{table}', ''])
    B = R.get('body') or {}; W = [w for w in ('zero', 'plain', 'free', 'morph') if w in B]
    if W:
        cs = sorted(int(c) for c in B[W[0]]); g = lambda w, c, k: at(B[w], c).get(k) if at(B[w], c) else None; cell = lambda w, c: ' / '.join('--' if g(w, c, k) is None else f'{g(w, c, k):.1f}' for k in ('finished', 'steer', 'pedals')); t = [r'\begin{table*}[t]', r'\centering\small', r'\caption{Hands and feet in five of the nine driver places: drives of 75\,s finished (\%) / steering error ($^\circ$) / pedal error (\%).}', r'\label{tab:body}', r'\begin{tabular}{@{}l'+'c'*len(cs)+'@{}}', r'\toprule', ' & '+' & '.join('car' if c == 0 else 'truck' if c == 8 else r'$\lambda$='+f'{c/8:g}'.lstrip('0') for c in cs)+r'\\', r'\midrule']+[NAME[w].capitalize()+' & '+' & '.join(cell(w, c) for c in cs)+r'\\' for w in W]+[r'\bottomrule', r'\end{tabular}', r'\end{table*}', '']; write('tab-body.tex', t)
def values(R, X):
    """every measured number that the text may use, as \\val{key}: look/<way>/<vehicle>, sit/<way>/<vehicle>/<situation>, body/<way>/<cab>, whole/<way>/<vehicle>, falls/<way>/<vehicle>, ..."""
    V = {}; L = R['look']; f1 = lambda x: f'{x:.1f}'; f0 = lambda x: f'{x:.0f}'
    for w, t in L.items():
        for v, q in t.items():
            V[f'look/{w}/{v}'] = f1(q['right']); V[f'crash/{w}/{v}'] = f1(q['crash']); V[f'cut/{w}/{v}'] = f1(q['cut'])
            for k, n in enumerate(S): V[f'sit/{w}/{v}/{n}'] = f0(q['per'][k])
            for k, n in enumerate(S):
                for i, z in enumerate(('lwin', 'lmir', 'road', 'cab', 'rmir', 'rwin')): V[f'gaze/{w}/{v}/{n}/{z}'] = f0(q['places'][k][i])
        old, new = ([q['right'] for v, q in t.items() if a <= int(v) <= b] for a, b in ((0, 16), (17, 20))); V[f'look/{w}/family'] = f1(sum(old)/len(old)); V[f'look/{w}/new'] = f1(sum(new)/len(new)) if new else '??'
    for w, t in (R.get('body') or {}).items():
        for c, q in t.items():
            for k in ('finished', 'steer', 'pedals'):
                if k in q: V[f"body/{w}/{c}{'' if k == 'finished' else '/'+k}"] = f1(q[k])
            r = [x['finished'] for x in q['runs']]; V[f'body/{w}/{c}/min'] = f1(min(r)); V[f'body/{w}/{c}/max'] = f1(max(r))
    for w, t in X.get('whole', {}).items():
        for v, q in t.items(): V[f'whole/{w}/{v}'] = f1(q['right']); V[f'whole/{w}/{v}/min'] = f1(min(q['runs'])); V[f'whole/{w}/{v}/max'] = f1(max(q['runs'])); V[f'falls/{w}/{v}'] = f1(q['falls']); V[f'wheel/{w}/{v}'] = f1(q['wheel']); V[f'pedals/{w}/{v}'] = f1(q['pedals'])
        old, new = ([q['right'] for v, q in t.items() if a <= int(v) <= b] for a, b in ((0, 16), (17, 20))); V[f'whole/{w}/family'] = f1(sum(old)/len(old)); V[f'whole/{w}/new'] = f1(sum(new)/len(new))
    for w, t in X.get('mixed', {}).items():
        for v, q in t.items(): V[f'mixed/{w}/{v}'] = f1(q['right']); V[f'mixed/{w}/{v}/falls'] = f1(q['falls'])
    for k in ('cover', 'sharp'):
        for w, t in X.get(k, {}).items():
            for v, q in t.items(): V[f'{k}/{w}/{v}'] = f1(q['right']); V[f'{k}/{w}/{v}/open'] = f1(q['open']); V[f'{k}/{w}/{v}/change'] = f"{abs(q['change']):.1f}"; V[f'{k}/{w}/{v}/error'] = f1(q['error']) if q.get('error') else '--'
            for v, q in t.items():
                for i, n in enumerate(S): V[f'{k}/{w}/{v}/{n}'] = f0(q['per'][i]); V[f'{k}/{w}/{v}/{n}/open'] = f0(q['perOpen'][i])
    for w, q in X.get('turn', {}).items():
        for k in ('right', 'crash', 'cut', 'red', 'never'): V[f'turn/{w}/{k}'] = f1(q[k])
        V[f'turn/{w}/tries'] = f"{int(q['tries']):,}".replace(',', '{,}')
    for v, q in X.get('best', {}).items(): V[f'best/{v}'] = f1(q)
    M = R.get('mujoco') or []; share = lambda q, k: 100*sum(r['end'] == 'done' for r in q)/max(1, len(q))
    if M:
        for v in ('all', *sorted({r['vehicle'] for r in M})):
            q = [r for r in M if v in ('all', r['vehicle'])]; o = [r['own'] for r in q]
            for n, L in (('mj', q), ('own', o)): V[f'{n}/{v}/done'] = str(sum(r['end'] == 'done' for r in L)); V[f'{n}/{v}/share'] = f0(share(L, 'end')); V[f'{n}/{v}/wheel'] = f1(math.sqrt(sum(r['wheel']**2*r['time'] for r in L)/sum(r['time'] for r in L))); V[f'{n}/{v}/pedals'] = f1(sum(r['pedals'] for r in L)/len(L))
            V[f'mj/{v}/drives'] = str(len(q)); V[f'mj/{v}/deep'] = f1(max(r['deep'] for r in q))
    if A.soft: Q = json.load(open(A.soft)); V['soft/done'], V['soft/drives'], V['soft/deep'], V['soft/pedals'] = str(sum(r['end'] == 'done' for r in Q)), str(len(Q)), f1(max(r['deep'] for r in Q)), f1(sum(r['pedals'] for r in Q)/len(Q))
    for k, q in X.get('single', {}).items(): V[k] = str(q)
    write('values.tex', ['% written by gym/tools/truck-paper.py from the test results', r'\makeatletter', r'\newcommand{\val}[1]{\@ifundefined{v:#1}{\textcolor{red}{\textbf{[#1]}}}{\csname v:#1\endcsname}}']+[r'\@namedef{v:'+k+'}{'+v+'}' for k, v in V.items()]+[r'\makeatother', ''])
def whole(X):
    """both networks together with full physics: situations done right and lost wheels per hour"""
    W = X.get('whole')
    if not W: return
    ways = [w for w in ('zero', 'plain', 'free', 'morph') if w in W]; vs = [v for v in (0, 4, 8, 12, 16, 17, 18, 19, 20) if at(W[ways[0]], v)]; f, (a, b) = plt.subplots(2, 1, figsize=(3.45, 2.75), sharex=True, gridspec_kw=dict(height_ratios=[1.7, 1], hspace=.16)); n = len(ways)
    pos = [i+(.45 if v > 16 else 0) for i, v in enumerate(vs)]
    for x, k in ((a, 'right'), (b, 'falls')):
        x.grid(axis='y', color=GRID, lw=.5); x.set_axisbelow(True); x.tick_params(length=0); x.spines['left'].set_visible(False)
        for i, w in enumerate(ways):
            for j, v in enumerate(vs): q = at(W[w], v); r = q['runs' if k == 'right' else 'fallRuns']; u = pos[j]+(i-(n-1)/2)*.19; x.plot([u, u], [min(r), max(r)], color=COL[w], lw=.8); x.plot([u], [q[k]], 'o', ms=3.4, color=COL[w], mfc='white' if w == 'free' else COL[w], mew=.8, label=NAME[w] if j == 0 and k == 'right' else None)
    a.set_ylabel('done right (%)'); b.set_ylabel('lost wheels\nper hour'); b.set_ylim(bottom=-.6); b.set_xticks(pos); b.set_xticklabels([{0: 'car', 16: 'road\ntrain', 17: 'van', 18: 'bus', 19: 'tractor', 20: 'longer'}.get(v, f'{v/16:g}'.lstrip('0')) for v in vs], fontsize=6.6); a.legend(loc='lower center', bbox_to_anchor=(.5, 1.0), ncol=4, frameon=False, fontsize=6.6, handletextpad=.1, columnspacing=1.); save(f, 'fig-whole.pdf')
def tableWhole(X, R):
    W = X.get('whole')
    if W:
        ways = [w for w in ('zero', 'plain', 'free', 'morph') if w in W]; vs = [v for v in (0, 4, 8, 12, 16, 17, 18, 19, 20) if at(W[ways[0]], v)]; head = {0: 'car', 4: '.25', 8: '.5', 12: '.75', 16: 'road train', 17: 'van', 18: 'bus', 19: 'tractor', 20: 'longer'}; top = {v: max(at(W[w], v)['right'] for w in ways) for v in vs}
        cell = lambda w, v: (lambda q: (r'\best{%.1f}' if q['right'] > top[v]-.05 else '%.1f') % q['right']+r' {\scriptsize('+f"{q['falls']:.1f}"+')}')(at(W[w], v)); write('tab-whole.tex', [r'\begin{table*}[t]', r'\centering\small', r'\caption{Both networks together with full physics: situations done right (\%), in brackets lost wheels per hour of driving. A try in which the wheel is lost counts as wrong. Mean of three seeds.}', r'\label{tab:whole}', r'\setlength{\tabcolsep}{4.5pt}\begin{tabular}{@{}l'+'c'*len(vs)+'@{}}', r'\toprule', ' & '+' & '.join(head[v] for v in vs)+r'\\', r'\midrule']+[NAME[w].capitalize()+' & '+' & '.join(cell(w, v) for v in vs)+r'\\' for w in ways]+[r'\bottomrule', r'\end{tabular}', r'\end{table*}', ''])
    M = R.get('mujoco')
    if M:
        t = [r'\begin{table}[t]', r'\centering\small', r'\caption{The growing body policy in MuJoCo, nothing trained again, and in our engine with the same traffic: drives of 75\,s finished, steering error, pedal error, and the deepest contact of hands and feet.}', r'\label{tab:mujoco}', r'\setlength{\tabcolsep}{3.2pt}\begin{tabular}{@{}lcccccc@{}}', r'\toprule', r' & \multicolumn{4}{c}{MuJoCo} & \multicolumn{2}{c}{our engine}\\', r' & done & wheel & pedals & depth & done & wheel\\', r'\midrule']
        for v in sorted({r['vehicle'] for r in M}):
            q = [r for r in M if r['vehicle'] == v]; o = [r['own'] for r in q]; done = lambda L: f"{sum(r['end'] == 'done' for r in L)}/{len(L)}"; e = lambda L: math.sqrt(sum(r['wheel']**2*r['time'] for r in L)/sum(r['time'] for r in L)); t.append((r'$\lambda=.5$' if v == 8 else LONG[v].capitalize())+f" & {done(q)} & {e(q):.1f}$^\\circ$ & {sum(r['pedals'] for r in q)/len(q):.1f}\\,\\% & {max(r['deep'] for r in q):.1f}\\,mm & {done(o)} & {e(o):.1f}$^\\circ$"+r'\\')
        write('tab-mujoco.tex', t+[r'\bottomrule', r'\end{tabular}', r'\end{table}', ''])
def write(n, t): open(os.path.join(OUT, n), 'w', encoding='utf8', newline='\n').write('\n'.join(t))
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--exe', required=True); p.add_argument('--cabs', required=True); p.add_argument('--results'); p.add_argument('--extra'); p.add_argument('--shots'); p.add_argument('--soft', help='MuJoCo drives of the first rebuild with soft contacts'); p.add_argument('--out', default=OUT); A = p.parse_args(); OUT = os.path.abspath(A.out); FIG = os.path.join(OUT, 'figures'); os.makedirs(FIG, exist_ok=True); F = fleet(os.path.abspath(A.exe)); family(F); forces(); C = familyTable(F, A.cabs); X = json.load(open(A.extra)) if A.extra else {}; numbers(C, X, json.load(open(A.results)).get('tries', 4224) if A.results else 4224); print('family done')
    if A.shots: rig(A.shots); print('rig done')
    if A.results:
        R = json.load(open(A.results)); vehicles(R, X.get('best')); gaze(R); tables(R, X); values(R, X); whole(X); tableWhole(X, R)
        if R.get('front'): frontier(R, X.get('seed', sorted(R['front'])[0]))
        print('results done')
