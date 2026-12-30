"""The scene of the eight virtual cameras in the film: all pictures of one moment, the front camera with its exact 3D boxes, and the exact distance.
python film119-cameras.py <data folder of a clip> <out.mp4> <scenario:label> [scenario:label ...]     scenarios (real/data.mjs, step 1/30) follow one after the other with a short cross fade"""
import sys, json, zlib, subprocess, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
argv=sys.argv; sys.argv=[argv[0],"-","-","-","-"]; from film119 import tags, over, W, H; sys.argv=argv # the film tool reads its own arguments when it is loaded
folder,out,*parts=sys.argv[1:]; TOP=['left_front','front_wide','front_main','front_tele','right_front','left_back','rear','right_back']; w,h=W//4,H//4; FADE=10
def boxes(im,q):
    """edges of the boxes of all road users that show at least 60 cells; corners: camera coordinates, bit 0 height, bit 1 width, bit 2 length"""
    f,_,cx,cy=q['k']; k=im.shape[1]/q['w']
    for u in sorted(q['users'],key=lambda u:-min(c[2] for c in u['corners'])):
        s=q['seen'].get(str(u['n']))
        if not s or s[4]<60 or min(c[2] for c in u['corners'])<.5: continue
        P=[(int(k*(cx+f*x/z)*16),int(k*(cy+f*y/z)*16)) for x,y,z in u['corners']]; c=(255,150,40) if u['type'] not in ('person','cyclist') else (60,190,255)
        for a in range(8):
            for b in (1,2,4):
                if not a&b: cv2.line(im,P[a],P[a|b],c,2,cv2.LINE_AA,4)
    return im
def far(q,path):
    r=zlib.decompress(open(path+'.bin','rb').read(),-15); d=np.frombuffer(r,np.uint16,q['W']*q['H']).reshape(q['H'],q['W']).astype(np.float32)/100
    c=cv2.applyColorMap((255*np.clip(1-np.log(np.maximum(d,2)/2)/np.log(75),0,1)).astype(np.uint8),cv2.COLORMAP_VIRIDIS); c[d<.3]=(14,10,8); return cv2.resize(c,(W//2,H//2),interpolation=cv2.INTER_LINEAR)
def picture(a):
    s,label,Q=a; im=np.zeros((H,W,3),np.uint8); read=lambda n: cv2.imread(f"{folder}/{s}/{Q[n]['file']}.jpg")
    for i,n in enumerate(TOP): y,x=divmod(i,4); im[y*h+1:(y+1)*h-1,x*w+1:(x+1)*w-1]=cv2.resize(read(n),(w-2,h-2),interpolation=cv2.INTER_AREA)
    q=Q['front_main']; im[H//2+1:,:W//2-1]=cv2.resize(boxes(cv2.resize(read('front_main'),(W,H)),q),(W//2-1,H//2-1),interpolation=cv2.INTER_AREA); im[H//2+1:,W//2+1:]=far(q,f"{folder}/{s}/{q['file']}")[1:,1:]
    names=tuple((n.replace('_',' '),(i%4)*w+10,(i//4)*h+10,False,18) for i,n in enumerate(TOP))+((f'front main with exact 3D boxes: {label}',12,H//2+12,False,18),('exact distance: yellow near, blue far',W//2+12,H//2+12,False,18))
    return over(im,tags(names))
if __name__=='__main__':
    ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','medium','-crf','13','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE); tail=[]; n=0
    for p in parts:
        s,label=p.split(':'); T={}
        for l in open(f'{folder}/{s}/frames.jsonl'): q=json.loads(l); T.setdefault(q['t'],{})[q['camera']]=q
        jobs=[(s,label,T[t]) for t in sorted(T)]; last=p==parts[-1]
        with ThreadPoolExecutor(4) as pool:
            for i,im in enumerate(pool.map(picture,jobs)):
                if i<len(tail): u=(i+1)/(len(tail)+1); im=cv2.addWeighted(tail[i],1-u,im,u,0)
                if i==0: keep=[]
                if not last and i>=len(jobs)-FADE: keep.append(im)
                else: ff.stdin.write(im.tobytes()); n+=1
        tail=keep
    ff.stdin.close(); ff.wait(); print(out,n/30,'s')
