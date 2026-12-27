"""Real faces for the signs: every face of posts.json is straightened from the film picture where it was read off. The back of a sign stays plain.
python signs.py <clip> <folder> [sheet.jpg]   -> made/face-<post>-<face>.png (street3d.py puts them on the side that the film saw)
posts.json: "faces": [[disc|tri|itri|diamond|rect, key of the picture, [[right, height] x 4: top left, top right, bottom right, bottom left, metres from the foot]],..], "pole": metres that the pole stands to the right"""
import sys,os,json,numpy as np,cv2
from common import *
from branches import load
def foot(MA,q):
    """foot of a post, and right, up and ahead as the filming car sees them"""
    s,d=np.array([q['s']]),np.array([q['d']]); p=np.r_[MA.place(s,d)[0],float(MA.height(s,d)[0])-.05]; _,t=MA.frame(s); t=np.r_[t[0],0.]; up=np.array([0,0,1.]); return p,np.cross(t,up),up,t
if __name__=='__main__':
    c,B=sys.argv[1:3]; B+='/'; D=WORK+c+'/'; z=np.load(D+'scene.npz'); ps=np.load(D+'pose.npz'); R,C,K,keys=ps['R'],ps['C'],z['K'],z['keys'].tolist(); MA,_=load(c,B); sheet=[]; os.makedirs(B+'made',exist_ok=True)
    for a,q in enumerate(json.load(open(B+'posts.json'))):
        p,right,up,t=foot(MA,q)
        for j,(kind,key,Q) in enumerate(q.get('faces',[])):
            i=keys.index(key); X=np.array([p-t*.03+right*r+up*h for r,h in Q]); v=(X-C[i])@R[i].T; u=(v[:,:2]/v[:,2:]*K[0,0]+[K[0,2],K[1,2]]).astype(np.float32)
            w,h=[max(np.linalg.norm(np.subtract(Q[x],Q[y])) for x,y in e) for e in (((0,1),(3,2)),((0,3),(1,2)))]; n=int(np.clip(np.linalg.norm(u[0]-u[1])*1.6,48,900)); m=max(24,int(n*h/w))
            f=cv2.warpPerspective(cv2.imread(f'{D}u/{key:05d}.jpg'),cv2.getPerspectiveTransform(np.float32([[0,0],[n,0],[n,m],[0,m]]),u),(n,m),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
            cv2.imwrite(f"{B}made/face-{q.get('name',a)}-{j}.png",f); k=min(196/n,170/m); g=np.zeros((200,200,3),np.uint8); g[:int(m*k),:int(n*k)]=cv2.resize(f,(int(n*k),int(m*k)),interpolation=cv2.INTER_AREA); cv2.putText(g,f"{q.get('name',a)}-{j} {kind}",(3,195),0,.5,(0,255,255),1); sheet.append(g)
    print(len(sheet),'faces')
    if len(sys.argv)>3 and sheet:
        while len(sheet)%8: sheet.append(np.zeros_like(sheet[0]))
        cv2.imwrite(sys.argv[3],np.vstack([np.hstack(sheet[k:k+8]) for k in range(0,len(sheet),8)]),[1,92])
