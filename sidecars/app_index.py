"""Mergen OS - kurulu uygulama dizini (apps/1). Yalniz OKUR.

Windows'un "Uygulamalar" klasorunu (shell:AppsFolder) okur: Baslat menusundeki masaustu programlari ve Store (MSIX)
uygulamalari ayni listede gelir. Her oge icin gorunen ad ve uygulama kimligi (AppUserModelID ya da program yolu) doner.
Acma isi Node tarafindadir (explorer.exe shell:AppsFolder\\<kimlik>); bu betik hicbir sey baslatmaz, yazmaz, aga cikmaz.
Kullanim: python app_index.py  -> stdout: {"ok": true, "apps": [{"name": "...", "id": "..."}]}
Bagimlilik: comtypes (uyandirma ortaminda pycaw ile kurulu). Yeni paket yok.
"""
import json
import sys


def main():
    try:
        sys.stdout.reconfigure(encoding='utf-8')  # -I ile PYTHONIOENCODING yok sayilir
    except Exception:  # noqa: BLE001
        pass
    try:
        import comtypes.client  # noqa: WPS433
        comtypes.CoInitialize()
        shell = comtypes.client.CreateObject('Shell.Application', dynamic=True)
        folder = shell.NameSpace('shell:AppsFolder')
        if folder is None:
            raise RuntimeError('AppsFolder acilamadi')
        apps, seen = [], set()
        for item in folder.Items():
            name = str(item.Name or '').strip()
            app_id = str(item.Path or '').strip()
            if not name or not app_id or len(name) > 120 or len(app_id) > 400:
                continue
            key = (name.lower(), app_id.lower())
            if key in seen:
                continue
            seen.add(key)
            apps.append({'name': name, 'id': app_id})
        apps.sort(key=lambda a: a['name'].lower())
        sys.stdout.write(json.dumps({'ok': True, 'apps': apps}, ensure_ascii=False))
    except Exception as e:  # noqa: BLE001
        sys.stdout.write(json.dumps({'ok': False, 'error': type(e).__name__ + ': ' + str(e)[:200]}))


if __name__ == '__main__':
    main()
