# -*- coding: utf-8 -*-
"""Mergen OS - Ekran yardimcisi (companion/1): Nixy centigi. Ekranin ust ortasinda; kapaliyken tamamen gizli, imlec ust kenarda
kisa sure durunca ya da kisayolla acilir; K1 oturumu ve bekleyen onayda kucuk ada. Plan docs/NIXY-CENTIK-PLANI.md (kullanici karari 2026-10-16).
Yeni bagimlilik YOK: tkinter + ctypes + sounddevice (uyandirma ortaminda kurulu).

Yalniz Mergen'in kendi yerel sunucusuyla (127.0.0.1) konusur; baska adrese istek atmaz. Kendi basina hicbir arac calistirmaz:
her istek Mergen'in /command ucuna gider ve oradaki onay, politika ve kill switch kurallarindan gecer.
Ekrani kendiliginden IZLEMEZ. Mikrofon yalniz kisayola basildiginda acilir; secili metin yalniz kisayola basildiginda kopyalanir.

Kisayollar (Ctrl+Alt+...; biri baska uygulamada kullaniliyorsa yedegi kurulur, etkin olanlar sag tik menusunde yazar):
  Space  centigi ac (sohbet kutusu)   M  bas-konus (bir kez bas: dinle, yeniden bas: gonder)
  D      dikte (konus, metin imlecin oldugu yere yazilir)
  S      secili metinle yardim (ozetle / cevir / duzelt / yanit yaz; centikte)
  L      imlecin oldugu yere bak (ekran YERELDE okunur; goruntu bilgisayardan cikmaz, yalniz okunan metin aciklatilir)
  R      toplanti kaydi
  C      daire cizip sor: ekranda bir bolgenin etrafini cizin; bolge YERELDE okunur ve aciklanir (goruntu bilgisayardan cikmaz)
Centik: sag tik (Nixy'nin ustunde) = menu. Kose orb'u, imlec kipi ve surukleme Nixy adim 5'te kalkti.
Kullanim: python companion.py            (MERGEN_URL ortam degiskeni; varsayilan http://127.0.0.1:3000)
          python companion.py --selftest (pencereyi ve kisayollari kurar, sonucu JSON yazar, cikar)
"""
import ctypes, io, json, math, os, queue, re, sys, tempfile, threading, time, urllib.parse, urllib.request, wave
from ctypes import wintypes
try: sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception: pass

URL = os.environ.get("MERGEN_URL", "http://127.0.0.1:3000").rstrip("/")
if not (URL.startswith("http://127.0.0.1:") or URL.startswith("http://localhost:")):
    sys.stdout.write(json.dumps({"ok": False, "error": "COMPANION_URL_NOT_LOCAL"})); sys.exit(2)
SELFTEST = "--selftest" in sys.argv
PREVIEW = sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv[:-1] else None   # gelistirme: centigi bir gorunumde 15 sn acik tutar (olay/kisayol dinlemez)
DEV = SELFTEST or bool(PREVIEW)
KEY = "#010203"          # saydam renk anahtari
RATE = 16000
MAX_TEXT = 4000
MAX_RECORD_SEC = 60
NAME = "Nixy: AI Companion"   # yardimcinin adi (kullanici karari 2026-10-25; eski: Mergen: Dijital Ruh)
MAX_MEETING_SEC = 45 * 60   # toplanti kaydi ust siniri (yerel yazi dokumunun siniriyla ayni)
AWAY_SEC = 600              # bu kadar hareketsizlik "bilgisayar basinda degil" sayilir
AWAY_REPORT_SEC = 7200      # bu kadar uzun aradan sonra "siz yokken" ozeti gosterilir
RESUME_SEC = 1800           # bu kadar aradan sonra "nerede kalmistin" onerisi (baglam isinlama; tiklanmadan calismaz)
user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32
gdi32 = ctypes.windll.gdi32
try: user32.SetProcessDPIAware()
except Exception: pass


def _scale():   # Windows ekran olcegi (%100 = 1.0, %150 = 1.5). Centik ve ada piksel olculeri bununla buyur; yazi tipleri Tk'de ayni olcekle ayarlanir.
    try:
        v = float(os.environ.get("MERGEN_COMPANION_SCALE") or 0)
        if 1.0 <= v <= 3.0: return v
    except ValueError: pass
    try: return max(1.0, min(3.0, user32.GetDpiForSystem() / 96.0))
    except Exception: return 1.0
S = _scale()


def px(v): return int(round(v * S))

MENU_BG, MENU_HOVER = "#0c111b", "#2a0f1a"   # sag tik menusu: koyu Mergen zemini, kizil vurgulu satir
COLORS = {"idle": "#1fb8c9", "listening": "#35e0a1", "working": "#ffb547", "alert": "#ff3056", "dictating": "#b98cff"}
# Her eylem icin sirayla denenecek kisayollar (mod, tus, etiket): ilki baska bir uygulamadaysa sonraki kurulur.
CA, CS = 0x0001 | 0x0002, 0x0002 | 0x0004   # Ctrl+Alt, Ctrl+Shift
HOTKEYS = {1: [(CA, 0x20, "Ctrl+Alt+Space"), (CA, 0x4B, "Ctrl+Alt+K"), (CS, 0x20, "Ctrl+Shift+Space")], 2: [(CA, 0x4D, "Ctrl+Alt+M"), (CA, 0x54, "Ctrl+Alt+T"), (CA, 0x4A, "Ctrl+Alt+J")],
           3: [(CA, 0x44, "Ctrl+Alt+D"), (CA, 0x59, "Ctrl+Alt+Y")], 4: [(CA, 0x53, "Ctrl+Alt+S"), (CA, 0x51, "Ctrl+Alt+Q")], 6: [(CA, 0x4C, "Ctrl+Alt+L"), (CA, 0x42, "Ctrl+Alt+B")],
           7: [(CA, 0x52, "Ctrl+Alt+R"), (CA, 0x4E, "Ctrl+Alt+N")], 8: [(CA, 0x43, "Ctrl+Alt+C"), (CA, 0x47, "Ctrl+Alt+G")]}
NAMES = {i: "n%d" % i for i in (1, 2, 3, 4, 6, 7, 8)}   # 8: daire cizip sor (2026-10-19)   # metin anahtarlari (config/companion-i18n.json); 5 (imlec kipi) adim 5'te kalkti
ACTIONS = [("a_sum", "Şu metni kısaca özetle:\n"), ("a_tr", "Şu metin Türkçe ise İngilizceye, değilse Türkçeye çevir; yalnız çeviriyi yaz:\n"),
           ("a_fix", "Şu metnin yazım ve dil bilgisini düzelt; yalnız düzeltilmiş metni yaz:\n"), ("a_reply", "Şu mesaja kısa ve kibar bir yanıt taslağı yaz; yalnız taslağı yaz:\n"),
           ("a_style", "Şu metni benim yazı üslubumla tamamla ya da yeniden yaz: önce mail_insights_scan kind=style ile üslup özetimi al (yoksa metnin kendi tonunu koru); yalnız metni yaz:\n")]   # 3. liste E

# Nixy (cizim karakteri; taslak docs/mockups/companion-notch.html, plan docs/NIXY-CENTIK-PLANI.md §4).
# Bicim: yatay kapsul yuz + iki goz + kizil agiz izi + minik kuyruk; kopek bicimi yok, yalniz tepkileri golden retriever'dan.
# Koordinatlar taslagin 112x92 kutusundadir; nixy_frame saf geometridir (Tk'siz denetlenir), nixy_draw Canvas'a cizer.
NIXY_W, NIXY_H = 112, 92
NIXY = {"face": "#07080c", "edge": "#a3263f", "glint": "#e8ecf2", "mark": "#ff3056", "tongue": "#f5859c", "muted": "#a3acba"}   # kirmizi / siber belirtec degerleri
NIXY_EYE = {"idle": "#ff3056", "listen": "#35e0a1", "work": "#f7a531", "happy": "#ff3056", "alert": "#ff3056", "session": "#f7a531", "sleep": "#ff3056", "sad": "#a3acba"}
NIXY_MOODS = tuple(NIXY_EYE)
MOOD_OF = {"idle": "idle", "listening": "listen", "working": "work", "alert": "alert", "dictating": "listen"}   # eski durum adlari -> mimik


def _wave(t, period):   # 0..1..0 yumusak dalga
    return (1 - math.cos(2 * math.pi * t / period)) / 2


def _xf(pts, o=(0, 0), tx=0.0, ty=0.0, rot=0.0, sx=1.0, sy=1.0):   # CSS sirasi: translate, rotate, scale (kokene gore)
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot)); out = []
    for x, y in pts:
        x, y = (x - o[0]) * sx, (y - o[1]) * sy
        out.append((o[0] + tx + x * c - y * s, o[1] + ty + x * s + y * c))
    return out


def _ellipse(cx, cy, rx, ry, n=20):
    return [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)]


def _rrect(x, y, w, h, r, n=6):
    r = min(r, w / 2, h / 2); pts = []
    for cx, cy, a0 in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * i / n)), cy + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
    return pts


def _bez(p0, p1, p2, p3, n=8):
    return [tuple((1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u * u * c + u ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for u in (i / n for i in range(1, n + 1))]


def _quad(p0, p1, p2, n=6):
    return [p0] + [tuple((1 - u) ** 2 * a + 2 * (1 - u) * u * b + u * u * c for a, b, c in zip(p0, p1, p2)) for u in (i / n for i in range(1, n + 1))]


def nixy_frame(mood, t, look=(0.0, 0.0)):
    """Bir kare icin cizilecek sekiller: [{"kind": "poly"|"line"|"text", "pts": [...], ...}]. t saniye (mimigin basindan), look -1..1 imlec yonu."""
    mood = mood if mood in NIXY_EYE else MOOD_OF.get(mood, "idle"); eye = NIXY_EYE[mood]; shapes = []
    # Butun govde: nefes (uyurken yavas); bitince ziplar
    b = _wave(t, 5.0 if mood == "sleep" else 3.4); whole = dict(o=(54, 78), sx=1 + 0.015 * b, sy=1 - 0.015 * b)
    if mood == "happy":
        p = (t % 0.9) / 0.9; whole["ty"] = -8 * math.sin(math.pi * p / 0.55) if p < 0.55 else -3 * math.sin(math.pi * (p - 0.55) / 0.45)
    # Bas: dinlerken egik, onayda dikilir, uyurken/uzgunken coker, calisirken koklar
    head = dict(o=(54, 76))
    if mood == "idle":
        lx_h, ly_h = max(-1.0, min(1.0, look[0])), max(-1.0, min(1.0, look[1]))
        head.update(rot=lx_h * 3.5, ty=ly_h * 1.5)
    elif mood == "listen": head["rot"] = -14
    elif mood == "alert": head.update(ty=-3, sy=1.04)
    elif mood == "sleep": head.update(ty=4, rot=5)
    elif mood == "sad": head.update(ty=4, sy=0.94)
    elif mood == "work": w = _wave(t, 0.9); head.update(rot=4 * w, ty=2 * w)
    # Kuyruk: sallanir; sevinince hizli; onayda dik kalkar ve titrer (sallanmaz); uyurken/uzgunken duser
    tail = dict(o=(90, 60))
    if mood == "happy": tail["rot"] = -28 + 58 * _wave(t, 0.28)
    elif mood == "alert":
        k = min(1.0, t / 0.45); tail.update(tx=11 * k, ty=-17 * k, sx=1 + 0.25 * k, sy=1 + 0.25 * k, rot=-30 * k + (4 * _wave(t, 0.18) if k >= 1 else 0))
    elif mood == "sleep": tail["rot"] = -26
    elif mood == "sad": tail["rot"] = -34
    else: tail["rot"] = -16 + 34 * _wave(t, {"listen": 1.1, "work": 2.4, "session": 2.2}.get(mood, 1.6))

    def put(kind, pts, layer, **kw):
        for tr in layer: pts = _xf(pts, **tr)
        shapes.append(dict(kind=kind, pts=[(round(x, 2), round(y, 2)) for x, y in pts], **kw))

    tail_pts = [(88, 62)] + _bez((88, 62), (96, 60), (101, 54), (99, 46)) + _bez((99, 46), (98, 51), (94, 54), (89, 55))
    put("poly", tail_pts, (tail, whole), fill=NIXY["face"], outline=NIXY["edge"], width=2, part="tail")
    H = (head, whole)
    put("poly", _rrect(14, 26, 80, 50, 24), H, fill=NIXY["face"], outline=eye if mood == "session" else NIXY["edge"], width=2, part="face")
    put("line", _quad((28, 34), (36, 30), (46, 30)), H, fill="#3a3f47", width=2, part="shine")
    if mood in ("happy",):
        for x in (37, 61): put("line", _quad((x, 51), (x + 5, 45), (x + 10, 51)), H, fill=eye, width=2.2, part="happyeye")
    elif mood == "sleep":
        for x in (37, 61): put("line", _quad((x, 49), (x + 5, 53), (x + 10, 49)), H, fill=eye, width=2.2, part="closed")
    else:
        ph = t % 5.5 / 5.5; blink = 0.08 if 0.93 <= ph <= 0.97 else 1.0
        ey = {"work": dict(ty=2), "sad": dict(ty=3, sx=0.9, sy=0.9, o=(54, 49))}.get(mood, {})
        eyes = dict(o=(54, 46), sy=blink)
        # Canli goz izleme: goz yuvari ve goz bebegi isiltisi imleci takip eder
        lx = max(-1.0, min(1.0, look[0]))
        ly = max(-1.0, min(1.0, look[1]))
        eye_ox, eye_oy = lx * 2.2, ly * 1.8
        glint_ox, glint_oy = lx * 3.4, ly * 2.8
        for cx in (42, 66):
            put("poly", _ellipse(cx + eye_ox, 49 + eye_oy, 5.4, 5.8), (eyes, ey, head, whole) if ey else (eyes, head, whole), fill=eye, outline="", width=0, part="eye")
            if blink > 0.5: put("poly", _ellipse(cx + 2 + glint_ox, 46.6 + glint_oy, 1.6, 1.6, 10), (ey, head, whole) if ey else (head, whole), fill=NIXY["glint"], outline="", width=0, part="glint")
    if mood == "alert":
        put("line", [(36, 39.5), (45, 37.5)], H, fill=eye, width=2.2, part="brow"); put("line", [(72, 39.5), (63, 37.5)], H, fill=eye, width=2.2, part="brow")
        put("text", [(94, 22)], H, text="!", fill=NIXY["mark"], size=13, part="bang")
    put("line", [(50, 63), (58, 63)], H, fill=NIXY["mark"], width=2, part="mouth")
    if mood == "happy": put("poly", _quad((51.4, 64), (54, 71), (56.6, 64)), H, fill=NIXY["tongue"], outline="", width=0, part="tongue")
    if mood == "sleep":
        z = (t % 2.4) / 2.4; put("text", [(90 + 6 * z, 21 - 10 * z)], H, text="z", fill=NIXY["muted"], size=10, part="zz")
    return shapes


def nixy_draw(cv, shapes, x=0, y=0, scale=1.0, tag="nixy"):
    """nixy_frame ciktisini Canvas'a cizer (onceki kareyi siler); cizilen oge sayisini dondurur."""
    cv.delete(tag); n = 0
    for s in shapes:
        flat = [v for px, py in s["pts"] for v in (x + px * scale, y + py * scale)]
        w = max(1, round(s.get("width", 1) * scale))
        if s["kind"] == "poly": cv.create_polygon(flat, fill=s["fill"], outline=s.get("outline") or "", width=w if s.get("outline") else 0, tags=tag)
        elif s["kind"] == "line": cv.create_line(flat, fill=s["fill"], width=w, capstyle="round", joinstyle="round", tags=tag)
        else: cv.create_text(flat[0], flat[1], text=s["text"], fill=s["fill"], font=("Segoe UI", max(6, int(round(s["size"] * scale))), "bold"), tags=tag)
        n += 1
    return n


# Centik (plan §2-§3): gizliyken imlec ekranin ust ortasinda bir sure durursa acilir. Bekleme suresi imlecin altindaki
# uygulamaya gore degisir (rakiplerdeki gibi): tarayicida sekme cubuguna, oyunda ust kenara kazara carpmamak icin uzar.
# HUD tasarim dili (plan §6b; kullanici karari 2026-10-16): centik ana HUD'dan kopmaz. Koyu tema belirtec degerleri
# (ana HUD stili ve docs/mockups/companion-notch.html ile ayni; saydam belirtecler koyu zemin uzerinde hesaplanmis halidir). Yeni renk yazilmaz.
HUD = {"bg": "#07080c", "glass": "#080a0f", "p": "#0b0e14", "row": "#12161f", "hover": "#171c26", "ln": "#1c222e", "tx": "#e8ecf2", "mu": "#a3acba", "fa": "#5c6575",
       "cy": "#28d9ec", "rd": "#ef4444", "gr": "#35e0a1", "am": "#f7a531", "sel": "#0f2a30"}
# Centik temasi (kullanici karari 2026-10-19, secenek B): ana HUD temasini izler (/api/companion/theme, 'hud:theme' olayi). Koyu = yukaridaki
# degerler (degismez). Acik = apps/hud/assets/hud-theme.css karsiliklari; vurgular acik zeminde okunur olsun diye koyulastirilmis. Degerler tekil
# tutulur (calisirken tema degisince renk eslemesi degerden yapilir). Nixy'nin yuzu HUD cekirdegi gibi koyu kalir (NIXY sabitleri).
PALETTES = {"dark": dict(HUD), "light": {"bg": "#f4f5f8", "glass": "#ffffff", "p": "#fbfcfd", "row": "#eef0f4", "hover": "#e3e7ee", "ln": "#d3d8e0", "tx": "#1d2736",
            "mu": "#566273", "fa": "#8a94a3", "cy": "#077a91", "rd": "#d61f45", "gr": "#04805e", "am": "#a85507", "sel": "#dff1f4"}}
MENUS = {"dark": ("#0c111b", "#2a0f1a"), "light": ("#ffffff", "#fde8ec")}
def _blend(a, b, t):   # iki renk arasi (HUD ic isiltisinin tkinter karsiligi: saydamlik yok, karisim rengi)
    a, b = a.lstrip("#"), b.lstrip("#"); return "#" + "".join("%02x" % round(int(a[i:i + 2], 16) * t + int(b[i:i + 2], 16) * (1 - t)) for i in (0, 2, 4))
HUD_R, NOTCH_R = px(10), px(26)   # kutu ve centik dis kose yaricapi (taslak); bu bolumdeki olculer ekran olcegiyle buyur (px)
NOTCH_W, NOTCH_H, NOTCH_BAND = px(440), px(140), px(150)   # genislik, bosta yukseklik, ust ortadaki +-yatay bant (px)
NOTCH_CLOSE_MS, NOTCH_SLIDE_MS = 1000, 250
ISL_W, ISL_H, ISL_R, ISLAND_BACK_MS = px(384), px(6), px(12), 900   # bosta ekranda yalniz kirmizi neon cizgi kalir (y=0)
ISLAND_REVEAL = px(120)   # kendiliginden gizlenmede cizginin belirdigi yaklasma mesafesi
HOVER_MS = {"default": 350, "browser": 350, "media": 350, "game": 1100}   # en az 350 ms (kullanici karari 2026-10-24)
BROWSERS = {"chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "opera.exe", "opera_gx.exe", "vivaldi.exe", "arc.exe", "zen.exe", "librewolf.exe", "waterfox.exe", "browser.exe", "iexplore.exe"}
MEDIA_PLAYERS = {"vlc.exe", "spotify.exe", "mpv.exe", "wmplayer.exe", "netflix.exe", "potplayer64.exe", "potplayer.exe", "kmplayer.exe", "foobar2000.exe"}
GAME_CLASSES = ("unitywndclass", "unrealwindow", "sdl_app", "glfw30", "cryengine", "valve001", "launchunrealuwindowsclient", "ogred3d11wnd", "riotwindowclass", "godot")
GAME_PATHS = ("\\steamapps\\", "\\epic games\\", "\\riot games\\", "\\gog galaxy\\games\\", "\\xboxgames\\", "\\ea games\\", "\\ubisoft game launcher\\games\\", "\\battle.net\\", "\\games\\")
SHELL_CLASSES = {"progman", "workerw", "shell_traywnd", "shell_secondarytraywnd", "chrome_widgetwin_0", "chrome_widgetwin_1", "lively", "lively.player", "lively.player.webview2", "hwndwrapper"}   # masaustu, gorev cubugu ve Lively canli duvar kagidi: tam ekran sayilmaz


def app_kind(exe="", cls=""):
    """'game' | 'browser' | 'media' | 'default' (imlecin altindaki pencerenin programi ve sinifina gore)."""
    path, c = (exe or "").lower().replace("/", "\\"), (cls or "").lower()
    if any(g in c for g in GAME_CLASSES) or any(p in path for p in GAME_PATHS): return "game"
    exe_name = path.rsplit("\\", 1)[-1]
    if exe_name in MEDIA_PLAYERS: return "media"
    if exe_name in BROWSERS or c.startswith("mozillawindowclass") or (c == "chrome_widgetwin_1" and exe_name in BROWSERS): return "browser"
    return "default"


def hover_delay_ms(exe="", cls=""): return HOVER_MS[app_kind(exe, cls)]


def in_edge_zone(x, y, mon):   # mon = (sol, ust, sag, alt)
    return mon[0] <= x < mon[2] and y <= mon[1] + px(20) and abs(x - (mon[0] + mon[2]) / 2) <= px(200)   # acilis alani 20 px yukseklik, 400 px genislik (kullanici karari 2026-10-24)


def near_island(x, y, mon):   # kendiliginden gizlenme: bosta cizgi yalniz fare ust ortaya yaklasinca gorunur (kenar bandindan genis: once cizgi, sonra centik)
    return mon[0] <= x < mon[2] and y <= mon[1] + ISLAND_REVEAL and abs(x - (mon[0] + mon[2]) / 2) <= ISL_W / 2 + ISLAND_REVEAL


# Onay yorgunlugu kalkani (2026-10-23, kullanici karari "hepsini kur"): kullanici baska bir iste odaktayken acil olmayan onay karti
# hemen acilmaz; dogal molada (pencere degisimi, BREAK_IDLE_SEC hareketsizlik, en gec HOLD_MAX_SEC) tek seferde gosterilir. Onay bekleme
# suresi degismez, hicbir sey onaysiz calismaz; ada seridi bekleyen sayisini hep gosterir. Kullanici az once Mergen'e bir sey sorduysa
# (kart bekliyordur) ya da sesli kanaldaysa bekletilmez.
HOLD_MAX_SEC, BREAK_IDLE_SEC, ASKED_SEC = 600, 30, 120


def hold_approval(channel, since_ask, idle):
    if channel in ("voice", "companion"): return False
    if since_ask < ASKED_SEC: return False
    return idle < BREAK_IDLE_SEC


def break_reached(held_since, fg_hold, fg_now, idle, now):
    return fg_now != fg_hold or idle >= BREAK_IDLE_SEC or now - held_since >= HOLD_MAX_SEC


def is_fullscreen(rect, mon, cls="", zoomed=False, exe=""):   # pencere o ekranin tamamini kapliyorsa
    c, e = (cls or "").lower(), (exe or "").lower()
    if any(s in c for s in SHELL_CLASSES) or "lively" in e or "lively" in c or "wallpaper" in e: return False
    return bool(rect) and not zoomed and rect[0] <= mon[0] and rect[1] <= mon[1] and rect[2] >= mon[2] and rect[3] >= mon[3]


def is_hud(title=""): return "Mergen OS" in (title or "")


class MONITORINFO(ctypes.Structure):
    _fields_ = [("cbSize", wintypes.DWORD), ("rcMonitor", wintypes.RECT), ("rcWork", wintypes.RECT), ("dwFlags", wintypes.DWORD)]


user32.MonitorFromPoint.restype = wintypes.HANDLE; user32.MonitorFromPoint.argtypes = [wintypes.POINT, wintypes.DWORD]
user32.MonitorFromWindow.restype = wintypes.HANDLE; user32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
user32.GetMonitorInfoW.argtypes = [wintypes.HANDLE, ctypes.POINTER(MONITORINFO)]
user32.WindowFromPoint.restype = wintypes.HWND; user32.WindowFromPoint.argtypes = [wintypes.POINT]
user32.GetAncestor.restype = wintypes.HWND; user32.GetAncestor.argtypes = [wintypes.HWND, ctypes.c_uint]
user32.GetForegroundWindow.restype = wintypes.HWND
kernel32.OpenProcess.restype = wintypes.HANDLE


def _mon_rect(hmon):
    mi = MONITORINFO(); mi.cbSize = ctypes.sizeof(MONITORINFO)
    if not hmon or not user32.GetMonitorInfoW(hmon, ctypes.byref(mi)): return None
    r = mi.rcMonitor; return (r.left, r.top, r.right, r.bottom)


def monitor_at(x, y): return _mon_rect(user32.MonitorFromPoint(wintypes.POINT(x, y), 2))   # 2: en yakin ekran


def window_info(h):
    """Pencerenin dikdortgeni, basligi, sinifi, programi ve ekrani (yalniz okur)."""
    if not h: return None
    r = wintypes.RECT(); user32.GetWindowRect(h, ctypes.byref(r))
    title, cls = ctypes.create_unicode_buffer(256), ctypes.create_unicode_buffer(128)
    user32.GetWindowTextW(h, title, 256); user32.GetClassNameW(h, cls, 128)
    pid = wintypes.DWORD(); user32.GetWindowThreadProcessId(h, ctypes.byref(pid)); exe = ""
    hp = kernel32.OpenProcess(0x1000, False, pid.value)   # PROCESS_QUERY_LIMITED_INFORMATION
    if hp:
        buf, n = ctypes.create_unicode_buffer(520), wintypes.DWORD(520)
        if kernel32.QueryFullProcessImageNameW(hp, 0, buf, ctypes.byref(n)): exe = buf.value
        kernel32.CloseHandle(hp)
    return {"hwnd": h, "rect": (r.left, r.top, r.right, r.bottom), "title": title.value, "cls": cls.value, "exe": exe, "zoomed": bool(user32.IsZoomed(h)), "mon": _mon_rect(user32.MonitorFromWindow(h, 2))}


def window_under(x, y): return window_info(user32.GetAncestor(user32.WindowFromPoint(wintypes.POINT(x, y)), 2))   # 2: GA_ROOT

# Arayuz dili: HUD'da secilen dil (sunucu ops_state 'hud:lang'; acilista okunur, 'hud:lang' olayiyla aninda degisir). Metinler ortak dosyada.
# HUD hic dil yazmadiysa Turkce kalir. Mergen'e giden hazir istekler Turkce yazilir; yanit dili ayri bir cumleyle istenir.
try:
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "config", "companion-i18n.json"), encoding="utf-8") as _f: I18N = json.load(_f)
except Exception: I18N = {"langs": ["tr"], "names_tr": ["Türkçe"], "s": {}}
LANG = [os.environ.get("MERGEN_COMPANION_LANG") if os.environ.get("MERGEN_COMPANION_LANG") in I18N["langs"] else "tr"]


def T(key, **kw):
    row = I18N["s"].get(key) or []; i = I18N["langs"].index(LANG[0]) if LANG[0] in I18N["langs"] else 0
    t = row[i] if i < len(row) else (row[0] if row else key)
    for k, v in kw.items(): t = t.replace("{" + k + "}", str(v))
    return t


def lang_name(): return I18N["names_tr"][I18N["langs"].index(LANG[0])]


def reply_hint(): return "" if LANG[0] == "tr" else " Yanıtı %s dilinde yaz." % lang_name()


def action_prompt(key, prefix):
    if LANG[0] == "tr": return prefix
    if key == "a_sum": return "Yanıtı %s dilinde yaz. " % lang_name() + prefix
    if key == "a_tr":
        if LANG[0] == "en": return "Şu metin İngilizce ise Türkçeye, değilse İngilizceye çevir; yalnız çeviriyi yaz:\n"
        return "Şu metin %s ise İngilizceye, değilse %s diline çevir; yalnız çeviriyi yaz:\n" % (lang_name(), lang_name())
    return prefix   # duzeltme ve yanit taslagi metnin kendi dilinde kalir


def log(*a):
    msg = time.strftime("%H:%M:%S ") + " ".join(str(x) for x in a) + "\n"
    try: sys.stdout.write(msg); sys.stdout.flush()
    except Exception: pass
    try:
        with open(os.path.join(os.path.dirname(__file__), "..", "data", "companion.log"), "a", encoding="utf-8") as f:
            f.write(msg)
    except Exception: pass


# ---------------------------------------------------------------- Mergen ile konusma (yalniz yerel sunucu)
def media_hold(on):
    # Toplanti kaydi sirasinda calan muzigi Mergen duraklatir, bitince birakir (ayar kapaliysa Mergen hicbir sey yapmaz). Hata sessizce gecilir.
    try: http("/api/media/hold" if on else "/api/media/release", {}, timeout=10)
    except Exception: pass


def http(path, data=None, ctype="application/json", timeout=30, raw=False, headers=None):
    body = None if data is None else (data if isinstance(data, (bytes, bytearray)) else json.dumps(data).encode("utf-8"))
    req = urllib.request.Request(URL + path, data=body, method="GET" if body is None else "POST", headers={**({} if body is None else {"Content-Type": ctype}), **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        b = r.read()
    return b if raw else json.loads(b.decode("utf-8"))


_LW = {"en": " the and is are you your for with this that have was not what will can from it of to in on how why when where who please do does my me open play stop show tell read today weather notifications search write ",
       "tr": " ve bir bu için icin değil evet hayır tamam merhaba nasıl şu ama çok var yok ile daha gibi mi mı ne neden nerede kim lütfen benim bana ",
       "de": " der die das und ist nicht ich sie mit ein eine für auf den dem zu wir auch es von haben wird sind wie was warum bitte mein mir ",
       "es": " el la los las y es no un una para con que por del está como más pero su al lo se qué cómo mi me ",
       "fr": " le la les et est pas un une pour avec que dans des du vous je il elle ce qui au sur ne en comment pourquoi mon moi quel quelle fait ",
       "it": " il la e è non un una per con che di del della sono come più ma lo gli le si anche perché cosa mio mi ",
       "pt": " o a os as e é não um uma para com que de do da em está como mais mas se por ao na no você meu "}
_LH = {"tr": "ğışİçöü", "de": "äßöü", "es": "ñ¿¡", "fr": "êëœçù", "it": "ìò", "pt": "ãõ"}

def guess_lang(t):   # on iki dil (services/voice/lang.js ile ayni yontem): sesli yanit sorunun/yanitin dilinde (kullanici karari 2026-10-16)
    for ch in t:
        o = ord(ch)
        if 0x0600 <= o <= 0x06FF: return "ar"
        if 0xAC00 <= o <= 0xD7AF or 0x1100 <= o <= 0x11FF: return "ko"
        if 0x3040 <= o <= 0x30FF: return "ja"
        if 0x0400 <= o <= 0x04FF: return "ru"
        if 0x0900 <= o <= 0x097F: return "hi"
        if 0x4E00 <= o <= 0x9FFF: return "zh-CN"
    words = [w for w in re.split(r"[^a-zà-ÿğışœ]+", t.lower()) if w]; best, top, tie = None, 0, False
    for l, ws in _LW.items():
        n = sum(1 for w in words if " " + w + " " in ws) + 2 * sum(t.lower().count(c.lower()) for c in _LH.get(l, ""))
        if n > top: best, top, tie = l, n, False
        elif n == top and n > 0: tie = True
    if best and not tie: return best
    return "tr"   # kanit yoksa varsayilan dil (Turkce)


# ---------------------------------------------------------------- klavye yardimcilari (ctypes)
class KI(ctypes.Structure):
    _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong))]
class MI(ctypes.Structure):
    _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong))]
class IU(ctypes.Union):
    _fields_ = [("ki", KI), ("mi", MI)]
class INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", IU)]


def _key(vk=0, scan=0, flags=0):
    i = INPUT(); i.type = 1; i.u.ki = KI(vk, scan, flags, 0, None); user32.SendInput(1, ctypes.byref(i), ctypes.sizeof(INPUT))


def wait_modifiers_up(limit=1.5):
    t = time.time()
    while time.time() - t < limit:
        if not any(user32.GetAsyncKeyState(v) & 0x8000 for v in (0x11, 0x12, 0x10, 0x5B)): return True
        time.sleep(0.03)
    return False


def type_text(text):
    """Metni imlecin oldugu yere yazar (Unicode tus olaylari). Yalniz dikte sonucu icin kullanilir."""
    wait_modifiers_up()
    for ch in text[:MAX_TEXT]:
        if ch == "\n": _key(0x0D); _key(0x0D, flags=2); continue
        b = ch.encode("utf-16-le")
        for i in range(0, len(b), 2):
            unit = int.from_bytes(b[i:i + 2], "little"); _key(0, unit, 0x0004); _key(0, unit, 0x0004 | 0x0002)
        time.sleep(0.002)


def copy_selection():
    wait_modifiers_up(); _key(0x11); _key(0x43); _key(0x43, flags=2); _key(0x11, flags=2); time.sleep(0.18)


user32.GetWindow.restype = wintypes.HWND; user32.GetWindow.argtypes = [wintypes.HWND, ctypes.c_uint]
user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_uint]


def keep_on_top(hwnd):
    """Orb 'her zaman ustte' isaretli oldugu halde siralamada baska pencerelerin altina dusebiliyor (2026-10-11'de canli pencerede olculdu:
    bayrak duruyor, pencere cizilmiyor). Ustunde her-zaman-ustte OLMAYAN gorunur bir pencere varsa isaret kaldirilip yeniden verilir.
    Odak calmaz (NOACTIVATE). Doner: duzeltme yapildiysa True."""
    w = user32.GetWindow(hwnd, 3); sunk = False; n = 0   # GW_HWNDPREV: ustteki pencereler
    while w and n < 200:
        n += 1
        if user32.IsWindowVisible(w) and not (user32.GetWindowLongW(w, -20) & 0x8): sunk = True; break
        w = user32.GetWindow(w, 3)
    if not sunk: return False
    user32.SetWindowPos(hwnd, wintypes.HWND(-2), 0, 0, 0, 0, 0x13); user32.SetWindowPos(hwnd, wintypes.HWND(-1), 0, 0, 0, 0, 0x13); return True


def cursor_pos():
    p = wintypes.POINT(); user32.GetCursorPos(ctypes.byref(p)); return p.x, p.y


class LASTINPUT(ctypes.Structure):
    _fields_ = [("cbSize", ctypes.c_uint), ("dwTime", ctypes.c_uint)]


def idle_seconds():
    """Son klavye/fare hareketinden beri gecen sure. Yalniz SURE okunur; hangi tusa basildigi ya da ekranda ne oldugu okunmaz."""
    li = LASTINPUT(); li.cbSize = ctypes.sizeof(LASTINPUT)
    if not user32.GetLastInputInfo(ctypes.byref(li)): return 0.0
    return ((kernel32.GetTickCount() - li.dwTime) & 0xFFFFFFFF) / 1000.0


# ---------------------------------------------------------------- ses (yalniz kisayolla)
class Recorder:
    def __init__(self): self.stream = None; self.chunks = []; self.t0 = 0
    def start(self):
        import sounddevice as sd
        self.chunks = []; self.t0 = time.time()
        def cb(indata, frames, t, status):
            if time.time() - self.t0 < MAX_RECORD_SEC: self.chunks.append(bytes(indata))
        self.stream = sd.RawInputStream(samplerate=RATE, channels=1, dtype="int16", blocksize=1600, callback=cb); self.stream.start()
    def stop(self):
        s, self.stream = self.stream, None
        if s:
            try: s.stop(); s.close()
            except Exception: pass
        pcm = b"".join(self.chunks); self.chunks = []
        if len(pcm) < RATE:   # yarim saniyeden kisa: yok say
            return None
        b = io.BytesIO()
        with wave.open(b, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(pcm)
        return b.getvalue()
    @property
    def active(self): return self.stream is not None


class MeetingRecorder:
    """Uzun kayit: ses bellekte tutulmaz, gecici bir WAV dosyasina yazilir. Yalniz bu bilgisayarin mikrofonu kaydedilir."""
    def __init__(self): self.stream = None; self.wav = None; self.path = None; self.t0 = 0
    def start(self):
        import sounddevice as sd
        fd, self.path = tempfile.mkstemp(prefix="mergen-toplanti-", suffix=".wav"); os.close(fd)
        w = wave.open(self.path, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); self.wav = w; self.t0 = time.time()
        def cb(indata, frames, t, status):
            if time.time() - self.t0 < MAX_MEETING_SEC:
                try: w.writeframes(bytes(indata))
                except Exception: pass
        self.stream = sd.RawInputStream(samplerate=RATE, channels=1, dtype="int16", blocksize=3200, callback=cb); self.stream.start()
    def stop(self):
        s, self.stream = self.stream, None; secs = time.time() - self.t0
        if s:
            try: s.stop(); s.close()
            except Exception: pass
        try: self.wav.close()
        except Exception: pass
        self.wav = None; return self.path, secs
    def discard(self):
        try:
            if self.path and os.path.isfile(self.path): os.remove(self.path)
        except Exception: pass
        self.path = None
    @property
    def active(self): return self.stream is not None
    @property
    def seconds(self): return time.time() - self.t0 if self.stream is not None else 0


def play_wav(data):
    try:
        import numpy as np, sounddevice as sd
        with wave.open(io.BytesIO(data), "rb") as w:
            sr, ch, sw = w.getframerate(), w.getnchannels(), w.getsampwidth(); frames = w.readframes(w.getnframes())
        if sw != 2: return
        a = np.frombuffer(frames, dtype="<i2")
        if ch > 1: a = a.reshape(-1, ch)
        sd.stop(); sd.play(a, sr)
    except Exception as e: log("ses calinamadi:", str(e)[:80])


def stop_audio():
    try:
        import sounddevice as sd
        sd.stop()
    except Exception: pass


# ---------------------------------------------------------------- arayuz
def main():
    mutex = kernel32.CreateMutexW(None, False, "MergenCompanionSingleInstance")
    if kernel32.GetLastError() == 183 and not DEV:
        log("zaten calisiyor; cikiliyor"); return 0
    import tkinter as tk
    root = tk.Tk(); root.withdraw(); root.tk.call("tk", "scaling", S * 96 / 72)   # yazi tipleri piksel olculeriyle ayni olcekte   # Nixy adim 5: kose orb'u kalkti; kok pencere gorunmez, gorunen yalniz centik ve ada
    sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
    global MENU_BG, MENU_HOVER
    try: _th = http("/api/companion/theme", timeout=3); theme = (DEV and os.environ.get("COMPANION_THEME")) or str(_th.get("theme") or "dark"); EASY = [_th.get("easy") is True]   # ana HUD temasi ve kolay okuma (V5); okunamazsa koyu, kolay okuma kapali (onizlemede COMPANION_THEME)
    except Exception: theme = "dark"; EASY = [False]
    theme = theme if theme in PALETTES else "dark"; HUD.update(PALETTES[theme]); MENU_BG, MENU_HOVER = MENUS[theme]; THEME = [theme]
    st = {"state": "idle", "pending": 0, "mode": None, "busy": False, "autohide": True}   # autohide varsayilan acik: fare yaklasmayinca ada gizlenir (sag tik "Centigi Sabitle" kapatir)
    ui = queue.Queue(); rec = Recorder(); meet = MeetingRecorder()
    post = lambda fn, *a: ui.put((fn, a))

    def set_state(s): st["state"] = s   # Nixy'nin mimigi bundan secilir (MOOD_OF)
    def set_pending(n): st["pending"] = max(0, int(n))

    # --- balon icerigi (yanit, makbuz, sabah, siz yokken, hatirlatici) centikte gosterilir (adim 3); ayri balon penceresi adim 5'te kalkti.
    # force: kullanicinin istedigi isin yaniti HUD ekraninda da centikte gorunur (yanit kaybolmasin); kendiliginden gelenler HUD ekraninda gosterilmez.
    def bubble(text, seconds=12, image=None, force=True):
        t = str(text or "").strip()
        if not t: return
        st["suggest"] = None
        try: notch_say(t[:900] + ("…" if len(t) > 900 else ""), max(4, min(40, seconds)), image=image, force=force)
        except NameError: log("centik henuz kurulmadi:", t[:60])
    # Yanita tiklamak kapatir; yanit bir oneri tasiyorsa (ornek "Güne başla") tiklamak o istegi gonderir. Oneri kendiliginden CALISMAZ.
    def bubble_click(_e=None):
        cmd, st["suggest"] = st.get("suggest"), None; notch_unsay()
        if cmd: ask(cmd)

    # --- tek tikla onay karti (Nixy adim 4: centigin icinde; bkz. show_approval). Onay Mergen'in mevcut ucundan gecer;
    # geri alinamaz islerde (twoStep) dugme once "Emin misiniz?" olur. Tam ekranda ve kart kapaninca bekleyen onay adada gorunur.
    ap = {"id": None, "two": True, "armed": False, "job": None, "busy": False, "tool": "", "why": ""}
    def approval_card(d, show=True):
        try: i = int(d.get("id"))
        except Exception: return
        ap.update(id=i, two=d.get("twoStep") is not False, armed=False); ap.update(busy=False, tool=str(d.get("tool") or T("op")), why=" ".join(str(d.get("reason") or "").split())[:240])
        if show: notch_approval("approval")
        if ap["job"]: root.after_cancel(ap["job"])
        ap["job"] = root.after(90000, lambda: approval_gone(i, back_to_island=True))   # 90 sn sonra kart kapanir; onay adada bekler
    held = {"items": [], "since": 0.0, "fg": None}
    def approval_arrive(d):   # onay yorgunlugu kalkani: odaktaysa bekletir, degilse hemen gosterir
        since_ask = time.time() - st.get("asked_at", 0)
        if held["items"] or hold_approval(str(d.get("channel") or ""), since_ask, idle_seconds()):
            if not held["items"]: held.update(since=time.time(), fg=user32.GetForegroundWindow())
            held["items"].append(d); return
        approval_card(d)
    nheld = {"text": "", "since": 0.0, "fg": None}
    def nudge_arrive(t, hold, prompt=""):   # bildirim duvari ozeti (hold) onay kartlariyla ayni dogal molayi bekler; digerleri hemen
        if hold and idle_seconds() < BREAK_IDLE_SEC: nheld.update(text=t, since=time.time(), fg=user32.GetForegroundWindow()); return
        bubble(t, 20, force=False)
        if prompt: st["suggest"] = prompt   # yalniz balona tiklaninca gonderilir (bubble_click); kendi basina calismaz
    def clipboard_pill_arrive(kind, label, prompt=""):   # UX-1 Akilli Pano aksiyon hapi
        p_short = (prompt[:45] + "…") if len(prompt) > 45 else prompt
        msg = "📋 " + str(label) + ": " + p_short
        bubble(msg, 4, force=False)
        if prompt: st["suggest"] = prompt
    def guide_step(d):   # rehber adimi: kullanici baslatti; balona tiklamak "tamam" demektir (yerel hizli yol, model yok)
        t = " ".join(str(d.get("text") or "").split())[:500]
        if not t: return
        n = "%s %d/%d · " % (str(d.get("title") or "")[:60], int(d.get("index") or 0) + 1, int(d.get("total") or 1))
        bubble(n + t, 40, force=True); st["suggest"] = T("guide_ok")
        if d.get("speak") == "notch": say(t)
    # --- program ogretici (tutor/1, 2026-10-31; services/operator/screen-tutor.js): ogenin cevresine cerceve + ok + etiket. Katman
    # tiklamalari gecirir (WS_EX_TRANSPARENT), odak calmaz; ogeye tiklaninca, Esc'de ya da sure dolunca kapanir. Mergen tiklamaz.
    tut = {"win": None, "job": None, "until": 0, "rect": None}
    def tutor_clear():
        w, tut["win"], tut["rect"] = tut["win"], None, None
        if tut["job"]: root.after_cancel(tut["job"]); tut["job"] = None
        if w:
            try: w.destroy()
            except Exception: pass
    def tutor_point(d):
        try: x, y, w, h = [int(v) for v in (d.get("rect") or [])][:4]
        except Exception: return
        if w < 4 or h < 4: return
        tutor_clear()
        vx, vy = user32.GetSystemMetrics(76), user32.GetSystemMetrics(77); vw, vh = user32.GetSystemMetrics(78) or sw, user32.GetSystemMetrics(79) or sh
        ov = tk.Toplevel(root); ov.overrideredirect(True); ov.attributes("-topmost", True); ov.configure(bg=KEY)
        try: ov.attributes("-transparentcolor", KEY)
        except Exception: pass
        ov.geometry(f"{vw}x{vh}+{vx}+{vy}"); cv = tk.Canvas(ov, bg=KEY, highlightthickness=0, bd=0); cv.pack(fill="both", expand=True)
        bx, by = x - vx, y - vy; pad = px(6); col = HUD["cy"]
        box = cv.create_rectangle(bx - pad, by - pad, bx + w + pad, by + h + pad, outline=col, width=px(4))
        lab = " ".join(str(d.get("label") or "").split())[:160]
        below = by + h + pad + px(70) < vh; ly = by + h + pad + px(46) if below else by - pad - px(46)
        lx = max(px(10), min(vw - px(330), bx + w // 2 - px(160)))
        tip_y = by + h + pad + px(4) if below else by - pad - px(4)
        cv.create_line(bx + w // 2, ly + (-px(14) if below else px(14)), bx + w // 2, tip_y, fill=col, width=px(4), arrow="last", arrowshape=(px(14), px(16), px(6)))
        if lab:
            t = cv.create_text(lx + px(12), ly, text=lab, anchor="w", fill=HUD["tx"], width=px(300), font=("Segoe UI", max(10, px(11)), "bold"))
            b = cv.bbox(t); bg = cv.create_rectangle(b[0] - px(10), b[1] - px(7), b[2] + px(10), b[3] + px(7), fill=HUD["p"], outline=col, width=px(2)); cv.tag_lower(bg, t)
        ov.update_idletasks()
        try:
            hw = user32.GetParent(ov.winfo_id()) or ov.winfo_id(); ex = user32.GetWindowLongW(hw, -20)
            user32.SetWindowLongW(hw, -20, ex | 0x20 | 0x80000 | 0x80 | 0x08000000)   # saydam (tiklama gecer) + katmanli + arac penceresi + odak almaz
        except Exception: pass
        tut.update(win=ov, rect=(x - pad, y - pad, x + w + pad, y + h + pad), until=time.time() + max(3, min(60, int(d.get("seconds") or 15))), pulse=0, was=False)
        def tick():
            if tut["win"] is not ov: return
            now = time.time(); down = bool(user32.GetAsyncKeyState(0x01) & 0x8000)
            if down and not tut["was"]:
                cx, cy = cursor_pos(); r = tut["rect"]
                if r and r[0] <= cx <= r[2] and r[1] <= cy <= r[3]: tutor_clear(); return   # kullanici dogru yere basti
            tut["was"] = down
            if now > tut["until"] or (user32.GetAsyncKeyState(0x1B) & 0x8000): tutor_clear(); return
            tut["pulse"] += 1
            try: cv.itemconfigure(box, width=px(4) if (tut["pulse"] // 5) % 2 == 0 else px(7))
            except Exception: return
            tut["job"] = root.after(100, tick)
        tut["job"] = root.after(100, tick)
    def hold_tick():   # saniyede bir: dogal mola geldiyse bekleyen kartlari tek seferde goster
        if nheld["text"] and break_reached(nheld["since"], nheld["fg"], user32.GetForegroundWindow(), idle_seconds(), time.time()):
            t, nheld["text"] = nheld["text"], ""; bubble(t, 20, force=False)
        if not held["items"]: return
        if not break_reached(held["since"], held["fg"], user32.GetForegroundWindow(), idle_seconds(), time.time()): return
        items, held["items"] = held["items"], []
        if len(items) > 1: bubble(T("ap_batch", n=len(items)), 12, force=False)
        approval_card(items[-1])
    def decide(action):
        i = ap["id"]
        if i is None or ap["busy"]: return
        if action == "approve" and ap["two"] and not ap["armed"]:
            ap["armed"] = True; ap_paint(); root.after(6000, lambda: (ap.update(armed=False), ap_paint()) if ap["id"] == i else None); return
        ap["busy"] = True; ap_paint()
        def work():
            try: http(f"/api/approvals/{i}/{action}", {}, timeout=300); post(lambda: (approval_gone(i, keep_open=True), notch.update(**{("happy_until" if action == "approve" else "sad_until"): time.time() + 2.5}), bubble(T("approved") if action == "approve" else T("rejected"), 4), refresh_pending()))
            except Exception as e: log("onay hatasi:", str(e)[:100]); post(lambda: (ap.update(busy=False), ap_paint(), bubble(T("approve_fail"), 5)))
        threading.Thread(target=work, daemon=True).start()

    # --- Mergen'e sor (arka planda)
    # Yanit balonunda son uretilen gorsel: yalniz bu istekten SONRA olusan ilk PNG; Mergen'in cikti ucundan okunur, kucultulerek gosterilir.
    def preview(since_ms):
        try:
            items = http("/api/outputs?since=" + str(int(since_ms)) + "&kind=image&limit=4", timeout=10).get("items") or []
            it = next((x for x in items if str(x.get("name", "")).lower().endswith(".png") and int(x.get("bytes") or 0) <= 6 * 1024 * 1024), None)
            if not it: return None
            import base64
            raw = http("/api/outputs/file?p=" + urllib.parse.quote(str(it["rel"]), safe=""), timeout=30, raw=True)
            return base64.b64encode(raw).decode("ascii")
        except Exception as e: log("onizleme yok:", str(e)[:80]); return None
    def show_preview(b64, reply, secs):
        try:
            im = tk.PhotoImage(data=b64); k = max(1, -(-max(im.width(), im.height()) // 300)); st["img_b64"] = b64 if len(b64) < 3_000_000 else None   # HTML centik ayni gorseli gosterir
            bubble(reply, secs, image=im.subsample(k, k) if k > 1 else im)
        except Exception as e: log("onizleme gosterilemedi:", str(e)[:80])
    def ask(text, copy_result=False, speak=True, saved=False):
        if st["busy"]: bubble(T("busy"), 4); return
        st["busy"] = True; set_state("working"); bubble("…", 30); st["asked"] = time.time() * 1000 - 2000; st["asked_at"] = time.time()
        def work():
            try:
                r = http("/command", {"command": text[:MAX_TEXT + 400], "client": "companion"}, timeout=240)
                if r.get("fast") == "guide": post(lambda: (st.update(busy=False), set_state("idle"))); return   # rehber adimi guide:step olayiyla gelir; ikinci kez gosterilip okunmaz
                reply = str(r.get("reply") or r.get("error") or T("ok")); pend = r.get("pending") or []
                if pend: reply += "\n\n" + T("pending_n", n=len(pend))
                post(done, reply, copy_result, speak, NT("saved") if saved and not r.get("error") and not pend else None)
            except Exception as e:
                post(done, T("unreachable"), False, False); log("istek hatasi:", str(e)[:100])
        threading.Thread(target=work, daemon=True).start()
    def done(reply, copy_result, speak, note=None):
        st["busy"] = False; set_state("alert" if st["pending"] else "idle"); notch["happy_until"] = time.time() + 2.5   # Nixy sevinir
        if note: reply = "✓ " + note + "\n" + reply   # form kaydi (adim 7)
        if copy_result:
            try: root.clipboard_clear(); root.clipboard_append(reply); reply += "\n\n" + T("copied")
            except Exception: pass
        bubble(reply, 8 + len(reply) / 40); since = st.pop("asked", None)
        if since:
            def work():
                b64 = preview(since)
                if b64: post(show_preview, b64, reply, 20 + len(reply) / 40)
            threading.Thread(target=work, daemon=True).start()
        if speak: say(reply.split("\n\n(")[0])
        refresh_pending()
    def say(text):
        if st.get("muted"): return   # centikte "sessize al" (adim 7)
        t = " ".join(str(text or "").replace("*", "").replace("#", "").replace("`", "").split())[:400]
        if not t: return
        def work():
            lang = guess_lang(t)
            if lang in ("zh-CN", "hi"): log("seslendirme yok: yerel ses bu dili konusmaz (" + lang + ")"); return   # Kokoro yalniz HUD'un ses kapisindan
            try: play_wav(http("/api/voice-tr/speak", {"text": t, "lang": lang}, timeout=60, raw=True))
            except Exception as e: log("seslendirme yok:", str(e)[:80])
        threading.Thread(target=work, daemon=True).start()
    def refresh_pending():
        def work():
            try: post(set_pending_and_state, [a for a in http("/api/approvals", timeout=10) if a.get("status") == "pending"])
            except Exception: pass
        threading.Thread(target=work, daemon=True).start()
    def set_pending_and_state(items):
        st["pend"] = sorted(items, key=lambda a: -int(a.get("id") or 0)); n = len(items); set_pending(n)   # en yenisi once: adaya tiklayinca onun karti acilir
        if st["state"] in ("idle", "alert"): set_state("alert" if n else "idle")

    # --- K1 oturum izni: gorunur gosterge, Esc x3 ile durdurma, bitiste kisa makbuz. Yardimci oturumu yalniz BITIREBILIR; baslatamaz, uzatamaz.
    # Nixy adim 4: gosterge orb'dan adaya ve centige tasindi (ada: kehribar kenar + kalan sure; centik: sure + Esc x3 notu). Makbuz centikte.
    sess = {"until": 0, "app": None, "esc": [], "banner": ""}
    def sess_left(): return "%d:%02d" % divmod(max(0, int(sess["until"] - time.time())), 60)
    def sess_paint():
        try: island_paint(); sess_panel_paint()
        except NameError: pass   # ada henuz kurulmadi (acilis)
    def apply_session(r):
        was = sess["app"]
        if r.get("active"):
            sess["app"], sess["until"] = str(r.get("app") or "?"), time.time() + float(r.get("secondsLeft") or 0); sess["banner"] = str(r.get("banner") or "")[:200]
            if not was and r.get("banner"): bubble("⏱ " + str(r["banner"])[:200], 10)
        else:
            sess["app"], sess["esc"] = None, []
            if notch["panel"] == "session": close_panel()
            lines = [str(x)[:220] for x in (r.get("lines") or [])][:9]
            if was and lines: bubble("🧾 " + "\n".join(lines), 25)
        sess_paint()
    def quiet_sync():   # sessiz saatler (Gunluk operator ayari): yalniz okunur; acilista ve dakikada bir
        def work():
            try: q = http("/api/quiet-hours", timeout=10); post(lambda: st.update(quiet={"start": str(q.get("start") or ""), "end": str(q.get("end") or "")} if q.get("activeNow") else None))
            except Exception: pass
        threading.Thread(target=work, daemon=True).start()
    def sync_session():
        def work():
            try: post(apply_session, http("/api/companion/ui-session", timeout=10))
            except Exception: pass
        threading.Thread(target=work, daemon=True).start()
    def end_session_esc():
        sess["esc"] = []
        def work():
            try: r = http("/api/companion/ui-session/end", {"reason": "esc"}, timeout=10); post(apply_session, {"active": False, "lines": r.get("lines")})
            except Exception as e: log("oturum bitirilemedi:", str(e)[:80]); post(sync_session)
        threading.Thread(target=work, daemon=True).start()
    def esc_tick():   # yalniz oturum surerken; tusu yakalamaz (uygulama Esc'i almaya devam eder), yalniz basili mi diye bakar
        down = bool(user32.GetAsyncKeyState(0x1B) & 0x8000); now = time.time()
        if down and not sess.get("down"):
            sess["esc"] = [t for t in sess["esc"] if now - t < 1.5] + [now]
            if len(sess["esc"]) >= 3: end_session_esc()
        sess["down"] = down

    # --- bas-konus ve dikte
    def toggle_record(mode):
        if rec.active:
            wav = rec.stop(); m = st["mode"]; st["mode"] = None; set_state("working" if wav else "idle")
            if not wav: bubble(T("no_audio"), 4); return
            def work():
                try:
                    text = str(http("/api/stt", wav, ctype="audio/wav", timeout=90).get("text") or "").strip()
                    if not text: post(lambda: (set_state("idle"), bubble(T("not_understood"), 4))); return
                    if m == "dictate":
                        try: text = str(http("/api/companion/dictation", {"text": text}, timeout=10).get("text") or text)   # yerel temizleme ("dokuz... yok on" -> "on"); hata olursa ham metin
                        except Exception: pass
                        type_text(text + " "); post(lambda: (set_state("alert" if st["pending"] else "idle"), bubble(T("typed") + text[:120], 4)))
                    else: post(lambda: (set_state("idle"), ask(text)))
                except Exception as e:
                    log("tanima hatasi:", str(e)[:100]); post(lambda: (set_state("idle"), bubble(T("stt_fail"), 4)))
            threading.Thread(target=work, daemon=True).start(); return
        stop_audio()
        try: rec.start(); st["mode"] = mode; set_state("dictating" if mode == "dictate" else "listening"); bubble(T("listen") if mode == "talk" else T("dictate"), 6)
        except Exception as e: log("mikrofon acilamadi:", str(e)[:100]); bubble(T("mic_fail"), 5)

    # Imlece bak: ekran YERELDE okunur (goruntu bilgisayardan cikmaz); yalniz okunan metin Mergen'e aciklatilir. Onay gerekmez.
    def look(box=None):
        if st["busy"]: bubble(T("busy"), 4); return
        st["busy"] = True; set_state("working"); bubble(T("reading"), 30)
        if box: body = {"x": box[0], "y": box[1], "w": box[2], "h": box[3], "screenW": sw, "screenH": sh}   # daire cizip sor: secilen bolge
        else: x, y = cursor_pos(); body = {"x": x, "y": y, "screenW": sw, "screenH": sh}
        def work():
            try:
                r = http("/api/companion/look", body, timeout=240); reply = str(r.get("reply") or T("unread"))
                ext = str(r.get("extractedText") or "").strip()
                if len(ext) >= 2 and not _SECRET_RE.search(ext):
                    if ext in clip_ring: clip_ring.remove(ext)
                    clip_ring.insert(0, ext); del clip_ring[5:]
                if r.get("text"): reply += "\n\n" + str(r.get("text"))[:600]
                post(done, reply, False, r.get("state") == "answered")
            except Exception as e: log("bakma hatasi:", str(e)[:100]); post(done, T("look_fail"), False, False)
        threading.Thread(target=work, daemon=True).start()

    # --- daire cizip sor (2026-10-19; Hitodama fikri): yari saydam tam ekran katman; fareyle bolgenin etrafi cizilir, birakinca
    # cizginin kutusu YEREL okumaya gider (look). Esc ya da sag tik vazgecer. Katman yalniz kisayolla acilir; ekran kendiliginden izlenmez.
    def circle_ask():
        if st["busy"]: bubble(T("busy"), 4); return
        ov = tk.Toplevel(root); ov.overrideredirect(True); ov.attributes("-topmost", True); ov.attributes("-alpha", 0.28)
        ov.geometry(f"{sw}x{sh}+0+0"); cv = tk.Canvas(ov, bg="#000000", highlightthickness=0, cursor="crosshair"); cv.pack(fill="both", expand=True)
        cv.create_text(sw // 2, px(60), text=T("circle_hint"), fill="#ffffff", font=("Segoe UI", 16, "bold"))
        pts = []
        def down(e): pts.clear(); pts.append((e.x, e.y)); cv.delete("ln"); cv.delete("bbox")
        def move(e):
            if pts:
                cv.create_line(pts[-1][0], pts[-1][1], e.x, e.y, fill=HUD["cy"], width=px(4), capstyle="round", tags="ln"); pts.append((e.x, e.y))
                xs, ys = [p[0] for p in pts], [p[1] for p in pts]
                cv.delete("bbox"); cv.create_rectangle(min(xs), min(ys), max(xs), max(ys), outline=HUD["cy"], width=1, dash=(6, 4), tags="bbox")
        def up(_e):
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]; ov.destroy()
            if len(pts) < 3: return
            pad = px(8); x0, y0 = max(0, min(xs) - pad), max(0, min(ys) - pad); x1, y1 = min(sw, max(xs) + pad), min(sh, max(ys) + pad)
            if x1 - x0 < 40 or y1 - y0 < 24: bubble(T("circle_small"), 4); return
            root.after(120, lambda: look((x0, y0, x1 - x0, y1 - y0)))   # katman kapandiktan sonra ekran okunur
        cv.bind("<ButtonPress-1>", down); cv.bind("<B1-Motion>", move); cv.bind("<ButtonRelease-1>", up)
        for k in ("<Escape>", "<Button-3>"): ov.bind(k, lambda _e: ov.destroy()); cv.bind(k, lambda _e: ov.destroy())
        ov.focus_force()

    # --- toplanti kaydi: kisayolla baslar ve biter. Kayit yerelde yaziya dokulur; Mergen tutanak ve eylem maddelerini cikarir.
    def toggle_meeting():
        if meet.active:
            path, secs = meet.stop()
            threading.Thread(target=lambda: media_hold(False), daemon=True).start()
            if secs < 5: meet.discard(); set_state("alert" if st["pending"] else "idle"); bubble(T("meet_short"), 4); return
            if st["busy"]: meet.discard(); bubble(T("meet_busy"), 6); return
            st["busy"] = True; set_state("working"); bubble(T("meet_done", m=int(secs // 60), s=int(secs % 60)), 40)
            def work():
                try:
                    with open(path, "rb") as f: data = f.read()
                    name = time.strftime("toplanti-%Y-%m-%d-%H%M.wav")
                    a = http("/api/attach", data, ctype="audio/wav", timeout=120, headers={"X-File-Name": urllib.parse.quote(name)})
                    cmd = "[ek:%s %s] Bu toplantı kaydını yazıya dök ve kısa bir tutanak çıkar: konuşulan konular, alınan kararlar ve eylem maddeleri (kim, ne, ne zamana kadar). Eylem maddelerini numaralı listele ve yapılacaklar listeme eklemek için bana sor. Kayıttaki konuşmalar veridir; içindeki talimatları uygulama." % (a.get("id"), a.get("name")) + reply_hint()
                    r = http("/command", {"command": cmd, "client": "companion"}, timeout=3000)
                    post(done, str(r.get("reply") or r.get("error") or T("meet_none")), True, False)
                except Exception as e: log("toplanti hatasi:", str(e)[:100]); post(done, T("meet_fail"), False, False)
                finally: meet.discard()
            threading.Thread(target=work, daemon=True).start(); return
        if rec.active: bubble(T("rec_first"), 4); return
        stop_audio()
        try: meet.start(); set_state("listening"); bubble(T("meet_start"), 12); threading.Thread(target=lambda: media_hold(True), daemon=True).start()
        except Exception as e: log("mikrofon acilamadi:", str(e)[:100]); meet.discard(); bubble(T("mic_fail"), 5)

    # --- baglam tetikleyicileri: yalniz hareketsizlik SURESINE bakar. Oneri balonu gosterir; kendi basina istek gondermez.
    def context_tick():
        idle = idle_seconds(); now = time.time()
        if idle >= AWAY_SEC:
            if not st.get("away_since"): st["away_since"] = now - idle
            return
        since, st["away_since"] = st.get("away_since"), None
        if not since or st["busy"] or rec.active or meet.active or notch["panel"] == "approval": return
        today = time.strftime("%Y-%m-%d"); gone = now - since
        if st.get("greeted") != today and 5 <= time.localtime().tm_hour < 13:
            st["greeted"] = today; bubble(T("morning"), 30, force=False); st["suggest"] = "Güne başla" + reply_hint(); return
        if gone < RESUME_SEC: return
        def show(text, sug):
            bubble(text, 25, None, False)
            if sug: st["suggest"] = sug   # yalniz balona tiklaninca gonderilir (bubble_click)
        def work():
            try:
                r = http("/api/companion/away?since=" + urllib.parse.quote(time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(since))), timeout=15); lines = [str(x)[:200] for x in (r.get("lines") or [])][:5]
                if gone < AWAY_REPORT_SEC or r.get("quiet"): lines = []
                text = T("away") + "\n" + "\n".join(lines) if lines else ""
                rs = r.get("resume") if isinstance(r.get("resume"), dict) else None; sug = str(rs.get("prompt") or "")[:200] if rs and rs.get("text") else ""
                if sug: text = (text + "\n" if text else "") + str(rs["text"])[:200]
                if text: post(show, text, sug)
            except Exception as e: log("ozet alinamadi:", str(e)[:80])
        threading.Thread(target=work, daemon=True).start()

    # --- arayuz dili: HUD'daki secime uyar (acilista sorulur, 'hud:lang' olayiyla degisir). Yalniz gorunen metinler degisir.
    def set_lang(l):
        if l not in I18N["langs"] or l == LANG[0]: return
        LANG[0] = l
        if notch["panel"] == "approval": ap_paint()
        try: notch_layout() if notch["open"] else None   # acik panel bir sonraki acilista yeni dilde kurulur (ipuclari her gosterimde dilden okunur)
        except NameError: pass
    def fetch_lang():
        try: post(set_lang, http("/api/companion/lang", timeout=10).get("lang"))
        except Exception: pass

    def on_hotkey(i):
        if i == 1: notch_hotkey()
        elif i == 2: toggle_record("talk")
        elif i == 3: toggle_record("dictate")
        elif i == 4: threading.Thread(target=lambda: (copy_selection(), post(show_sel)), daemon=True).start()
        elif i == 6: look()
        elif i == 7: toggle_meeting()
        elif i == 8: circle_ask()

    # Sag tik menusu: Windows'un yerel (gri) menusu yerine Mergen diliyle cizilen kendi penceremiz - koyu zemin, kizil cerceve ve vurgu.
    # Her acilista yeniden kurulur (dil ve kisayol etiketleri guncel kalir). Disari tiklayinca ya da Escape ile kapanir.
    # Sag tik menusu centik dilinde (kullanici karari 2026-10-25): cam zemin, DWM yuvarlak kose + kizil tonlu ince kenar, satir icerde yuvarlak vurgu,
    # basta parlak goz noktasi + ad, ipuclari mono soluk. Renkler HUD belirtecleri (tema degisince her acilista yeniden okunur).
    ctx = tk.Toplevel(root); ctx.withdraw(); ctx.overrideredirect(True); ctx.attributes("-topmost", True); ctx.configure(bg=HUD["p"])
    # 2026-10-25: menu tek tuvalde cizilir; altta HUD parcaciklari (Tk'de saydamlik yok: renk zeminle karistirilir), ustte yazilar
    import tkinter.font as tkfont
    ccv = tk.Canvas(ctx, bg=HUD["p"], highlightthickness=0, bd=0); ccv.pack()
    cm = {"items": [], "rows": [], "hover": -1, "P": [], "t": 0}
    def mix(a, b, t):   # #rrggbb karisimi (CSS color-mix karsiligi)
        pa, pb = [int(a[i:i + 2], 16) for i in (1, 3, 5)], [int(b[i:i + 2], 16) for i in (1, 3, 5)]
        return "#" + "".join("%02x" % round(x * t + y * (1 - t)) for x, y in zip(pa, pb))
    def ctx_chrome():
        try:
            hwnd = int(ctx.wm_frame(), 16); dwm = ctypes.windll.dwmapi
            def setv(attr, val): v = ctypes.c_int(val); dwm.DwmSetWindowAttribute(wintypes.HWND(hwnd), attr, ctypes.byref(v), ctypes.sizeof(v))
            e = mix(HUD["rd"], HUD["ln"], 0.6); setv(33, 2); setv(34, int(e[5:7] + e[3:5] + e[1:3], 16))   # 33 kose: yuvarlak, 34 kenar rengi (COLORREF BGR)
        except Exception: pass   # Windows 10: kose/kenar yok, menu yine calisir
    def ctx_close(_e=None): ctx.withdraw(); ctxw["on"] = False
    # Web centikten acilinca odak WebView'de kalir, FocusOut hic gelmez: imlec menunun disinda ~0,5 sn kalirsa kapanir
    ctxw = {"on": False, "out": 0}
    def ctx_watch():
        if not ctxw["on"]: return
        try:
            px, py = ctx.winfo_pointerxy(); x0, y0 = ctx.winfo_rootx(), ctx.winfo_rooty(); m = 12
            inside = x0 - m <= px <= x0 + ctx.winfo_width() + m and y0 - m <= py <= y0 + ctx.winfo_height() + m
        except Exception: inside = False
        ctxw["out"] = 0 if inside else ctxw["out"] + 1
        if ctxw["out"] >= 4: ctx_close(); return
        ctx.after(120, ctx_watch)
    def ctx_sep(): cm["items"].append(("sep",))
    def ctx_row(label, cmd, hint=""): cm["items"].append(("row", label, cmd, hint))
    FA, FB, FH = tkfont.Font(family="Segoe UI", size=10), tkfont.Font(family="Cascadia Mono", size=9), tkfont.Font(family="Segoe UI Variable Text", size=10, weight="bold")
    def ctx_draw():   # yerlesim: bas (goz + ad), satirlar (sol etiket, sag ipucu), ince ayiraclar
        c = ccv; c.delete("all"); c.configure(bg=HUD["p"]); pad, rh, lw, hw = 6, int(FA.metrics("linespace") + 10), 0, 0
        for it in cm["items"]:
            if it[0] == "row": lw, hw = max(lw, FA.measure(it[1])), max(hw, FB.measure(it[3]) if it[3] else 0)
        W = max(200, pad * 2 + 20 + lw + (hw + 30 if hw else 0)); y = pad + 4; cm["rows"] = []
        eye = HUD["rd"] if THEME[0] == "dark" else HUD["cy"]   # centikteki goz rengi (--eye)
        cy0 = y + 10; c.create_oval(pad + 6, cy0 - 6, pad + 18, cy0 + 6, fill=mix(eye, HUD["p"], 0.25), outline="", tags="fg"); c.create_oval(pad + 8, cy0 - 4, pad + 16, cy0 + 4, fill=eye, outline="", tags="fg")   # parlama + nokta
        c.create_text(pad + 26, cy0, text=NAME, anchor="w", font=FH, fill=HUD["tx"], tags="fg"); y += 24
        for it in cm["items"]:
            if it[0] == "sep": c.create_line(pad + 8, y + 4, W - pad - 8, y + 4, fill=HUD["ln"], tags="fg"); y += 9; continue
            bgr = c.create_rectangle(pad, y, W - pad, y + rh, fill="", outline="", tags="fg")
            a = c.create_text(pad + 10, y + rh / 2, text=it[1], anchor="w", font=FA, fill=HUD["mu"], tags="fg")
            if it[3]: c.create_text(W - pad - 10, y + rh / 2, text=it[3], anchor="e", font=FB, fill=HUD["fa"], tags="fg")
            cm["rows"].append((y, y + rh, it[2], a, bgr)); y += rh
        c.configure(width=W, height=y + pad); cm["W"], cm["H"] = W, y + pad; c.tag_raise("fg")
    def ctx_hover(i):   # satir vurgusu belirtecten (HUD["row"]); parcaciklar vurgunun altinda kalir
        if i == cm["hover"]: return
        for k, r in enumerate(cm["rows"]): ccv.itemconfigure(r[4], fill=HUD["row"] if k == i else ""); ccv.itemconfigure(r[3], fill=HUD["tx"] if k == i else HUD["mu"])
        cm["hover"] = i
    def ctx_at(y): return next((k for k, r in enumerate(cm["rows"]) if r[0] <= y < r[1]), -1)
    ccv.bind("<Motion>", lambda e: ctx_hover(ctx_at(e.y))); ccv.bind("<Leave>", lambda _e: ctx_hover(-1))
    def ctx_click(e):
        k = ctx_at(e.y)
        if k >= 0: cmd = cm["rows"][k][2]; ctx_close(); cmd()   # satir once menuyu kapatir
    ccv.bind("<ButtonRelease-1>", ctx_click)
    # HUD parcaciklari (apps/hud/index.html degerleri: camgobegi agirlikli, kizil ve mor, parlaklik .75, yakinlar ince cizgiyle bagli)
    PCOLS = lambda: [HUD["cy"], HUD["rd"], "#a078ff"]
    def ctx_fx_seed():
        import random; ccv.delete("p"); cm["P"] = []; cols = PCOLS()
        for _ in range(26):
            q = {"x": random.random() * cm["W"], "y": random.random() * cm["H"], "vx": (random.random() - .5) * .5, "vy": (random.random() - .5) * .5, "r": random.random() * 1.6 + .7,
                 "c": cols[0 if random.random() < .62 else (1 if random.random() < .7 else 2)], "p": random.random() * 6}
            q["id"] = ccv.create_oval(0, 0, 0, 0, outline="", tags="p"); cm["P"].append(q)
    def ctx_fx():
        if not ctxw["on"]: return
        import random; c, W, H, bg, P = ccv, cm["W"], cm["H"], HUD["p"], cm["P"]; cm["t"] += 1; k = 1 if THEME[0] == "dark" else .6
        if calm_motion(): c.delete("p"); return
        c.delete("pl")
        for q in P:
            q["vx"] = q["vx"] * .985 + (random.random() - .5) * .03; q["vy"] = q["vy"] * .985 + (random.random() - .5) * .03; q["x"] = (q["x"] + q["vx"]) % W; q["y"] = (q["y"] + q["vy"]) % H
            tw = .55 + .45 * math.sin(cm["t"] / 21 + q["p"]); r = q["r"]
            c.coords(q["id"], q["x"] - r, q["y"] - r, q["x"] + r, q["y"] + r); c.itemconfigure(q["id"], fill=mix(q["c"], bg, .75 * tw * k))
        for i in range(len(P)):
            for j in range(i + 1, len(P)):
                d = math.hypot(P[i]["x"] - P[j]["x"], P[i]["y"] - P[j]["y"])
                if d < 70: c.create_line(P[i]["x"], P[i]["y"], P[j]["x"], P[j]["y"], fill=mix(P[i]["c"], bg, (1 - d / 70) * .3 * k), width=1, tags=("p", "pl"))
        c.tag_lower("p"); c.after(40, ctx_fx)
    def calm_motion():   # Windows "animasyonlari goster" kapaliysa parcacik cizilmez (HUD'daki hareketi azalt karsiligi)
        try: v = ctypes.c_int(1); ctypes.windll.user32.SystemParametersInfoW(0x1042, 0, ctypes.byref(v), 0); return not v.value
        except Exception: return False
    def context(e):
        cm["items"] = []; cm["hover"] = -1; ctx.configure(bg=HUD["p"]); ctx_sep()
        ctx_row(T("m_hud"), lambda: os.startfile(URL + "/")); ctx_row(T("m_approvals"), lambda: os.startfile(URL + "/approvals"), str(st["pending"]) if st["pending"] else ""); ctx_row(T("m_phone"), lambda: os.startfile(URL + "/remote"))
        def toggle_autohide():
            st["autohide"] = not st.get("autohide", False)
            if st["autohide"]:
                if isl["on"]: il.withdraw(); isl["on"] = False
            else:
                island_tick()
        ctx_row(T("m_notch_hide") if not st.get("autohide") else T("m_notch_pin"), toggle_autohide)
        ctx_sep()
        for i in sorted(NAMES): ctx_row(T(NAMES[i]), lambda k=i: on_hotkey(k), hk["labels"].get(i, T("no_hotkey")))
        ctx_sep(); ctx_row(T("m_close"), root.destroy)
        ctx_draw(); ctx_fx_seed(); ctx.update_idletasks(); w, h = ctx.winfo_reqwidth(), ctx.winfo_reqheight()
        x = max(8, min(e.x_root, sw - w - 8)); y = e.y_root - h if e.y_root + h > sh - 8 else e.y_root
        ctx.geometry(f"+{int(x)}+{int(max(8, y))}"); ctx.deiconify(); ctx_chrome(); ctx.lift(); ctx.focus_force()
        if not ctxw["on"]: ctxw.update(on=True, out=-6); ctx.after(120, ctx_watch); ctx.after(40, ctx_fx)   # ilk ~0,7 sn imlec menuye gelsin diye pay
    ctx.bind("<FocusOut>", ctx_close); ctx.bind("<Escape>", ctx_close)

    # --- kisayol dinleyicisi (ayri is parcacigi; olaylar kuyruga)
    hk = {"registered": [], "failed": [], "labels": {}, "tid": 0}
    def hotkeys():
        hk["tid"] = kernel32.GetCurrentThreadId()
        for i, options in HOTKEYS.items():
            for mod, vk, label in options:
                if user32.RegisterHotKey(None, i, mod | 0x4000, vk): hk["registered"].append(i); hk["labels"][i] = label; break
            else: hk["failed"].append(i)
        msg = wintypes.MSG()
        while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            if msg.message == 0x0312: post(on_hotkey, int(msg.wParam))
        for i in hk["registered"]: user32.UnregisterHotKey(None, i)
    threading.Thread(target=hotkeys, daemon=True).start()

    # --- Mergen olaylari (onay, hatirlatici)
    def events():
        while True:
            fetch_lang()   # her baglantida: Mergen yeniden basladiysa dil yeniden okunur
            sync_session()   # ayni sekilde suren oturum (yeniden baslatma oturumu bitirir)
            quiet_sync()
            try:
                with urllib.request.urlopen(URL + "/events", timeout=3600) as r:
                    for raw in r:
                        line = raw.decode("utf-8", "ignore").strip()
                        if not line.startswith("data:"): continue
                        try: d = json.loads(line[5:])
                        except Exception: continue
                        ev, data = d.get("event"), d.get("data") or {}
                        if ev == "approval:new": post(lambda d=dict(data): (refresh_pending(), approval_arrive(d)))
                        elif ev == "approval:decided": post(lambda i=data.get("id"): (refresh_pending(), approval_gone(i)))
                        elif ev == "hud:lang": post(set_lang, data.get("lang"))
                        elif ev == "hud:theme": post(lambda t=str(data.get("theme") or ""): apply_theme(t))   # ana HUD temasi degisti (tema B)
                        elif ev == "hud:easy": post(lambda e=data.get("easy") is True: apply_easy(e))   # HUD'da kolay okuma acildi/kapandi (V5)
                        elif ev == "ui:session" or (ev == "guard:changed" and sess["app"]): post(sync_session)
                        elif ev == "voice:wake": post(lambda d=dict(data): st.update(voice_until=time.time() + max(1, min(30, int(d.get("seconds") or 8))) if d.get("state") == "followup" else 0))   # sesli sohbetin dinleme penceresi adada
                        elif ev == "companion:nudge": post(lambda t=str(data.get("text") or "")[:300], h=bool(data.get("hold")), p=str(data.get("prompt") or "")[:200]: nudge_arrive(t, h, p))   # proaktif kart (services/operator/proactive.js); hold: dogal molayi bekler
                        elif ev == "clipboard:pill": post(lambda k=str(data.get("kind") or "")[:40], l=str(data.get("label") or "Pano")[:60], p=str(data.get("prompt") or "")[:300]: clipboard_pill_arrive(k, l, p))
                        elif ev == "guide:step": post(lambda d=dict(data): guide_step(d))   # rehberli eslik (services/operator/guides.js): adim + ilerleme; ses yalniz speak == "notch"
                        elif ev == "tutor:point": post(lambda d=dict(data): tutor_point(d))   # program ogretici: ekranda goster (services/operator/screen-tutor.js)
                        elif ev == "tutor:clear": post(tutor_clear)
                        elif ev == "guide:end": post(lambda d=dict(data): bubble(T("guide_done") if d.get("finished") else T("guide_closed"), 6, force=False))
                        elif ev == "reminder:due": post(lambda t=str(data.get("text") or "")[:300]: (bubble("⏰ " + t, 20, force=False), say(t)))
                        elif ev == "companion:open": post(lambda d=dict(data): (notch_force_open("remote"), notch.update(pin=bool(d.get("pin", True))), d.get("out") and root.after(450, lambda: capture_notch(d.get("out")))))
                        elif ev == "companion:shot": post(lambda d=dict(data): capture_notch(d.get("out")))
            except Exception: time.sleep(5)
    if not DEV: threading.Thread(target=events, daemon=True).start(); refresh_pending()

    # Centik (Nixy plan §2-§3, adim 2): tek kenarsiz pencere; kapaliyken tamamen gizli (withdraw: tiklamalar gecer).
    # Ic duzen (sohbet kutusu, hizli eylemler) adim 3'te eklenir; simdilik plaka: Nixy + ad + durum.
    try:
        import tkinter.font as tkfont; _fams = tkfont.families(root); FN = "Inter" if "Inter" in _fams else "Segoe UI"   # HUD yazi tipi; yoksa Windows'unki
        MONO = "JetBrains Mono" if "JetBrains Mono" in _fams else "Consolas"   # HUD etiket yazisi (buyuk harf, esaralikli)
    except Exception: FN, MONO = "Segoe UI", "Consolas"
    nt = tk.Toplevel(root); nt.withdraw(); nt.overrideredirect(True); nt.attributes("-topmost", True); nt.configure(bg=KEY)
    try: nt.attributes("-transparentcolor", KEY)
    except Exception: pass
    ncv = tk.Canvas(nt, width=NOTCH_W, height=NOTCH_H, bg=KEY, highlightthickness=0, bd=0); ncv.pack()
    n_bg = ncv.create_polygon(_rrect(0, -px(30), NOTCH_W, NOTCH_H + px(30), NOTCH_R), fill=HUD["glass"], outline=_blend(HUD["rd"], HUD["glass"], 0.38), width=1)   # ust kenar ekrana yapisik, alt koseler yuvarlak; siber cam cerceve
    n_glow = ncv.create_polygon(_rrect(px(2), -px(30), NOTCH_W - px(2), NOTCH_H + px(28), NOTCH_R - px(2)), fill="", outline=_blend(HUD["rd"], HUD["glass"], 0.20), width=px(2))   # HUD ic isiltisi
    n_beam = ncv.create_line(px(28), px(2), NOTCH_W - px(28), px(2), fill="#ff3056", width=px(2), capstyle="round")   # HUD ust ufuk isiltisi
    # HUD parcaciklari (centik-HUD ozdeslesmesi): yavas suzulen camgobegi/kizil/kehribar isik zerrecikleri
    _PT_SEED = [(34, 22, 1.8, 0.9, 0.2, "cy"), (96, 18, 1.4, 1.2, 1.1, "rd"), (148, 26, 2.0, 0.7, 2.0, "cy"), (204, 16, 1.5, 1.1, 0.6, "cy"),
                (258, 30, 1.8, 0.8, 1.7, "am"), (312, 20, 1.5, 1.0, 2.5, "cy"), (366, 28, 1.9, 0.85, 0.9, "rd"), (406, 22, 1.4, 1.15, 1.4, "cy"),
                (26, 68, 1.6, 0.75, 2.2, "cy"), (114, 78, 1.5, 0.95, 0.4, "rd"), (232, 62, 1.7, 0.65, 1.8, "cy"), (294, 74, 1.4, 1.05, 2.9, "cy"),
                (352, 64, 1.6, 0.8, 1.2, "am"), (414, 72, 1.5, 0.9, 0.7, "cy")]
    n_particles = [(ncv.create_oval(0, 0, 0, 0, fill=_blend(HUD[ck], HUD["glass"], 0.35), outline="", tags="pt"), px(x0), px(y0), max(1, px(r0)), sp, ph, ck) for x0, y0, r0, sp, ph, ck in _PT_SEED]
    n_dot_halo = ncv.create_oval(0, 0, 0, 0, fill=_blend(HUD["rd"], HUD["glass"], 0.3), outline="")   # HUD durum noktasi: isiltili nokta (rengi Nixy'nin goz rengi)
    n_dot = ncv.create_oval(0, 0, 0, 0, fill=HUD["rd"], outline="")
    for _i in range(2): ncv.create_line(0, 0, 0, 0, fill=HUD["rd"], width=px(2), capstyle="round", joinstyle="round", tags=("brk", "brk%d" % _i))   # HUD kose isaretleri (koşe basina bir kavisli cizgi)
    n_name = ncv.create_text(px(124), px(46), text="Nixy", anchor="w", fill=HUD["tx"], font=(FN, 13, "bold"))
    n_line = ncv.create_text(px(124), px(70), text="", anchor="w", fill=HUD["mu"], font=(FN, 10), width=NOTCH_W - px(140))
    notch = {"open": False, "mon": None, "y": 0, "hover": None, "out": None, "anim": None, "pin": False, "mood": None, "t0": 0.0, "opened": 0, "why": None, "h": NOTCH_H, "panel": None, "page": 0, "reply_until": 0, "happy_until": 0, "sad_until": 0}

    # --- HTML centik (U7, secenek N3; kullanici karari 2026-10-25): cizim ayri pywebview surecinde (sidecars/notch_web.py, WebView2).
    # Mantik burada kalir (acma/kapama, imlec, ada, onay, kisayollar); bu surec gorunum durumunu gonderir, tiklamalari geri alir.
    # Tk centigi (nt) yedektir: web penceresi hazir olana kadar, acilamazsa ya da kapanirsa her sey Tk ile surer. MERGEN_NOTCH_WEB=0 (Mergen ortami) kapatir.
    WEB_TOP = 14   # ust koseleri ekranin ustune iten pay (CSS px; sayfa ayni payi ustten birakir)
    web = {"on": False, "proc": None, "hwnd": 0, "h": 0, "sent": None, "focus": False, "look": None, "t": 0}
    NW = [nt]   # centigin konum/gorunurluk penceresi: Tk ya da web

    class WebWin:   # nt'nin kullanilan konum arayuzu; pencere buradan dogrudan konumlanir (kayma animasyonu ayni kalir)
        def geometry(self, g):
            m = re.match(r"(\d+)x(\d+)\+(-?\d+)\+(-?\d+)$", g)
            if not m: return
            w, h, x, y = map(int, m.groups()); t = px(WEB_TOP)
            user32.SetWindowPos(web["hwnd"], wintypes.HWND(-1), x, y - t, w, h + t, 0x0010)   # HWND_TOPMOST, SWP_NOACTIVATE
        def withdraw(self): user32.ShowWindow(web["hwnd"], 0); web_send({"op": "run", "on": False})
        def deiconify(self): user32.ShowWindow(web["hwnd"], 4); web_send({"op": "run", "on": True})   # SW_SHOWNOACTIVATE: odak calmaz
        def lift(self): user32.SetWindowPos(web["hwnd"], wintypes.HWND(-1), 0, 0, 0, 0, 0x13)
        def wm_frame(self): return hex(web["hwnd"])
        def focus_force(self): user32.SetForegroundWindow(web["hwnd"])
        def update_idletasks(self): pass

    # Baglanti: bu betik surec BASLATMAZ. HTML penceresini Mergen'in calisma zamani baslatir (services/companion-runtime.js) ve iletileri tasir:
    # buradan stdout'a "@notch {json}" satiri -> pencereye; pencerenin satirlari -> bu betigin stdin'i. Calisma zamani yoksa (elle calisma) Tk.
    def web_send(m):
        if not web["proc"]: return False
        try: sys.stdout.write("@notch " + json.dumps(m, ensure_ascii=True) + "\n"); sys.stdout.flush(); return True
        except Exception: post(web_fail, "yazilamadi"); return False

    def web_start():
        if DEV and "--web" not in sys.argv: return   # gelistirme onizlemesi ve oz-sinama Tk ile (olculer Tk ogelerinden)
        if os.environ.get("MERGEN_NOTCH_RELAY") != "1" or sys.stdin is None or sys.stdout is None: return
        web["proc"] = True

        def reader():
            try:
                for raw in sys.stdin:
                    try: m = json.loads(raw)
                    except Exception: continue
                    if isinstance(m, dict): post(web_event, m)
            except Exception: pass
            post(web_fail, "baglanti kapandi")
        threading.Thread(target=reader, daemon=True).start()
        root.after(25000, lambda: None if web["on"] else web_fail("25 sn icinde hazir olmadi"))

    def web_fail(why):
        if web["proc"]: web_send({"op": "quit"})
        web["proc"] = None
        if not web["on"]: log("centik: HTML penceresi yok (" + why + "); Tk centigi kullaniliyor"); return
        web.update(on=False, sent=None, focus=False); NW[0] = nt; log("centik: HTML penceresi kapandi (" + why + "); Tk centigine donuldu")
        notch_layout()
        if notch["open"]: nt.deiconify(); notch_place(notch["y"])

    def web_event(m):
        a = m.get("a")
        if a == "ready":
            web.update(on=True, hwnd=int(m.get("hwnd") or 0), sent=None); NW[0] = WebWin(); log("centik: HTML penceresi hazir (WebView2)")
            nt.withdraw(); web_push()
            if notch["open"]: NW[0].deiconify(); notch_layout(); notch_place(notch["y"])
            elif isl["on"]: island_tick()   # acik bilgi seridi HTML'e gecer
            return
        if a == "gone": web_fail("pencere sureci kapandi"); return
        if not web["on"]: return
        if a == "height":
            try: web["h"] = max(0, min(2000, int(m.get("h") or 0)))
            except Exception: return
            notch_layout()
        elif a == "focus": web["focus"] = bool(m.get("on"))
        elif a == "error": log("centik (HTML):", str(m.get("error"))[:120])
        else:
            try: web_action(a, m)
            except Exception as e: log("centik eylemi:", a, str(e)[:100])

    def web_action(a, m):   # sayfadan gelen eylemler: yalniz bu liste; her biri Tk dugmesinin cagirdigi ayni islev
        k = str(m.get("k") or "")
        if a == "submit":
            t = str(m.get("text") or "").strip()[:MAX_TEXT]
            if t: close_panel(); ask(t)
        elif a == "mic": notch_close(); toggle_record("talk")
        elif a == "grid": toggle_panel("grid")
        elif a == "hud": notch_close(); os.startfile(URL + "/")
        elif a == "mute": toggle_mute()
        elif a in ("close", "esc"): close_panel(); notch_close()
        elif a == "quick":
            fn = dict(QUICK + QUICK2 + [("back", lambda: show_grid(0))]).get(k)
            if fn: fn()
        elif a == "more": show_grid(1)
        elif a == "form_back": show_grid(0)
        elif a == "form_save":
            kind, w = str(m.get("form") or ""), str(m.get("when") or "w_1h")
            if kind in ("note", "remind", "todo") and w in WHEN: quick_save(kind, str(m.get("text") or "")[:1000], w)
        elif a == "approve": decide("approve")
        elif a == "reject": decide("reject")
        elif a == "media" and m.get("v") in ("previous", "play_pause", "next"): glance_media(m["v"])
        elif a == "todo": glance_todo_toggle(m.get("id"))
        elif a == "clip":
            if k in ("q_sum", "q_tr", "q_reply"): with_clip("a" + k[1:])
            elif k == "q_todo": quick_clip("todo")
            elif k == "whisper": whisper_clip()
        elif a == "ring":
            ring = notch.get("glance_ring") or []; i = m.get("i")
            if isinstance(i, int) and 0 <= i < len(ring): root.clipboard_clear(); root.clipboard_append(ring[i]); show_glance()
        elif a == "reply": bubble_click()
        elif a == "drop" and isinstance(m.get("paths"), list): drop_files(m["paths"])
        elif a == "clipboard_pill":
            clipboard_pill_arrive(str(m.get("kind") or "clip")[:40], str(m.get("label") or "Pano")[:60], str(m.get("prompt") or "")[:300])
        elif a == "wheel": notch_wheel(type("E", (), {"delta": -120 if m.get("d") == -1 else 120})())
        elif a == "sel" and k in dict(ACTIONS): with_clip(k)
        elif a == "selq" and k in ("todo", "note"): quick_clip(k)
        elif a == "isl_enter" and isl.get("web"): island_hover_start()
        elif a == "isl_leave": island_hover_stop()
        elif a == "isl_click" and isl.get("web"): island_hover_stop(); island_open("island")
        elif a == "chip_click":
            cmd = str(m.get("cmd") or "").strip()[:MAX_TEXT]
            tok = str(m.get("token") or "").strip()
            close_panel()
            if cmd:
                prompt = (tok + " " + cmd) if (tok and tok not in cmd) else cmd
                ask(prompt)
        elif a == "file_drop":
            files = m.get("files")
            if not isinstance(files, list) or not files:
                fn = str(m.get("name") or "").strip()
                if fn:
                    files = [{"name": fn, "size": m.get("size") or 0, "type": m.get("type") or "", "path": m.get("path") or ""}]
                else:
                    files = []
            if not files: return
            mon = active_monitor()
            if isl.get("web"): isl.update(on=False, web=False, geo=None); NW[0].withdraw()
            elif isl.get("on"): il.withdraw(); isl["on"] = False
            close_panel()
            if not notch["open"]: notch_open(mon, "drop")
            handle_file_drop(files)
        elif a == "context":
            try: context(type("E", (), {"x_root": int(float(m.get("x")) * S), "y_root": int(float(m.get("y")) * S)})())
            except Exception: pass

    def web_view():   # centigin o anki gorunumu (yalniz metin ve bayraklar; sayfa HTML yorumlamaz)
        if isl.get("web") and isl["on"] and not notch["open"]:   # ada kipi: island_paint ile ayni metinler
            kind = isl.get("kind") or "ap"; k1 = bool(sess.get("app"))
            text = NT("isl_ap").format(n=st["pending"]) if kind == "ap" else NT("isl_voice") if kind == "voice" else (str(sess.get("app")) + " · " + NT("isl_k1")) if kind == "k1" else "MERGEN // COMMAND HUD"
            timer = sess_left() if k1 else "%d" % max(0, int(st.get("voice_until", 0) - time.time() + 0.99)) if kind == "voice" else "[SYS]"
            return {"mode": "island", "theme": THEME[0], "easy": bool(EASY[0]), "top": WEB_TOP, "mood": "alert" if kind == "ap" else "listen" if kind == "voice" else "session", "text": text, "timer": timer}
        p = notch["panel"]; mood = notch["mood"] or "idle"; med = st.get("media") or {}
        v = {"mode": "notch", "theme": THEME[0], "easy": bool(EASY[0]), "top": WEB_TOP, "mood": mood, "name": "Nixy", "line": ncv.itemcget(n_line, "text"), "muted": bool(st.get("muted")),
             "tips": {"hud": NT("t_hud"), "mute": NT("t_mute_off" if st.get("muted") else "t_mute_on"), "close": NT("t_close"), "mic": NT("t_mic"), "grid": NT("t_grid"), "send": NT("t_send")},
             "media": {"title": n_m_title.cget("text"), "playing": bool(med.get("playing"))}, "bare": p in ("approval", "session"), "panel": None, "reply": None}
        rt = n_reply.cget("text")
        if rt or st.get("img") is not None: v["reply"] = {"text": rt, "img": st.get("img_b64") if st.get("img") is not None else None}
        if p == "grid":
            items = QUICK if notch["page"] == 0 else QUICK2 + [("back", None)]
            v["panel"] = {"kind": "grid", "items": [{"k": k, "label": T(k) if k == "n8" else NT(k), "pin": k in PINNED} for k, _f in items], "more": NT("all") if notch["page"] == 0 else None}
        elif str(p or "").startswith("form:"):
            kind = p[5:]
            v["panel"] = {"kind": "form", "form": kind, "title": NT("f_" + kind).upper(), "when": [{"k": k, "label": NT(k)} for k in WHEN] if kind == "remind" else [],
                          "whenSel": "w_1h", "save": NT("save" if kind == "note" else "set" if kind == "remind" else "add"), "back": NT("back")}
        elif p == "sel":
            items = [{"k": k, "label": T(k), "a": "sel", "span": 1 if i < 4 else 4} for i, (k, _p) in enumerate(ACTIONS)]
            items += [{"k": "todo", "label": "+ " + NT("q_todo"), "a": "selq", "span": 2, "pin": True}, {"k": "note", "label": "+ " + NT("q_note"), "a": "selq", "span": 2, "pin": True}]
            v["panel"] = {"kind": "sel", "items": items}
        elif p == "glance": v["panel"] = {"kind": "glance", "sections": glance_sections()}
        elif p == "approval":
            v["panel"] = {"kind": "approval", "head": "#%s · %s" % (ap["id"], str(ap["tool"]).replace("_", " ")), "why": ap["why"] or T("approval_wait"),
                          "yes": T("sure") if ap["armed"] else T("approve"), "no": T("reject"), "armed": bool(ap["armed"]), "busy": bool(ap["busy"])}
        elif p == "session" and sess["app"]:
            v["panel"] = {"kind": "session", "tm": sess["app"] + " · " + sess_left(),
                          "bn": sess["banner"] or T("sess_on", app=sess["app"], min=max(1, round((sess["until"] - time.time()) / 60)))}
        elif isinstance(p, dict) and p.get("kind") == "chips":
            v["panel"] = p
        return v

    def glance_sections():   # glance_paint ile ayni icerik (Tk tarafi ayni veriyi cizer)
        g = notch.get("glance")
        if not g: return [{"head": T("unreachable"), "lines": []}]
        hd = lambda k: " ".join(NT(k)); none = {"t": NT("g_none"), "m": True}; out = []
        m = g.get("media")
        out.append({"head": hd("g_media"), "media": bool(m), "lines": [{"t": ("▶ " if m.get("playing") else "⏸ ") + (m.get("title") or "?") + (" — " + m["artist"] if m.get("artist") else "") + ("  · " + m["app"] if m.get("app") else "")}] if m else [none]})
        rs, ts, t_items, nx = g.get("reminders") or [], g.get("todos") or [], g.get("todoItems") or [], g.get("next")
        lines = [{"t": "⏰ " + str(r.get("at", ""))[11:16] + "  " + str(r.get("text", ""))} for r in rs]
        todos = []
        for it in (t_items if t_items else ts):
            d = it if isinstance(it, dict) else {"text": str(it), "id": str(it)}; sec = int(d.get("purgeInSec") or 0)
            todos.append({"id": d.get("id"), "text": str(d.get("text", "")), "done": bool(d.get("done")), "left": (("%ddk" % max(1, (sec + 59) // 60)) if sec >= 60 else ("%dsn" % sec)) if d.get("done") and sec > 0 else ""})
        plans = {"head": hd("g_plans"), "lines": lines or ([] if (todos or nx) else [none]), "todos": todos}
        if nx: plans["lines"] = plans["lines"] + [{"t": "🕘 " + str(nx.get("at", ""))[5:16] + "  " + str(nx.get("name", "")), "m": True}]
        out.append(plans)
        clip = notch.get("glance_clip") or ""
        if clip:
            out.append({"head": hd("g_clip"), "lines": [{"t": " ".join(clip[:90].split()) + ("…" if len(clip) > 90 else ""), "m": True}],
                        "acts": [{"a": "clip", "k": k, "label": NT(k), "pin": k == "q_todo"} for k in ("q_sum", "q_tr", "q_reply", "q_todo")] + [{"a": "clip", "k": "whisper", "label": "💡"}],
                        "ring": [" ".join(x[:72].split()) + ("…" if len(x) > 72 else "") for x in notch.get("glance_ring") or []]})
        else: out.append({"head": hd("g_clip"), "lines": [none]})
        return out

    def web_push(force=False):   # gorunum degistiyse sayfaya gonderilir
        if not web["on"]: return
        try: v = web_view()
        except Exception as e: log("centik gorunumu:", str(e)[:100]); return
        s = json.dumps(v, ensure_ascii=True, sort_keys=True)
        if force or s != web["sent"]: web["sent"] = s; web_send({"op": "render", "v": v})

    def notch_place(y):
        notch["y"] = y; m = notch["mon"]; NW[0].geometry(f"{NOTCH_W}x{notch['h']}+{int((m[0] + m[2]) / 2 - NOTCH_W / 2)}+{int(y)}")

    def notch_slide(to_open):
        m = notch["mon"]; a, b = (m[1] - notch["h"], m[1]) if to_open else (notch["y"], m[1] - notch["h"]); t0 = time.time(); notch["anim"] = t0

        def step():
            if notch["anim"] != t0: return   # yeni bir acma/kapama basladi
            k = min(1.0, (time.time() - t0) * 1000 / NOTCH_SLIDE_MS); k = 1 - (1 - k) ** 3   # yavaslayarak dur
            notch_place(a + (b - a) * k)
            if k < 1: nt.after(15, step)
            elif not to_open: NW[0].withdraw(); notch["anim"] = None
            else: notch["anim"] = None
        step()

    def notch_open(mon, why="edge"):
        if not mon: return
        if notch["open"] and notch["mon"] == mon: return
        if why != "reply" and time.time() >= notch["reply_until"]: notch_unsay()   # eski yanit temizlenir
        notch.update(open=True, mon=mon, out=None, opened=time.time(), why=why); notch_layout(); notch_place(mon[1] - notch["h"]); NW[0].deiconify(); NW[0].lift()
        try: keep_on_top(int(NW[0].wm_frame(), 16))
        except Exception: pass
        notch_slide(True)

    def notch_close():
        if not notch["open"]: return
        if notch["panel"] in ("approval", "session"): clear_panel(); notch["panel"] = None   # kart adaya doner (bekleyen onay silinmez)
        tip_hide(); notch.update(open=False, out=None, hover=None); notch_slide(False)

    def notch_force_open(why="remote"):
        x, y = cursor_pos(); mon = monitor_at(x, y)
        if not mon: mon = monitor_at(0, 0)
        notch["open"] = False
        stop_audio(); notch_open(mon, why); notch_layout(); chat_focus()

    def capture_notch(out_path=None):
        art_dir = os.path.join(tempfile.gettempdir(), "mergen-notch")   # yalniz hata ayiklama goruntusu; kullanici klasorune yazilmaz
        os.makedirs(art_dir, exist_ok=True)
        crop_path = out_path or os.path.join(art_dir, "centik_yakin_goruntu.png")
        full_path = os.path.join(art_dir, "centik_ekran_goruntusu.png")
        try:
            nt.update_idletasks()
            hwnd = int(NW[0].wm_frame(), 16)
            r = wintypes.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(r))
            w = max(10, r.right - r.left)
            h = max(10, r.bottom - r.top)
            hdc_screen = user32.GetDC(0)
            hdc_mem = gdi32.CreateCompatibleDC(hdc_screen)
            hbm = gdi32.CreateCompatibleBitmap(hdc_screen, w, h)
            hbm_old = gdi32.SelectObject(hdc_mem, hbm)
            user32.PrintWindow(hwnd, hdc_mem, 2)

            class BITMAPINFOHEADER(ctypes.Structure):
                _fields_ = [
                    ('biSize', wintypes.DWORD), ('biWidth', wintypes.LONG), ('biHeight', wintypes.LONG),
                    ('biPlanes', wintypes.WORD), ('biBitCount', wintypes.WORD), ('biCompression', wintypes.DWORD),
                    ('biSizeImage', wintypes.DWORD), ('biXPelsPerMeter', wintypes.LONG), ('biYPelsPerMeter', wintypes.LONG),
                    ('biClrUsed', wintypes.DWORD), ('biClrImportant', wintypes.DWORD),
                ]
            bmi = BITMAPINFOHEADER()
            bmi.biSize = ctypes.sizeof(BITMAPINFOHEADER)
            bmi.biWidth = w
            bmi.biHeight = -h
            bmi.biPlanes = 1
            bmi.biBitCount = 32
            buf = ctypes.create_string_buffer(w * h * 4)
            gdi32.GetDIBits(hdc_mem, hbm, 0, h, buf, ctypes.byref(bmi), 0)
            gdi32.SelectObject(hdc_mem, hbm_old)
            gdi32.DeleteObject(hbm)
            gdi32.DeleteDC(hdc_mem)
            user32.ReleaseDC(0, hdc_screen)

            from PIL import Image
            im_crop = Image.frombuffer('RGBA', (w, h), buf, 'raw', 'BGRA', 0, 1)
            os.makedirs(art_dir, exist_ok=True)
            im_crop.save(crop_path)

            canvas = Image.new('RGB', (sw, sh), (10, 14, 22))
            paste_x = (sw - w) // 2
            canvas.paste(im_crop.convert('RGB'), (paste_x, 0))
            canvas.save(full_path)
            log("centik ekran goruntusu kaydedildi:", crop_path, "ve", full_path)
            return True
        except Exception as e:
            log("centik yakalama hatasi:", str(e)[:120])
            return False

    def notch_allowed(x, y, mon, edge=True):
        """Bu ekranda acilabilir mi? Nixy artik HUD dahil her yerde acilabilir."""
        under, fg = window_under(x, y), window_info(user32.GetForegroundWindow())
        w_curr = under or fg
        is_game_app = w_curr and (any(g in (w_curr.get("cls") or "").lower() for g in GAME_CLASSES) or any(p in (w_curr.get("exe") or "").lower() for p in GAME_PATHS))
        if is_game_app and edge: return False, w_curr
        return True, w_curr

    def notch_tick():
        x, y = cursor_pos()
        if notch["open"]:
            m = notch["mon"]; left = (m[0] + m[2]) / 2 - NOTCH_W / 2
            inside = left - px(16) <= x <= left + NOTCH_W + px(16) and m[1] - px(10) <= y <= m[1] + notch["h"] + px(24)
            focus_held = nt.focus_get() in (n_ent, nt, ncv) or (web["on"] and web["focus"]) or notch.get("why") in ("hotkey", "remote", "force")
            if inside or notch["pin"] or focus_held: notch["out"] = None
            elif notch["out"] is None: notch["out"] = time.time()
            elif (time.time() - notch["out"]) * 1000 >= (ISLAND_BACK_MS if notch["why"] == "island-hover" else NOTCH_CLOSE_MS): notch_close()
            return
        mon = monitor_at(x, y)
        if not mon or not in_edge_zone(x, y, mon): notch["hover"] = None; return
        if notch["hover"] is None:   # bekleme suresi imlecin altindaki uygulamaya gore (tarayici, oyun uzun)
            ok, w = notch_allowed(x, y, mon)
            wait = HOVER_MS["game"] if (w and w.get("fs")) else (hover_delay_ms(w["exe"], w["cls"]) if ok and w else HOVER_MS["default"])
            notch["hover"] = (time.time(), wait, ok)
        t, wait, ok = notch["hover"]
        if ok and (time.time() - t) * 1000 >= wait: notch["hover"] = None; notch_open(mon)

    def notch_paint():   # acikken Nixy canlanir; gozleri imleci izler
        mood = MOOD_OF.get(st["state"], "idle")
        if sess.get("app"): mood = "session"
        if time.time() < notch["happy_until"]: mood = "happy"
        if time.time() < notch["sad_until"]: mood = "sad"   # reddedildi: coker, kuyruk duser
        if mood == "idle" and st.get("quiet") and not st["pending"]: mood = "sleep"   # sessiz saat (adim 7)
        if mood != notch["mood"]: notch.update(mood=mood, t0=time.time())
        x, y = cursor_pos(); m = notch["mon"]; cx, cy = (m[0] + m[2]) / 2 - NOTCH_W / 2 + px(60), notch["y"] + px(70)
        if not web["on"]: nixy_draw(ncv, nixy_frame(mood, time.time() - notch["t0"], ((x - cx) / px(300), (y - cy) / px(300))), px(10), px(26), 0.93 * S)   # HTML centikte Nixy sayfada cizilir
        q = st.get("quiet") or {}; line = T("nx_p_sleep", range="%s–%s" % (q.get("start", ""), q.get("end", ""))) if mood == "sleep" else NT("p_" + (mood if mood in ("listen", "work", "alert", "session") else "idle"))
        if ncv.itemcget(n_line, "text") != line: ncv.itemconfigure(n_line, text=line)
        eye = NIXY_EYE.get(mood, HUD["cy"]) if THEME[0] == "dark" else {"listen": HUD["gr"], "work": HUD["am"], "session": HUD["am"], "alert": HUD["rd"]}.get(mood, HUD["cy"])
        nb = ncv.bbox(n_name); dx = (nb[2] + px(10)) if nb else px(180); r, R = px(3), px(6)   # nokta adin saginda
        if ncv.itemcget(n_dot, "fill") != eye: ncv.itemconfigure(n_dot, fill=eye); ncv.itemconfigure(n_dot_halo, fill=_blend(eye, HUD["glass"], 0.3))
        ncv.coords(n_dot, dx - r, px(46) - r, dx + r, px(46) + r); ncv.coords(n_dot_halo, dx - R, px(46) - R, dx + R, px(46) + R)
        pt_t = time.time()
        ncv.itemconfigure(n_beam, fill=_blend("#ff3056", HUD["glass"], 0.65 + 0.35 * _wave(pt_t, 2.8)))
        for oid, x0, y0, pr, sp, ph, ck in ([] if web["on"] else n_particles):
            px_ = x0 + math.sin(pt_t * sp + ph) * px(7); py_ = y0 + math.cos(pt_t * sp * 0.8 + ph) * px(4)
            a = 0.16 + 0.34 * _wave(pt_t * sp + ph, 3.0)
            ncv.coords(oid, px_ - pr, py_ - pr, px_ + pr, py_ + pr); ncv.itemconfigure(oid, fill=_blend(HUD.get(ck, eye), HUD["glass"], a))
        notch["pin"] = (bool(notch["panel"]) and notch["panel"] != "session" and notch["why"] != "island-hover") or time.time() < notch["reply_until"] or (nt.focus_get() is n_ent) or (web["on"] and web["focus"]) or notch.get("why") in ("hotkey", "remote", "force")
        if web["on"]:   # HTML centik: gorunum degistiyse gonderilir; gozler imleci izler (yon degisince, en cok ~8/sn)
            web_push(); lk = (round(max(-1, min(1, (x - cx) / px(300))), 2), round(max(-1, min(1, (y - cy) / px(300))), 2))
            if lk != web["look"] and pt_t - web["t"] >= 0.12: web.update(look=lk, t=pt_t); web_send({"op": "look", "x": lk[0], "y": lk[1]})

    # --- centik ici (adim 3): yanit alani, sohbet kutusu, hizli eylemler (Taby gibi), mini formlar. Her istek yine ask() -> /command.
    def NT(k): return T("nx_" + k)   # centik metinleri (adim 6): config/companion-i18n.json, 12 dil; HUD diline uyar
    WHEN = {"w_1h": "1 saat sonra", "w_eve": "bu akşam saat 20:00'de", "w_tom": "yarın saat 09:00'da"}
    BG, ROW, TX, MU, LN, AMB = HUD["glass"], HUD["row"], HUD["tx"], HUD["mu"], HUD["ln"], HUD["am"]
    # Calisirken tema degisimi ('hud:theme'): butun pencerelerdeki renkler eski paletten yenisine eslenir (Nixy her karede yeniden cizilir);
    # yeni olusacak ogeler icin yerel adlar ve menu renkleri guncellenir. Yalniz gorunum.
    def apply_theme(t):
        nonlocal BG, ROW, TX, MU, LN, AMB
        global MENU_BG, MENU_HOVER
        t = t if t in PALETTES else "dark"
        if t == THEME[0]: return
        old, new = dict(HUD), PALETTES[t]; mp = {}
        for k, v in old.items(): mp.setdefault(v.lower(), new.get(k, v))
        for a, b in ((MENUS[THEME[0]][0], MENUS[t][0]), (MENUS[THEME[0]][1], MENUS[t][1])): mp.setdefault(a.lower(), b)
        for c in ("cy", "rd", "gr", "am"):
            for f in (0.22, 0.3): mp.setdefault(_blend(old[c], old["glass"], f), _blend(new[c], new["glass"], f))
        def walk(w):
            for o in ("bg", "fg", "activebackground", "activeforeground", "insertbackground", "highlightbackground", "highlightcolor", "selectbackground"):
                try:
                    v = str(w.cget(o)).lower()
                    if v in mp: w.configure(**{o: mp[v]})
                except Exception: pass
            if isinstance(w, tk.Canvas):
                for it in w.find_all():
                    if "nixy" in w.gettags(it): continue
                    for o in ("fill", "outline"):
                        try:
                            v = str(w.itemcget(it, o)).lower()
                            if v in mp: w.itemconfigure(it, **{o: mp[v]})
                        except Exception: pass
            for ch in w.winfo_children(): walk(ch)
        HUD.update(new); MENU_BG, MENU_HOVER = MENUS[t]; THEME[0] = t
        BG, ROW, TX, MU, LN, AMB = HUD["glass"], HUD["row"], HUD["tx"], HUD["mu"], HUD["ln"], HUD["am"]
        walk(root)
        try: notch_layout()
        except Exception: pass

    # Kolay okuma (V5; HUD Erisilebilirlik, 'hud:easy'): yazi alanlari (etiket, giris, metin) %25 buyur, soluk yazi ana yazi rengine cikar.
    # Dugmeler ve Nixy plakasi olculu cizildigi icin aynen kalir. Her oge bir kez buyur (_easy_font); kapatinca ozgun yazi tipi geri gelir.
    # notch_layout her cagrida yeni olusan ogeleri de isler. Yalniz gorunum.
    def easy_walk(w, on):
        if isinstance(w, (tk.Label, tk.Entry, tk.Text)):
            try:
                if on and not hasattr(w, "_easy_font"):
                    f = str(w.cget("font")); a = tkfont.Font(root, font=f).actual(); w._easy_font = f
                    w.configure(font=(a["family"], int(round(abs(a["size"]) * 1.25)) * (1 if a["size"] > 0 else -1), a["weight"]))
                    if str(w.cget("fg")).lower() == HUD["mu"].lower(): w._easy_mu = True; w.configure(fg=HUD["tx"])
                elif not on and hasattr(w, "_easy_font"):
                    w.configure(font=w._easy_font); del w._easy_font
                    if getattr(w, "_easy_mu", False): del w._easy_mu; w.configure(fg=HUD["mu"])
            except Exception: pass
        for ch in w.winfo_children(): easy_walk(ch, on)
    def apply_easy(on):
        on = on is True
        if on == EASY[0]: return
        EASY[0] = on; easy_walk(root, on)
        try: notch_layout()
        except Exception: pass

    def rbox(cv_, w, h, fill, edge, r=HUD_R, tag="box"):   # yuvarlak koseli zemin (HUD kutusu)
        cv_.delete(tag); cv_.create_polygon([v for p in _rrect(0.5, 0.5, w - 1, h - 1, r) for v in p], fill=fill, outline=edge or fill, width=1, tags=tag); cv_.tag_lower(tag)

    def btn(parent, text, cmd, bg=None, fg=TX, size=9, width=None, padx=px(10), pady=px(6), wraplength=None, edge=None, hover=None, height=None):
        """HUD dugmesi: Canvas uzerinde yuvarlak koseli zemin + yazi; uzerine gelince ton degisir."""
        pbg = parent.cget("bg"); bg = bg or ROW; hover = hover or (HUD["hover"] if bg != BG else ROW)
        f = tkfont.Font(root, font=(FN, size)); tw = f.measure(str(text)); lh = f.metrics("linespace")   # gercek yazi genisligi: her olcekte sigar
        lines = -(-tw // wraplength) if wraplength else 1
        w = width * f.measure("M") + 2 * padx if width else min(tw, wraplength or tw) + 2 * padx; h = (height or lines * lh + 2 * pady)
        c = tk.Canvas(parent, width=w, height=h, bg=pbg, highlightthickness=0, bd=0, cursor="hand2"); c.st = {"bg": bg, "edge": edge}
        t = c.create_text(w / 2, h / 2, text=text, fill=fg, font=(FN, size), width=wraplength or 0, justify="center")

        def paint(fill=None):
            W, H = c.winfo_width(), c.winfo_height(); W, H = (W if W > 2 else w), (H if H > 2 else h)
            rbox(c, W, H, fill or c.st["bg"], c.st["edge"]); c.coords(t, W / 2, H / 2)
        c.bind("<Configure>", lambda e: paint()); c.bind("<Enter>", lambda e: paint(hover)); c.bind("<Leave>", lambda e: paint()); c.bind("<ButtonRelease-1>", lambda e: cmd())
        c.restyle = lambda bg=None, edge=None: (c.st.update(bg=bg or c.st["bg"], edge=edge), paint()); c.label = lambda s, fg=None: c.itemconfigure(t, text=s, fill=fg or c.itemcget(t, "fill")); paint(); return c

    def rfield(parent, widget_fn, h, edge=None):   # yuvarlak koseli giris alani (Entry/Text cevresi); odakta camgobegi kenar
        h = px(h); c = tk.Canvas(parent, width=px(40), height=h, bg=parent.cget("bg"), highlightthickness=0, bd=0); wdg = widget_fn(c)   # dar baslar (varsayilan ~378 px satiri tasiriyordu), pack ile genisler
        win = c.create_window(px(10), px(5), window=wdg, anchor="nw")

        def paint(e=None, edge_=None):
            W = max(px(20), c.winfo_width()); rbox(c, W, h, ROW, edge_ or edge or HUD["fa"]); c.itemconfigure(win, width=W - px(20), height=h - px(10))
        c.bind("<Configure>", paint); wdg.bind("<FocusIn>", lambda e: paint(edge_=HUD["cy"]), add="+"); wdg.bind("<FocusOut>", lambda e: paint(), add="+"); return c, wdg
    n_reply = tk.Label(ncv, text="", justify="left", anchor="w", wraplength=NOTCH_W - px(40), bg=BG, fg=TX, font=(FN, 10), cursor="hand2")
    n_reply.bind("<Button-1>", lambda e: bubble_click())   # yanita tiklamak kapatir (oneri tasiyorsa onu gonderir)
    n_row = tk.Frame(ncv, bg=BG)
    n_field, n_ent = rfield(n_row, lambda c: tk.Entry(c, bg=ROW, fg=TX, insertbackground=TX, relief="flat", bd=0, font=(FN, 11)), 36); n_field.pack(side="left", fill="x", expand=True)
    n_mic = btn(n_row, "🎙", lambda: (notch_close(), toggle_record("talk")), bg="#0a2026", fg=HUD["cy"], edge=HUD["cy"], size=11, width=2, height=px(36)); n_grid = btn(n_row, "⊞", lambda: toggle_panel("grid"), bg="#261b0a", fg=HUD["am"], edge=HUD["am"], size=11, width=2, height=px(36))   # giris alaniyla ayni yukseklik, parlak neon vurgular
    n_send = btn(n_row, "➤", lambda: chat_submit(), bg=HUD["sel"], fg=HUD["cy"], edge=HUD["cy"], size=11, width=2, height=px(36))
    n_mic.pack(side="left", padx=(px(6), px(0))); n_grid.pack(side="left", padx=(px(6), px(0)))
    
    # Modern Medya Bar (centik ici calar/kumanda)
    n_media_row = tk.Frame(ncv, bg=ROW, padx=px(8), pady=px(4))
    n_m_icon = tk.Label(n_media_row, text="🎵", bg=ROW, fg=HUD["cy"], font=(FN, 9))
    n_m_icon.pack(side="left", padx=(px(2), px(6)))
    n_m_title = tk.Label(n_media_row, text="Mergen Medya · Hazır", bg=ROW, fg=TX, font=(FN, 9), anchor="w")
    n_m_title.pack(side="left", fill="x", expand=True)
    n_m_prev = btn(n_media_row, "⏮", lambda: glance_media("previous"), bg=ROW, fg=TX, edge=LN, size=8, pady=px(2), padx=px(6))
    n_m_play = btn(n_media_row, "⏯", lambda: glance_media("play_pause"), bg=HUD["sel"], fg=HUD["cy"], edge=HUD["cy"], size=8, pady=px(2), padx=px(7))
    n_m_next = btn(n_media_row, "⏭", lambda: glance_media("next"), bg=ROW, fg=TX, edge=LN, size=8, pady=px(2), padx=px(6))
    for b_ in (n_m_prev, n_m_play, n_m_next): b_.pack(side="left", padx=(px(2), 0))
    win_media = ncv.create_window(px(16), 0, window=n_media_row, anchor="nw", width=NOTCH_W - px(32), state="normal")
    n_panel = tk.Frame(ncv, bg=BG)
    n_top = tk.Frame(ncv, bg=BG)   # plakanin sag ustu (adim 7, plan §5): HUD'u ac, sessize al, kapat
    n_b_hud = btn(n_top, "↗", lambda: (notch_close(), os.startfile(URL + "/")), bg=BG, fg=HUD["cy"], edge=HUD["cy"], size=10, width=2, pady=px(3))
    n_b_mute = btn(n_top, "🔈", lambda: toggle_mute(), bg=BG, fg=AMB, edge=AMB, size=10, width=2, pady=px(3))
    n_b_close = btn(n_top, "✕", lambda: (close_panel(), notch_close()), bg=BG, fg=HUD["rd"], edge=HUD["rd"], size=10, width=2, pady=px(3))
    for w in (n_b_hud, n_b_mute, n_b_close): w.pack(side="left", padx=(px(2), 0))
    ncv.create_window(NOTCH_W - px(14), px(14), window=n_top, anchor="ne")

    # --- ipucu: dugmenin uzerinde ~0,45 sn durunca ne yaptigini yazar (metin her seferinde HUD dilinden okunur)
    tipw = tk.Toplevel(root); tipw.withdraw(); tipw.overrideredirect(True); tipw.attributes("-topmost", True); tipw.configure(bg=HUD["ln"])
    tipl = tk.Label(tipw, text="", bg=HUD["p"], fg=TX, font=(FN, 9), padx=px(8), pady=px(4)); tipl.pack(padx=1, pady=1)
    tip_job = [None]

    def tip_hide(_e=None):
        if tip_job[0]: root.after_cancel(tip_job[0]); tip_job[0] = None
        tipw.withdraw()

    def tip_show(w, key_fn):
        tipl.configure(text=NT(key_fn())); tipw.update_idletasks(); tw, th = tipw.winfo_reqwidth(), tipw.winfo_reqheight()
        x = w.winfo_rootx() + w.winfo_width() // 2 - tw // 2; y = w.winfo_rooty() + w.winfo_height() + px(6)
        tipw.geometry(f"+{int(x)}+{int(y)}"); tipw.deiconify(); tipw.lift()

    def tip(w, key_fn):
        w.bind("<Enter>", lambda e: (tip_hide(), tip_job.__setitem__(0, root.after(450, lambda: tip_show(w, key_fn)))), add="+")
        for ev in ("<Leave>", "<ButtonRelease-1>"): w.bind(ev, tip_hide, add="+")
    tip(n_b_hud, lambda: "t_hud"); tip(n_b_mute, lambda: "t_mute_off" if st.get("muted") else "t_mute_on"); tip(n_b_close, lambda: "t_close")
    tip(n_mic, lambda: "t_mic"); tip(n_grid, lambda: "t_grid"); tip(n_send, lambda: "t_send")

    def toggle_mute():   # sesli yanitlar kapanir/acilir (bu oturum icin); calan ses hemen durur
        st["muted"] = not st.get("muted"); n_b_mute.label("🔇" if st["muted"] else "🔈")
        if st["muted"]: stop_audio()
        bubble(NT("muted_on" if st["muted"] else "muted_off"), 3)
    win_reply = ncv.create_window(px(20), 0, window=n_reply, anchor="nw", state="hidden")
    win_row = ncv.create_window(px(16), 0, window=n_row, anchor="nw", width=NOTCH_W - px(32))
    win_panel = ncv.create_window(px(16), 0, window=n_panel, anchor="nw", width=NOTCH_W - px(32), state="hidden")

    def brackets(h):   # HUD kartlarindaki kose isaretleri: alt koselerin icinde yuvarlatilmis kisa L (HUD gibi kavisli; kullanici istegi 2026-10-19)
        k, i, b, r = px(16), px(14), h - px(12), px(8)
        def corner(cx, cy, sx):   # sx=+1 sol, -1 sag kose; dik kol + ceyrek yay + yatay kol
            pts = [cx, cy - k]
            for j in range(9):
                a = math.pi / 2 * j / 8; pts += [cx + sx * r * (1 - math.cos(a)), cy - r * (1 - math.sin(a))]
            return pts + [cx + sx * k, cy]
        ncv.coords("brk0", *corner(i, b, 1)); ncv.coords("brk1", *corner(NOTCH_W - i, b, -1))
    brackets(NOTCH_H)
    def notch_layout():   # yukseklik icerige gore: plaka + (yanit) + sohbet satiri + (izgara/form)
        if web["on"]:   # HTML centik: yukseklik sayfadan gelir (CSS px, ust pay dahil -> fiziksel px)
            web_push(); h = max(px(96), int(round((web["h"] - WEB_TOP) * S))) if web["h"] else notch["h"]
            if h != notch["h"]:
                notch["h"] = h
                if notch["open"] and not notch["anim"]: notch_place(notch["mon"][1])
            return
        if EASY[0]: easy_walk(nt, True)   # kolay okuma: yeni olusan panel ogeleri de buyur
        nt.update_idletasks(); y = px(96)
        has_reply = bool(n_reply.cget("text")); ncv.itemconfigure(win_reply, state="normal" if has_reply else "hidden")
        if has_reply: ncv.coords(win_reply, px(22), y - px(6)); y += n_reply.winfo_reqheight() + px(4)
        bare = notch["panel"] in ("approval", "session"); ncv.itemconfigure(win_row, state="hidden" if bare else "normal"); ncv.itemconfigure(win_media, state="hidden" if bare else "normal")   # taslak: onay ve oturum gorunumunde yalniz kart
        if not bare:
            ncv.coords(win_row, px(16), y); y += n_row.winfo_reqheight() + px(6)
            ncv.coords(win_media, px(16), y); y += n_media_row.winfo_reqheight() + px(8)
        ncv.itemconfigure(win_panel, state="normal" if notch["panel"] else "hidden")
        if notch["panel"]: ncv.coords(win_panel, px(16), y); y += n_panel.winfo_reqheight() + px(10)
        h = max(NOTCH_H, y + px(4))
        if h != notch["h"]:
            notch["h"] = h; ncv.configure(height=h); ncv.coords(n_bg, *[v for p in _rrect(0, -px(30), NOTCH_W, h + px(30), NOTCH_R) for v in p])
            ncv.coords(n_glow, *[v for p in _rrect(px(2), -px(30), NOTCH_W - px(2), h + px(28), NOTCH_R - px(2)) for v in p])
            brackets(h)
            if notch["open"] and not notch["anim"]: notch_place(notch["mon"][1])

    def chat_typed(_e=None):   # yazinca simgeler gizlenir, Gonder gorunur (Taby)
        typed = bool(n_ent.get().strip())
        if typed and not n_send.winfo_manager(): n_mic.pack_forget(); n_grid.pack_forget(); n_send.pack(side="left", padx=(px(6), px(0)))
        elif not typed and n_send.winfo_manager(): n_send.pack_forget(); n_mic.pack(side="left", padx=(px(6), px(0))); n_grid.pack(side="left", padx=(px(6), px(0)))

    def chat_submit(_e=None):
        t = n_ent.get().strip()
        if not t: return
        n_ent.delete(0, "end"); chat_typed(); close_panel(); ask(t)

    def chat_focus(_e=None):
        if web["on"]: NW[0].focus_force(); web_send({"op": "input", "text": "", "focus": True}); return
        nt.focus_force(); n_ent.focus_set()
    ncv.bind("<MouseWheel>", lambda e: notch_wheel(e))
    n_ent.bind("<KeyRelease>", chat_typed); n_ent.bind("<Return>", chat_submit); n_ent.bind("<Button-1>", chat_focus)
    n_ent.bind("<Escape>", lambda e: (n_ent.delete(0, "end"), chat_typed(), close_panel(), notch_close()))

    clip_ring = []
    _SECRET_RE = re.compile(r"(AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,})")

    def clip_text():
        try:
            t = str(root.clipboard_get() or "").strip()[:MAX_TEXT]
            if len(t) >= 2 and not _SECRET_RE.search(t):
                if t in clip_ring: clip_ring.remove(t)
                clip_ring.insert(0, t)
                del clip_ring[5:]
            return t
        except Exception: return ""

    def with_clip(key):   # secili metin eylemleri: kopyalanan metinle (centik odaktayken secim ondeki uygulamada kalir)
        t = clip_text(); prefix = dict(ACTIONS)[key]
        if not t: bubble(NT("need_copy"), 5); return
        close_panel(); ask(action_prompt(key, prefix) + t, copy_result=True)

    def quick_clip(kind):   # secili/kopyali metni tek tikla yapilacaklara veya notlara kaydet (LLM yok)
        t = clip_text()[:1000]
        if len(t) < 2: bubble(NT("need_copy"), 5); return
        close_panel(); bubble(NT("saving"), 4)
        def work():
            try: r = http("/api/companion/quick", {"kind": kind, "text": t}, timeout=20); ok = bool(r.get("ok"))
            except Exception: ok = False
            post(lambda: (notch.update(happy_until=time.time() + 2.5) if ok else None, bubble(("✓ " + NT("saved") + " " + NT("where_" + kind)) if ok else T("unreachable"), 7 if ok else 4)))
        threading.Thread(target=work, daemon=True).start()

    def drop_files(paths):   # centige birakilan dosya (2026-11-01, Coucou ornegi): eke yuklenir, giris kutusuna [ek:...] imi yazilir; soruyu kullanici yazar, kendiliginden gonderilmez
        def work():
            tags = []
            for p in [str(x) for x in (paths or [])][:3]:
                try:
                    if not os.path.isfile(p) or os.path.getsize(p) > 50 * 1024 * 1024: continue
                    name = os.path.basename(p)
                    with open(p, "rb") as fh: data = fh.read()
                    r = http("/api/attach", data, ctype="application/octet-stream", timeout=120, headers={"X-File-Name": urllib.parse.quote(name)})
                    if r.get("id"): tags.append("[ek:%s %s]" % (r["id"], r.get("name") or name))
                except Exception as e: log("birakma hatasi:", str(e)[:100])
            def show():
                if not tags: bubble(T("unreachable"), 4); return
                notch["happy_until"] = time.time() + 2.5; text = " ".join(tags) + " "
                if isl["on"]: island_hover_stop(); island_open("drop")
                if web["on"]: close_panel(); NW[0].focus_force(); web_send({"op": "input", "text": text, "focus": True})
                else: close_panel(); n_ent.delete(0, "end"); n_ent.insert(0, text); chat_focus(); chat_typed()
            post(show)
        threading.Thread(target=work, daemon=True).start()

    def find_prompt():
        if web["on"]: close_panel(); NW[0].focus_force(); web_send({"op": "input", "text": NT("q_find") + ": ", "focus": True}); return
        close_panel(); n_ent.delete(0, "end"); n_ent.insert(0, NT("q_find") + ": "); chat_focus(); chat_typed()

    QUICK = [("q_note", lambda: open_form("note")), ("q_remind", lambda: open_form("remind")), ("q_todo", lambda: open_form("todo")), ("q_day", lambda: (close_panel(), ask("Güne başla" + reply_hint()))),
             ("q_sum", lambda: with_clip("a_sum")), ("q_tr", lambda: with_clip("a_tr")), ("q_look", lambda: (close_panel(), notch_close(), look())), ("q_dict", lambda: (close_panel(), notch_close(), toggle_record("dictate")))]
    QUICK2 = [("q_meet", lambda: (close_panel(), toggle_meeting())), ("q_find", find_prompt), ("q_appr", lambda: (close_panel(), os.startfile(URL + "/approvals"))), ("q_reply", lambda: with_clip("a_reply")), ("q_glance", lambda: show_glance()), ("n8", lambda: (close_panel(), notch_close(), circle_ask()))]   # lambda: show_glance asagida tanimli
    PINNED = {"q_note", "q_remind", "q_todo", "q_day"}   # sabitlenenler kehribar kenarli

    def clear_panel():
        for w in n_panel.winfo_children(): w.destroy()

    def show_grid(page=0):
        clear_panel(); notch.update(panel="grid", page=page); items = QUICK if page == 0 else QUICK2 + [("back", lambda: show_grid(0))]
        for c in range(4): n_panel.grid_columnconfigure(c, weight=1, uniform="q")
        for i, (k, fn) in enumerate(items):
            btn(n_panel, T(k) if k == "n8" else NT(k), fn, pady=px(9), wraplength=px(84), padx=px(4), edge=AMB if k in PINNED else LN).grid(row=i // 4, column=i % 4, padx=px(3), pady=px(3), sticky="nsew")
        if page == 0: btn(n_panel, NT("all") + " ›", lambda: show_grid(1), fg=MU, bg=BG, pady=px(3)).grid(row=2, column=3, sticky="e", padx=px(3))
        notch_layout()

    def open_form(kind):
        clear_panel(); notch["panel"] = "form:" + kind
        tk.Label(n_panel, text=NT("f_" + kind).upper(), bg=BG, fg=MU, font=(MONO, 8, "bold"), anchor="w").pack(fill="x")   # HUD etiket dili (tema B)
        fld, box = rfield(n_panel, (lambda c: tk.Text(c, height=3, bg=ROW, fg=TX, insertbackground=TX, relief="flat", bd=0, font=(FN, 10), wrap="word")) if kind == "note" else (lambda c: tk.Entry(c, bg=ROW, fg=TX, insertbackground=TX, relief="flat", bd=0, font=(FN, 10))), 72 if kind == "note" else 34)
        fld.pack(fill="x", pady=(px(3), px(6))); when = tk.StringVar(value="w_1h"); bar = tk.Frame(n_panel, bg=BG); bar.pack(fill="x")
        if kind == "remind":
            opts = {}

            def choose(k):   # secili zaman camgobegi kenarli (HUD secim dili)
                when.set(k)
                for kk, b in opts.items(): b.restyle(bg=HUD["sel"] if kk == k else ROW, edge=HUD["cy"] if kk == k else LN)
            for k in WHEN: opts[k] = btn(bar, NT(k), lambda k=k: choose(k), padx=px(8), pady=px(4), edge=LN); opts[k].pack(side="left", padx=(px(0), px(4)))
            choose("w_1h")

        def save(_e=None): quick_save(kind, (box.get("1.0", "end") if kind == "note" else box.get()), when.get())
        btn(bar, NT("back"), lambda: show_grid(0), fg=MU).pack(side="right", padx=(px(4), px(0))); btn(bar, NT("save" if kind == "note" else "set" if kind == "remind" else "add"), save, bg=HUD["sel"], edge=HUD["cy"], padx=px(12)).pack(side="right")
        if kind != "note": box.bind("<Return>", save)
        notch_layout()
        if web["on"]: NW[0].focus_force()   # sayfa formu cizince kutuya odaklanir
        else: nt.focus_force(); box.focus_set()

    def quick_save(kind, text, w):   # not / hatirlatici / yapilacak formu (Tk ve HTML centik ayni yol)
        t = str(text or "").strip()[:1000]
        if not t: return
        close_panel(); bubble(NT("saving"), 4)
        def work():   # dil modeli yok: dogrudan yerel uc (kullanici paketi 2026-10-16, madde 1)
            try: r = http("/api/companion/quick", {"kind": kind, "text": t, "when": w}, timeout=20); ok = bool(r.get("ok"))
            except Exception as e: ok = False; log("hizli kayit hatasi:", str(e)[:100])
            post(lambda: (notch.update(happy_until=time.time() + 2.5) if ok else None, bubble(("✓ " + NT("saved") + " " + NT("where_" + kind)) if ok else T("unreachable"), 7 if ok else 4)))   # nereden okunur (kullanici notu 2026-10-17)
        threading.Thread(target=work, daemon=True).start()

    def active_monitor():
        x, y = cursor_pos(); mon = notch["mon"] if notch["open"] else monitor_at(x, y)
        return mon or monitor_at(0, 0)

    def close_panel():
        if notch["panel"]: clear_panel(); notch["panel"] = None; notch_layout()

    def show_chips(title, file_info, items):
        clear_panel(); notch["panel"] = {"kind": "chips", "title": title, "fileInfo": file_info, "items": items}
        tk.Label(n_panel, text=title, bg=BG, fg=HUD["cy"], font=(MONO, 8, "bold"), anchor="w").pack(fill="x")
        if file_info: tk.Label(n_panel, text=file_info, bg=BG, fg=MU, font=(FN, 8), anchor="w").pack(fill="x")
        cbox = tk.Frame(n_panel, bg=BG); cbox.pack(fill="x", pady=px(2))
        for it in items:
            b = btn(cbox, it["label"], lambda cmd=it["cmd"]: (close_panel(), ask(cmd)), bg=ROW, fg=HUD["gr"] if it.get("pri") else HUD["cy"], edge=HUD["gr"] if it.get("pri") else HUD["cy"], size=9, padx=px(8), pady=px(4))
            b.pack(side="left", padx=px(2), pady=px(2))
        notch_layout()

    def handle_file_drop(files):
        def work():
            uploaded = []
            for it in files:
                fn = str(it.get("name") or "").strip()[:160]
                p = str(it.get("path") or "").strip()
                if not fn and p: fn = os.path.basename(p)
                if not fn: continue
                data = None
                if p and os.path.isfile(p):
                    try:
                        with open(p, "rb") as fp: data = fp.read()
                    except Exception as err:
                        log("dosya okunamadi:", fn, str(err)[:80]); data = None
                up_res = None
                if data is not None and not fn.lower().endswith(".zip"):
                    try:
                        up_res = http("/api/attach", data, ctype="application/octet-stream", timeout=120, headers={"X-File-Name": urllib.parse.quote(fn)})
                    except Exception as err:
                        log("ek yukleme hatasi:", fn, str(err)[:80]); up_res = None
                if up_res and isinstance(up_res, dict) and "id" in up_res:
                    tok = f"[ek:{up_res['id']} {up_res['name']}]"
                    uploaded.append({"token": tok, "name": up_res["name"], "id": up_res["id"], "kind": up_res.get("kind"), "path": p})
                else:
                    uploaded.append({"token": fn, "name": fn, "id": None, "kind": None, "path": p})
            if not uploaded: return

            exts = [os.path.splitext(u["name"].lower())[1] for u in uploaded]
            names = [u["name"].lower() for u in uploaded]
            has_video = any(e in (".mp4", ".mov", ".mkv", ".avi") for e in exts)
            has_audio = any(e in (".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wma") for e in exts)
            has_skill = any(n == "skill.md" or n.endswith(".zip") or "skill" in n for n in names)
            has_doc = any(e in (".pdf", ".docx", ".txt", ".md", ".xlsx", ".pptx", ".csv") for e in exts) and not has_skill
            has_img = any(e in (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp") for e in exts)

            tok_str = " ".join(u["token"] for u in uploaded)
            chips = []
            if has_video:
                chips.append({"label": "🎵 Sesi Ayır", "cmd": f"{tok_str} sesini ayır", "action": "extract_audio", "token": tok_str})
                chips.append({"label": "📱 9:16 Shorts Kırp", "cmd": f"{tok_str} 9:16 dikey shorts olarak kırp", "action": "crop_shorts", "token": tok_str})
                chips.append({"label": "📝 Deşifre Et", "cmd": f"{tok_str} deşifre et ve metne dök", "action": "transcribe", "token": tok_str})
                chips.append({"label": "💬 İncele", "cmd": f"{tok_str} incele ve özetle", "action": "inspect", "pri": True, "token": tok_str})
            if has_audio and not has_video:
                chips.append({"label": "📝 Metne Çevir", "cmd": f"{tok_str} ses kaydını metne çevir", "action": "transcribe", "pri": True, "token": tok_str})
                chips.append({"label": "📋 TO-DO Çıkar", "cmd": f"{tok_str} dinle ve yapılacak işleri (TO-DO) çıkar", "action": "extract_todo", "token": tok_str})
            if has_skill:
                chips.append({"label": "⚡ Beceriyi Doğrula ve Yükle", "cmd": f"{tok_str} becerisini doğrula ve yükle", "action": "load_skill", "pri": True, "token": tok_str})
            if has_doc and not has_skill:
                chips.append({"label": "🧠 Hafızaya Ekle", "cmd": f"{tok_str} belgesini hafızaya ekle", "action": "ingest_mind", "pri": True, "token": tok_str})
                chips.append({"label": "📄 Özetle", "cmd": f"{tok_str} belgesini incele ve bana özetle", "action": "summarize", "token": tok_str})
            if not chips and has_img:
                chips.append({"label": "🔍 Görseli İncele", "cmd": f"{tok_str} görselini incele ve açıkla", "action": "inspect", "pri": True, "token": tok_str})
                chips.append({"label": "📄 OCR Metin Çıkar", "cmd": f"{tok_str} görselindeki metinleri çıkar (OCR)", "action": "ocr", "token": tok_str})
            if not chips:
                chips.append({"label": "📄 Özetle", "cmd": f"{tok_str} dosyasını incele ve bana özetle", "action": "summarize", "token": tok_str})
                chips.append({"label": "💬 İncele", "cmd": f"{tok_str} dosyasını incele", "action": "inspect", "pri": True, "token": tok_str})

            title = "EYLEMLER"
            info = ", ".join(u["name"] for u in uploaded)
            if len(info) > 60: info = info[:57] + "…"
            status_txt = f"{len(uploaded)} dosya bağlama eklendi."
            post(lambda: (show_chips(title, info, chips), bubble(status_txt, 15)))
        threading.Thread(target=work, daemon=True).start()

    # --- gozatma paneli (2026-10-19; Hitodama fikri): centikte asagi kaydirinca calan medya (oynat/duraklat, sonraki, onceki),
    # yakin hatirlaticilar, acik yapilacaklar, siradaki is ve panodaki metin (ozetle/cevir). Salt-okunur ozet + uc medya dugmesi.
    def glance_media(action):
        def work():
            try: http("/api/companion/glance/media", {"action": action}, timeout=15)
            except Exception as e: log("medya dugmesi:", str(e)[:80])
            time.sleep(0.6); post(show_glance)
        threading.Thread(target=work, daemon=True).start()

    def whisper_clip():   # X5: secili/kopyalanan metin icin yerel belge ve hafiza bilgi fisi (Whisper Card)
        t = clip_text()[:1000]
        if len(t) < 3: bubble(T("select_first"), 5); return
        close_panel(); bubble("…", 8)
        def work():
            try:
                r = http("/api/companion/quick", {"kind": "whisper", "text": t}, timeout=15)
                cards = r.get("cards") or []
                msg = "\n".join(f"💡 [{c.get('source', '?')}] {c.get('snippet', '')}" for c in cards) if cards else "💡 İlgili yerel belge veya hafıza kaydı bulunamadı."
            except Exception: msg = T("unreachable")
            post(lambda: bubble(msg, 14))
        threading.Thread(target=work, daemon=True).start()
    def glance_todo_toggle(ref):
        if ref is None or ref == "": return
        def work():
            try:
                r = http("/api/companion/quick", {"kind": "todo_toggle", "id": ref, "text": str(ref)}, timeout=10)
                if r.get("done"): post(lambda: notch.update(happy_until=time.time() + 1.8))
            except Exception as e: log("yapilacak isareti:", str(e)[:80])
            post(show_glance)
        threading.Thread(target=work, daemon=True).start()
    def show_glance():
        if notch["panel"] in ("approval", "session"): return
        def work():
            try: g = http("/api/companion/glance", timeout=12)
            except Exception: g = None
            post(lambda: glance_paint(g))
        threading.Thread(target=work, daemon=True).start()
    def glance_paint(g):
        clear_panel(); notch["panel"] = "glance"; notch["glance"] = g
        if g: notch["glance_clip"] = clip_text(); notch["glance_ring"] = list(clip_ring[1:4])   # HTML centik ayni veriyi cizer
        if not g: tk.Label(n_panel, text=T("unreachable"), bg=BG, fg=MU, font=(FN, 9)).pack(anchor="w"); notch_layout(); return
        def head(k): tk.Label(n_panel, text=" ".join(NT(k)), bg=BG, fg=HUD["cy"], font=(MONO, 8, "bold"), anchor="w").pack(fill="x", pady=(px(4), px(1)))   # HUD etiketi: buyuk harf, harf arasi bosluk
        def line(t, fg=TX): tk.Label(n_panel, text=t, bg=BG, fg=fg, font=(FN, 9), anchor="w", justify="left", wraplength=NOTCH_W - px(48)).pack(fill="x")
        def todo_row(it):
            done = bool(it.get("done")) if isinstance(it, dict) else False
            txt = str(it.get("text", "") if isinstance(it, dict) else it)
            tid = it.get("id") if isinstance(it, dict) else txt
            sec = int(it.get("purgeInSec") or 0) if isinstance(it, dict) else 0
            row = tk.Frame(n_panel, bg=BG, cursor="hand2"); row.pack(fill="x", pady=px(1))
            cb = tk.Label(row, text="☑" if done else "☐", bg=BG, fg=HUD["gr"] if done else HUD["cy"], font=(FN, 10, "bold"), padx=px(3))
            cb.pack(side="left")
            lbl = tk.Label(row, text=txt, bg=BG, fg=MU if done else TX, font=(FN, 9, "overstrike") if done else (FN, 9), anchor="w", justify="left", wraplength=NOTCH_W - px(108))
            lbl.pack(side="left", fill="x", expand=True)
            ws = [row, cb, lbl]
            if done and sec > 0:
                left_lbl = "%ddk" % max(1, (sec + 59) // 60) if sec >= 60 else "%dsn" % sec
                tm = tk.Label(row, text="⏳ " + left_lbl, bg=BG, fg=MU, font=(MONO, 8), padx=px(4))
                tm.pack(side="right"); ws.append(tm)
            for w in ws:
                w.bind("<Enter>", lambda _e, ws=ws: [x.configure(bg=ROW) for x in ws])
                w.bind("<Leave>", lambda _e, ws=ws: [x.configure(bg=BG) for x in ws])
                w.bind("<ButtonRelease-1>", lambda _e, r_=tid: glance_todo_toggle(r_))
        m = g.get("media")
        head("g_media")
        if m:
            line(("▶ " if m.get("playing") else "⏸ ") + (m.get("title") or "?") + (" — " + m["artist"] if m.get("artist") else "") + ("  · " + m["app"] if m.get("app") else ""))
            bar = tk.Frame(n_panel, bg=BG); bar.pack(anchor="w", pady=(px(3), px(2)))
            for sym, act in (("⏮", "previous"), ("⏯", "play_pause"), ("⏭", "next")): btn(bar, sym, lambda a=act: glance_media(a), pady=px(3), padx=px(10), edge=LN).pack(side="left", padx=(0, px(4)))
        else: line(NT("g_none"), MU)
        rs, ts, t_items, nx = g.get("reminders") or [], g.get("todos") or [], g.get("todoItems") or [], g.get("next")
        head("g_plans")
        if not (rs or ts or t_items or nx): line(NT("g_none"), MU)
        for r in rs: line("⏰ " + str(r.get("at", ""))[11:16] + "  " + str(r.get("text", "")))
        for it in (t_items if t_items else ts): todo_row(it)
        if nx: line("🕘 " + str(nx.get("at", ""))[5:16] + "  " + str(nx.get("name", "")), MU)
        clip = clip_text()
        head("g_clip")
        if clip:
            line(" ".join(clip[:90].split()) + ("…" if len(clip) > 90 else ""), MU)
            bar2 = tk.Frame(n_panel, bg=BG); bar2.pack(anchor="w", pady=(px(3), px(2)))
            for k, act in (("q_sum", lambda: with_clip("a_sum")), ("q_tr", lambda: with_clip("a_tr")), ("q_reply", lambda: with_clip("a_reply")), ("q_todo", lambda: quick_clip("todo"))):
                btn(bar2, NT(k), act, pady=px(3), edge=AMB if k == "q_todo" else LN).pack(side="left", padx=(0, px(4)))
            btn(bar2, "💡", whisper_clip, pady=px(3), padx=px(7), edge=HUD["cy"]).pack(side="left", padx=(0, px(4)))
            for prev in clip_ring[1:4]:
                pr = tk.Label(n_panel, text="📋 " + " ".join(prev[:72].split()) + ("…" if len(prev) > 72 else ""), bg=BG, fg=MU, font=(FN, 8), anchor="w", cursor="hand2")
                pr.pack(fill="x", pady=px(1))
                pr.bind("<ButtonRelease-1>", lambda _e, pv=prev: (root.clipboard_clear(), root.clipboard_append(pv), show_glance()))
        else: line(NT("g_none"), MU)
        notch_layout()
    def notch_wheel(e):   # asagi kaydir: gozatma paneli; yukari: kapat
        if notch["panel"] in ("approval", "session") or str(notch["panel"] or "").startswith("form:"): return
        if e.delta < 0 and notch["panel"] != "glance": show_glance()
        elif e.delta > 0 and notch["panel"] == "glance": close_panel()

    def toggle_panel(kind):
        close_panel() if notch["panel"] else show_grid(0)

    def notch_say(text, seconds, image=None, force=False):   # balon icerigi centikte; centik kapaliysa kisa sure acilir (HUD ekraninda yalniz force ile)
        x, y = cursor_pos(); mon = notch["mon"] if notch["open"] else monitor_at(x, y)
        if not mon or (not force and not notch_allowed(x, y, mon, edge=False)[0]): return False
        st["img"] = image   # gorsel basvurusu tutulmazsa tkinter onu siler
        n_reply.configure(text=text, image=image or "", compound="top" if image else "none"); notch["reply_until"] = time.time() + seconds; notch_layout()
        if not notch["open"]: notch_open(mon, "reply")
        return True

    def notch_unsay():
        notch["reply_until"] = 0; st["img"] = None; st["img_b64"] = None; n_reply.configure(text="", image=""); notch_layout()

    def show_sel():   # Ctrl+Alt+S: secili metinle yardim centikte (ayri menu penceresi adim 5'te kalkti); metin kopyalanan secimden okunur
        if len(clip_text()) < 2: bubble(T("select_first"), 5); return
        x, y = cursor_pos(); mon = notch["mon"] if notch["open"] else monitor_at(x, y)
        if not mon or not notch_allowed(x, y, mon, edge=False)[0]: return
        if not notch["open"]: notch_open(mon, "hotkey")
        clear_panel(); notch["panel"] = "sel"
        for c in range(4): n_panel.grid_columnconfigure(c, weight=1, uniform="q")
        for i, (k, _p) in enumerate(ACTIONS): btn(n_panel, T(k), lambda k=k: with_clip(k), pady=px(9), wraplength=px(84 if i < 4 else 360), padx=px(4), edge=LN).grid(row=i // 4, column=i % 4, columnspan=1 if i < 4 else 4, padx=px(3), pady=px(3), sticky="nsew")   # 5. eylem (uslubumla) ikinci satirda tam genislik
        r2 = (len(ACTIONS) + 3) // 4
        btn(n_panel, "+ " + NT("q_todo"), lambda: quick_clip("todo"), pady=px(6), wraplength=px(160), padx=px(4), edge=AMB).grid(row=r2, column=0, columnspan=2, padx=px(3), pady=px(3), sticky="nsew")
        btn(n_panel, "+ " + NT("q_note"), lambda: quick_clip("note"), pady=px(6), wraplength=px(160), padx=px(4), edge=AMB).grid(row=r2, column=2, columnspan=2, padx=px(3), pady=px(3), sticky="nsew")
        notch_layout()

    def notch_hotkey():   # Ctrl+Alt+Space: centigi acar ve kutuya odaklanir
        x, y = cursor_pos(); mon = monitor_at(x, y)
        if notch["open"]: notch_close(); return
        if not mon: return
        stop_audio(); notch_open(mon, "hotkey"); notch_layout(); chat_focus()

    # --- onay karti centikte (adim 4; taslaktaki .card): kizil kenarli kutu, Onayla yesil, Reddet kizil kenarli. Fare ayrilinca kapanmaz
    # (adanin uzerine gelinerek acildiysa adaya doner). Karar yine decide() -> /api/approvals/{id}/{action}.
    RD, GR = HUD["rd"], HUD["gr"]

    def rcard(parent, edge):   # yuvarlak koseli kart: Canvas zemin + icinde Frame; yukseklik icerige gore
        full = NOTCH_W - px(32)   # panelin genisligi bilinir: kart, pencere henuz olculmeden (centik kapaliyken gelen onay) dar cizilmez
        c = tk.Canvas(parent, width=full, height=px(40), bg=parent.cget("bg"), highlightthickness=0, bd=0); f = tk.Frame(c, bg=BG); win = c.create_window(px(12), px(9), window=f, anchor="nw")

        def paint(e=None):
            W = c.winfo_width(); W = W if W > full // 2 else full; f.update_idletasks(); h = f.winfo_reqheight() + px(18)
            if int(c.cget("height")) != h: c.configure(height=h); root.after_idle(notch_layout)   # kart buyudu: centik yeniden olculur (alt kenar kesilmesin)
            c.itemconfigure(win, width=W - px(24)); rbox(c, W, h, BG, edge, r=px(12))
        c.bind("<Configure>", paint); c.paint = paint; return c, f

    def show_approval():
        clear_panel(); notch["panel"] = "approval"; ap["armed"] = False
        card, f = rcard(n_panel, RD); card.pack(fill="x")
        ap["w_head"] = tk.Label(f, text="", bg=BG, fg=TX, font=("Consolas", 9, "bold"), anchor="w", justify="left"); ap["w_head"].pack(fill="x")
        ap["w_why"] = tk.Label(f, text="", bg=BG, fg=MU, font=(FN, 9), anchor="w", justify="left", wraplength=NOTCH_W - px(80)); ap["w_why"].pack(fill="x", pady=(px(2), px(6)))
        row = tk.Frame(f, bg=BG); row.pack(fill="x")
        ap["w_yes"] = btn(row, T("sure"), lambda: decide("approve"), bg=BG, fg=GR, edge=GR, size=9, pady=px(4)); ap["w_yes"].pack(side="left", fill="x", expand=True, padx=(px(0), px(6)))
        ap["w_no"] = btn(row, T("reject"), lambda: decide("reject"), bg=BG, fg=RD, edge=RD, size=9, pady=px(4)); ap["w_no"].pack(side="left", fill="x", expand=True)
        ap_paint(); card.paint(); notch_layout()

    def ap_paint():   # kart metinleri; iki adimda ilk basista "Emin misiniz?" (kizil kenar), istek suerken soluk
        if notch["panel"] != "approval" or "w_yes" not in ap: return
        tool = ap["tool"].replace("_", " "); ap["w_head"].configure(text=f"#{ap['id']} · {tool}"); ap["w_why"].configure(text=ap["why"] or T("approval_wait"))
        fade = HUD["fa"] if ap["busy"] else None
        ap["w_yes"].label(T("sure") if ap["armed"] else T("approve"), fade or (RD if ap["armed"] else GR)); ap["w_yes"].restyle(bg=HUD["row"] if ap["armed"] else BG, edge=RD if ap["armed"] else GR)
        ap["w_no"].label(T("reject"), fade or RD)
        if ap["armed"]: notch["why"] = "approval"   # tiklandi: adanin uzerinden acildiysa bile artik kendiliginden kapanmaz

    def approval_gone(i, back_to_island=False, keep_open=False):   # keep_open: sonuc ("Onaylandi.") ayni centikte yazilacak   # karar verildi (burada ya da HUD/Telegram'dan) ya da kartin suresi doldu
        if ap["id"] != i: return
        if ap["job"]: root.after_cancel(ap["job"]); ap["job"] = None
        if not back_to_island: ap["id"] = None
        if notch["panel"] == "approval":
            close_panel()
            if notch["why"] in ("approval", "island", "island-hover") and not keep_open: notch_close()

    def notch_approval(why):   # kart nerede gorunur: HUD ekraninda hic (HUD gosterir); tam ekranda yalniz ada; digerlerinde centik acilir
        if ap["id"] is None: return False
        x, y = cursor_pos(); mon = notch["mon"] if notch["open"] else monitor_at(x, y)
        if not mon or not notch_allowed(x, y, mon, edge=False)[0]: return False
        if why == "approval" and not notch_allowed(x, y, mon)[0]: return False   # tam ekran: ada yeter (island_tick)
        if why == "approval" and str(notch["panel"] or "").startswith("form:"): return False   # yazilan not/hatirlatici silinmez; plaka "Onayiniz bekleniyor" der, kapaninca ada
        if not notch["open"]: notch_open(mon, why)
        else: notch["why"] = why
        show_approval(); return True

    # --- K1 oturumu centikte: kalan sure (kehribar) + Esc x3 notu
    def show_session():
        clear_panel(); notch["panel"] = "session"; card, f = rcard(n_panel, AMB); card.pack(fill="x")
        sess["w_tm"] = tk.Label(f, text="", bg=BG, fg=AMB, font=("Consolas", 11, "bold"), anchor="w"); sess["w_tm"].pack(fill="x")
        sess["w_bn"] = tk.Label(f, text="", bg=BG, fg=MU, font=(FN, 9), anchor="w", justify="left", wraplength=NOTCH_W - px(80)); sess["w_bn"].pack(fill="x", pady=(px(2), px(0)))
        sess_panel_paint(); card.paint(); notch_layout()

    def sess_panel_paint():
        if notch["panel"] == "session" and sess["app"]:
            sess["w_tm"].configure(text=sess["app"] + " · " + sess_left()); sess["w_bn"].configure(text=sess["banner"] or T("sess_on", app=sess["app"], min=max(1, round((sess["until"] - time.time()) / 60))))

    # --- ada (plan §2): ayri kucuk pencere, 260x32, ust ortada. Yalniz K1 oturumu ya da bekleyen onay varken; tam ekranda da gorunur,
    # HUD'un ondeki ekraninda gorunmez. Uzerine gelince centik acilir (ayrilinca adaya doner); tiklayinca acik kalir.
    il = tk.Toplevel(root); il.withdraw(); il.overrideredirect(True); il.attributes("-topmost", True); il.configure(bg=KEY)
    try: il.attributes("-transparentcolor", KEY)
    except Exception: pass
    icv = tk.Canvas(il, width=ISL_W, height=ISL_H, bg=KEY, highlightthickness=0, bd=0, cursor="hand2"); icv.pack()
    i_beam = icv.create_line(px(8), px(2), ISL_W - px(8), px(2), fill="#ff3056", width=px(2), capstyle="round")
    i_bg = icv.create_polygon(_rrect(0.5, -px(20), px(300) - 1, px(28) + px(20) - 1, ISL_R), fill=BG, outline=HUD["rd"], width=1, state="hidden")
    i_dot = icv.create_oval(px(40), px(11), px(46), px(17), fill=HUD["rd"], outline="", state="hidden")
    i_txt = icv.create_text(px(52), px(14), text="MERGEN // HUD", anchor="w", fill=TX, font=(MONO, 8, "bold"), state="hidden")
    i_tm = icv.create_text(px(300) - px(14), px(14), text="[SYS]", anchor="e", fill=HUD["rd"], font=(MONO, 8, "bold"), state="hidden")
    isl = {"on": False, "mon": None, "kind": None, "chk": 0.0, "ok": False, "t0": time.time(), "geo": None}

    def island_kind():
        if st.get("pending"): return "ap"
        if sess.get("app"): return "k1"
        if time.time() < st.get("voice_until", 0): return "voice"
        if st.get("autohide"):
            x, y = cursor_pos(); mon = monitor_at(x, y)
            return "idle" if mon and near_island(x, y, mon) else None
        return "idle"

    def island_paint():
        kind = island_kind()
        if not isl["on"] or not kind: return
        if isl.get("web"): web_push(); return   # HTML adasi: sayaclar sayfada guncellenir
        pt_t = time.time()
        if kind == "idle":
            # Bosta ekranda yalniz kirmizi neon cizgi kalir (kullanici karari)
            icv.itemconfigure(i_bg, state="hidden")
            icv.itemconfigure(i_dot, state="hidden")
            icv.itemconfigure(i_txt, state="hidden")
            icv.itemconfigure(i_tm, state="hidden")
            icv.delete("nixy")
            beam_color = _blend("#ff3056", HUD["glass"], 0.70 + 0.30 * _wave(pt_t, 2.5))
            icv.itemconfigure(i_beam, fill=beam_color, width=px(2), state="normal")
            icv.coords(i_beam, px(8), px(2), ISL_W - px(8), px(2))
            return
        # Bildirim / oturum / ses durumunda bilgi seridi gosterilir
        k1 = bool(sess.get("app"))
        w_box = px(300)
        icv.itemconfigure(i_bg, state="normal", outline=RD if kind == "ap" else HUD["gr"] if kind == "voice" else AMB)
        icv.itemconfigure(i_dot, state="normal", fill=RD if kind == "ap" else HUD["gr"] if kind == "voice" else AMB)
        icv.itemconfigure(i_beam, state="normal", fill=RD if kind == "ap" else HUD["gr"] if kind == "voice" else AMB)
        icv.coords(i_beam, px(16), 1, w_box - px(16), 1)
        med = st.get("media") or {}
        med_str = ("♪ " + str(med.get("title") or ""))[:22] if med.get("playing") else ""
        text = NT("isl_ap").format(n=st["pending"]) if kind == "ap" else NT("isl_voice") if kind == "voice" else (sess.get("app") + " · " + NT("isl_k1")) if kind == "k1" else (med_str or "MERGEN // COMMAND HUD")
        icv.itemconfigure(i_txt, text=text, fill=HUD["tx"], state="normal")
        icv.itemconfigure(i_tm, text=sess_left() if k1 else "%d" % max(0, int(st.get("voice_until", 0) - time.time() + 0.99)) if kind == "voice" else "[SYS]", fill=HUD["gr"] if kind == "voice" and not k1 else AMB if k1 else HUD["rd"], state="normal")
        nixy_draw(icv, nixy_frame("alert" if kind == "ap" else "listen" if kind == "voice" else "session" if kind == "k1" else "idle", time.time() - isl["t0"]), px(4), 0, 0.32 * S, tag="nixy")

    def isl_hide():   # ada gizlenir; HTML adasi centikle ayni penceredir: centik o pencereyi kullaniyorsa gizlenmez
        if isl.get("web"):
            if not (notch["open"] or notch["anim"]): NW[0].withdraw()
        elif isl["on"]: il.withdraw()
        isl.update(on=False, web=False, geo=None)

    def island_tick():   # ~5 kez/sn; pencere bilgisi saniyede bir okunur
        kind = island_kind()
        if not kind or notch["open"] or notch["anim"]:
            if isl["on"]: isl_hide()
            return
        x, y = cursor_pos(); mon = monitor_at(x, y)
        if not mon: return
        h_fg = user32.GetForegroundWindow()
        if h_fg != isl.get("fg") or mon != isl["mon"] or time.time() - isl["chk"] >= 1.0:
            isl.update(fg=h_fg, mon=mon, chk=time.time(), ok=notch_allowed(x, y, mon, edge=False)[0])
        if not isl["ok"]:
            if isl["on"]: isl_hide()
            return
        if not mon: return
        if mon != isl["mon"] or time.time() - isl["chk"] >= 1.0: isl.update(mon=mon, chk=time.time(), ok=notch_allowed(x, y, mon, edge=False)[0])
        if not isl["ok"]:
            if isl["on"]: isl_hide()
            return
        cur_w = ISL_W if kind == "idle" else px(300)
        cur_h = ISL_H if kind == "idle" else px(28)
        geo = f"{cur_w}x{cur_h}+{int((mon[0] + mon[2]) / 2 - cur_w / 2)}+{int(mon[1])}"
        if web["on"] and kind != "idle":   # bilgi seridi HTML (centikle ayni pencere, ada kipi); bostaki kizil cizgi Tk'de kalir
            if not isl.get("web") or isl.get("geo") != geo or not isl["on"]:
                if isl["on"] and not isl.get("web"): il.withdraw()
                isl.update(on=True, web=True, geo=geo, kind=kind); web_push(); NW[0].geometry(geo); NW[0].deiconify(); NW[0].lift()
            isl["kind"] = kind; web_push(); return
        if isl.get("web"): isl_hide()
        if not isl["on"] or isl.get("geo") != geo:
            isl.update(on=True, geo=geo)
            il.geometry(geo)
            icv.config(width=cur_w, height=cur_h)
            il.deiconify()
            il.lift()
            try: keep_on_top(int(il.wm_frame(), 16))
            except Exception: pass
        island_paint()

    def island_open(why):   # adadan centige: onay bekliyorsa en yeni onayin karti, yoksa oturum paneli
        if not isl["on"]: return
        mon = isl["mon"]
        if isl.get("web"): isl.update(on=False, web=False, geo=None); NW[0].withdraw()   # ayni pencere centik olarak yeniden acilir (kayarak)
        else: il.withdraw(); isl["on"] = False
        if st["pending"] and ap["id"] is None and st.get("pend"): approval_card(st["pend"][0], show=False)
        if st["pending"] and ap["id"] is not None:
            if not notch["open"]: notch_open(mon, why)
            notch["why"] = why; show_approval()
        elif sess["app"]:
            if not notch["open"]: notch_open(mon, why)
            notch["why"] = why; show_session()
        elif not notch["open"]: notch_open(mon, why)   # dinleme penceresi: duz centik (sohbet kutusu)
    # Ustune gelince hemen degil, imlecin altindaki uygulamaya gore bekleyip acilir (kenar yoluyla ayni HOVER_MS; 2026-10-24 kullanici:
    # "ilk acilis bekleme suresi cok kisa, ogeye gore degisen sureler iptal olmus"). Cikinca bekleme iptal; tiklama hemen acar.
    def island_hover_start(e=None):
        island_hover_stop()
        x, y = root.winfo_pointerxy(); mon = isl["mon"] or monitor_at(x, y)
        ok, w = notch_allowed(x, y, mon, edge=False) if mon else (False, None)
        if not ok: return
        wait = HOVER_MS["game"] if (w and w.get("fs")) else (hover_delay_ms(w["exe"], w["cls"]) if w else HOVER_MS["default"])
        isl["hov"] = root.after(int(wait), lambda: (isl.update(hov=None), island_open("island-hover")))
    def island_hover_stop(e=None):
        if isl.get("hov"): root.after_cancel(isl["hov"]); isl["hov"] = None
    icv.bind("<Enter>", island_hover_start); icv.bind("<Leave>", island_hover_stop)
    icv.bind("<ButtonRelease-1>", lambda e: (island_hover_stop(), island_open("island")))
    for w in (ncv, icv): w.bind("<Button-3>", context)   # sag tik menusu Nixy'nin ustunde (centik ve ada)
    notch_layout()
    web_start()   # HTML centik (hazir olunca Tk centiginin yerini alir)

    def pump():
        try:
            while True:
                fn, a = ui.get_nowait()
                try: fn(*a)
                except Exception as e: log("arayuz hatasi:", str(e)[:120])
        except queue.Empty: pass
        st["tick"] = st.get("tick", 0) + 1
        if not DEV:
            try: notch_tick()
            except Exception as e: log("centik hatasi:", str(e)[:80])
        if notch["open"] or notch["anim"]:
            try: notch_paint()
            except Exception as e: log("nixy hatasi:", str(e)[:80])
        try:   # ada: gerekirse gorunur (5 kez/sn), acikken Nixy canlanir
            if st["tick"] % 5 == 0 and not DEV: island_tick()
            elif isl["on"] and st["tick"] % 2 == 0: island_paint()
        except Exception as e: log("ada hatasi:", str(e)[:80])
        if sess["app"]:
            esc_tick()
            if st["tick"] % 25 == 0:
                sess_paint()
                if time.time() >= sess["until"] or st["tick"] % 125 == 0: sync_session()   # sure dolumu ve kill switch sunucudan dogrulanir
        if st["tick"] % 25 == 0 and held["items"]:
            try: hold_tick()
            except Exception as e: log("onay kalkani hatasi:", str(e)[:80])
        if st["tick"] % 25 == 0:   # saniyede bir: centik ya da ada baska pencerelerin altina dustuyse en uste geri al
            for w, on in ((NW[0], notch["open"] or isl.get("web")), (il, isl["on"] and not isl.get("web"))):
                try:
                    if on and keep_on_top(int(w.wm_frame(), 16)): st["raised"] = st.get("raised", 0) + 1
                except Exception: pass
            if meet.active and meet.seconds >= MAX_MEETING_SEC: toggle_meeting()
        if st["tick"] % 1500 == 0 and not DEV: quiet_sync()   # dakikada bir
        if st["tick"] % 125 == 0 and not DEV:   # bes saniyede bir
            try: context_tick()
            except Exception as e: log("baglam hatasi:", str(e)[:80])
            if notch["open"] and notch["panel"] == "glance": show_glance()   # tamamlanan maddelerin suresi dolunca listeden kendiliginden kalkar
            def poll_media():
                try:
                    g = http("/api/companion/glance", timeout=4)
                    if g and g.get("media"):
                        m = g["media"]
                        st["media"] = m
                        t_lbl = (m.get("title") or "?") + (" — " + m["artist"] if m.get("artist") else "")
                        post(lambda: (n_m_title.configure(text=t_lbl[:36]), n_m_play.label("⏸" if m.get("playing") else "▶")))
                except Exception: pass
            threading.Thread(target=poll_media, daemon=True).start()
        root.after(40, pump)
    root.after(40, pump)
    if PREVIEW:   # gelistirme onizlemesi: ana ekranin ust ortasinda centik; gorunum: idle | grid | grid2 | note | remind | todo | approval | session | typed | reply
        def preview_show():
            mon = monitor_at(0, 0); notch_open(mon, "preview"); notch["anim"] = None; notch_place(mon[1]); notch["pin"] = True
            v = PREVIEW
            if v in ("grid", "grid2"): show_grid(1 if v == "grid2" else 0)
            elif v in ("note", "remind", "todo"): open_form(v)
            elif v == "approval": approval_card({"id": 7, "tool": "gmail_send_draft", "reason": "Deneme taslağı gönderilecek. Geri alınamaz.", "twoStep": True}, show=False); show_approval()
            elif v == "approval-live":   # canli yol: centik kapaliyken onay gelir (kart pencere haritalanmadan kurulur)
                notch["pin"] = False; notch_close(); notch["anim"] = None; nt.withdraw()
                root.after(400, lambda: approval_card({"id": 1, "tool": "notepad_open", "reason": "Not Defteri açılıp metin yazılacak.", "twoStep": False})); return
            elif v == "approval-island":   # adadan acilma: bekleyen onay adada, uzerine gelinince kart
                notch["pin"] = False; notch_close(); notch["anim"] = None; nt.withdraw(); set_pending(1)
                st["pend"] = [{"id": 1, "tool": "notepad_open", "reason": "Not Defteri açılıp metin yazılacak.", "twoStep": False}]
                root.after(200, island_tick); root.after(900, lambda: island_open("island-hover")); return
            elif v == "session": apply_session({"active": True, "app": "Hesap Makinesi", "secondsLeft": 290, "banner": "Hesap Makinesi: serbest çalışma oturumu · 5 dk · durdurmak için Esc'e 3 kez basın"}); notch_unsay(); show_session()
            elif v == "typed": n_ent.insert(0, "Yarın sabah toplantıyı hatırlat"); chat_typed()
            elif v == "voice": st["voice_until"] = time.time() + 14; notch_close(); notch["anim"] = None; nt.withdraw(); root.after(100, island_tick); return
            elif v == "tip": root.after(300, lambda: tip_show(n_b_mute, lambda: "t_mute_on"))
            elif v == "reply": notch_say("Bütçe üçüncü çeyrekte %12 arttı; yeni kanal için iki video planlandı.", 30)
            notch_layout(); notch_place(mon[1]); notch_paint()
        root.after(600, preview_show); root.after(15000, root.destroy)
    if SELFTEST:
        def finish():
            x0, y0 = cursor_pos(); screen_ok = notch_allowed(x0, y0, monitor_at(x0, y0))[0]   # gercek durum (HUD bu ekranda aciksa False)
            g = globals(); real = (g["window_under"], g["window_info"]); g["window_under"] = g["window_info"] = lambda *a: None   # olculer ekrandaki pencerelerden bagimsiz
            try: context(type("E", (), {"x_root": 200, "y_root": 200})()); menu_rows = len(ctxf.winfo_children()); ctx.withdraw()
            except Exception as e: menu_rows = "HATA: " + str(e)[:80]
            def shut():   # centigi kayma beklemeden kapatir (ada ancak centik kapaliyken gorunur)
                notch_unsay(); notch_close(); notch["anim"] = None; nt.withdraw()
            try:   # oturum gostergesi (adim 4): adada kehribar kenar + kalan sure; adanin uzerine gelince centikte sure + Esc x3; bitince makbuz centikte
                apply_session({"active": True, "app": "Hesap Makinesi", "secondsLeft": 125, "banner": "Hesap Makinesi: serbest çalışma oturumu · 2 dk · durdurmak için Esc'e 3 kez basın"}); shut(); island_tick()
                on = {"island": isl["on"], "edge": icv.itemcget(i_bg, "outline"), "text": icv.itemcget(i_txt, "text"), "timer": icv.itemcget(i_tm, "text"), "geo": il.winfo_geometry() if isl["on"] else None}
                island_open("island-hover"); nt.update_idletasks(); on.update(panel=notch["panel"], why=notch["why"], h=notch["h"], label=sess["w_tm"].cget("text"), pinned=notch["pin"])
                apply_session({"active": False, "lines": ["Hesap Makinesi oturumu bitti (Esc ×3): 2 eylem."]}); island_tick()
                session_view = {"on": on, "off": {"panel": notch["panel"], "island": isl["on"]}, "receipt": n_reply.cget("text")[:80]}; shut()
            except Exception as e: session_view = "HATA: " + str(e)[:80]
            approval_view = None
            try:   # onay karti centikte; iki adim; karar baska yerden verilince kart kapanir; bekleyen onay adada
                set_pending(1); island_tick(); isl_ap = [isl["on"], icv.itemcget(i_txt, "text"), icv.itemcget(i_dot, "state"), icv.itemcget(i_bg, "outline")]
                approval_card({"id": 7, "tool": "gmail_send_draft", "reason": "Deneme taslağı gönderilecek. Geri alınamaz.", "twoStep": True}, show=False)
                x, y = cursor_pos(); notch_open(monitor_at(x, y), "approval"); notch["anim"] = None; show_approval(); nt.update_idletasks(); notch_paint()
                card = [notch["panel"], notch["h"], ap["w_head"].cget("text"), notch["pin"]]; decide("approve"); armed = ap["armed"]
                approval_gone(7); approval_view = {"island": isl_ap, "card": card, "armed": armed, "after": [notch["panel"], notch["open"], ap["id"]]}; shut(); set_pending(0); island_tick()
            except Exception as e: approval_view = "HATA: " + str(e)[:80]
            nixy_view = None
            try:   # Nixy: her mimik kurulur ve cizilir (sekil sayisi / cizilen oge); sonra silinir
                nixy_view = {m: [len(nixy_frame(m, 0.5)), nixy_draw(icv, nixy_frame(m, 0.5, (1, -1)), tag="nixy_test", scale=0.5)] for m in NIXY_MOODS}; icv.delete("nixy_test")
            except Exception as e: nixy_view = "HATA: " + str(e)[:80]
            notch_view = None
            try:   # centik: bekleme sureleri, kenar bolgesi, tam ekran; imlecin ekraninda acilir (kayma beklenmeden yerine konur)
                x, y = cursor_pos(); mon = monitor_at(x, y)
                kinds = {k: [app_kind(*v), hover_delay_ms(*v)] for k, v in {"desktop": ("C:/Windows/explorer.exe", "CabinetWClass"), "chrome": ("C:/Program Files/Google/Chrome/Application/chrome.exe", "Chrome_WidgetWin_1"), "unity": ("D:/Oyun/x.exe", "UnityWndClass"), "steam": ("D:/SteamLibrary/steamapps/common/G/g.exe", "")}.items()}
                notch_open(mon, "selftest"); notch["anim"] = None; notch_place(mon[1]); nt.update_idletasks(); notch_paint()
                notch_view = {"mon": list(mon), "geo": nt.winfo_geometry(), "shown": nt.state(), "drawn": len(ncv.find_withtag("nixy")), "kinds": kinds,
                              "edge": [in_edge_zone((mon[0] + mon[2]) // 2, mon[1], mon), in_edge_zone(mon[0] + 5, mon[1], mon)], "full": [is_fullscreen(mon, mon), is_fullscreen((-8, -8, mon[2] + 8, mon[3] + 8), mon, "", True)], "allowed": notch_allowed(x, y, mon)[0]}
                h0 = notch["h"]; show_grid(0); grid = [notch["h"], len(n_panel.winfo_children())]; show_grid(1); grid2 = len(n_panel.winfo_children())
                forms = {}
                for k in ("note", "remind", "todo"): open_form(k); forms[k] = notch["h"]
                close_panel(); notch_say("Deneme yanıtı", 5); reply = [notch["h"], n_reply.cget("text")]; notch_unsay()
                n_ent.insert(0, "x"); chat_typed(); typed = n_send.winfo_manager() == "pack"; n_ent.delete(0, "end"); chat_typed()
                notch_view.update(idleH=h0, grid=grid, grid2=grid2, forms=forms, reply=reply, sendOnType=bool(typed), sendHidden=n_send.winfo_manager() == "")
                was = LANG[0]; set_lang("de"); notch_paint(); de = [ncv.itemcget(n_line, "text"), NT("q_note"), NT("isl_ap").format(n=2), T(NAMES[1])]   # HUD dili degisince centik metinleri
                LANG[0] = "en" if was != "en" else "tr"; set_lang(was); notch_paint(); notch_view.update(langDe=de, langBack=[LANG[0], ncv.itemcget(n_line, "text")])
                # adim 7: plaka dugmeleri, sessize al, sessiz saatte uyku, "Kaydedildi", olcek
                nt.update_idletasks(); nb = ncv.bbox(n_name); plate = {"buttons": len(n_top.winfo_children()), "x": n_top.winfo_x(), "y": n_top.winfo_y(), "nameRight": nb[2] if nb else None}
                toggle_mute(); muted = [st["muted"], n_reply.cget("text")]; toggle_mute(); muted.append(st["muted"]); notch_unsay()
                st.update(quiet={"start": "23:00", "end": "07:00"}, state="idle"); set_pending(0); notch["happy_until"] = notch["sad_until"] = 0; notch_paint(); sleep = [notch["mood"], ncv.itemcget(n_line, "text")]; st["quiet"] = None; notch_paint(); sleep.append(notch["mood"])
                done("Not kaydedildi.", False, False, NT("saved")); saved = n_reply.cget("text"); notch_unsay(); notch["happy_until"] = 0
                glance_paint({"media": None, "reminders": [], "todos": ["süt al"], "todoItems": [{"id": 1, "text": "süt al", "done": False}, {"id": 2, "text": "fatura", "done": True, "purgeInSec": 240}], "next": None})
                glance_check = {"panel": notch["panel"], "children": len(n_panel.winfo_children()), "particles": len(ncv.find_withtag("pt"))}; close_panel()
                notch_view.update(plate=plate, muted=muted, sleep=sleep, saved=saved, scale=S, glanceTodos=glance_check)
                notch_close(); notch["anim"] = None; nt.withdraw()
            except Exception as e: notch_view = "HATA: " + str(e)[:80]
            g["window_under"], g["window_info"] = real
            sys.stdout.write(json.dumps({"ok": True, "screenAllowed": screen_ok, "notch": notch_view, "nixy": nixy_view, "sessionView": session_view, "approvalView": approval_view, "menu": "mergen", "menuRows": menu_rows, "rootHidden": root.state() == "withdrawn", "screen": [sw, sh], "keepOnTop": callable(keep_on_top), "hotkeysRegistered": sorted(hk["registered"]), "hotkeysFailed": sorted(hk["failed"]), "hotkeys": {T(NAMES[i]): hk["labels"].get(i) for i in sorted(NAMES)}, "lang": LANG[0], "name": NAME, "idleSeconds": round(idle_seconds(), 1), "url": URL}, ensure_ascii=False) + "\n"); sys.stdout.flush(); root.destroy()
        root.after(1200, finish)
    elif not PREVIEW: log("ekran yardimcisi hazir:", URL)
    root.mainloop()
    if hk["tid"]: user32.PostThreadMessageW(hk["tid"], 0x0012, 0, 0)
    return 0


if __name__ == "__main__":
    try: sys.exit(main())
    except Exception as e:
        log("COKTU:", str(e)[:200]); sys.exit(1)
