"""Exercise the actual bridge on an ephemeral loopback port using no shared listener."""
import base64
from http.client import HTTPConnection
import json
from types import SimpleNamespace
import threading
import time

from bridge import CameraServer, initialize, HEADER


def verify():
    with CameraServer(('127.0.0.1',0)) as server:
        args=SimpleNamespace(policy='refe',ui_port=4173,test_only=False)
        server.owner.submit(initialize,server,args).result()
        from packets99 import inputs, ev
        thread=threading.Thread(target=server.serve_forever)
        thread.start()
        connection=HTTPConnection(*server.server_address, timeout=30)

        def post(path, body, code=200):
            kind='application/octet-stream' if isinstance(body,bytes) else 'application/json'
            start=time.perf_counter()
            connection.request('POST',path,body,{'Origin':'http://127.0.0.1:4173','Content-Type':kind})
            response=connection.getresponse()
            data=json.loads(response.read())
            assert response.status==code, (response.status, data.get('error'))
            return data,(time.perf_counter()-start)*1000

        try:
            available,_=post('/runtime','{}')
            assert available['default']=='reference' and 'fp32-fused' in available['available']
            print(available,flush=True)
            _,packets,meta=inputs()
            rows=[]
            for i,cmd in enumerate(('straight','right','left','unknown')):
                p=packets[i]['on']
                obj=dict(protocol='tani.observation/1',tick=meta[i]['tick'],t_us=p['t_us'],ego=p['ego'],
                         navigation={**p['navigation'],'command':cmd},cameras=p['calibration'])
                jpg=list(p['images'].values())
                if i%2==0:
                    header=json.dumps(obj).encode()
                    body=HEADER.pack(b'TWJ1',len(header),*map(len,jpg))+header+b''.join(jpg)
                else:
                    obj['cameras']=[dict(c,jpeg='data:image/jpeg;base64,'+base64.b64encode(b).decode())
                                    for c,b in zip(obj['cameras'],jpg)]
                    body=json.dumps(obj)
                row=dict(tick=obj['tick'],command=cmd,transport='json' if i%2 else 'tani-jpeg-1',bytes=len(body))
                reduced=[]
                for mode in ('reference','fp32-fused'):
                    data,ms=post('/step/'+mode,body)
                    row[mode]=dict(reply=data,wall_ms=ms)
                    assert data['plan']['profile']==mode
                    reduced.append({**data,'plan':{k:v for k,v in data['plan'].items()
                       if k not in ('profile','backend','adapter_sha256','kernel_sha256','inference_ms','device','version')}})
                assert reduced[0]==reduced[1]
                rows.append(row)
            server.modes.remove('fp32-fused')
            post('/step/fp32-fused',body,409)
            (ev/'verify99.json').write_text(json.dumps(dict(available=available,rows=rows,unavailable=409),indent=2)+'\n')
            print('Verified',len(rows),'paired bridge replies and a rejected unavailable request')
        finally:
            connection.close()
            server.shutdown()
            thread.join()


if __name__=='__main__':
    verify()
