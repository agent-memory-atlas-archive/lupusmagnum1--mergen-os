"""Mergen OS - yerel ekran anlama (ui-read/1). Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, K0).

Tek seferlik: argv[1] = JSON istek, stdout = tek satir JSON. Windows UI Automation (comtypes; uyandirma ortaminda kurulu,
yeni paket yok) ile pencereleri ve bir pencerenin arayuz agacini OKUR. Ekran goruntusu almaz, aga cikmaz, dosya yazmaz,
surec baslatmaz, tiklamaz, yazmaz. Tek "etkili" eylem `focus`: pencereyi one alir (odak degisir; K0 karari).
Eylemler:
  {"action": "windows"}                                  -> gorunen ust duzey pencereler
  {"action": "tree", "hwnd": 123 | null, "max": 300}     -> pencerenin arayuz ogeleri (null: one alinmis pencere)
  {"action": "focus", "hwnd": 123}                       -> pencereyi one alir
Gizlilik: parola alanlarinin degeri okunmaz; parola yoneticisi ve Windows kimlik pencereleri hic okunmaz (yalniz adi listelenir).
"""
import ctypes
import json
import sys
import time
from ctypes import wintypes

u32, k32 = ctypes.windll.user32, ctypes.windll.kernel32
u32.GetForegroundWindow.restype = wintypes.HWND
u32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
u32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
u32.IsWindowVisible.argtypes = [wintypes.HWND]
u32.IsIconic.argtypes = [wintypes.HWND]
u32.GetWindow.argtypes = [wintypes.HWND, ctypes.c_uint]
u32.GetWindow.restype = wintypes.HWND
u32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
u32.IsWindow.argtypes = [wintypes.HWND]
k32.OpenProcess.restype = wintypes.HANDLE
k32.CloseHandle.argtypes = [wintypes.HANDLE]
k32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]

# Hic okunmayan surecler (yalniz pencere adi listelenir): parola yoneticileri, Windows kimlik/izin pencereleri
PRIVATE_PROCS = {'1password.exe', 'keepass.exe', 'keepassxc.exe', 'bitwarden.exe', 'lastpass.exe', 'dashlane.exe', 'enpass.exe',
                 'nordpass.exe', 'proton pass.exe', 'credentialuibroker.exe', 'consent.exe', 'logonui.exe', 'lockapp.exe'}
CT = {50000: 'Button', 50001: 'Calendar', 50002: 'CheckBox', 50003: 'ComboBox', 50004: 'Edit', 50005: 'Hyperlink', 50006: 'Image',
      50007: 'ListItem', 50008: 'List', 50009: 'Menu', 50010: 'MenuBar', 50011: 'MenuItem', 50012: 'ProgressBar', 50013: 'RadioButton',
      50014: 'ScrollBar', 50015: 'Slider', 50016: 'Spinner', 50017: 'StatusBar', 50018: 'Tab', 50019: 'TabItem', 50020: 'Text',
      50021: 'ToolBar', 50022: 'ToolTip', 50023: 'Tree', 50024: 'TreeItem', 50025: 'Custom', 50026: 'Group', 50027: 'Thumb',
      50028: 'DataGrid', 50029: 'DataItem', 50030: 'Document', 50031: 'SplitButton', 50032: 'Window', 50033: 'Pane', 50034: 'Header',
      50035: 'HeaderItem', 50036: 'Table', 50037: 'TitleBar', 50038: 'Separator', 50039: 'SemanticZoom', 50040: 'AppBar'}
SKIP_EMPTY = {'Pane', 'Group', 'Custom', 'Separator', 'ScrollBar', 'Thumb', 'TitleBar'}
ACTIONABLE = {'Button', 'CheckBox', 'ComboBox', 'Edit', 'Hyperlink', 'ListItem', 'MenuItem', 'RadioButton', 'TabItem', 'TreeItem', 'SplitButton', 'Slider', 'DataItem', 'Document'}
UIA_ValueValuePropertyId = 30045
LIMITS = {'nodes': 400, 'name': 120, 'value': 200, 'seconds': 6.0, 'depth': 40}


def title(hwnd):
    n = u32.GetWindowTextLengthW(hwnd)
    if n <= 0:
        return ''
    buf = ctypes.create_unicode_buffer(n + 1)
    u32.GetWindowTextW(hwnd, buf, n + 1)
    return buf.value


def proc(hwnd):
    pid = wintypes.DWORD()
    u32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    h = k32.OpenProcess(0x1000, False, pid.value)
    name = ''
    if h:
        try:
            buf = ctypes.create_unicode_buffer(520)
            n = wintypes.DWORD(520)
            if k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(n)):
                name = buf.value.replace('/', '\\').split('\\')[-1]
        finally:
            k32.CloseHandle(h)
    return pid.value, name


def rect(hwnd):
    r = wintypes.RECT()
    u32.GetWindowRect(hwnd, ctypes.byref(r))
    return [r.left, r.top, r.right - r.left, r.bottom - r.top]


def cloaked(hwnd):
    # Gizlenmis (cloaked) pencere: kapatilmis Store uygulamasinin cercevesi, baska masaustundeki pencere vb. Gorunmez sayilir.
    v = ctypes.c_int(0)
    try:
        ctypes.windll.dwmapi.DwmGetWindowAttribute(wintypes.HWND(hwnd), 14, ctypes.byref(v), ctypes.sizeof(v))
    except Exception:  # noqa: BLE001
        return False
    return v.value != 0


def windows():
    out, fg = [], u32.GetForegroundWindow()
    cb_t = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def cb(hwnd, _):
        if not u32.IsWindowVisible(hwnd) or u32.GetWindow(hwnd, 4):   # GW_OWNER: sahipli acilir pencereleri atla
            return True
        t = title(hwnd)
        if not t.strip() or cloaked(hwnd) or t in ('Program Manager',):
            return True
        pid, name = proc(hwnd)
        rc = rect(hwnd)
        if rc[2] <= 1 or rc[3] <= 1:
            return True
        out.append({'hwnd': int(hwnd), 'title': t[:LIMITS['name']], 'process': name, 'pid': pid, 'active': bool(fg) and int(hwnd) == int(fg),
                    'minimized': bool(u32.IsIconic(hwnd)), 'rect': rc, 'private': name.lower() in PRIVATE_PROCS})
        return True
    u32.EnumWindows(cb_t(cb), 0)
    return {'ok': True, 'windows': out}


def uia():
    import comtypes.client  # noqa: WPS433
    comtypes.CoInitialize()
    comtypes.client.GetModule('UIAutomationCore.dll')
    from comtypes.gen.UIAutomationClient import CUIAutomation, IUIAutomation  # noqa: WPS433
    return comtypes.client.CreateObject(CUIAutomation, interface=IUIAutomation)


def tree(hwnd, limit):
    hwnd = hwnd or int(u32.GetForegroundWindow() or 0)
    if not hwnd or not u32.IsWindow(hwnd):
        return {'ok': False, 'error': 'WINDOW_NOT_FOUND'}
    pid, name = proc(hwnd)
    if name.lower() in PRIVATE_PROCS:
        return {'ok': False, 'error': 'WINDOW_PRIVATE', 'process': name}
    auto = uia()
    root = auto.ElementFromHandle(hwnd)
    walker = auto.ControlViewWalker
    nodes, start, cut = [], time.time(), False

    def add(el, depth):
        nonlocal cut
        if len(nodes) >= limit or time.time() - start > LIMITS['seconds']:
            cut = True
            return
        try:
            role = CT.get(el.CurrentControlType, 'Other')
            nm = (el.CurrentName or '').strip()
            off = bool(el.CurrentIsOffscreen)
            pw = bool(el.CurrentIsPassword)
            val = ''
            if role in ('Edit', 'ComboBox', 'Document') and not pw:
                try:
                    v = el.GetCurrentPropertyValue(UIA_ValueValuePropertyId)
                    val = str(v or '').strip() if not isinstance(v, (int, float)) else ''
                except Exception:  # noqa: BLE001
                    val = ''
            if not off and (nm or val or role in ACTIONABLE) and not (role in SKIP_EMPTY and not nm):
                r = el.CurrentBoundingRectangle
                nodes.append({'n': len(nodes) + 1, 'role': role, 'name': nm[:LIMITS['name']], 'value': ('(gizli)' if pw else val[:LIMITS['value']]),
                              'id': (el.CurrentAutomationId or '')[:60], 'enabled': bool(el.CurrentIsEnabled), 'depth': depth,
                              'rect': [r.left, r.top, r.right - r.left, r.bottom - r.top], 'actionable': role in ACTIONABLE})
        except Exception:  # noqa: BLE001
            return
        if depth >= LIMITS['depth']:
            return
        try:
            child = walker.GetFirstChildElement(el)
        except Exception:  # noqa: BLE001
            child = None
        while child is not None and not cut:
            add(child, depth + 1)
            try:
                child = walker.GetNextSiblingElement(child)
            except Exception:  # noqa: BLE001
                child = None

    add(root, 0)
    return {'ok': True, 'hwnd': hwnd, 'title': title(hwnd)[:LIMITS['name']], 'process': name, 'pid': pid, 'rect': rect(hwnd),
            'nodes': nodes, 'truncated': cut, 'ms': int((time.time() - start) * 1000)}


def focus(hwnd):
    if not hwnd or not u32.IsWindow(hwnd):
        return {'ok': False, 'error': 'WINDOW_NOT_FOUND'}
    if u32.IsIconic(hwnd):
        u32.ShowWindow(hwnd, 9)   # SW_RESTORE
    u32.keybd_event(0x12, 0, 0, 0)
    u32.keybd_event(0x12, 0, 2, 0)   # ALT: Windows on plana alma kilidini acar
    u32.SetForegroundWindow(hwnd)
    time.sleep(0.25)
    return {'ok': int(u32.GetForegroundWindow() or 0) == int(hwnd), 'hwnd': int(hwnd), 'title': title(hwnd)[:LIMITS['name']]}


def main():
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)   # gercek piksel koordinatlari (OCR bolgesi ve 3. adim)
    except Exception:  # noqa: BLE001
        pass
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:  # noqa: BLE001
        pass
    try:
        req = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
        a = req.get('action')
        hwnd = req.get('hwnd')
        hwnd = int(hwnd) if isinstance(hwnd, (int, float)) and hwnd > 0 else None
        if a == 'windows':
            res = windows()
        elif a == 'tree':
            res = tree(hwnd, max(20, min(LIMITS['nodes'], int(req.get('max') or 300))))
        elif a == 'focus':
            res = focus(hwnd)
        else:
            res = {'ok': False, 'error': 'UNKNOWN_ACTION'}
    except Exception as e:  # noqa: BLE001
        res = {'ok': False, 'error': type(e).__name__ + ': ' + str(e)[:200]}
    sys.stdout.write(json.dumps(res, ensure_ascii=False))


if __name__ == '__main__':
    main()
