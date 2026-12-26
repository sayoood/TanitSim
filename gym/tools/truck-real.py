"""Hall 5: do the steering wheel, the pedals and the vehicle behave like those of a real truck?

  python gym/tools/truck-real.py [--json out.json]

Compares the numbers of this hall (truck-family.py, gym/engine/truck.h, gym/engine/car_env.h) with curves that others measured in real trucks. Exit code 1 when one of them is outside its limit.
The driver place has 78 % of the real size (S). Angles and times are those of the real truck; a force counts S^3 and a torque S^4 times, so that a force keeps its ratio to the weight of the driver (robot 34 kg, 0.47 times a person of 72 kg).
Sources: [P] Peter 2012, Chalmers and Volvo Trucks, a Volvo FH on the test track (steering torque pages 53 and 157, brake pedal figure 36). [T] Tagesson 2014, Chalmers and Volvo (figure 3.1 at 80 km/h, table 3.1).
[D] Dreyfuss, as quoted in [P], page 22. [A] SAE 2020-01-0882, figure 14 and table 4: loaded and empty tractors with trailers. Points were read from the printed curves; that is good to about 0.3 N m and 5 N."""
import argparse, importlib.util, json, math, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); S = .78; G = 9.81
OUT = ((10, 2.4), (20, 3.5), (30, 4.1), (50, 4.85)); BACK = ((0, -1.3), (20, 1.1), (30, 2.0), (50, 2.7))      # [T]: degrees, N m, wheel turned further and on its way back
PEDAL = ((12, 22), (17, 45), (22, 57), (27, 70), (32, 85), (37, 100), (42, 115), (47, 127), (52, 140), (57, 158), (62, 190), (67, 225), (72, 256), (77, 300), (82, 338), (92, 368), (97, 400), (109, 435))      # [P]: mm, N
TURN = (7, 8.5)      # [P]: N m in 90 degree turns; for a moment 11 and 19 at the end stop
def load():
    s = importlib.util.spec_from_file_location('truck_family', os.path.join(HERE, 'truck-family.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m.cab
def text(name): return open(os.path.join(HERE, '..', 'engine', name), encoding='utf8').read()
def laws():
    """the numbers of the wheel law, of the brake and of the vehicle as they stand in the engine, so that this check cannot drift away from it"""
    e = text('car_env.h'); t = text('truck.h'); n = r'(-?\d*\.?\d+)f?'
    w = re.search(rf'WHEEL\[6\] = \{{{n}, {n}, {n}, {n}, {n}, {n}\}}', e); b = re.search(rf'BRAKE_AT = {n}', e); k = re.search(rf'UNDER\[2\] = \{{{n}, {n}\}}, SIDESLIP = {n}', t)
    assert w and b and k, 'the laws are not where they were'; return [float(x) for x in w.groups()], float(b[1]), [float(x) for x in k.groups()]
def wheel(q, law, angle, speed, ffb=2.25, h=1.):
    """torque at the rim (N m, real truck) while the wheel is turned further, and on the way back. ffb: mean of the training (0.5 to 4)"""
    a0, a1, b0, b1, c0, c1 = law; k = q['spring']+ffb*min(a0+(a1-a0)*h+speed*(b0+(b1-b0)*h), 1.4)/(1+angle*(c0+(c1-c0)*h)); f = lambda s: (k*angle+s*q['friction'])/S**4; return f(1), f(-1)
def brake(q, at, stroke, h=1.):
    """force at the pad (N, real truck) after a way of the pad in mm of the real truck"""
    a = min(stroke/1000*S/.195, .436332); return q['brake']*(1+h*min((a/at)**2, 1))*(a+.02)/.195/S**3
def rows():
    q = load()(1.); law, at, (u0, u1, slip) = laws(); deg = math.pi/180; R = []
    def add(what, unit, own, real, lo, hi, src): R.append(dict(what=what, unit=unit, own=own, real=real, lo=lo, hi=hi, src=src, ok=lo <= own <= hi))
    add('Wheel, outside', 'mm', 2000*(q['R']+q['r'])/S, '450, 500', 445, 505, 'P'); add('Wheel, tilt', 'deg', q['tilt'], '10 to 42', 10, 42, 'Volvo FH, Actros')
    for a, r in OUT: add(f'Wheel at 80 km/h, turned {a} deg', 'N m', wheel(q, law, a*deg, 22.2)[0], f'{r:.1f}', .8*r, 1.2*r, 'T')
    for a, r in BACK[2:]: add(f'the same on the way back, {a} deg', 'N m', wheel(q, law, a*deg, 22.2)[1], f'{r:.1f}', r-.6, r+.6, 'T')
    add('Wheel friction', 'N m', q['friction']/S**4, '1.1 to 1.3', 1., 1.4, 'T')
    # the wheel of this hall turns 149 degrees where a real one turns two and a half times; the angle of the road wheels is what counts
    add('Wheel in a tight turn, 3 m/s', 'N m', wheel(q, law, 2.2, 3)[0], '7 to 8.5', 6.5, 9, 'P')
    add('Wheel inertia', 'kg m2', q['inertia']/S**4, '0.10', .08, .14, 'estimate')
    for x, r in PEDAL[2::2]+PEDAL[-1:]: add(f'Brake pedal at {x} mm', 'N', brake(q, at, x), str(r), .78*r, 1.22*r, 'P')
    add('Throttle, full', 'N', q['throttle']*(.436332+.025)/.195/S**3, '18 to 45', 17.8, 44.5, 'D')
    soft = G*3.7/u1; add('Tractor: understeer gradient', 'rad/g', u1, '0.08', .06, .1, 'T')
    v = 50/3.6; add('Lateral acceleration for 100 deg at 50 km/h', 'g', 100*deg/20*v*v/(3.7*(1+v*v/soft))/G, '0.33', .28, .38, 'T')
    n = r'([\d.]+)f'; t = text('truck.h'); acc = float(re.search(rf'v\.ACC = G\({n}, {n}\)', t)[2]); late = float(re.search(rf'v\.LAGE = {n}', t)[1]); go = lambda s: acc*(s-late)
    add('Speed 3 s after pulling away', 'm/s', go(3), '2.8 (2.1 to 3.8)', 1.9, 3.8, 'A'); add('Speed 12 s after pulling away', 'm/s', go(12), '6.9 (4.5 to 8.9)', 4.5, 8.9, 'A')
    add('Time for the first 25 m', 's', late+math.sqrt(50/acc), '8.3', 7, 10, 'A')
    return R
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--json'); A = p.parse_args(); R = rows()
    for r in R: print(f"{'  ' if r['ok'] else '!!'} {r['what']:44s} {r['own']:8.3g} {r['unit']:6s} real {r['real']:>10s}   [{r['src']}]")
    if A.json: json.dump(R, open(A.json, 'w'), indent=1)
    sys.exit(0 if all(r['ok'] for r in R) else 1)
