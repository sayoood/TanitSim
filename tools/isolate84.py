"""Native FP32 counterfactual camera swaps. Never drive with a hybrid observation."""
import itertools
import json
import time
import torch
from infer84 import r, inputs, ev, digest
from commands import tensor_hash


@torch.inference_mode()
def run():
    assert r.PROFILE == 'reference' and r.SCALE == 1 and r.DTYPE == torch.float32
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    src = ev/'infer84.json'
    data = json.loads(src.read_text())
    hashes, packets, _ = inputs()
    assert hashes == data['sources'] and data['checkpoint'] == r.SHA
    report = []
    for row, pair in zip(data['rows'],packets,strict=True):
        if row['native_effect']['index_same'] and row['native_effect']['action_same']:
            continue
        tests=[]
        names=row['changed']
        for mask in itertools.product((0,1), repeat=len(names)):
            on=[name for name, flag in zip(names, mask) if flag]
            images={c:pair['on' if c in on else 'off']['images'][c] for c in r.ORDER}
            pkt=dict(pair['off'], images=images)
            x, kin, cmd, calibration = r.inputs(**pkt)
            out = r.model(x, kin, cmd, calib=calibration)
            values = r.rank(out[1].float().sigmoid()[0], True)
            assert values.isfinite().all() and out[0].isfinite().all()
            scores,idx=values.topk(3)
            result=r.finish(*out,pkt['ego']['vx'],pkt['t_us'],time.perf_counter(),2.764,True)
            win = int(idx[0])
            assert result['plan']['index'] == win
            sha = tensor_hash(out)
            if not on or on==names:
                assert sha==row['native']['on' if on else 'off']['sha256']
            tests.append(dict(on=on,indices=idx.tolist(),scores=scores.tolist(),
                              gap=float(scores[0]-scores[1]),end=out[0][0,win,-1].tolist(),
                              controls=[result[k] for k in ('steer','throttle','brake')],sha256=sha))
        report.append(dict(i=row['i'],tests=tests))
        print(row['i'],names,[v['indices'][0] for v in tests], flush=True)
    (ev/'isolate84.json').write_text(json.dumps(dict(source=digest(src),rows=report),allow_nan=False))


if __name__ == '__main__':
    run()
