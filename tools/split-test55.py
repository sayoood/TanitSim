"""Single-PC measurement, no networking. Use only verified v54 feedback captures."""
import json
import runpy
import time
import zipfile
from pathlib import Path
import numpy as np
import torch

api = runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import precision as p
from commands import packet_at, tensor_hash, valid_rig
from split_score import SplitScore

refe = p.refe
root = api['root']
folder = root / 'evidence'
label = 'vision16-packed-b2-l3'
signature = '86bf9bd1ab1fa48111e6a363e1ae2b86d5511d1ca7606cfd42ccc948820c66ec'


def samples():
    for name in ['turn', 'follow', 'signal', 'bends', 'circle', 'unmarked', 'q4']:
        files = json.loads((folder / f'quick54-{name}.json').read_text())['updated']['files']
        frames = []
        for f in files:
            path = root / f['path']
            assert path.parent.resolve() == folder.resolve() and api['digest'](path) == f['sha256']
            with zipfile.ZipFile(path) as z:
                m = json.loads(z.read('manifest.json'))
                assert valid_rig(m['rig']) and m['config']['refeMode'] == 'feedback'
                for r in m['frames']:
                    if r.get('result'):
                        frames.append((f, m['rig'], m['config'], r))
        for idx in np.linspace(0, len(frames)-1, 6, dtype=int):
            f, rig, cfg, r = frames[idx]
            with zipfile.ZipFile(root / f['path']) as z:
                packet = packet_at(z, dict(rig=rig, config=cfg), r)
            assert r['result']['plan']['checkpoint'] == refe.SHA
            yield name, f['sha256'], r, packet


def state(u, sha):
    plan = u['plan']
    return dict(index=plan['index'], path=plan['trajectory'], value=plan['predicted_score'],
                controls=[u[k] for k in ('steer','throttle','brake')], sha256=sha)


def prediction(out, pkt):
    assert all(t.isfinite().all() for t in out)
    e = pkt['ego']
    u = refe.finish(*out, e['vx'], pkt['t_us'], time.perf_counter(), e['wheelbase_m'], True, tracker='arc-ddc-v1')
    return state(u, tensor_hash(out))


def timed(fn):
    torch.cuda.synchronize()
    start = time.perf_counter()
    x = fn()
    torch.cuda.synchronize()
    return x, (time.perf_counter()-start)*1000


def size(x):
    if torch.is_tensor(x):
        assert x.dtype == torch.float32
        return x.element_size()*x.numel()
    return sum(map(size, x))


def stats(nums):
    return dict(median=float(np.median(nums)), p95=float(np.percentile(nums,95)), maximum=max(nums))


@torch.inference_mode()
def measure(guard=False):
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    assert refe.DTYPE == torch.float32 and api['digest'](api['private'] / (label+'.plan')) == signature
    engine = api['Trt'](label)
    m = refe.model
    split = SplitScore(m)
    rows = []
    for name, sha, r, pkt in samples():
        t = {}
        x, kin, cmd, calib = refe.inputs(**pkt)
        native = prediction(m(x, kin, cmd, calib=calib), pkt)
        pos = m._pos3d(x, 4, calib).chunk(2, dim=1)
        images = x.flatten(0,1).chunk(2)
        tokens, workers = [], []
        for i in range(2):
            z, t[f'vision{i}'] = timed(lambda: engine(images[i]))
            tokens.append(z)
            w, t[f'worker{i}'] = timed(lambda: split.worker(z, pos[i]))
            workers.append(w)
        out, t['score'] = timed(lambda: split.decode_workers(*workers, kin, cmd))
        parts, t['old_parts'] = timed(lambda: [split.partial(z, p0) for z,p0 in zip(tokens,pos)])
        before, t['old_score'] = timed(lambda: split.decode(split.merge(*parts),kin,cmd))
        if not rows:
            # Measure actual tensor shapes with no wire serialization or padding.
            from split_score import score_query, answer
            a, b = workers
            _, q = split.propose(a.scene, b.scene, kin, cmd)
            calls = []
            for block, pair in zip(m.score_dec, b.projected, strict=True):
                _, query = score_query(block, q)
                calls.append([size(query), size(answer(query,pair))])
            traffic = dict(previous=size(parts[1]), scene=size(b.scene), calls=calls,
                           total=size(b.scene)+sum(map(sum,calls)), kv_storage=size(b.projected))
            print(traffic, flush=True)
        candidate = prediction(out,pkt)
        paired = prediction(before,pkt)
        t['serial_compute'] = sum(t[k] for k in ['vision0','vision1','worker0','worker1','score'])
        if guard:
            from tracking import pursue
            e = pkt['ego']
            for plan in [native, paired, candidate]:
                plan['previous_controls'] = plan['controls']
                c = pursue(plan['path'], e['vx'], e['wheelbase_m'])
                plan['controls'] = [c[k] for k in ('steer','throttle','brake')]
        logged = p.compare(state(r['result'],None),candidate)
        del logged['raw_same']
        rows.append(dict(**(dict(native=native) if guard else {}),scenario=name, source=sha, tick=r['tick'], ms=t, output=candidate,
                         fp32=p.compare(native,candidate), paired=p.compare(paired,candidate), live=logged,
                         traj_delta=(before[0]-out[0]).abs().max().item(),
                         logit_delta=(before[1]-out[1]).abs().max().item()))
        if len(rows)%6 == 0:
            print(name,len(rows),flush=True)
    s = dict(frames=len(rows), warm=len(rows)-1, model=refe.SHA, engine=signature,
             gpu=torch.cuda.get_device_name(), torch=str(torch.__version__), payload_bytes=traffic,
             ms={k:stats([r['ms'][k] for r in rows[1:]]) for k in rows[0]['ms']},
             traj_delta=max(r['traj_delta'] for r in rows), logit_delta=max(r['logit_delta'] for r in rows))
    for k in ['paired','fp32','live']:
        s[k] = {field:sum(r[k][field] for r in rows) for field in rows[0][k] if field.endswith('_same')}
        for field in ['max_xy_m','max_control','steer_delta','score_delta']:
            s[k][field] = stats([r[k][field] for r in rows])
    if guard:
        s["tracker"] = "arc-ddc-v2"
    print(s,flush=True)
    (folder/('guard56.json' if guard else 'split55.json')).write_text(json.dumps(dict(summary=s,rows=rows),allow_nan=False))


if __name__ == '__main__':
    import sys
    measure('--guard' in sys.argv)
