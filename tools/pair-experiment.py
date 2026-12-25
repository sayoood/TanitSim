"""Serial on a single PC. The two measured shards never run concurrently."""
import runpy, json, zipfile, time, gc
from pathlib import Path
import numpy as np
import torch

api = runpy.run_path(str(Path(__file__).with_name('engine-test.py')))
import precision as p
from commands import packet_at, tensor_hash
from paired_attention import Paired, Partial, combine, partial_attention
root, refe = api['root'], p.refe


def test_reduction():
    g = torch.Generator().manual_seed(33)
    errors = []
    for scale in [.01, 1., 25.]:
        q, k, v = [torch.randn((1, 4, n, 8), generator=g, dtype=torch.float64) for n in (7, 45, 45)]
        q *= scale
        k[..., :13, :] += 8
        parts = [Partial(None, *partial_attention(q, a, b)) for a, b in zip(k.split([13,32], -2), v.split([13,32], -2))]
        ref = torch.nn.functional.scaled_dot_product_attention(q, k, v)
        err = (ref - combine(*parts)).abs().max().item()
        assert err < 1e-11
        errors.append(err)
    return errors


class Constant(torch.nn.Module):
    def forward(self, x):
        assert x.shape==(4,3,512,960)
        return self.features


def readout(pair, pkt):
    assert all(t.dtype==torch.float32 and torch.isfinite(t).all() for t in pair)
    r = refe.finish(*pair, pkt['ego']['vx'], pkt['t_us'], time.perf_counter(), pkt['ego'].get('wheelbase_m', 2.8))
    plan = r['plan']
    return dict(index=plan['index'], value=plan['predicted_score'], path=plan['trajectory'],
                controls=[r['steer'],r['throttle'],r['brake']], sha256=tensor_hash(pair))


def timed(fn):
    torch.cuda.synchronize()
    start=time.perf_counter()
    out=fn()
    torch.cuda.synchronize()
    return out, 1000*(time.perf_counter()-start)


def percentiles(values):
    return dict(median=float(np.median(values)),p95=float(np.percentile(values,95)),maximum=max(values))


@torch.inference_mode()
def run():
    assert not torch.backends.cudnn.allow_tf32 and not torch.backends.cuda.matmul.allow_tf32
    reference = json.loads((root/'evidence/pc24a-metrics.json').read_text())
    name = 'vision16-packed-l3'
    packed = json.loads((root/('evidence/pc25-trt-'+name+'.json')).read_text())
    def lookup(source, key):
        return {(r['source'], r['tick'], r['command']):r[key] for r in source['rows']}
    native = lookup(reference, 'fp32')
    deployed = lookup(packed, packed['mode'])
    path = root/'spark-samples24.zip'
    digest = api['digest'](path)
    assert digest == reference['summary']['fixture_sha256'] == packed['fixture']
    assert refe.SHA == reference['summary']['model'] == packed['model']
    assert packed['engine']['engine_sha256']=='1519de8d7d28ece31733392a94e27f364a0680d24296b41e52774e3aff7e33cd'
    model = refe.model
    model.backbone = Constant()
    gc.collect()
    torch.cuda.empty_cache()
    engine = api['Trt']('vision16-packed-b2-l3')
    assert engine.batch==2 and engine.info['export']['model']==refe.SHA
    assert engine.info['export']['onnx']=='b5c4c62893f24a4550a1e6d8340cb80959104337039dd78276cb09aec8b38a4a'
    paired = Paired(model)
    rows, times = [], []
    full, compressed = 0, 0
    with zipfile.ZipFile(path) as z:
        data=json.loads(z.read('manifest.json'))
        for i, f in enumerate(data['frames'][:40]):
            pkt = packet_at(z, data['sources'][f['source']], f)
            (x,k,nav,calib), prep = timed(lambda: refe.inputs(**pkt))
            pos = model._pos3d(x,4,calib).chunk(2,dim=1)
            raw = x.flatten(0,1).chunk(2,dim=0)
            if not i:
                for _ in range(3):
                    a, b = [paired.partial(engine(u), v) for u, v in zip(raw, pos)]
                    paired.decode(paired.merge(a,b), k, nav)
                full = 2*1920*1024*4
                compressed = sum(t.numel()*t.element_size() for t in b)
                print('shapes', [list(v.shape) for v in b], full, compressed, flush=True)
            feats, parts = [None]*2, [None]*2
            row = dict(tick=f['tick'],source=f['source'],stage_ms=prep)
            for j in ([1,0] if i%2 else [0,1]):
                feats[j],dur = timed(lambda: engine(raw[j]))
                parts[j],tail = timed(lambda: paired.partial(feats[j],pos[j]))
                row['vision'+str(j)] = dur
                row['partial'+str(j)] = tail
                row['pair'+str(j)] = dur+tail
            context, row['merge'] = timed(lambda: paired.merge(*parts))
            model.backbone.features = torch.cat(feats)
            choice = pkt['navigation']['command']
            for cmd in [choice]+[c for c in refe.COMMANDS[:3] if c!=choice]:
                key = (f['source'],f['tick'],cmd)
                command = torch.tensor([[float(c==cmd) for c in refe.COMMANDS]],device=x.device)
                out, elapsed = timed(lambda: paired.decode(context,k,command))
                if cmd == choice:
                    row['decode'] = elapsed
                    row['idealized_local_only'] = max(row['pair0'],row['pair1'])+row['merge']+elapsed
                    row['sequential'] = row['pair0']+row['pair1']+row['merge']+elapsed
                    times.append(row)
                original = readout(model(x,k,command,calib=calib),pkt)
                reduced = readout(out,pkt)
                rows.append(dict(source=key[0],tick=key[1],command=cmd,recorded=cmd==choice,
                                 paired=original,merged=reduced,merge_only=p.compare(original,reduced),
                                 paired_vs_installed=p.compare(deployed[key],original),
                                 merged_vs_installed=p.compare(deployed[key],reduced),
                                 paired_vs_native=p.compare(native[key],original),
                                 merged_vs_native=p.compare(native[key],reduced)))
            if i%10==0:print(i,row,flush=True)
    assert len(rows)==120 and len(times)==40
    summary = {k:percentiles([r[k] for r in times]) for k in times[0] if k not in ('tick','source')}
    comparisons={}
    for key in ['merge_only','paired_vs_installed','merged_vs_installed','paired_vs_native','merged_vs_native']:
        changes=[r[key] for r in rows]
        metrics={k:sum(c[k] for c in changes) for k in changes[0] if k.endswith('_same')}
        metrics.update({k:percentiles([c[k] for c in changes]) for k in ('max_control','max_xy_m')})
        metrics['recorded_index_same']=sum(r[key]['index_same'] for r in rows if r['recorded'])
        comparisons[key]=metrics
        print(key,metrics['index_same'],metrics['controls_same'],metrics['max_xy_m']['maximum'])
    proof=dict(fixture=digest,engine=engine.info,full=full,compressed=compressed,tests=test_reduction(),
               timings=times,summary=summary,comparison=comparisons,rows=rows)
    print(summary)
    (root/'evidence/pair-experiment-33.json').write_text(json.dumps(proof,allow_nan=False))

if __name__=='__main__':run()
