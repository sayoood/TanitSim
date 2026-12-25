"""Measure C1 engine layer costs on the PC, independent of browser workload."""
import sys, runpy, json, statistics, hashlib
from pathlib import Path
import torch

api = runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import tensorrt_bindings as trt

class Profile(trt.IProfiler):
    def __init__(self):
        trt.IProfiler.__init__(self)
        self.rows=[]
    def report_layer_time(self, name, ms):
        self.rows.append((name, float(ms)))

@torch.inference_mode()
def run():
    label = sys.argv[1] if len(sys.argv)>1 else 'vision16-packed-l3'
    if not label.isascii() or not all(c.isalnum() or c=='-' for c in label): raise ValueError('Label')
    net=api['Trt'](label)
    assert net.spatial==(512,960)
    if label=='vision16-packed-l3':
        assert net.info['engine_sha256']=='1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd'
    torch.manual_seed(33)
    x=torch.rand((4,3,512,960),device='cuda')
    start,end=[torch.cuda.Event(enable_timing=True) for i in range(2)]
    for _ in range(5):ref=net(x)
    torch.cuda.synchronize()
    elapsed=[]
    for _ in range(16):
        start.record()
        out=net(x)
        end.record()
        end.synchronize()
        elapsed.append(start.elapsed_time(end))
    assert torch.isfinite(ref).all() and torch.equal(ref,out)
    profiler=Profile()
    net.ctx.profiler=profiler
    net.ctx.enqueue_emits_profile=False
    reports=[]
    for _ in range(9):
        profiler.rows.clear()
        y=net(x)
        net.stream.synchronize()
        assert net.ctx.report_to_profiler()
        assert torch.equal(y,ref)
        reports.append(profiler.rows.copy())
    order=[name for name,_ in reports[0]]
    assert order and all([k for k,_ in report]==order for report in reports)
    # First instrumented pass may include setup.
    costs=[statistics.median(r[i][1] for r in reports[1:]) for i in range(len(order))]
    proof=dict(version=trt.__version__,label=label,device=net.info['device'],engine=net.info['engine_sha256'],
               input='synthetic uniform torch.cuda seed 33',unprofiled_ms=elapsed,
               median_ms=statistics.median(elapsed),instrumented_ms=[sum(x[1] for x in r) for r in reports],
               names=order,medians=costs,ms=[[x[1] for x in r] for r in reports],
               digest=hashlib.sha256(ref.cpu().numpy().tobytes()).hexdigest())
    print('ms',proof['median_ms'],sum(costs),len(order))
    for j in range(min(32,len(order))):print(j,round(costs[j],4),order[j][:170])
    target=api['root']/'evidence'/('trt33-'+label+'.json')
    target.write_text(json.dumps(proof,allow_nan=False))
    del net.ctx,net

if __name__=='__main__':run()
