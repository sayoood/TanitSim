import sys,ctypes as C,numpy as np,os
l=C.CDLL(os.path.abspath(sys.argv[1]));n=20000;r=np.random.default_rng(1)
big=np.zeros(n*4,np.uint32);p=[(r.random(n)*300).astype(np.float32) for _ in range(3)];k=[np.zeros(n,np.uint16) for _ in range(2)];one=big[:n-500];two=np.zeros(n,np.uint32)
a=[]
for x in p+k+[one,two]:a+=[x.ctypes.data_as(C.c_void_p),C.c_size_t(x.size)]
l.k_order.restype=None;l.k_order(*a,C.c_float(150),C.c_float(2),C.c_float(150));print('returned; numbers written behind the end of the table:',int((big[n-500:]!=0).sum()))
if hasattr(l,'blood_last_trap_code'):
    l.blood_last_trap_msg.restype=C.c_char_p;print('stop code',l.blood_last_trap_code(),'text',l.blood_last_trap_msg())
