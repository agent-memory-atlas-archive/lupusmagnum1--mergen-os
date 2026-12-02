# Mergen OS - Geri Donusum Kutusu'na atma (files/1, tam yetki 4. adim, K3). Kalici silme YOK.
# Girdi: tek JSON arguman {"path": "..."}. Cikti: tek satir JSON {"ok": true} ya da {"ok": false, "code": ..., "error": ...}.
# - Yalniz yerel sabit diskte (DRIVE_FIXED) calisir: cikarilabilir/ag surucusunde Windows Geri Donusum Kutusu kullanmaz, dosya kalici silinirdi.
# - SHFileOperationW + FOF_ALLOWUNDO. FOF_WANTNUKEWARNING: dosya kutuya sigmazsa Windows kullaniciya sorar (sessiz kalici silme olmaz).
# - Yalniz standart kutuphane (ctypes); PowerShell yok. Izin ve yasak liste denetimi Node tarafinda (services/operator/files.js) yapilir.
import ctypes
import json
import os
import sys
from ctypes import wintypes

sys.stdout.reconfigure(encoding="utf-8")

FO_DELETE = 3
FOF_SILENT = 0x0004
FOF_NOCONFIRMATION = 0x0010
FOF_ALLOWUNDO = 0x0040
FOF_NOERRORUI = 0x0400
FOF_WANTNUKEWARNING = 0x4000
DRIVE_FIXED = 3


class SHFILEOPSTRUCTW(ctypes.Structure):
    _fields_ = [
        ("hwnd", wintypes.HWND),
        ("wFunc", wintypes.UINT),
        ("pFrom", wintypes.LPCWSTR),
        ("pTo", wintypes.LPCWSTR),
        ("fFlags", ctypes.c_ushort),
        ("fAnyOperationsAborted", wintypes.BOOL),
        ("hNameMappings", ctypes.c_void_p),
        ("lpszProgressTitle", wintypes.LPCWSTR),
    ]


def out(obj):
    print(json.dumps(obj, ensure_ascii=False))
    sys.exit(0)


def main():
    try:
        req = json.loads(sys.argv[1])
        p = os.path.abspath(str(req.get("path") or ""))
    except Exception as e:
        out({"ok": False, "code": "RECYCLE_BAD_REQUEST", "error": str(e)[:200]})
    if not p or not os.path.isabs(p) or p.startswith("\\\\"):
        out({"ok": False, "code": "RECYCLE_PATH_INVALID"})
    if not os.path.lexists(p):
        out({"ok": False, "code": "FILE_NOT_FOUND"})
    drive = os.path.splitdrive(p)[0]
    if not drive or ctypes.windll.kernel32.GetDriveTypeW(drive + "\\") != DRIVE_FIXED:
        out({"ok": False, "code": "RECYCLE_DRIVE_NOT_FIXED", "error": "Geri Donusum Kutusu yalniz yerel sabit diskte guvenli."})
    op = SHFILEOPSTRUCTW()
    op.hwnd = None
    op.wFunc = FO_DELETE
    op.pFrom = p + "\0"   # cift sifir sonlu liste (ctypes ikinci sifiri ekler)
    op.pTo = None
    op.fFlags = FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING | FOF_SILENT | FOF_NOERRORUI
    rc = ctypes.windll.shell32.SHFileOperationW(ctypes.byref(op))
    if rc != 0 or op.fAnyOperationsAborted:
        out({"ok": False, "code": "RECYCLE_FAILED", "error": "SHFileOperation rc=%d aborted=%d" % (rc, int(bool(op.fAnyOperationsAborted)))})
    out({"ok": True})


if __name__ == "__main__":
    main()
