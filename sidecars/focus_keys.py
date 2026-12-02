# Mergen OS - medya penceresine klavye kisayolu (focus-keys/1). Tek seferlik: argv[1] = JSON istek, stdout = tek satir JSON.
# Uc sabit eylem; hepsi YALNIZ kullanici acikca istediginde cagrilir, cunku pencereyi one alir (odak degisir):
#   seek    : medya oturumu sarmayi desteklemeyen oynaticida ileri/geri ok tuslari (ok basina yaklasik 5 sn; Spotify'da Shift+ok).
#   confirm : "sunu cal" aramasindan sonra Spotify penceresinde Enter (ilk sonucu calmayi dener).
#   start   : "sunu cal" ile acilan video sayfasi kendiliginden baslamadiysa oynat kisayolu (YouTube: K; YouTube Music ve Dailymotion: bosluk).
#             Pencere, servisin SABIT adiyla basliktan bulunur; tarayici otomatik oynatmayi engelledigi icin gerekir.
# Disaridan tus kodu, metin ya da komut ALMAZ: tuslar asagidaki sabit tablodadir. Ag yok, dosya yok, baska surec baslatmaz, fare kullanmaz.
# Pencere yalniz basliga (calan parcanin adi) ya da surec adina gore bulunur; bulunamazsa ya da one alinamazsa hicbir tus gonderilmez.
import sys, json, time, ctypes
from ctypes import wintypes

LEFT, RIGHT, ENTER, SHIFT, ALT, SPACE, KEY_K = 0x25, 0x27, 0x0D, 0x10, 0x12, 0x20, 0x4B
START = {"youtube": ("youtube", KEY_K), "youtube_music": ("youtube music", SPACE), "dailymotion": ("dailymotion", SPACE)}
STEP_SEC, MAX_PRESSES = 5, 60
u32, k32 = ctypes.windll.user32, ctypes.windll.kernel32
u32.GetForegroundWindow.restype = wintypes.HWND; k32.OpenProcess.restype = wintypes.HANDLE; k32.CloseHandle.argtypes = [wintypes.HANDLE]
k32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]


def proc_name(hwnd):
    pid = wintypes.DWORD(); u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    h = k32.OpenProcess(0x1000, False, pid.value)   # PROCESS_QUERY_LIMITED_INFORMATION
    if not h: return ""
    try:
        buf = ctypes.create_unicode_buffer(520); n = wintypes.DWORD(520)
        return buf.value.replace("/", "\\").split("\\")[-1].lower() if k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(n)) else ""
    finally: k32.CloseHandle(h)


def windows():
    out = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def cb(hwnd, _):
        if u32.IsWindowVisible(hwnd):
            n = u32.GetWindowTextLengthW(hwnd)
            if n:
                buf = ctypes.create_unicode_buffer(n + 1); u32.GetWindowTextW(hwnd, buf, n + 1); out.append((hwnd, buf.value))
        return True
    u32.EnumWindows(cb, 0); return out


def find(title, app):
    t = str(title or "").strip().casefold()[:40]; a = str(app or "").strip().casefold()[:40]; ws = windows()
    if len(t) >= 4:
        for hwnd, text in ws:
            if t in text.casefold(): return hwnd
    if len(a) >= 3:
        for hwnd, _ in ws:
            if a in proc_name(hwnd): return hwnd
    return None


def focus(hwnd):
    if u32.IsIconic(hwnd): u32.ShowWindow(hwnd, 9)   # SW_RESTORE
    u32.keybd_event(ALT, 0, 0, 0); u32.keybd_event(ALT, 0, 2, 0)   # Windows on plana alma kilidini acar
    u32.SetForegroundWindow(hwnd); time.sleep(0.25)
    return u32.GetForegroundWindow() == hwnd


def press(vk, times=1, shift=False):
    for _ in range(times):
        if shift: u32.keybd_event(SHIFT, 0, 0, 0)
        u32.keybd_event(vk, 0, 1, 0); u32.keybd_event(vk, 0, 3, 0)
        if shift: u32.keybd_event(SHIFT, 0, 2, 0)
        time.sleep(0.04)


def main():
    try:
        req = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}; act = req.get("action")
        if act not in ("seek", "confirm", "start") or (act == "start" and req.get("service") not in START): out = {"ok": False, "code": "UNKNOWN_ACTION"}
        else:
            hwnd = find(START[req["service"]][0], "") if act == "start" else find(req.get("title") if act == "seek" else "", req.get("app") if act == "seek" else "spotify")
            if hwnd is None: out = {"ok": False, "code": "WINDOW_NOT_FOUND"}
            elif req.get("dry") is True: out = {"ok": True, "dry": True}
            elif not focus(hwnd): out = {"ok": False, "code": "FOCUS_REFUSED"}
            elif act == "confirm": press(ENTER); out = {"ok": True, "via": "keyboard"}
            elif act == "start": press(START[req["service"]][1]); out = {"ok": True, "via": "keyboard"}
            else:
                s = float(req.get("seconds") or 0); n = max(1, min(MAX_PRESSES, int(round(abs(s) / STEP_SEC))))
                press(RIGHT if s >= 0 else LEFT, n, shift="spotify" in proc_name(hwnd)); out = {"ok": True, "via": "keyboard", "presses": n, "approxSec": n * STEP_SEC * (1 if s >= 0 else -1)}
    except Exception as e:
        out = {"ok": False, "code": "FOCUS_FAILED", "error": str(e)[:200]}
    sys.stdout.write(json.dumps(out)); sys.stdout.flush()


if __name__ == "__main__":
    main()
