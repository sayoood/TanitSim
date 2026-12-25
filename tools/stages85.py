"""Offline RTX 4060 replay of full, recorded, four-view inputs. No simulator controls."""
from pathlib import Path
import hashlib
import json
import statistics
import time
import zipfile
import numpy as np
import torch
import refe
from trt_runtime import Runtime, GPU, PLAN

ev = Path('evidence')
run = 'stone85-rain'
clock = time.perf_counter
sha = lambda b: hashlib.sha256(b).hexdigest()


class Meter(Runtime):
    def __init__(self):
        # Record actual per-replay events, never capture-time Python wall clocks.
        self.events = [torch.cuda.Event(enable_timing=True, external=True) for _ in range(4)]
        super().__init__()
        self.head.backbone.register_forward_pre_hook(self.start_vision)
        self.head.backbone.register_forward_hook(self.end_vision)

    def start_vision(self, *args):
        self.events[1].record()

    def end_vision(self, *args):
        self.events[2].record()

    def forward(self):
        self.events[0].record()
        out = super().forward()
        self.events[3].record()
        return out

    def times(self):
        self.events[-1].synchronize()
        return [s.elapsed_time(e) for s, e in zip(self.events, self.events[1:])]


def observations():
    manifest = json.loads((ev / (run+'.json')).read_bytes())
    trace = (ev / (run+'-trace.jsonl')).read_bytes()
    audit = json.loads((ev / (run+'-review.json')).read_bytes())
    assert audit['traceSHA256'] == sha(trace) and audit['engine']['engine_sha256'] == PLAN
    logs = [json.loads(row) for row in trace.splitlines()]
    i = 0
    for part in manifest['files']:
        path = Path(part['path'])
        assert path.parent == ev and path.name.startswith(run+'-') and sha(path.read_bytes()) == part['sha256']
        with zipfile.ZipFile(path) as archive:
            meta = json.loads(archive.read('manifest.json'))
            rig = meta['rig']
            for row in meta['frames']:
                if not row.get('result'):
                    continue
                log = logs[i]
                assert row['tick'] == 6*i and log['t_us'] == 100000*i
                images = {key: archive.read(row['paths'][key]) for key in refe.ORDER}
                assert list(map(sha,images.values())) == log['jpeg']
                yield log, dict(images=images, calibration=rig, ego=log['ego'],
                                navigation=log['navigation'], t_us=log['t_us'])
                i += 1
    assert i == len(logs) == 301


@torch.inference_mode()
def run_test():
    assert torch.cuda.get_device_name() == GPU and refe.PROFILE == 'reference'
    meter = Meter()
    rows = []
    try:
        # Keep the observations in host memory so ZIP reads never enter timings.
        packets = list(observations())
        meter.prepare('trt-graph', packets[0][1]['calibration'])
        for _,pkt in packets[:4]:
            meter.predict('trt-graph',pkt)
        for i,(log,pkt) in enumerate(packets):
            tensors = []
            start = clock()
            answer = meter.predict('trt-graph',pkt,tensors.append)
            elapsed = (clock()-start)*1000
            prep,vision,planner = meter.times()
            assert 0 < vision < elapsed and 0 < planner < elapsed and 0 < prep < elapsed
            path,logits = (t[0].detach().cpu().numpy() for t in tensors[0])
            digest = sha(np.column_stack((path.reshape(64,60),logits)).astype('<f4').tobytes())
            assert digest == log['sha'] and answer['plan']['index'] == log['winner'], i
            rows.append(dict(tick=6*i,sha=digest,prep=prep,vision=vision,planner=planner,
                             rest=elapsed-prep-vision-planner,total=elapsed))
            if i%100==0:
                print(i,vision,planner,elapsed,flush=True)
    finally:
        meter.pool.shutdown()
    doc = dict(gpu=GPU,torch=str(torch.__version__),checkpoint=refe.SHA,engine=PLAN,rows=rows)
    print({k:statistics.median(r[k] for r in rows) for k in ('prep','vision','planner','rest','total')})
    (ev/'stages85.json').write_text(json.dumps(doc,allow_nan=False))


if __name__ == '__main__':
    run_test()
