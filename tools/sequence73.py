"""Build a native C1 baseline for time-ordered, high yaw rate sequences. PC only."""
import json, zipfile
import torch
from pair70 import api, p, r, ev, digest, clock, elapsed
from commands import packet_at, tensor_hash, valid_rig

N = 32
NAMES = 'turn follow signal bends circle unmarked q4'.split()


def window(name):
    files = json.loads((ev / f'quick54-{name}.json').read_text())['updated']['files']
    seq = []
    for f in files:
        path = ev.parent / f['path']
        assert path.parent.resolve() == ev.resolve() and digest(path) == f['sha256']
        with zipfile.ZipFile(path) as z:
            m = json.loads(z.read('manifest.json'))
            assert valid_rig(m['rig']) and m['config']['refeMode'] == 'feedback'
            meta = dict(rig=m['rig'], config=m['config'])
            seq.extend((path, f['sha256'], meta, a) for a in m['frames'] if a.get('result'))
    peak = max(range(len(seq)), key=lambda i: abs(seq[i][-1]['ego']['yaw']))
    start = max(0, min(len(seq)-N, peak-N//2))
    seq = seq[start:start+N]
    assert len(seq) == N
    for i, (path, sha, meta, a) in enumerate(seq):
        with zipfile.ZipFile(path) as z:
            pkt = packet_at(z, meta, a)
        assert r.feedback(pkt['ego']) and pkt['navigation']['command'] in r.COMMANDS
        assert a['tick'] == seq[0][-1]['tick'] + 6*i
        assert abs(pkt['t_us'] - seq[0][-1]['t_us'] - i*100000) <= 1
        key = dict(name=name, source=sha, tick=a['tick'], us=pkt['t_us'],
                   command=pkt['navigation']['command'], speed=pkt['ego']['vx'],
                   yaw_rate=pkt['ego']['yaw_rate'], peak=peak == start+i)
        yield key, pkt


def control(out, pkt, start):
    e = pkt['ego']
    return r.finish(*out, e['vx'], pkt['t_us'], start, e['wheelbase_m'], True)


def snapshot(out, u, start):
    torch.cuda.synchronize()
    duration = elapsed(start)
    assert all(t.isfinite().all() for t in out)
    return dict(ms=duration, **api['state'](u, tensor_hash(out)))


@torch.inference_mode()
def measure():
    assert r.PROFILE == 'reference' and r.SCALE == 1 and r.DTYPE == torch.float32
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    rows = []
    for name in NAMES:
        for key, pkt in window(name):
            for _ in range(1 if rows else 3):
                torch.cuda.synchronize()
                start = clock()
                x, k, cmd, cal = r.inputs(**pkt)
                out = r.model(x, k, cmd, calib=cal)
                u = control(out, pkt, start)
                state = snapshot(out, u, start)
            rows.append(dict(**key, native=state))
        print(name, len(rows), round(state['ms'], 1), flush=True)
    spec = dict(checkpoint=r.SHA, tracker=r.TRACKER, gpu=torch.cuda.get_device_name(),
                torch=torch.__version__, rows=rows)
    (ev/'native73.json').write_text(json.dumps(spec, allow_nan=False))


if __name__ == '__main__':
    measure()
