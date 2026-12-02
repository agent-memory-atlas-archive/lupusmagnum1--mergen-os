# Mergen OS - pencere ve giris komutlari (desk-ctl/2). Tek seferlik: argv[1] = eylem, stdout = tek satir JSON.
# Desteklenen eylemler: minimize_all, restore_all, lock, type_active (b64 text)
import sys, json, ctypes, time, base64
from ctypes import wintypes

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32

kernel32.GlobalAlloc.restype = wintypes.HGLOBAL
kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
kernel32.GlobalLock.restype = ctypes.c_void_p
kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
user32.SetClipboardData.restype = wintypes.HANDLE
user32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]

LWIN, SHIFT, M = 0x5B, 0x10, 0x4D

def combo(keys):
    for k in keys: user32.keybd_event(k, 0, 0, 0)
    for k in reversed(keys): user32.keybd_event(k, 0, 2, 0)

def set_clip(text):
    if not user32.OpenClipboard(0): return False
    user32.EmptyClipboard()
    data = text.encode('utf-16-le') + b'\x00\x00'
    h = kernel32.GlobalAlloc(0x0042, len(data))
    p = kernel32.GlobalLock(h)
    ctypes.memmove(p, data, len(data))
    kernel32.GlobalUnlock(h)
    user32.SetClipboardData(13, h)
    user32.CloseClipboard()
    return True

def paste_to_active(text):
    if not set_clip(text):
        return False
    time.sleep(0.04)
    # Ctrl+V
    user32.keybd_event(0x11, 0, 0, 0)
    user32.keybd_event(0x56, 0, 0, 0)
    user32.keybd_event(0x56, 0, 2, 0)
    user32.keybd_event(0x11, 0, 2, 0)
    return True

def main():
    act = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        if act == "minimize_all": combo([LWIN, M]); out = {"ok": True}
        elif act == "restore_all": combo([LWIN, SHIFT, M]); out = {"ok": True}
        elif act == "lock": out = {"ok": bool(user32.LockWorkStation())}
        elif act == "type_active":
            raw_b64 = sys.argv[2] if len(sys.argv) > 2 else ""
            txt = base64.b64decode(raw_b64.encode('ascii')).decode('utf-8', errors='replace') if raw_b64 else ""
            res = paste_to_active(txt)
            out = {"ok": res, "length": len(txt)}
        else: out = {"ok": False, "code": "UNKNOWN_ACTION"}
    except Exception as e:
        out = {"ok": False, "code": "DESK_FAILED", "error": str(e)[:200]}
    sys.stdout.write(json.dumps(out)); sys.stdout.flush()

if __name__ == "__main__":
    main()
