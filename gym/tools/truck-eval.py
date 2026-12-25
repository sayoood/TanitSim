"""Hall 5: tests looking brains in several vehicles, without trying things out. Every brain gets the same situations.
  python gym/tools/truck-eval.py --exe <truck-look.exe> --out <folder> [--veh 0,8,16] [--envs 2112] [--tries 1] [--head free] [--jobs 3] [--seed 5] name=file ...
Prints one row per brain and vehicle, writes <out>/eval.json. right: share of tries done right, mean of the eleven situations; +-: one standard error"""
import argparse, json, math, os, subprocess
from concurrent.futures import ThreadPoolExecutor
S = ['follow', 'left', 'right', 'merge', 'cross', 'turn', 'turnleft', 'zebra', 'pass', 'round', 'rescue']
def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--exe', required=True); ap.add_argument('--out', required=True); ap.add_argument('--veh', default='0,8,16'); ap.add_argument('--envs', type=int, default=2112); ap.add_argument('--tries', type=int, default=1); ap.add_argument('--head', default='free'); ap.add_argument('--jobs', type=int, default=3); ap.add_argument('--threads', type=int, default=2); ap.add_argument('--seed', type=int, default=5); ap.add_argument('--more', default=''); ap.add_argument('brains', nargs='+'); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True); A.exe = os.path.abspath(A.exe)
    todo = [(*b.split('=', 1), int(v)) for b in A.brains for v in A.veh.split(',')]
    def one(q):
        name, f, v = q; j = os.path.join(A.out, f'{name}-{v}-{A.head}.json'); a = [A.exe, 'eval', f, f'tries={A.tries}', f'envs={A.envs}', 'parts=22', f'threads={A.threads}', f'veh={v}', f'seed={A.seed}', f'json={j}', *([f'head={A.head}'] if A.head != 'free' else []), *A.more.split()]
        r = subprocess.run(a, capture_output=True, text=True)
        if r.returncode or not os.path.exists(j): raise SystemExit(f'{name} {v}: {r.stdout[-300:]} {r.stderr[-300:]}')
        return name, v, json.load(open(j))
    out = []; print(f"{'brain':14s} veh  right  +-  off | "+' '.join(f'{s[:8]:>8s}' for s in S))
    with ThreadPoolExecutor(A.jobs) as p:
        for name, v, d in p.map(one, todo):
            per = [(q[1]/q[0] if q[0] else float('nan')) for q in d['per']]; n = [q[0] for q in d['per']]; se = 100*math.sqrt(sum(p_*(1-p_)/m for p_, m in zip(per, n) if m))/len(per)
            print(f"{name:14s} {v:3d}  {d['right']:5.1f} {se:3.1f} {d['off']:4.1f} | "+' '.join(f'{100*p_:8.0f}' for p_ in per), flush=True); out.append(dict(brain=name, vehicle=v, right=d['right'], error=se, off=d['off'], looks=d['looks'], per=d['per']))
    json.dump(out, open(os.path.join(A.out, 'eval.json'), 'w'))
if __name__ == '__main__': main()
