"""Cache the official inference files. The credential stays in process on this PC."""
from pathlib import Path
import argparse, hashlib, json, os, re, shutil
os.environ['HF_HUB_DISABLE_XET']='1'
os.environ['HF_HUB_DISABLE_PROGRESS_BARS']='1'
os.environ['HF_HUB_DISABLE_TELEMETRY']='1'
os.environ['HF_HUB_DOWNLOAD_TIMEOUT']='100'
from huggingface_hub import HfApi, hf_hub_download

repo="facebook/sam-3d-objects"
rev="2e73555018d2741ccd486e56c24fac41155a1dc6"
parser=argparse.ArgumentParser()
parser.add_argument("--credential-file",type=Path,required=True)
args=parser.parse_args()
token=re.search(r"hf_[a-zA-Z0-9]{25,}",args.credential_file.read_text(encoding="utf-8-sig")).group(0)
api=HfApi(endpoint="https://huggingface.co",token=token)
info=api.model_info(repo,revision=rev,files_metadata=True)
assert info.sha==rev
names=["ss_generator","slat_generator","slat_decoder_mesh","ss_decoder","slat_decoder_gs","slat_decoder_gs_4"]
files=["LICENSE","checkpoints/pipeline.yaml"]+["checkpoints/"+n+"."+end for n in names for end in ("yaml","ckpt")]
by_name={f.rfilename:f for f in info.siblings}
size=sum(by_name[f].size for f in files)
assert 12e9<size<13e9
store=Path.home()/".cache/huggingface/hub"
if shutil.disk_usage(store).free < size+12e9:raise SystemExit("Insufficient PC space")
print("Official pipeline files",len(files),size,flush=True)
rows=[]
for name in files:
    meta=by_name[name]
    try:
        path=Path(hf_hub_download(repo,name,revision=rev,cache_dir=store,token=token,endpoint="https://huggingface.co"))
    except Exception as exc:
        print("Download error",name,type(exc).__name__,getattr(getattr(exc,'response',None),'status_code',None),flush=True)
        raise SystemExit(1) from None
    assert path.stat().st_size==meta.size
    with path.open('rb') as f: sha=hashlib.file_digest(f,"sha256").hexdigest()
    if meta.lfs:
        assert sha==meta.lfs.sha256
    else:
        assert hashlib.sha1(f"blob {meta.size}\0".encode()+path.read_bytes()).hexdigest()==meta.blob_id
    rows.append(dict(file=name,bytes=meta.size,sha256=sha))
    print("Verified",name,meta.size,flush=True)
Path("evidence/sam3d-cache.json").write_text(json.dumps(dict(repo=repo,revision=rev,files=rows,totalBytes=size),indent=2))

