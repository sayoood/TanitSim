"""Exercise the actual PC mixed graph + selective FP32 rerun on the same sequences."""
import json
import torch
from pair70 import api, p, r, ev, digest, clock, elapsed
from commands import tensor_hash
from sequence73 import NAMES, window
from trt_runtime import Runtime, PLAN, REVIEW, MARGIN


@torch.inference_mode()
def measure():
    source = ev / 'native73.json'
    graph = ev / 'cadence73.json'
    base = json.loads(source.read_text())
    trt = json.loads(graph.read_text())
    assert digest(source) == trt['reference'] and trt['graph'] == PLAN
    assert (base['tracker'], base['checkpoint'], base['gpu'], base['torch']) == (
        r.TRACKER, r.SHA, torch.cuda.get_device_name(), torch.__version__)
    live = Runtime()
    _, first = next(window(NAMES[0]))
    live.prepare(REVIEW, first['calibration'])
    live.predict(REVIEW, first)
    rows = []
    for name in NAMES:
        for key, pkt in window(name):
            ref = base['rows'][len(rows)]
            arm = trt['rows'][len(rows)]['result']['graph']
            assert key == {k: v for k, v in ref.items() if k != 'native'}
            out = []
            torch.cuda.synchronize()
            start = clock()
            u = live.predict(REVIEW, pkt, out.append)
            torch.cuda.synchronize()
            ms = elapsed(start)
            assert len(out) == 1 and all(t.isfinite().all() for t in out[0])
            state = api['state'](u, tensor_hash(out[0]))
            info = u['plan']['review']
            assert info['triggered'] == (info['margin'] <= MARGIN)
            assert tensor_hash(live.output) == arm['sha256']
            assert info['mixed_index'] == arm['index']
            assert state['sha256'] == (ref['native'] if info['triggered'] else arm)['sha256']
            rows.append(dict(**key, ms=ms, audit=info, state=state, delta=p.compare(ref['native'], state)))
        print(name, len(rows), sum(t['audit']['triggered'] for t in rows),
              sum(t['delta']['index_same'] for t in rows), flush=True)
    assert len(rows) == len(base['rows'])
    (ev/'guard73.json').write_text(json.dumps(dict(reference=digest(source), graph=digest(graph),
        margin=MARGIN, tracker=r.TRACKER, checkpoint=r.SHA, rows=rows), allow_nan=False))
    live.pool.shutdown()


if __name__ == '__main__':
    measure()
