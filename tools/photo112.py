# Photo pass: turns rendered frames of the simulator into photographs with
# Nano Banana 3 and checks that the scene stayed where it was, so that the
# labels of the frame still fit. The result is a generated picture and is
# marked as such in its manifest.
#
#   python tools/photo112.py <out folder> frame1.jpg frame2.png ...
#     --size=2K          1K, 2K, 4K or 8K (0.034, 0.05, 0.113, 0.34 USD each)
#     --note="rain at dusk"   weather and place, added to the request
#     --limit=2.0        largest allowed median shift in pixels at 1600 wide
#     --patch=0.012      largest allowed patch whose colour changed, as a share of the picture
#     --tries=3          new attempts for a frame that moved or changed
import sys,os,json,hashlib,numpy as np,cv2
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import nano112 as N
# Camera, surface and light wording follows a request that the user supplied.
ASK='This is a frame of a driving simulator. Edit it into an authentic, unretouched documentary photograph of exactly this place. Camera: full-frame camera behind the windscreen height of a car, 24 mm lens at f/8, handheld, natural colour science with slightly muted greens, subtle fine sensor grain, slight softness toward the far edges of the frame, trace chromatic aberration where thin branches or cables meet the bright sky, realistic dynamic range with bright highlights on car roofs and chrome and deep natural shadows, no HDR look, no smoothing. Surfaces: asphalt with embedded stones, tarred cracks, faint oil streaks, tyre scuffs, slightly chipped faded road paint, sparse grit along the kerbs; weathered stone, plaster and brick; car paint with real clear-coat reflections, crisp panel seams, windscreen glare and faint silhouettes of drivers; glass that reflects sky and street over irregular detailed interiors; real human skin, hair and creased everyday clothes; real leaves with dappled shadows. Light: contact shadows directly under cars, kerbs, feet and foliage. Keep the time of day, the sun direction and the weather of the frame. Strict geometry: keep the camera position, the perspective and every object exactly where it is, with the same outline and size: the same vehicles, the same people with the same pose, the same signs with the same text, the same traffic light states, the same lane markings, the same buildings, windows, trees and shadows. Every surface keeps its material: a light paved median stays a light paved median, grass stays grass, asphalt stays asphalt. Signal masts, signal heads, lamps and cables keep their number, place, shape and colour. Do not add, remove, move or replace any object. No new text, no borders. '
def grey(im,w=1600):
    h=int(im.shape[0]*w/im.shape[1]);return cv2.resize(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),(w,h),interpolation=cv2.INTER_AREA)
def shift(a,b):
    # Dense flow between outline pictures: colours and textures may change, edges may not.
    e=[];
    for g in (a,b):
        g=cv2.createCLAHE(3,(8,8)).apply(cv2.GaussianBlur(g,(0,0),1.6));x=cv2.Sobel(g,cv2.CV_32F,1,0);y=cv2.Sobel(g,cv2.CV_32F,0,1);m=np.sqrt(x*x+y*y);e.append(np.clip(m/np.percentile(m,97)*255,0,255).astype(np.uint8))
    f=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(e[0],e[1],None);d=np.hypot(f[...,0],f[...,1]);w=e[0]>90
    w[:int(w.shape[0]*.12)]=False;d=d[w];return float(np.median(d)),float(np.percentile(d,90)),float((d>6).mean())
def surface(a,b,w=192):
    # Did a surface turn into another one? Both pictures are blurred and compared in
    # Lab after the change of tone that the whole picture went through is removed.
    # Returns the share of the picture taken by the largest changed patch.
    h=int(a.shape[0]*w/a.shape[1]);A,B=[cv2.cvtColor(cv2.GaussianBlur(cv2.resize(x,(w,h),interpolation=cv2.INTER_AREA),(0,0),1.5).astype(np.float32)/255,cv2.COLOR_BGR2Lab).reshape(-1,3) for x in(a,b)]
    X=np.c_[A,A[:,:1]**2/100,np.ones(len(A))];keep=np.ones(len(A),bool)
    for _ in range(6):
        M=np.linalg.lstsq(X[keep],B[keep],rcond=None)[0];d=np.linalg.norm(X@M-B,axis=1);keep=d<max(4,np.percentile(d,85))
    bad=(d.reshape(h,w)>13).astype(np.uint8);n,_,stat,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(bad,cv2.MORPH_OPEN,np.ones((2,2),np.uint8)))
    return float(stat[1:,4].max()/(w*h)) if n>1 else 0.
def one(job):
    path,out,o=job;src=cv2.imread(path);name=os.path.splitext(os.path.basename(path))[0]
    ratio='16:9' if src.shape[1]/src.shape[0]>1.6 else '4:3';W,H=(16,9) if ratio=='16:9' else (4,3)
    # Same field of view: the frame is padded by mirrored rows to the format of the model and cut again.
    h=round(src.shape[1]*H/W);pad=max(0,h-src.shape[0]);t=pad//2;big=cv2.copyMakeBorder(src,t,pad-t,0,0,cv2.BORDER_REFLECT_101);tmp=os.path.join(out,'.'+name+'.png');cv2.imwrite(tmp,big)
    best=None
    for k in range(int(o.get('tries',3))):
        raw=os.path.join(out,'.'+name+'-raw.png')
        if not N.make(raw,ASK+o.get('note',''),o.get('size','2K'),ratio,[tmp]):continue
        im=cv2.imread(raw);s=im.shape[1]/src.shape[1];im=im[round(t*s):round((t+src.shape[0])*s)]
        g=grey(im);r=grey(src);g=cv2.resize(g,(r.shape[1],r.shape[0]));m=(*shift(r,g),surface(src,cv2.resize(im,(src.shape[1],src.shape[0]),interpolation=cv2.INTER_AREA)))
        if best is None or m[0]+20*m[2]+150*m[3]<best[0][0]+20*best[0][2]+150*best[0][3]:best=(m,im,k+1)
        if m[0]<=float(o.get('limit',2)) and m[2]<.10 and m[3]<float(o.get('patch',.012)):break
    for f in (tmp,os.path.join(out,'.'+name+'-raw.png')):
        if os.path.exists(f):os.remove(f)
    if best is None:return dict(frame=name,ok=False)
    f=os.path.join(out,name+'-photo.jpg');cv2.imwrite(f,best[1],[cv2.IMWRITE_JPEG_QUALITY,93]);m=best[0]
    return dict(frame=name,file=os.path.basename(f),ok=m[0]<=float(o.get('limit',2)) and m[2]<.10 and m[3]<float(o.get('patch',.012)),median_px=round(m[0],2),p90_px=round(m[1],2),moved=round(m[2],3),changed_patch=round(m[3],4),attempt=best[2],source_sha256=hashlib.sha256(open(path,'rb').read()).hexdigest())
if __name__=='__main__':
    o={a[2:].split('=')[0]:a.split('=',1)[1] for a in sys.argv[1:] if a.startswith('--')};p=[a for a in sys.argv[1:] if not a.startswith('--')];out=p[0];os.makedirs(out,exist_ok=True)
    with ThreadPoolExecutor(3) as e:rows=list(e.map(one,[(f,out,o) for f in p[1:]]))
    f=os.path.join(out,'photo-pass.json');old=json.load(open(f)) if os.path.exists(f) else dict(generator='gemini-nano-banana-3 (image to image)',note='Generated pictures. Geometry checked against the rendered frame; labels stay valid only for frames with ok=true.',frames=[])
    keep={r['frame']:r for r in old['frames']};keep.update({r['frame']:r for r in rows});old['frames']=list(keep.values());json.dump(old,open(f,'w'),indent=1)
    for r in rows:print(r)
