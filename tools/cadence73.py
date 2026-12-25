"""Offline PC trial only. No bridge registration. Never sends a control."""
import copy
import gc
import json
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import torch
from pair70 import api, p, r, ev, digest, clock, host, Capture
from sequence73 import NAMES, window, control, snapshot

MODES = ('graph', 'pairs', 'front', 'alternate')


def schedule(mode, i):
    if i == 0 or mode == 'pairs':
        return [(0, 1), (2, 3)]
    if mode == 'front':
        return [(0, 1+(i-1)%3)]
    if mode == 'alternate':
        return [(0, 3) if i%2 else (1, 2)]
    raise ValueError(mode)


class Bank(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.tokens = torch.zeros((4, 1920, 1024), device='cuda')

    def forward(self, _):
        return self.tokens


class PairExperiment:
    """One encoder, one private bank per schedule. Only one active request at a time."""
    def __init__(self, engine, rig):
        self.engine = engine
        assert engine.out_shape == (2, 1920, 1024)
        self.stream = torch.cuda.Stream()
        self.stream.wait_stream(torch.cuda.current_stream())
        self.pool = ThreadPoolExecutor(max_workers=2)
        self.rgb = host((2, 512, 960, 3), torch.uint8)
        self.arr = self.rgb.numpy()
        self.hstate = host(11, torch.float32)
        self.banks, self.graphs, self.indices = {}, {}, {}
        self.cal = r.make_calibration(rig)
        with torch.cuda.stream(self.stream):
            self.raw = torch.zeros_like(self.rgb, device='cuda')
            self.state = torch.zeros((1, 11), device='cuda')
            self.tokens = torch.empty(engine.out_shape, device='cuda', dtype=torch.float32)
            self.encode = Capture(self.vision)
            self.dummy = torch.zeros((1, 4, 3, 512, 960), device='cuda')
            pos = r.model._pos3d(self.dummy, 4, self.cal)
            for mode in MODES[1:]:
                head = copy.copy(r.model)
                head._modules = r.model._modules.copy()
                head._pos3d = lambda *a, **k: pos
                self.banks[mode] = head.backbone = Bank()
                self.graphs[mode] = Capture(lambda: head(self.dummy, self.state[:, :7],
                                                         self.state[:, 7:], calib=self.cal))
                for i in range(4):
                    for pair in schedule(mode, i):
                        self.indices[pair] = torch.tensor(pair, device='cuda')
        self.stream.synchronize()
        self.reset()

    def reset(self):
        self.source = {k: [None]*4 for k in self.banks}
        self.next = {k: 0 for k in self.banks}
        self.prev = {k: None for k in self.banks}
        with torch.cuda.stream(self.stream):
            for bank in self.banks.values():
                bank.tokens.zero_()
        self.stream.synchronize()

    def vision(self):
        x = (self.raw.permute(0, 3, 1, 2).float()/255).contiguous()
        ctx = self.engine.ctx
        if not (ctx.set_tensor_address('images', x.data_ptr()) and
                ctx.set_tensor_address('tokens', self.tokens.data_ptr()) and
                ctx.execute_async_v3(torch.cuda.current_stream().cuda_stream)):
            raise RuntimeError('Pair engine submission failed')
        return self.tokens

    def decode(self, job):
        i, img = job
        rgb = r.decode_jpeg(img)
        if rgb.shape != (512, 960, 3) or rgb.dtype != np.uint8:
            raise ValueError('Invalid JPEG size or format')
        self.arr[i] = rgb

    def step(self, mode, i, pkt, start):
        t = pkt['t_us']
        assert i == self.next[mode] and (i == 0 or t == self.prev[mode]+100000)
        assert tuple(pkt['images']) == r.ORDER and torch.equal(r.make_calibration(pkt['calibration']), self.cal)
        cmd = pkt['navigation']['command']
        assert cmd in r.COMMANDS and r.feedback(pkt['ego'])
        self.hstate.numpy()[:] = r.kinematics(pkt['ego']) + [float(c == cmd) for c in r.COMMANDS]
        assert np.isfinite(self.hstate.numpy()).all()
        with torch.cuda.stream(self.stream):
            self.state.copy_(self.hstate.view(1, 11), non_blocking=True)
            for pair in schedule(mode, i):
                # Wait for the previous pinned copy before reusing its host storage.
                self.stream.synchronize()
                list(self.pool.map(self.decode, enumerate(pkt['images'][r.ORDER[j]] for j in pair)))
                self.raw.copy_(self.rgb, non_blocking=True)
                self.banks[mode].tokens.index_copy_(0, self.indices[pair], self.encode())
                for j in pair:
                    self.source[mode][j] = t
            age = [(t-s)//1000 for s in self.source[mode]]
            assert min(age) >= 0 and max(age) <= dict(pairs=0, front=200, alternate=100)[mode]
            self.next[mode] += 1
            self.prev[mode] = t
            out = self.graphs[mode]()
            u = control(out, pkt, start)
        return out, u, age


@torch.inference_mode()
def measure():
    assert digest(api['api']['private']/(api['label']+'.plan')) == api['signature']
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    path = ev/'native73.json'
    baseline = json.loads(path.read_text())
    assert (baseline['tracker'], baseline['checkpoint'], baseline['gpu'], baseline['torch']) == (
        r.TRACKER, r.SHA, torch.cuda.get_device_name(), torch.__version__)
    r.model.backbone = torch.nn.Identity()
    gc.collect()
    torch.cuda.empty_cache()
    from trt_runtime import Runtime, PLAN
    live = Runtime()
    _, first = next(window(NAMES[0]))
    live.prepare('trt-graph', first['calibration'])
    exp = PairExperiment(api['api']['Trt'](api['label']), first['calibration'])

    def run(mode, i, pkt):
        torch.cuda.synchronize()
        start = clock()
        if mode == 'graph':
            u = live.predict('trt-graph', pkt)
            out, age = live.output, [0]*4
        else:
            out, u, age = exp.step(mode, i, pkt, start)
        return dict(age=age, **snapshot(out, u, start))

    for mode in MODES:
        run(mode, 0, first)
    rows = []
    for name in NAMES:
        exp.reset()
        for i, (key, pkt) in enumerate(window(name)):
            ref = baseline['rows'][len(rows)]
            assert key == {k: v for k, v in ref.items() if k != 'native'}
            j = len(rows) % len(MODES)
            order = MODES[j:] + MODES[:j]
            result = {k: run(k, i, pkt) for k in order}
            if i == 0:
                assert len({result[k]['sha256'] for k in MODES[1:]}) == 1
            rows.append(dict(**key, order=order, result=result))
        print(name, len(rows), [round(float(np.median([x['result'][k]['ms'] for x in rows])), 1)
                                for k in MODES], flush=True)
    assert len(rows) == len(baseline['rows'])
    report = dict(reference=digest(path), graph=PLAN, pair=api['signature'], cameras=r.ORDER,
                  checkpoint=r.SHA, tracker=r.TRACKER, rows=rows)
    (ev/'cadence73.json').write_text(json.dumps(report, allow_nan=False))
    exp.pool.shutdown()
    live.pool.shutdown()


if __name__ == '__main__':
    measure()
