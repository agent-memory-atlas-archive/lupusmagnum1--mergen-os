"""Mergen OS - arayuz ogesiyle eylem (ui-act/1). Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, 3. adim).

Tek seferlik: argv[1] = JSON istek, stdout = tek satir JSON. Izin ve onay karari Node tarafindadir (services/operator/ui-act.js);
bu betik yalniz verilen penceredeki verilen ogeyi bulur ve tek bir eylem yapar:
  {"action": "click", "hwnd": 1, "el": {"name": "...", "role": "Button", "id": "...", "rect": [x, y, w, h]}}
  {"action": "type",  "hwnd": 1, "el": {...}, "text": "...", "enter": false}
Oge, pencerenin agacinda ad + rol (+ otomasyon kimligi) ile yeniden bulunur; birden coksa verilen konuma en yakini secilir.
Tiklama once UI Automation desenleriyle (Invoke / Toggle / SelectionItem / ExpandCollapse), olmazsa ogenin ortasina fare tiklamasi.
Yazma: oge odaklanir, metin Unicode tus olaylariyla yazilir; Enter yalniz "enter": true ise. Ag yok, dosya yok, surec baslatmaz.
Parola alanina yazmaz; parola yoneticisi / Windows kimlik pencerelerinde calismaz.
"""
import ctypes
import json
import sys
import time
from ctypes import wintypes

import os  # noqa: E402
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # -I kipinde betik klasoru yola eklenmez
import ui_read as R  # noqa: E402  (ayni klasordeki okuyucu: pencere, surec ve UIA yardimcilari)

u32 = ctypes.windll.user32
ULONG_PTR = ctypes.c_size_t


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [('wVk', wintypes.WORD), ('wScan', wintypes.WORD), ('dwFlags', wintypes.DWORD), ('time', wintypes.DWORD), ('dwExtraInfo', ULONG_PTR)]


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [('dx', wintypes.LONG), ('dy', wintypes.LONG), ('mouseData', wintypes.DWORD), ('dwFlags', wintypes.DWORD), ('time', wintypes.DWORD), ('dwExtraInfo', ULONG_PTR)]


class _U(ctypes.Union):
    _fields_ = [('ki', KEYBDINPUT), ('mi', MOUSEINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [('type', wintypes.DWORD), ('u', _U)]


TEXT_MAX = 2000
KEY_DELAY = 0.035   # tus basina saniye (12 ms karakter dusurdu, 20 ms temiz; pay birakildi); 2000 karakter ~75 sn
P_INVOKE, P_VALUE, P_EXPAND, P_SELITEM, P_TOGGLE = 10000, 10002, 10005, 10010, 10015


def send(inputs):
    arr = (INPUT * len(inputs))(*inputs)
    return u32.SendInput(len(inputs), arr, ctypes.sizeof(INPUT))


def key_unicode(ch):
    down = INPUT(type=1, u=_U(ki=KEYBDINPUT(0, ord(ch), 0x0004, 0, 0)))
    up = INPUT(type=1, u=_U(ki=KEYBDINPUT(0, ord(ch), 0x0004 | 0x0002, 0, 0)))
    return [down, up]


def key_vk(vk):
    return [INPUT(type=1, u=_U(ki=KEYBDINPUT(vk, 0, 0, 0, 0))), INPUT(type=1, u=_U(ki=KEYBDINPUT(vk, 0, 0x0002, 0, 0)))]


def click_at(x, y):
    u32.SetCursorPos(int(x), int(y))
    time.sleep(0.05)
    send([INPUT(type=0, u=_U(mi=MOUSEINPUT(0, 0, 0, 0x0002, 0, 0))), INPUT(type=0, u=_U(mi=MOUSEINPUT(0, 0, 0, 0x0004, 0, 0)))])


def find(auto, hwnd, want):
    root = auto.ElementFromHandle(hwnd)
    walker = auto.ControlViewWalker
    name, role, aid, rc = want.get('name') or '', want.get('role') or '', want.get('id') or '', want.get('rect') or None
    found, start, seen = [], time.time(), [0]

    def walk(el, depth):
        if seen[0] > 3000 or time.time() - start > 8 or depth > R.LIMITS['depth']:
            return
        seen[0] += 1
        try:
            r = R.CT.get(el.CurrentControlType, 'Other')
            n = (el.CurrentName or '').strip()
            if n == name and (not role or r == role) and (not aid or (el.CurrentAutomationId or '') == aid) and not el.CurrentIsOffscreen:
                b = el.CurrentBoundingRectangle
                found.append((el, [b.left, b.top, b.right - b.left, b.bottom - b.top]))
        except Exception:  # noqa: BLE001
            return
        try:
            c = walker.GetFirstChildElement(el)
        except Exception:  # noqa: BLE001
            c = None
        while c is not None:
            walk(c, depth + 1)
            try:
                c = walker.GetNextSiblingElement(c)
            except Exception:  # noqa: BLE001
                c = None
    walk(root, 0)
    if not found:
        return None, None
    if rc and len(found) > 1:
        cx, cy = rc[0] + rc[2] / 2, rc[1] + rc[3] / 2
        found.sort(key=lambda f: (f[1][0] + f[1][2] / 2 - cx) ** 2 + (f[1][1] + f[1][3] / 2 - cy) ** 2)
    return found[0]


def collect_elements(auto, hwnd):
    root = auto.ElementFromHandle(hwnd)
    walker = auto.ControlViewWalker
    elements = {}
    seen = [0]
    start = time.time()

    def walk(el, depth):
        if seen[0] > 3000 or time.time() - start > 8 or depth > R.LIMITS['depth']:
            return
        seen[0] += 1
        try:
            n = (el.CurrentName or '').strip()
            if n and not el.CurrentIsOffscreen:
                b = el.CurrentBoundingRectangle
                rc = [b.left, b.top, b.right - b.left, b.bottom - b.top]
                if n not in elements:
                    elements[n] = []
                elements[n].append((el, rc))
        except Exception:  # noqa: BLE001
            return
        try:
            c = walker.GetFirstChildElement(el)
        except Exception:  # noqa: BLE001
            c = None
        while c is not None:
            walk(c, depth + 1)
            try:
                c = walker.GetNextSiblingElement(c)
            except Exception:  # noqa: BLE001
                c = None

    walk(root, 0)
    return elements


def pattern(el, pid, iface):
    try:
        p = el.GetCurrentPattern(pid)
        return p.QueryInterface(iface) if p else None
    except Exception:  # noqa: BLE001
        return None


def act(req):
    hwnd = req.get('hwnd')
    hwnd = int(hwnd) if isinstance(hwnd, (int, float)) and hwnd > 0 else 0
    if not hwnd or not R.u32.IsWindow(hwnd):
        return {'ok': False, 'error': 'WINDOW_NOT_FOUND'}
    _, pname = R.proc(hwnd)
    if pname.lower() in R.PRIVATE_PROCS:
        return {'ok': False, 'error': 'WINDOW_PRIVATE'}
    auto = R.uia()
    from comtypes.gen import UIAutomationClient as U  # noqa: WPS433
    focus = R.focus(hwnd)
    a = req.get('action')
    if a == 'click_sequence':
        raw_targets = req.get('targets')
        if not isinstance(raw_targets, list) or not raw_targets:
            return {'ok': False, 'error': 'NO_TARGETS', 'clicked': 0, 'errors': ['NO_TARGETS']}
        targets = [(t if isinstance(t, (str, dict)) else str(t)) for t in raw_targets if t is not None]
        if not targets:
            return {'ok': False, 'error': 'NO_TARGETS', 'clicked': 0, 'errors': ['NO_TARGETS']}
        all_els = collect_elements(auto, hwnd)
        clicked = 0
        errors = []
        for t in targets:
            t_name = (t if isinstance(t, str) else ((t.get('name') or '') if isinstance(t, dict) else str(t))).strip()
            if not t_name:
                errors.append('EMPTY_TARGET')
                continue
            matches = all_els.get(t_name)
            if not matches:
                t_lower = t_name.lower()
                for k, v in all_els.items():
                    if k.lower() == t_lower:
                        matches = v
                        break
            if not matches:
                fallback_el, fallback_rc = find(auto, hwnd, {'name': t_name})
                if fallback_el is not None:
                    matches = [(fallback_el, fallback_rc)]
            if not matches:
                errors.append(f'NOT_FOUND: {t_name}')
                continue
            el, rc = matches[0]
            if not el.CurrentIsEnabled:
                errors.append(f'DISABLED: {t_name}')
                continue
            clicked_ok = False
            for pid, iface, call in ((P_INVOKE, U.IUIAutomationInvokePattern, 'Invoke'), (P_TOGGLE, U.IUIAutomationTogglePattern, 'Toggle'),
                                     (P_SELITEM, U.IUIAutomationSelectionItemPattern, 'Select'), (P_EXPAND, U.IUIAutomationExpandCollapsePattern, 'Expand')):
                p = pattern(el, pid, iface)
                if p is not None:
                    try:
                        getattr(p, call)()
                        clicked_ok = True
                        break
                    except Exception:  # noqa: BLE001
                        pass
            if not clicked_ok and rc and rc[2] > 0 and rc[3] > 0:
                click_at(rc[0] + rc[2] / 2, rc[1] + rc[3] / 2)
                clicked_ok = True
            if clicked_ok:
                clicked += 1
                time.sleep(0.04)
            else:
                errors.append(f'NOT_CLICKABLE: {t_name}')
        ok = (len(errors) == 0 and clicked == len(targets))
        return {'ok': ok, 'clicked': clicked, 'errors': errors, 'focused': focus.get('ok')}

    el, rc = find(auto, hwnd, req.get('el') or {})
    if el is None:
        return {'ok': False, 'error': 'ELEMENT_NOT_FOUND'}
    if not el.CurrentIsEnabled:
        return {'ok': False, 'error': 'ELEMENT_DISABLED'}
    if a == 'click':
        for pid, iface, call in ((P_INVOKE, U.IUIAutomationInvokePattern, 'Invoke'), (P_TOGGLE, U.IUIAutomationTogglePattern, 'Toggle'),
                                 (P_SELITEM, U.IUIAutomationSelectionItemPattern, 'Select'), (P_EXPAND, U.IUIAutomationExpandCollapsePattern, 'Expand')):
            p = pattern(el, pid, iface)
            if p is not None:
                try:
                    getattr(p, call)()
                    return {'ok': True, 'method': call.lower(), 'rect': rc, 'focused': focus.get('ok')}
                except Exception:  # noqa: BLE001
                    pass
        if rc[2] > 0 and rc[3] > 0:
            click_at(rc[0] + rc[2] / 2, rc[1] + rc[3] / 2)
            return {'ok': True, 'method': 'mouse', 'rect': rc, 'focused': focus.get('ok')}
        return {'ok': False, 'error': 'ELEMENT_NOT_CLICKABLE'}
    if a == 'type':
        if el.CurrentIsPassword:
            return {'ok': False, 'error': 'PASSWORD_FIELD'}
        text = str(req.get('text') or '')[:TEXT_MAX]
        try:
            el.SetFocus()
        except Exception:  # noqa: BLE001
            if rc[2] > 0 and rc[3] > 0:
                click_at(rc[0] + rc[2] / 2, rc[1] + rc[3] / 2)
        time.sleep(0.1)
        seq = []
        for ch in text:
            if ch == '\n':
                seq += key_vk(0x0D) if req.get('enter') else key_unicode(' ')
            elif ch == '\b':   # gercek Backspace tusu (deneme motoru yazdigi metni geri siler; 2026-10-19)
                seq += key_vk(0x08)
            elif ord(ch) < 0x10000:
                seq += key_unicode(ch)
        if req.get('enter'):
            seq += key_vk(0x0D)
        # Canli deneme 2026-11-09: 200'luk toplu SendInput'ta Windows 11 Not Defteri ilk birkac karakterden sonrasini
        # son karakterle doldurdu ("ABC abc eeeeeeeeeee"). Her tus (bas+birak) ayri gonderilir, araya kisa bekleme.
        for i in range(0, len(seq), 2):
            send(seq[i:i + 2])
            time.sleep(KEY_DELAY)
        return {'ok': True, 'method': 'keys', 'chars': len(text), 'enter': bool(req.get('enter')), 'focused': focus.get('ok')}
    return {'ok': False, 'error': 'UNKNOWN_ACTION'}


def main():
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:  # noqa: BLE001
        pass
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:  # noqa: BLE001
        pass
    try:
        res = act(json.loads(sys.argv[1]) if len(sys.argv) > 1 else {})
    except Exception as e:  # noqa: BLE001
        res = {'ok': False, 'error': type(e).__name__ + ': ' + str(e)[:200]}
    sys.stdout.write(json.dumps(res, ensure_ascii=False))


if __name__ == '__main__':
    main()
