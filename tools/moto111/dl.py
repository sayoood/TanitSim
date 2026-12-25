import json,sys,urllib.request,gzip,os,concurrent.futures as cf
import os
b=os.environ['MOTO_WORK']+'/' # working folder with motoscripts/ (this folder) and moto/cfg.json
p=json.load(gzip.open(b+'cars/paths.json.gz'))
c=json.load(open(b+'cars/cands.json'));c.update(json.load(open(b+'moto/hcands.json')))
ids=[]
for q in sys.argv[1:]:
  ids+= [u for u in c if u.startswith(q)][:1]
def go(u):
  f=b+'moto/glb/%s.glb'%u
  if os.path.exists(f):return
  r=urllib.request.Request('https://huggingface.co/datasets/allenai/objaverse/resolve/main/'+p[u],headers={'User-Agent':'asset-fetch/1.0'})
  try: open(f,'wb').write(urllib.request.urlopen(r,timeout=900).read())
  except Exception as e: print('fail',u,e)
  print(u,c[u]['name'],c[u]['lic'],os.path.getsize(f) if os.path.exists(f) else 0,flush=True)
with cf.ThreadPoolExecutor(3) as ex:list(ex.map(go,ids))
