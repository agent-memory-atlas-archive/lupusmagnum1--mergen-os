# Mergen OS - Nixy centigi HTML penceresi (U7, secenek N3; kullanici karari 2026-10-25). pywebview + WebView2.
# Gerekce (yeni dosya): Tk tuvali kenar yumusatmaz ("8-bit"); centik HUD'un CSS'iyle ayni ailede cizilir. pywebview ve Tk ayni surecte
# ana is parcacigini paylasamaz -> ayri surec. Mantik companion.py'de kalir; bu surec yalniz cizer ve tiklamalari bildirir.
#   --serve : companion.py'nin alt sureci. stdin (JSON satir): {"op":"render","v":{...}} | look | input | focus | run | quit; EOF -> kapanir.
#             stdout (JSON satir): {"a":"ready","hwnd":N} ve kullanici eylemleri ({"a":"submit","text":..} vb.). Pencereyi companion.py konumlar.
#   --st <gorunum> [--theme] [--easy] [--shot png] : gelistirme onizlemesi (ornek veri).
# Not: pywebview'in saydam penceresi renk anahtari kullanir (basamakli kenar) -> kullanilmaz. Pencere opak ve centik boyutunda; alt koseleri
# Windows 11 DWM yumusatir (DWMWA_WINDOW_CORNER_PREFERENCE), ust koseler ekranin ustunde kalir. Ag yok: sayfa yerel dosyadan metin olarak yuklenir.
import ctypes, json, os, sys, threading, time
from ctypes import wintypes
import webview

def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv[:-1] else default

SERVE = "--serve" in sys.argv
ST, THEME, SHOT = arg("--st", "idle"), arg("--theme", "dark"), arg("--shot")
SECS, EASY, TOP = float(arg("--secs", "15")), "--easy" in sys.argv, int(arg("--top", "14"))   # TOP: ust koseleri ekran disina iten pay (mantiksal px)
WIDTH = 440
HTML = os.path.join(os.path.dirname(os.path.abspath(__file__)), "notch_web", "notch.html")
TITLE = "Mergen Nixy %d" % os.getpid()
user32, dwm = ctypes.windll.user32, ctypes.windll.dwmapi
user32.GetWindowLongPtrW.restype = ctypes.c_ssize_t; user32.GetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int]
user32.SetWindowLongPtrW.restype = ctypes.c_ssize_t; user32.SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_ssize_t]
OUT = threading.Lock()

def emit(m):
    with OUT:
        sys.stdout.write(json.dumps(m, ensure_ascii=True) + "\n"); sys.stdout.flush()

def dwm_set(hwnd, attr, value):
    v = ctypes.c_int(value); return dwm.DwmSetWindowAttribute(wintypes.HWND(hwnd), attr, ctypes.byref(v), ctypes.sizeof(v))

def find_hwnd():
    for _ in range(80):
        h = user32.FindWindowW(None, TITLE)
        if h: return h
        time.sleep(0.1)
    return 0

def style(hwnd):
    dwm_set(hwnd, 33, 1)    # DWMWA_WINDOW_CORNER_PREFERENCE = DWMWCP_DONOTROUND (kesik cyberpunk kenar)
    dwm_set(hwnd, 34, -2)   # DWMWA_BORDER_COLOR = DWMWA_COLOR_NONE (kenar isigi CSS'te)
    ex = user32.GetWindowLongPtrW(hwnd, -20); user32.SetWindowLongPtrW(hwnd, -20, (ex | 0x80) & ~0x40000)   # WS_EX_TOOLWINDOW, APPWINDOW degil: gorev cubugu ve Alt+Tab'da yok

class Api:   # sayfadan gelen tek cagri: eylem bildirimi (yalniz JSON nesnesi; boyut sinirli)
    def send(self, msg):
        try:
            if not isinstance(msg, str) or len(msg) > 8000: return
            m = json.loads(msg)
            if isinstance(m, dict) and isinstance(m.get("a"), str): emit(m)
        except Exception: pass

def watch_parent(pid):   # companion.py kapanir/coker ise pencere ortada kalmaz
    k32 = ctypes.windll.kernel32; h = k32.OpenProcess(0x00100000, False, pid)   # SYNCHRONIZE
    if not h: os._exit(0)
    k32.WaitForSingleObject(h, 0xFFFFFFFF); os._exit(0)

def serve(win):
    try: threading.Thread(target=watch_parent, args=(int(arg("--parent", "0")),), daemon=True).start() if arg("--parent") else None
    except Exception: pass
    hwnd = find_hwnd()
    if not hwnd: emit({"a": "error", "error": "NO_WINDOW"}); os._exit(2)
    style(hwnd); emit({"a": "ready", "hwnd": hwnd})
    try:   # dosya birakma (2026-11-01): pywebview tam yolu verir; yalniz yol gider, dosyayi companion.py yerel Mergen'e yukler
        from webview.dom import DOMEventHandler
        def on_drop(e):
            try:
                fl = ((e or {}).get("dataTransfer") or {}).get("files") or []
                paths = [f.get("pywebviewFullPath") for f in fl if isinstance(f, dict) and isinstance(f.get("pywebviewFullPath"), str)][:3]
                if paths: emit({"a": "drop", "paths": paths})
            except Exception: pass
        win.dom.document.events.dragover += DOMEventHandler(lambda e: None, True, True)
        win.dom.document.events.drop += DOMEventHandler(on_drop, True, True)
    except Exception as e: emit({"a": "error", "error": "drop: " + str(e)[:80]})
    for raw in sys.stdin:   # companion.py kapanirsa stdin biter -> pencere de kapanir
        try: m = json.loads(raw)
        except Exception: continue
        op = m.get("op")
        try:
            if op == "render": win.run_js("NX.render(%s)" % json.dumps(m.get("v") or {}, ensure_ascii=True))
            elif op == "look": win.run_js("NX.look(%f,%f)" % (float(m.get("x", 0)), float(m.get("y", 0))))
            elif op == "input": win.run_js("NX.input(%s,%s)" % (json.dumps(str(m.get("text") or ""), ensure_ascii=True), "true" if m.get("focus") else "false"))
            elif op == "focus": win.run_js("NX.focus()")
            elif op == "run": win.run_js("NX.run(%s)" % ("true" if m.get("on") else "false"))
            elif op == "quit": break
        except Exception as e: emit({"a": "error", "error": str(e)[:120]})
    os._exit(0)

def preview(win):
    try:
        hwnd = find_hwnd()
        if not hwnd: return
        style(hwnd); time.sleep(0.3)
        h = int(win.evaluate_js("Math.ceil(document.getElementById('inner').getBoundingClientRect().bottom + 2)") or 180)
        sc = webview.screens[0]; win.resize(WIDTH, h); win.move((sc.width - WIDTH) // 2, -TOP); win.show(); time.sleep(0.4)
        if SHOT:
            time.sleep(1.6)
            from PIL import ImageGrab
            r = wintypes.RECT(); user32.GetWindowRect(hwnd, ctypes.byref(r)); m = int(40 * (r.right - r.left) / WIDTH)
            ImageGrab.grab(bbox=(max(0, r.left - m), 0, r.right + m, r.bottom + m)).save(SHOT); print("goruntu:", SHOT, flush=True)
        else: time.sleep(SECS)
    finally:
        os._exit(0)

if __name__ == "__main__":
    try: ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception: pass
    q = "" if SERVE else "?st=%s&theme=%s&top=%d%s" % (ST, THEME, TOP, "&easy=1" if EASY else "")
    with open(HTML, encoding="utf-8") as f: page = f.read().replace("<head>", "<head><script>window.NOTCH_Q=%s;</script>" % json.dumps(q), 1)   # WebView2 sorgulu file:// acmaz
    win = webview.create_window(TITLE, html=page, js_api=Api(), width=WIDTH, height=180, x=-2000, y=-2000, hidden=True, min_size=(60, 20),   # ada seridi 300x28 (varsayilan en kucuk 200x100)
                                frameless=True, on_top=True, easy_drag=False, background_color="#080a0f")
    if not SERVE: threading.Timer(SECS + 25, lambda: os._exit(3)).start()   # bekci: onizleme penceresi kalmaz
    win.events.loaded += lambda: threading.Thread(target=serve if SERVE else preview, args=(win,), daemon=True).start()
    webview.start(gui="edgechromium", private_mode=True)
    os._exit(0)
