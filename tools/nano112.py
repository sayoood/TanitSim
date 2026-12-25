"""Picture generation with Nano Banana 3 for build 0.112.
   python tools/nano112.py out.png "prompt" [--size=2K] [--ratio=1:1] [--ref=a.png,b.png] [--model=gemini-nano-banana-3]
The paid key is read from Keys.txt into memory only. It is sent as a header to Google and never printed or stored.
Every call is added to the log named in NANO_LOG (size, price, prompt)."""
import base64,json,os,sys,time,urllib.error,urllib.request
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRICE={'1K':.0336,'2K':.0504,'4K':.113,'8K':.3402}
def key():
    lines=open(os.path.join(ROOT,'Keys.txt'),encoding='utf-8',errors='replace').read().splitlines()
    for i,l in enumerate(lines):
        if 'google' in l.lower() and 'paid' in l.lower():
            for v in lines[i+1:]:
                if v.strip():return v.strip()
    raise SystemExit('no paid Google key found')
def find(o):
    """The picture is the longest base64 text field in the answer."""
    best=None;stack=[o]
    while stack:
        x=stack.pop()
        if isinstance(x,dict):
            d=x.get('data')
            if isinstance(d,str) and len(d)>2000 and (best is None or len(d)>len(best)):best=d
            stack+=x.values()
        elif isinstance(x,list):stack+=x
    return best
def make(out,prompt,size='2K',ratio='1:1',refs=(),model='gemini-nano-banana-3',mime='image/png',tries=4,extra=None):
    inp=[{'type':'text','text':prompt}]
    for r in refs:
        m='image/png' if r.lower().endswith('png') else 'image/webp' if r.lower().endswith('webp') else 'image/jpeg'
        inp.append({'type':'image','mime_type':m,'data':base64.b64encode(open(r,'rb').read()).decode()})
    body={'model':model,'input':inp,'response_format':{'type':'image','aspect_ratio':ratio,'image_size':size,'mime_type':mime,**(extra or {})}}
    for n in range(tries):
        q=urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/interactions',json.dumps(body).encode(),
            {'Content-Type':'application/json','x-goog-api-key':key(),'Api-Revision':'2026-05-20'})
        try:
            a=json.load(urllib.request.urlopen(q,timeout=400));d=find(a)
            if d is None:
                print('no picture in the answer:',json.dumps(a)[:300]);time.sleep(5);continue
            open(out,'wb').write(base64.b64decode(d))
            log=os.environ.get('NANO_LOG')
            if log:open(log,'a',encoding='utf-8').write(json.dumps({'file':os.path.basename(out),'model':model,'size':size,'ratio':ratio,'refs':[os.path.basename(r) for r in refs],'usd':PRICE.get(size),'prompt':prompt},ensure_ascii=False)+'\n')
            return out
        except urllib.error.HTTPError as e:
            t=e.read().decode('utf8','replace')
            print('HTTP',e.code,t[:400].replace(key(),'<key>'))
            if e.code in(429,500,502,503,504):time.sleep(12*(n+1));continue
            return None
        except Exception as e:print(type(e).__name__,str(e)[:200]);time.sleep(8)
    return None
if __name__=='__main__':
    o={a[2:].split('=')[0]:a.split('=',1)[1] for a in sys.argv[1:] if a.startswith('--')};p=[a for a in sys.argv[1:] if not a.startswith('--')]
    r=make(p[0],p[1],o.get('size','2K'),o.get('ratio','1:1'),[x for x in o.get('ref','').split(',') if x],o.get('model','gemini-nano-banana-3'))
    print('ok' if r else 'failed',p[0])
