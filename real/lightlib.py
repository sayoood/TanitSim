"""Sunlight for a filmed street, computed and not painted (cpp/light.cpp). The film was made under a closed cloud: its colours are nearly free of shadows.
Colour of a place = own colour x light that arrives there. The light under the cloud is known from the shape of the street, so the film is divided by it
and multiplied by the light of a sun that we may put anywhere. Shape, texture and lettering of the film stay untouched."""
import os, math, ctypes, numpy as np
P_=ctypes.c_void_p; ptr=lambda a: a.ctypes.data_as(P_) if a is not None else None
def lin(c): c=np.asarray(c,np.float32); return np.where(c<=.04045,c/12.92,((np.maximum(c,0)+.055)/1.055)**2.4).astype(np.float32)
def enc(c): c=np.asarray(c,np.float32); return np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055).astype(np.float32)
def direction(azimuth,height): a,h=math.radians(azimuth),math.radians(height); return np.array([math.cos(h)*math.cos(a),math.cos(h)*math.sin(a),math.sin(h)])
class Light:
    """sun (direction and light on a surface that faces it) and sky (light per direction). wide: half width of the sun, wider than the real one because the surface has cells of 10 cm"""
    def __init__(s,sun=(0,0,1),light=(0,0,0),top=(1,1,1),low=(.75,.75,.75),glow=(0,0,0),wide=.012,map=None): s.a=np.array([*sun,*light,*top,*low,*glow,wide],np.float32); s.sun=np.array(sun); s.light=np.array(light,np.float64); s.map=None if map is None else np.ascontiguousarray(map,np.float32); s.args=(ptr(s.a),ptr(s.map),0 if map is None else map.shape[1],0 if map is None else map.shape[0])
    def open(s,n=20000):
        """light on an open level place, without the sun"""
        i=(np.arange(n)+.5)/n; z=np.sqrt(1-i); p=2*np.pi*((np.arange(n)*.61803399)%1); d=np.stack([np.sqrt(i)*np.cos(p),np.sqrt(i)*np.sin(p),z],-1); return s.sky(d).mean(0)
    def sky(s,d):
        if s.map is None: q=np.sqrt(np.clip(d[...,2:],0,1)); return s.a[9:12]*(1-q)+s.a[6:9]*q
        h,w=s.map.shape[:2]; return s.map[np.minimum(((1-np.arcsin(np.clip(d[...,2],0,1))/(np.pi/2))*h).astype(int),h-1),((np.arctan2(d[...,0],d[...,1])/np.pi+1)/2*w).astype(int)%w]
CLOUD=Light()
def air(azimuth,height,haze=1.,h=96,w=384,steps=40):
    """clear sky by scattering in the air (one collision along the ray, the light of further collisions as an even part): map of light per direction, and the light of the sun after the air"""
    Re,Ra=6360e3,6420e3; br=np.array([5.8e-6,13.5e-6,33.1e-6]); bm=21e-6*.55*haze; bo=np.array([.65e-6,1.88e-6,.085e-6]); Hr,Hm=8000.,1200.; sun=direction(azimuth,height); y,x=np.mgrid[0:h,0:w]; e=(1-(y+.5)/h)*np.pi/2; a=((x+.5)/w*2-1)*np.pi; d=np.stack([np.cos(e)*np.sin(a),np.cos(e)*np.cos(a),np.sin(e)],-1).reshape(-1,3)
    def reach(p,q): b=(p*q).sum(-1); return -b+np.sqrt(np.maximum(b*b-(p*p).sum(-1)+Ra*Ra,0))
    def depth(p,q,n):
        l=reach(p,q); t=(np.arange(n)+.5)/n; o=np.zeros((*l.shape,3))
        for k in t: hh=np.maximum(np.linalg.norm(p+q*(l*k)[...,None],axis=-1)-Re,0); o+=(np.exp(-hh/Hr)[...,None]*br+np.exp(-hh/Hm)[...,None]*bm*1.1+np.maximum(0,1-np.abs(hh-25e3)/15e3)[...,None]*bo)*(l/n)[...,None]
        return o
    p0=np.array([0,0,Re+400.]); L=reach(np.broadcast_to(p0,d.shape),d); mu=d@sun; pr=3/(16*np.pi)*(1+mu*mu); g=.76; pm=3/(8*np.pi)*(1-g*g)*(1+mu*mu)/((2+g*g)*(1+g*g-2*g*mu)**1.5); od=np.zeros((len(d),3)); S=np.zeros((len(d),3)); even=np.zeros((len(d),3)); last=0
    for k in range(steps):
        t1=((k+1)/steps)**2.; tm=(last+t1)/2; ds=(L*(t1-last))[:,None]; last=t1; p=p0+d*(L*tm)[:,None]; hh=np.maximum(np.linalg.norm(p,axis=-1)-Re,0); dr,dm=np.exp(-hh/Hr)[:,None],np.exp(-hh/Hm)[:,None]; c=(dr*br+dm*bm*1.1+np.maximum(0,1-np.abs(hh-25e3)/15e3)[:,None]*bo)*ds; T=np.exp(-(od+c/2)-depth(p,np.broadcast_to(sun,p.shape),10)); S+=T*(dr*br*pr[:,None]+dm*bm*pm[:,None])*ds; even+=np.exp(-(od+c/2))*(dr*br+dm*bm)*ds/(4*np.pi); od+=c
    direct=np.exp(-depth(p0[None],sun[None],64))[0]; S+=even*(direct*max(sun[2],.02)*.55+.02)*np.array([.8,.95,1.1]); return S.reshape(h,w,3)*np.pi,direct   # light per direction so that an even sky of 1 gives 1 on a level place
def clear(azimuth,height,haze=1.):
    m,d=air(azimuth,height,haze); return Light(sun=direction(azimuth,height),light=d,map=m)
class Street:
    def __init__(s,lib,v,c,f,calm=24):
        s.L=ctypes.CDLL(lib); s.L.street_open.restype=P_; s.L.street_nodes.restype=ctypes.c_int64; s.v=np.ascontiguousarray(v,np.float32); s.c=np.ascontiguousarray(c,np.float32); s.f=np.ascontiguousarray(f,np.int32); s.w=P_(s.L.street_open(ptr(s.v),ptr(s.c),ctypes.c_int64(len(s.v)),ptr(s.f),ctypes.c_int64(len(s.f)))); s.L.street_calm(s.w,calm)
    def light(s,k,rays=48,sunrays=8,bounces=2): s.L.street_light(s.w,*k.args,rays,sunrays,bounces)
    def own(s,k): s.light(k); s.L.street_own(s.w,ctypes.c_float(float(k.open().mean())))
    def points(s,p,k,reach=.45,rays=48,sunrays=12):
        p=np.ascontiguousarray(p,np.float32); n=len(p); o=dict(normal=np.zeros((n,3),np.float32),dist=np.zeros(n,np.float32),open=np.zeros(n,np.float32),sun=np.zeros(n,np.float32),soft=np.zeros((n,3),np.float32)); s.L.street_points(s.w,ptr(p),ctypes.c_int64(n),*k.args,ctypes.c_float(reach),rays,sunrays,*[ptr(o[q]) for q in ('normal','dist','open','sun','soft')]); return o
    def given(s,p,normal,k,away=.04,rays=256):
        """sky and light at places whose turn is known"""
        p,normal=(np.ascontiguousarray(a,np.float32) for a in (p,normal)); o,l=np.zeros(len(p),np.float32),np.zeros((len(p),3),np.float32); s.L.street_given(s.w,ptr(p),ptr(normal),ctypes.c_int64(len(p)),*k.args,ctypes.c_float(away),rays,ptr(o),ptr(l)); return o,l
    def picture(s,R,C,lens,w,h,k,sunrays=8): out=np.zeros((h,w,3),np.float32); d=np.zeros((h,w),np.float32); pose=np.concatenate([np.asarray(R).reshape(-1),np.asarray(C)]).astype(np.float32); s.L.street_picture(s.w,ptr(pose),ptr(np.array(lens,np.float32)),w,h,*k.args,sunrays,ptr(out),ptr(d)); return out,d
    def close(s): s.L.street_close(s.w); s.w=None
def facing(q,k):
    """share of the sunlight that a point takes: by the turn of its surface; twigs and leaves without a surface near them take half of it from every side"""
    n=(q['normal']@k.sun).clip(0); return np.where(q['dist']<0,.5,n)*q['sun']
def direct(q,k): return facing(q,k)[:,None]*k.light.astype(np.float32)
def camera(x,white=3.2):
    """curve of a camera: straight for dark and middle tones, soft towards white; bright colours keep most of their colour"""
    m=np.maximum(x.max(-1,keepdims=True),1e-6); l=np.maximum(x@np.float32([.2126,.7152,.0722]),1e-6)[...,None]; g=.55*m+.45*l; r=lambda a: np.where(a<.35,a,.35+(1-.35)*(1-np.exp(-(a-.35)/(1-.35)))*1.0); y=x*(r(g)/g); over=np.clip(y.max(-1,keepdims=True)-1,0,None); return np.clip(y+over*.6*(1-y/np.maximum(y.max(-1,keepdims=True),1e-6)),0,1)
class Shot:
    """exposure and white balance of a camera for a light: a level grey place in the sun and in the shade comes out as in a photo of such a day"""
    def __init__(s,k,exposure=1.): O=k.open(); level=k.light*max(k.sun[2],0)+O; w=level.mean()/level; s.wb=(w**.62).astype(np.float32); s.e=exposure*1.9/float(max((level*s.wb).mean(),.03)); s.sky=O
    def __call__(s,colour,q0,q1,k,cloud=CLOUD):
        """colour (as filmed, 0 to 1) under the light k instead of the cloud; and the part of its light that comes straight from the sun"""
        d=direct(q1,k)*s.wb; a=q1['soft']*s.wb; r=(d+a)/np.maximum(q0['soft'],.13)*float(cloud.open().mean())*s.e; return enc(camera(lin(colour)*r)),(d.mean(1)/np.maximum((d+a).mean(1),1e-6))
