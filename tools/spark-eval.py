"""Leased, offline native FP32 comparison on the Spark using a private local fixture."""
import os, json, time, subprocess, zipfile, threading
from pathlib import Path
import numpy as np
from concurrent.futures import ThreadPoolExecutor

start=time.monotonic()
root=Path("/srv/spark")
run=Path(os.environ["R"])
prefix=os.environ["OWNER"]
def log(*args):
    print(prefix,*args,flush=True)
def write(name,obj):
    tmp=run/(name+".tmp")
    tmp.write_text(json.dumps(obj,indent=2,allow_nan=False))
    tmp.replace(run/name)
def leases():
    return {f.name:dict(row.split('=',1) for row in f.read_text().splitlines() if '=' in row)
            for f in (root/"leases").glob("*.lease")}
def mode():
    return (root/"MODE").read_text().strip() if (root/"MODE").exists() else "SHARED"

config=dict(owner=prefix,project=os.environ["SPARK_PROJECT"],task=run.name,mode=mode(),leases=leases(),
    bank_to="PC:Drive/TanitSimA/evidence + local Git",cpu_cores=2,cpu_max_gib=4,gpu_max_gib=3.75,
    profile="reference",precision="FP32",tf32=False,source_revision=os.environ["SOURCE_REV"],samples_sha256=os.environ["SAMPLES_SHA"],
    resources=[],power_mean_w=None,wall_s=0)
if os.environ.get('TANI_GB10_TRT')=='1':
    config.update(cpu_cores=4,cpu_max_gib=14,torch_max_gib=3.75,gpu_max_gib=8,workspace_mib=512,
                  tactic_dram_mib=1024,kv_cache=0,precision='native FP32 and GB10-only mixed FP16 vision')
stopped=threading.Event()
reason=[]
def telemetry():
    while not stopped.is_set() and time.monotonic()-start<550:
        try:
            available=int(next(x.split()[1] for x in Path('/proc/meminfo').read_text().splitlines() if x.startswith('MemAvailable:')))/1048576
            raw=subprocess.check_output(['nvidia-smi','--query-gpu=power.draw,clocks.sm,utilization.gpu,clocks_event_reasons.active',
                                         '--format=csv,noheader,nounits'],text=True,timeout=8).strip().split(', ')
            watts,clock,util=map(float,raw[:3])
            procs=subprocess.check_output(['nvidia-smi','--query-compute-apps=pid,used_memory','--format=csv,noheader,nounits'],
                                          text=True,timeout=8).splitlines()
            snapshot=dict(sec=round(time.monotonic()-start,3),watts=watts,mhz=clock,util=util,events=raw[3],available_gib=available,
                          process_mib=[p for p in procs if p.startswith(str(os.getpid())+',')],mode=mode(),leases=sorted(leases()))
            config["resources"].append(snapshot)
            if available<20:reason.append("Memory floor")
            if clock<1000 and util>80 and int(raw[3],16)==0:reason.append("Clock fault")
            if mode()!=config["mode"] or sorted(leases())!=sorted(config["leases"]):reason.append("Lease or mode change")
            log("resource",snapshot)
        except Exception as exc:
            reason.append("Monitor "+str(exc))
        if reason or stopped.wait(31):break

def check():
    if reason:raise RuntimeError(' / '.join(reason))

def evaluate():
    import torch
    cap=config.get("torch_max_gib",config["gpu_max_gib"])*2**30/torch.cuda.get_device_properties(0).total_memory
    torch.cuda.set_per_process_memory_fraction(cap,device=0)
    os.environ["TANI_SPARK_CAPPED"]="1"
    os.environ["TANI_REFE_MODE"]="reference"
    check()
    import refe
    if os.environ.get('TANI_GB10_TRT')=='1':
        import runpy
        config.update(model=refe.SHA,device=torch.cuda.get_device_name(),torch=str(torch.__version__),cuda=torch.version.cuda)
        write('config.json',config)
        result=runpy.run_path('spark-trt.py')['benchmark'](check,log)
        check()
        write('metrics.json',result)
        return
    if os.environ.get('TANI_EVAL_PRECISION')=='1':
        from precision import run as compare_precision
        config.update(model=refe.SHA,device=torch.cuda.get_device_name(),torch=str(torch.__version__),cuda=torch.version.cuda,
                      precision="fp32 | fp16 AMP vision | bf16 AMP vision | tf32 vision | fp32 split vision",
                      tf32="trunk in tf32 trial only")
        write('config.json',config)
        result=compare_precision(Path('samples.zip'),check,log)
        check()
        write('metrics.json',result)
        return
    from commands import packet_at,tensor_hash
    from parity import Graph
    config.update(model=refe.SHA,device=torch.cuda.get_device_name(),torch=str(torch.__version__),cuda=torch.version.cuda)
    assert not torch.backends.cuda.matmul.allow_tf32 and not torch.backends.cudnn.allow_tf32
    assert refe.DTYPE==torch.float32 and refe.SCALE==1
    write("config.json",config)
    rows=[]
    def invoke(packet,g=None):
        torch.cuda.synchronize()
        t=time.perf_counter()
        args=refe.inputs(**packet,pool=pool if g else None)
        torch.cuda.synchronize()
        t1=time.perf_counter()
        outputs=g(*args) if g else refe.model(*args[:3],calib=args[3])
        torch.cuda.synchronize()
        t2=time.perf_counter()
        result=refe.finish(*outputs,packet["ego"]["vx"],packet["t_us"],t,packet['ego'].get('wheelbase_m',2.8))
        torch.cuda.synchronize()
        elapsed=time.perf_counter()-t
        result["plan"].pop("inference_ms")
        return {"sha256":tensor_hash(outputs),"ms":elapsed*1000,"prepare_ms":(t1-t)*1000,"net_ms":(t2-t1)*1000,"result":result}
    with torch.inference_mode(),zipfile.ZipFile("samples.zip") as z,ThreadPoolExecutor(max_workers=2) as pool:
        data=json.loads(z.read("manifest.json"))
        frames=data["frames"]
        sample=packet_at(z,data,frames[0])
        invoke(sample)
        check()
        graph=None
        try:
            graph=Graph(refe.inputs(**sample))
            invoke(sample,graph)
        except Exception as exc:
            config["graph_error"]=str(exc)[:480]
            log("graph disabled",config["graph_error"])
            graph=None
        for i,f in enumerate(frames):
            check()
            packet=packet_at(z,data,f)
            expected=f["expected"]
            assert packet["navigation"]["command"]==expected["command"]=="straight"
            b=None
            if graph and i%2:b=invoke(packet,graph)
            a=invoke(packet)
            if graph and not i%2:b=invoke(packet,graph)
            c=a["result"]
            ref=np.array(expected["plan"]["trajectory"])
            path=np.array(c["plan"]["trajectory"])
            out=dict(tick=f["tick"],live=f["live"],eager=a,graph=b,
                same_graph_digest=b is not None and b["sha256"]==a["sha256"],same_graph_selected=b is not None and b["result"]==c,
                same_windows_digest=a["sha256"]==expected["sha256"],same_windows_selected=all(c[k]==expected[k] for k in c),
                same_index=c["plan"]["index"]==expected["plan"]["index"],
                max_control_delta=max(abs(c[k]-expected[k]) for k in ("steer","brake","throttle")),
                endpoint_delta_m=float(np.linalg.norm(path[-1,:2]-ref[-1,:2])))
            rows.append(out)
            if i%6==0:
                log("observation",i+1,len(frames),round(a["ms"],2),out["same_graph_digest"],out["same_windows_digest"])
            time.sleep(.002)
    info=dict(count=len(rows),model=refe.SHA,peak_gpu_mib=torch.cuda.max_memory_allocated()/2**20)
    for k in ("same_graph_digest","same_graph_selected","same_windows_digest","same_windows_selected","same_index"):
        info[k]=sum(r[k] for r in rows)
    for k in ("max_control_delta","endpoint_delta_m"):
        info[k]=max(r[k] for r in rows)
    for k in ("eager","graph"):
        if not rows[0][k]:continue
        samples=[r[k]["ms"] for r in rows]
        info[k]=dict(median_ms=float(np.median(samples)),p95_ms=float(np.percentile(samples,95)),
                    network_median_ms=float(np.median([r[k]["net_ms"] for r in rows])),
                    within100=sum(x<=100 for x in samples),within400=sum(x<=400 for x in samples))
    log("summary",info)
    write("metrics.json",dict(summary=info,rows=rows))

write("config.json",config)
worker=threading.Thread(target=telemetry,daemon=True)
worker.start()
try:
    evaluate()
    check()
finally:
    stopped.set()
    worker.join(20)
    config["wall_s"]=time.monotonic()-start
    config["monitor_errors"]=reason
    if config["resources"]:
        config["power_mean_w"]=float(np.mean([m["watts"] for m in config["resources"]]))
    write("config.json",config)

