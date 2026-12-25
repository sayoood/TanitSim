"""Local test bridge. Record all 64 candidate paths and six logits per observation."""
import os
import json
import sys
import hashlib
from pathlib import Path
import numpy as np
from bridge import Adapter, HTTPServer, CameraServer
os.environ['TANI_REFE_MODE'] = 'reference'
from trt_runtime import Runtime, refe


class PersistentTrial(Adapter):
    """Reuse the browser transport on a single serial research stream."""
    protocol_version = 'HTTP/1.1'

    def setup(self):
        super().setup()
        self.server.mixed.connection += 1

    def send(self, code, payload):
        if code != 200:  # an early rejection can leave unread body bytes
            self.close_connection = True
        super().send(code, payload)


class Audited(Runtime):
    def predict(self, mode, packet):
        assert mode == 'trt-graph'
        raw = []
        def record(out):
            path, logits = (value[0].detach().cpu().numpy() for value in out)
            assert path.shape == (64,20,3) and logits.shape == (64,6)
            values = np.column_stack((path.reshape(64,60),logits)).astype('<f4')
            assert np.isfinite(values).all()
            raw.append(values)
        response = super().predict(mode, packet, record)
        assert len(raw) == 1
        data = raw[0].tobytes()
        meta = dict(t_us=packet['t_us'], ego=packet['ego'], navigation=packet['navigation'],
                    sha=hashlib.sha256(data).hexdigest(),
                    jpeg=[hashlib.sha256(v).hexdigest() for v in packet['images'].values()],
                    winner=response['plan']['index'])
        if getattr(self,'connection',0):
            meta['connection']=self.connection
        with open(str(prefix)+'-raw.bin','ab') as b:
            b.write(data)
        with open(str(prefix)+'-trace.jsonl','a',encoding='utf-8') as f:
            print(json.dumps(meta,allow_nan=False),file=f)
        if experiment != 'direct':
            from horizon77 import command
            plan = response['plan']
            prior = {k:response[k] for k in ('steer','throttle','brake')}
            plan['experiment'] = dict(name=experiment,raw=prior,baseIndex=plan['index'])
            vx,wb=packet['ego']['vx'],packet['ego']['wheelbase_m']
            response.update(command(plan['trajectory'], vx,wb))
            if experiment in ('edge','tracks','tracks2','tracks3'):
                from edge80 import Rays, assist
                if not hasattr(self,'rays'):
                    from ruts80 import Tracks
                    front=packet['calibration'][0]
                    self.rays=Rays(front) if experiment=='edge' else Tracks(front,refine=experiment!='tracks',centred=experiment=='tracks3')
                edge=self.rays.read(self.arr[0])
                if wb!=2.764 or packet['navigation'].get('routeAhead') is not None:
                    raise ValueError('Expected Q4 and discrete commands only')
                plan['experiment'].update(edge=edge,requested=response['steer'],gate=2)
                response['steer']=assist(edge,response['steer'],packet['ego'])
            if experiment=='curve':
                from curve80 import fit
                response['steer']=fit(plan['trajectory'],vx,wb,response['steer'])
            if experiment=='heading':
                from horizon77 import yaw_command
                response.update(yaw_command(plan['trajectory'],vx,wb))
            if experiment=='guard':
                from ranker77 import intervene
                response['steer'],plan['experiment']['selection']=intervene(
                    packet['navigation'],response['steer'],vx,wb)
            if experiment=='slew':
                from ranker77 import smooth
                response['steer'],plan['experiment']['selection']=smooth(
                    packet['navigation'],response['steer'],vx,wb,packet['ego']['tire_steering_angle'])
            if experiment in ('guided','corridor'):
                from ranker77 import route_rank
                selected,controls,metrics=route_rank(raw[0],plan['index'],vx,wb,packet['navigation'])
                plan['experiment']['selection']=metrics
                plan.update(selected)
                if prior['brake']>0:
                    controls.update(throttle=0.,brake=max(prior['brake'],controls['brake']))
                if experiment=='corridor':
                    from math import atan2
                    x,y=metrics['reference']
                    center=max(-.78,min(.78,-atan2(2*wb*y,x*x+y*y)/.57))
                    requested=controls['steer']
                    metrics.update(requested=requested,center=center)
                    controls['steer']=max(-.78,center-.012,min(.78,center+.012,requested))
                response.update(controls)
        return response


if __name__ == '__main__':
    port, name, experiment, *options = sys.argv[1:]
    assert options in ([],['--reuse'],['--wire'])
    assert experiment in ("direct","preview","guided","corridor","heading","guard","slew","curve","edge","tracks","tracks2","tracks3")
    assert name.isascii() and name.replace('-','').isalnum()
    prefix = Path("evidence")/name
    bind = ('127.0.0.1',8787)
    modern = options == ['--wire']
    with (CameraServer(bind) if modern else HTTPServer(bind, PersistentTrial if options else Adapter)) as server:
        server.ui_port = int(port)
        server.commands = None
        server.profile = 'reference'
        server.modes = ['trt-graph']
        server.mixed = server.owner.submit(Audited).result() if modern else Audited()
        server.mixed.connection = 0
        for suffix in ['-raw.bin','-trace.jsonl']:
            Path(str(prefix)+suffix).touch(exist_ok=False)
        print('READY',flush=True)
        server.serve_forever()
