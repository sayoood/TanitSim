"""Replay archived inputs through the existing close-rank safeguard without changing its threshold."""
from hashlib import sha256
import json
from zipfile import ZipFile
import torch

from commands import tensor_hash
from crossing75 import api, Runtime, PLAN, ev, r, assess, p, digest
from infer107 import inputs
from trt_runtime import REVIEW, MARGIN


def alt_packets(pairs):
    archive = ev/'packets107-installed.zip'
    with ZipFile(archive) as z:
        data = json.loads(z.read('manifest.json'))
        assert len(data['sessions']) >= 2 and not data['errors']
        assert all(t['build']=='TaniWorld 0.107.0' for t in data['sessions'])
        for label, (_, packet) in pairs:
            if label['kind']!='scene' or label['tick']!=1110 or label['hour']==12:
                continue
            original = {cam:sha256(buf).hexdigest() for cam,buf in packet['images'].items()}
            samples = [v for v in data['samples'] if v['tick']==1110 and v['hour']==label['hour']]
            options = {v['hashes']['CAM_R0'] for v in samples}
            assert len(options)==2 and original['CAM_R0'] in options
            key, = options-{original['CAM_R0']}
            assert all(v['hashes']=={**original,'CAM_R0':v['hashes']['CAM_R0']} for v in samples)
            altered=z.read(key+'.jpg')
            assert sha256(altered).hexdigest()==key
            yield label['hour'], {**packet,'images':{**packet['images'],'CAM_R0':altered}}, key


@torch.inference_mode()
def run():
    assert __debug__ and r.PROFILE=='reference' and r.SCALE==1 and r.DTYPE==torch.float32 and not r.shared_pool
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    sources,pairs=inputs()
    original=json.loads((ev/'infer107.json').read_bytes())
    assert original['sources']==sources and original['engine']==PLAN and original['checkpoint']==r.SHA
    assert len(pairs)==len(original['rows'])
    rows=[]
    runtime=Runtime()
    try:
        runtime.prepare(REVIEW,pairs[0][1][0]['calibration'])
        for (label,(_,after)),trial in zip(pairs,original['rows'],strict=True):
            assert all(trial[k]==v for k,v in label.items())
            output=[]
            response=runtime.predict(REVIEW,after,output.append)
            assert len(output)==1
            plan=response['plan']
            info=plan['review']
            recorded=trial['graph']['after']
            assert info['mixed_index']==recorded['index']
            assert info['triggered']==(info['margin']<=MARGIN)
            target=trial['native']['after'] if info['triggered'] else recorded
            final=api['state'](response,tensor_hash(output[0]))
            assert all(target[k]==val for k,val in final.items())
            matched=p.compare(trial['native']['after'],final)
            rows.append(dict(**label,review=info,native=trial['native']['after']['index'],chosen=plan['index'],
                             match=matched,ms=plan['inference_ms']))
        deltas=[]
        for hour, packet, key in alt_packets(pairs):
            base, = [v for v in original['rows'] if v['hour']==hour and v['tick']==1110 and v['kind']=='scene']
            row=dict(hour=hour,cam='CAM_R0',tick=1110,jpeg=key)
            for backend in ('native','graph'):
                prediction=assess(packet,None if backend=='native' else runtime)
                row[backend]=prediction
                row[backend+'_delta']=p.compare(base[backend]['after'],prediction)
            deltas.append(row)
        assert len(deltas)==2
    finally:
        runtime.pool.shutdown()
    summary=dict(threshold=MARGIN,observations=len(rows),triggered=sum(row['review']['triggered'] for row in rows),
                 same_index=sum(row['match']['index_same'] for row in rows),
                 returned_exact=sum(row['match']['raw_same'] for row in rows),
                 largest_separation_m=max(row['match']['max_xy_m'] for row in rows))
    for row in rows:
        if row['review']['triggered'] or row['review']['mixed_index']!=row['native']:
            print(row['hour'],row['tick'],row['review'],row['chosen'],row['native'])
    for row in deltas:
        print(row['hour'], row['native_delta']['max_xy_m'],row['graph_delta']['max_xy_m'])
    print(summary)
    report=dict(summary=summary,rows=rows,alternate_right=deltas,inputs=digest(ev/'infer107.json'),
                packets=digest(ev/'packets107-installed.zip'),checkpoint=r.SHA,engine=PLAN)
    (ev/'ranking107.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n',encoding='utf-8')


if __name__=='__main__':
    run()
