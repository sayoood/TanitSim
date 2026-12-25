"""Asks Windows not to slow this program down while it works in the background."""
import ctypes, os
def full_speed():
    if os.name != 'nt': return
    class T(ctypes.Structure): _fields_ = [('v', ctypes.c_ulong), ('c', ctypes.c_ulong), ('s', ctypes.c_ulong)]
    k = ctypes.WinDLL('kernel32'); k.GetCurrentProcess.restype = ctypes.c_void_p; t = T(1, 1, 0); k.SetProcessInformation(ctypes.c_void_p(k.GetCurrentProcess()), 4, ctypes.byref(t), ctypes.sizeof(t))
