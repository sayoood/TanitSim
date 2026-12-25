"""One-factor diagnostic. Compare command classes after the speed-only model stops."""
import json
import zipfile
import torch
from trt_runtime import Runtime
from packets99 import digest, ev, r


@torch.inference_mode()
def run():
    assert not r.shared_pool and r.PROFILE == 'reference' and __debug__
    runtime=Runtime()
    reports=[]
    for day in ('day','night'):
        archive=ev/('drive105-stage-'+day+'-new-lateral.zip')
        with zipfile.ZipFile(archive) as z:
            meta=json.loads(z.read('manifest.json'))
            rig=meta['rig']
            runtime.prepare('trt-graph',rig)
            samples=[]
            for row in meta['rows'][60::20]:
                tick=row['tick']
                imgs={key:z.read(str(tick)+'-'+key+'.jpg') for key in r.ORDER}
                calls={}
                for cmd in ('left','straight','right'):
                    ans=runtime.predict('trt-graph',dict(images=imgs,calibration=rig,ego=row['ego'],
                                      navigation=dict(command=cmd),t_us=row['answer']['plan']['t_us']))
                    traj=ans['plan']['trajectory']
                    if cmd==row['navigation']['command']:
                        assert traj==row['answer']['plan']['trajectory']
                    calls[cmd]=dict(throttle=ans['throttle'],brake=ans['brake'],index=ans['plan']['index'],
                                    dx=traj[2][0]-traj[0][0],last=traj[-1][0])
                samples.append(dict(tick=tick,speed=row['ego']['vx'],calls=calls))
            print(day,[(cmd,sum(v['calls'][cmd]['throttle']>.13/4.3 for v in samples if v['speed']==0)) for cmd in calls])
            reports.append(dict(light=day,sha256=digest(archive),samples=samples))
    runtime.pool.shutdown()
    (ev/'held105.json').write_text(json.dumps(reports,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    run()
