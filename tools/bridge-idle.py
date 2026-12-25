"""Exercise an unused browser preconnect against a disposable test-only listener."""
import socket
import threading
import time
from http.client import HTTPConnection
from http.server import HTTPServer
from bridge import Adapter

with HTTPServer(("127.0.0.1",0),Adapter) as server:
    server.ui_port=4173
    worker=threading.Thread(target=server.serve_forever,daemon=True)
    worker.start()
    try:
        with socket.create_connection(server.server_address,timeout=4) as idle:
            time.sleep(.075)
            request=HTTPConnection(*server.server_address,timeout=3.0)
            started=time.monotonic()
            request.request("OPTIONS","/step",headers={"Origin":"http://127.0.0.1:4173"})
            response=request.getresponse()
            assert response.status==200 and response.getheader("Access-Control-Max-Age")=="600"
            response.read()
            print("Preconnected idle peer did not block the valid peer. Seconds",time.monotonic()-started)
            request.close()
    finally:
        server.shutdown()
        worker.join(timeout=3)

