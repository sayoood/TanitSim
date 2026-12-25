"""One local, synchronous REFe worker. Receives only the public camera observation."""
import base64
import hashlib
import json
import sys
import time
from choice105 import choose
import torch
import refe
from trt_runtime import Runtime, GPU, PLAN


@torch.inference_mode()
def run():
    assert not refe.shared_pool and refe.PROFILE=='reference' and __debug__
    assert torch.cuda.get_device_name()==GPU
    runtime=Runtime()
    prepared=None
    lane=None
    if '--paint108' in sys.argv:
        from paint108 import LaneSensor
    for line in sys.stdin.buffer:
        payload=json.loads(line)
        assert payload['protocol']=='tani.observation/1'
        assert set(payload)=={'protocol','tick','t_us','navigation','cameras','ego'}
        tick=payload['tick']
        rig=payload['cameras']
        assert tuple(c['name'] for c in rig)==refe.ORDER
        images={c['name']:base64.b64decode(c.pop('jpeg').split(',')[1],validate=True) for c in rig}
        assert payload['t_us']==round(tick*1e6/60) and refe.feedback(payload['ego'])
        assert payload['navigation']['one_hot']==[int(k==payload['navigation']['command']) for k in refe.COMMANDS]
        if prepared is None:
            assert refe.exact_profile(rig,refe.model) is not None
            runtime.prepare('trt-graph',rig)
            prepared=rig
            if '--paint108' in sys.argv:
                lane=LaneSensor(rig[0],1.324)
        assert rig==prepared
        line=payload['navigation'].get('polyline')
        extra={}
        def audit(output):
            extra['outputs']=output
        begin=time.perf_counter()
        answer=runtime.predict('trt-graph',dict(images=images,ego=payload['ego'],calibration=rig,
                               navigation=payload['navigation'],t_us=payload['t_us']),audit if line else None)
        if lane is not None:
            answer['lane']=lane.measure(images['CAM_F0'])
        if line:
            p=answer['plan']
            selection=choose(extra['outputs'],line,p['index'],payload['ego'])
            answer['original']={k:answer[k] for k in ('steer','brake','throttle')}
            answer.update(selection['controls'])
            answer['route_selection']=selection
            answer['assisted_ms']=(time.perf_counter()-begin)*1000
        assert answer['plan']['engine_sha256']==PLAN and answer['plan']['tracker']=='arc-ddc-v2'
        answer.update(tick=tick,sha={k:hashlib.sha256(v).hexdigest() for k,v in images.items()})
        print('TANI105 '+json.dumps(answer,allow_nan=False),flush=True)
    runtime.pool.shutdown()


if __name__=='__main__':
    run()
