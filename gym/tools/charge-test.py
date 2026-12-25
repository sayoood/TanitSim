"""Integration hall: test of every skill of one policy, always from the very start of the skill and without exploration noise. Writes one line per policy.

  python charge-test.py <engine.exe> <policy.bin> <out.json> [tries=512] [seed=11] [threads=6]

Get in and get out: from the first to the last second of the plan. Drive: 20 s along drives the policy never saw. Plug in: from standing beside the closed door until the plug is locked in the car. Finish: from the full battery until plug and flap are back in place.
Whole mission: in, drive, out, plug in, charge, finish in one go; one fall or one stop ends the try."""
import json, re, subprocess, sys, time, pathlib
P = pathlib.Path(__file__).resolve().parents[2]; exe, policy, out = sys.argv[1:4]; O = dict(a.split('=') for a in sys.argv[4:]); n = int(O.get('tries', 512)); seed = O.get('seed', '11'); th = O.get('threads', '6'); base = [exe, 'eval', P/'public/charge-model.bin', P/'public/rig-plans.bin', f'resume={policy}', f'plans2={P}/public/charge-plans-2.bin', f'plans3={P}/public/charge-plans-3.bin', f'threads={th}', f'parts={th}', f'seed={seed}', f'envs={n}']
def run(*a): return subprocess.run([str(v) for v in base+list(a)], capture_output=True, text=True).stdout
def num(p, s): m = re.search(p, s); return [float(v) for v in m.groups()] if m else None
t = time.time(); a = run('horizon=45'); d = run('horizon=20', 'only=2', 'drive=1', f'drives={P}/public/gym-drives.bin'); b = run('horizon=60', 'only=3'); c = run('horizon=70', 'only=4'); m = run('chaintest=1', 'horizon=170', f'drives={P}/public/gym-drives.bin', 'drive=.35')
r = dict(policy=pathlib.Path(policy).name, tries=n, seed=int(seed), enter=num(r'enter ([\d.]+) % \((\d+) of (\d+)\)', a), leave=num(r'leave ([\d.]+) % \((\d+) of (\d+)\)', a), drive=num(r'finished ([\d.]+) %, steering error ([\d.]+) deg, pedal error ([\d.]+) %', d), plug=num(r'plug in: (\d+) tries, right ([\d.]+) %, way done ([\d.]+)', b), finish=num(r'finish: (\d+) tries, right ([\d.]+) %, way done ([\d.]+)', c), mission=num(r'whole chain ([\d.]+) % \((\d+) of (\d+) tries\)', m), text=re.findall(r'whole chain.*', m), seconds=round(time.time()-t))
r['short'] = dict(enter=r['enter'] and r['enter'][0], drive=r['drive'] and r['drive'][0], leave=r['leave'] and r['leave'][0], plug=r['plug'] and r['plug'][1], finish=r['finish'] and r['finish'][1], mission=r['mission'] and r['mission'][0])
pathlib.Path(out).write_text(json.dumps(r, indent=1), encoding='utf8'); print(r['policy'], r['short'], r['text'], r['seconds'], 's')
