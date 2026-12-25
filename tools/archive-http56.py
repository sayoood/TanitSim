"""Local comparison API test with one real four-camera observation per version."""
import base64
import hashlib
from http.client import HTTPConnection
from http.server import HTTPServer
import json
from pathlib import Path
import threading
import zipfile

from bridge import Adapter
from commands import execute, packet_at
from trt_runtime import Runtime

folder = Path("evidence")


def request(server, path, data, expected=200):
    conn = HTTPConnection(*server.server_address, timeout=30)
    try:
        conn.request("POST", path, json.dumps(data), {
            "Content-Type":"application/json","Origin":"http://127.0.0.1:4173"})
        res = conn.getresponse()
        reply = json.loads(res.read())
        assert res.status == expected, (res.status, reply.get('error'))
        return reply
    finally:
        conn.close()


def run(server):
    report = []
    for version in [54,56]:
        comparison = json.loads((folder / f"archive56-v{version}.json").read_text())
        archive = folder / comparison['summary']['source']
        assert archive.parent.resolve() == folder.resolve()
        with archive.open('rb') as f:
            assert hashlib.file_digest(f,'sha256').hexdigest() == comparison['archive']
        with zipfile.ZipFile(archive) as z:
            meta = json.loads(z.read('manifest.json'))
            f = meta['frames'][0]
            p = packet_at(z,meta,f)
        tracker = 'arc-ddc-v1' if version == 54 else 'arc-ddc-v2'
        cams = [dict(c,jpeg='data:image/jpeg;base64,'+base64.b64encode(p['images'][c['name']]).decode())
                for c in p['calibration']]
        packet = dict(protocol='tani.observation/1', tick=f['tick'], t_us=f['t_us'], ego=p['ego'],
                      navigation=p['navigation'], cameras=cams, comparisonTracker=tracker)
        for endpoint in ['/commands','/commands/trt-fp16']:
            results = request(server,endpoint,packet)['plans']
            assert len(results)==3 and all(x['plan']['tracker']==tracker for x in results)
            if endpoint=='/commands':
                assert results == comparison['rows'][0]['plans']
            report.append(dict(endpoint=endpoint, tracker=tracker, straight=results[1]['throttle'],
                               digests=[x['sha256'] for x in results]))
        assert request(server,'/step',packet,422)['error']=='ValueError'
        request(server,'/commands',dict(packet,comparisonTracker='unknown'),422)
        request(server,'/commands',dict(packet,extra=True),422)
    print([(r['endpoint'],r['tracker'],r['straight']) for r in report])
    (folder/'http56.json').write_text(json.dumps(dict(comparisons=report, rejected=6)))


if __name__ == '__main__':
    with HTTPServer(('127.0.0.1',0), Adapter) as server:
        server.ui_port,server.commands,server.mixed,server.modes = 4173,execute,Runtime(),['trt-fp16']
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            run(server)
        finally:
            server.shutdown()
            thread.join()
