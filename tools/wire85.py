"""Exercise browser preconnects, request framing, and model serialization on disposable loopback listeners."""
import base64
import contextlib
import json
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path
import socket
import threading
import time
import zipfile
from bridge import Adapter, Session, CameraServer, ORDER, WIRE, HEADER, HTTPServer

ev=Path('evidence')
origin='http://127.0.0.1:4173'
media='application/octet-stream'


def fixture():
    with zipfile.ZipFile(ev/'stone84-rain-1.zip') as ar:
        m=json.loads(ar.read('manifest.json'))
        frames=m['frames'][0]['paths']
        jpg=[ar.read(frames[c]) for c in ORDER]
    log=json.loads((ev/'stone84-rain-trace.jsonl').read_text().splitlines()[0])
    body=dict(protocol='tani.observation/1', tick=0, t_us=0, cameras=m['rig'],ego=log['ego'],navigation=log['navigation'])
    return body,jpg


def pack(meta,jpg):
    b=json.dumps(meta).encode()
    return HEADER.pack(b'TWJ1',len(b),*map(len,jpg))+b+b''.join(jpg)


@contextlib.contextmanager
def serve(modern):
    class Quiet:
        def log_message(self,*a):
            pass
    class Old(Quiet,Adapter):
        pass
    class New(Quiet,Session):
        pass
    with (CameraServer(('127.0.0.1',0),New) if modern else HTTPServer(('127.0.0.1',0),Old)) as s:
        s.ui_port,s.profile,s.modes=4173,'fixture',[]
        t=threading.Thread(target=s.serve_forever,args=(.01,),daemon=True)
        t.start()
        try:
            yield s
        finally:
            s.shutdown()
            t.join(timeout=3)
            assert not t.is_alive()


def request(s,body,expected=200,path='/step',content_type=media,peer=origin):
    c=HTTPConnection(*s.server_address,timeout=4)
    try:
        start=time.perf_counter()
        c.request('POST',path,body,{'Origin':peer,'Content-Type':content_type})
        r=c.getresponse()
        data=json.loads(r.read())
        ms=(time.perf_counter()-start)*1000
        assert r.status==expected,(r.status,data)
        if expected!=200:
            assert r.will_close
        if isinstance(s,CameraServer):
            assert r.getheader('Tani-Transport')==WIRE
        return ms
    finally:
        c.close()


def run():
    body,jpg=fixture()
    packed=pack(body,jpg)
    legacy=json.dumps(dict(body,cameras=[dict(c,jpeg='data:image/jpeg;base64,'+base64.b64encode(frame).decode())
                  for c,frame in zip(body['cameras'],jpg,strict=True)])).encode()
    wait={}
    for modern in [False,True]:
        delays=[]
        with serve(modern) as s:
            for i in range(5):
                with socket.create_connection(s.server_address,timeout=2):
                    time.sleep(.045)
                    delays.append(request(s,b'{}',path='/runtime',content_type='application/json'))
        wait['new' if modern else 'old']=delays
    calls=[]
    with serve(True) as s:
        owner=s.owner.submit(threading.get_ident).result()
        def predict(**kwargs):
            calls.append((threading.get_ident()==owner,kwargs))
            time.sleep(.012)
            return dict(steer=.1,throttle=.2,brake=0)
        s.predict=predict
        request(s,legacy,content_type='application/json')
        request(s,packed)
        assert calls[0]==calls[1]
        assert list(calls[0][1]['images'].values())==jpg
        bad=[packed[:-1],packed+b'0',b'BAD!'+packed[4:],packed[:8],pack(dict(body,cameras=body['cameras'][::-1]),jpg),
             pack(dict(body,cameras=[dict(c,jpeg='x') for c in body['cameras']]),jpg),
             pack(body,[jpg[0][2:],*jpg[1:]]),pack(dict(body,labels=[]),jpg),pack(dict(body,ego=dict(body['ego'],wheelbase_m=0)),jpg)]
        for b in bad:
            request(s,b,422)
        request(s,packed,403,peer='http://127.0.0.1:4000')
        request(s,packed,403,peer='http://127.0.0.1:bad')
        request(s,packed,415,path='/commands')
        request(s,packed,409,path='/step/trt-graph')
        assert len(calls)==2
        with contextlib.ExitStack() as stack:
            for i in range(4):
                sock=stack.enter_context(socket.create_connection(s.server_address,timeout=3))
                if i%2:sock.sendall(b'POST /step HTTP/1.1\r\n')
            with ThreadPoolExecutor(max_workers=4) as pool:
                overlap=list(pool.map(lambda _:request(s,packed),range(4)))
        assert len(calls)==6 and all(item==calls[0] and item[0] for item in calls)
    summary=dict(preconnectMs=wait,overlapMs=overlap,verifiedCalls=len(calls),rejections=len(bad)+4,
                 jpegBytes=list(map(len,jpg)),sameInputs=True,oneOwner=True)
    print(summary)
    assert max(wait['new'])<400<min(wait['old'])
    (ev/'wire85-sockets.json').write_text(json.dumps(summary,indent=2))


if __name__=='__main__':
    run()
