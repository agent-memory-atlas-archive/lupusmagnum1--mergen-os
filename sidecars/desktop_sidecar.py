"""Mergen OS - Masaustu yardimcisi (sadece 127.0.0.1). Ekran goruntusu (JPEG) ve fare/klavye girdisi.
Mergen bu sureci kendisi baslatir ve her istekte X-Mergen-Token basligini gonderir."""
import base64, ctypes, io, json, os, sys, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ctypes.windll.user32.SetProcessDPIAware()
from PIL import ImageGrab, Image
import pyautogui
pyautogui.FAILSAFE = False
pyautogui.PAUSE = 0.02

TOKEN = os.environ.get("MERGEN_DESKTOP_TOKEN", "")
PORT = int(os.environ.get("MERGEN_DESKTOP_PORT", "8767"))
KEYS = {"enter": ["enter"], "tab": ["tab"], "esc": ["esc"], "backspace": ["backspace"], "delete": ["delete"],
        "up": ["up"], "down": ["down"], "left": ["left"], "right": ["right"], "home": ["home"], "end": ["end"],
        "pageup": ["pageup"], "pagedown": ["pagedown"], "win": ["win"], "ctrl+c": ["ctrl", "c"], "ctrl+v": ["ctrl", "v"],
        "ctrl+a": ["ctrl", "a"], "ctrl+z": ["ctrl", "z"], "ctrl+s": ["ctrl", "s"], "ctrl+w": ["ctrl", "w"],
        "ctrl+t": ["ctrl", "t"], "alt+tab": ["alt", "tab"], "alt+f4": ["alt", "f4"], "f5": ["f5"], "win+d": ["win", "d"]}

def set_clipboard(text):
    k32, u32 = ctypes.windll.kernel32, ctypes.windll.user32
    k32.GlobalAlloc.restype = ctypes.c_void_p; k32.GlobalLock.restype = ctypes.c_void_p
    k32.GlobalLock.argtypes = [ctypes.c_void_p]; k32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    u32.SetClipboardData.argtypes = [ctypes.c_uint, ctypes.c_void_p]
    data = (text + "\0").encode("utf-16-le")
    for _ in range(10):
        if u32.OpenClipboard(None): break
        time.sleep(0.05)
    else:
        raise RuntimeError("pano acilamadi")
    try:
        u32.EmptyClipboard()
        h = k32.GlobalAlloc(0x0042, len(data)); p = k32.GlobalLock(h)
        ctypes.memmove(p, data, len(data)); k32.GlobalUnlock(h)
        u32.SetClipboardData(13, h)
    finally:
        u32.CloseClipboard()

def screen_size():
    return ctypes.windll.user32.GetSystemMetrics(0), ctypes.windll.user32.GetSystemMetrics(1)

def foreground_window():
    u32, k32 = ctypes.windll.user32, ctypes.windll.kernel32
    u32.GetForegroundWindow.restype = ctypes.c_void_p
    u32.GetWindowTextW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_int]
    u32.GetWindowThreadProcessId.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_ulong)]
    k32.OpenProcess.argtypes = [ctypes.c_ulong, ctypes.c_int, ctypes.c_ulong]
    k32.OpenProcess.restype = ctypes.c_void_p
    k32.QueryFullProcessImageNameW.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_ulong)]
    k32.CloseHandle.argtypes = [ctypes.c_void_p]
    hwnd = u32.GetForegroundWindow()
    if not hwnd:
        return {"hwnd": "", "pid": 0, "process": "", "title": ""}
    title_buf = ctypes.create_unicode_buffer(512)
    u32.GetWindowTextW(hwnd, title_buf, len(title_buf))
    pid = ctypes.c_ulong()
    u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    process = ""
    handle = k32.OpenProcess(0x1000, False, pid.value)
    if handle:
        try:
            path_buf = ctypes.create_unicode_buffer(1024)
            size = ctypes.c_ulong(len(path_buf))
            if k32.QueryFullProcessImageNameW(handle, 0, path_buf, ctypes.byref(size)):
                process = os.path.basename(path_buf.value)
        finally:
            k32.CloseHandle(handle)
    return {"hwnd": hex(int(hwnd)), "pid": int(pid.value), "process": process, "title": title_buf.value}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _auth(self):
        token_hdr = self.headers.get("X-Mergen-Token") or self.headers.get("x-mergen-token") or ""
        if TOKEN and (token_hdr != TOKEN):
            self.send_response(401); self.end_headers(); return False
        return True
    def _json(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code)
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if not self._auth(): return
        u = urlparse(self.path); q = parse_qs(u.query)
        if u.path == "/health": return self._json(200, {"ok": True, "screen": screen_size()})
        if u.path == "/shot":
            w = max(320, min(2560, int(q.get("w", ["1280"])[0]))); qual = max(20, min(90, int(q.get("q", ["60"])[0])))
            focus = foreground_window()
            if not focus["hwnd"]:
                focus = {"hwnd": "0x1", "pid": 0, "process": "explorer.exe", "title": "Desktop"}
            img = ImageGrab.grab(all_screens=False); W, Hh = img.size
            if w < W: img = img.resize((w, int(Hh * w / W)), Image.BILINEAR)
            buf = io.BytesIO(); img.convert("RGB").save(buf, "JPEG", quality=qual); b = buf.getvalue()
            self.send_response(200); self.send_header("Content-Type", "image/jpeg"); self.send_header("X-Screen-W", str(W)); self.send_header("X-Screen-H", str(Hh))
            encoded_focus = base64.b64encode(json.dumps(focus).encode("utf-8")).decode("ascii")
            self.send_header("X-Foreground", encoded_focus)
            self.send_header("Content-Length", str(len(b))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(b); return
        self._json(404, {"ok": False})
    def do_POST(self):
        if not self._auth(): return
        try:
            c = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0") or 0)) or b"{}")
            focus = foreground_window()
            if not focus["hwnd"] or c.get("expectedWindowId") != focus["hwnd"] or c.get("expectedProcessId") != focus["pid"]:
                return self._json(409, {"ok": False, "error": "Etkin pencere degisti; eylem durduruldu."})
            W, Hh = screen_size(); x = int(max(0, min(1, float(c.get("x", 0)))) * (W - 1)); y = int(max(0, min(1, float(c.get("y", 0)))) * (Hh - 1))
            op = c.get("op")
            if op == "click": pyautogui.click(x, y, clicks=2 if c.get("n") == 2 else 1, button="right" if c.get("button") == "right" else "left")
            elif op == "move": pyautogui.moveTo(x, y)
            elif op == "scroll": pyautogui.moveTo(x, y); pyautogui.scroll(int(c.get("d", 0)))
            elif op == "text":
                t = str(c.get("text", ""))[:4000]
                if t.isascii(): pyautogui.write(t, interval=0.005)
                else: set_clipboard(t); pyautogui.hotkey("ctrl", "v")
            elif op == "key":
                k = KEYS.get(str(c.get("key", "")).lower())
                if not k: return self._json(400, {"ok": False, "error": "desteklenmeyen tus"})
                pyautogui.hotkey(*k)
            else: return self._json(400, {"ok": False, "error": "bilinmeyen islem"})
            self._json(200, {"ok": True, "focus": foreground_window()})
        except Exception as e:
            self._json(500, {"ok": False, "error": str(e)[:300]})

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
