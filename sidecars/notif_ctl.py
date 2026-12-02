# Mergen OS - Windows bildirimlerini okuma (notif-ctl/1). Tek seferlik: argv[1] = JSON istek {limit}, stdout = tek satir JSON.
# YALNIZ OKUR: bildirim silmez, kapatmaz, yanitlamaz, tiklamaz. Erisim izni ISTEMEZ (izin penceresi acmaz); izin yoksa acik hata doner.
# Ag yok, dosya yok, baska surec baslatmaz. Bildirim metni DIS ICERIKTIR; suzme ve gizleme Node tarafinda (services/operator/notifications.js).
import sys, json, asyncio
from datetime import timezone

MAX_ITEMS, MAX_TEXT = 40, 400


def clip(s):
    return str(s or "").replace("\r", " ").replace("\n", " ").strip()[:MAX_TEXT]


async def read(limit):
    try:
        from winrt.windows.ui.notifications.management import UserNotificationListener, UserNotificationListenerAccessStatus
        from winrt.windows.ui.notifications import NotificationKinds
    except Exception:
        return {"ok": False, "code": "NOTIF_API_MISSING"}
    lis = UserNotificationListener.current
    if lis.get_access_status() != UserNotificationListenerAccessStatus.ALLOWED:
        return {"ok": False, "code": "NOTIF_ACCESS_DENIED"}
    items = []
    for n in await lis.get_notifications_async(NotificationKinds.TOAST):
        try: app = clip(n.app_info.display_info.display_name)
        except Exception: app = ""
        texts = []
        try:
            b = n.notification.visual.get_binding("ToastGeneric")
            if b is not None: texts = [clip(t.text) for t in b.get_text_elements()]
        except Exception: texts = []
        texts = [t for t in texts if t]
        try: at = n.creation_time.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")   # UTC; yerel saate Node cevirir
        except Exception: at = ""
        items.append({"app": app, "title": texts[0] if texts else "", "body": " ".join(texts[1:])[:MAX_TEXT], "at": at})
    items.sort(key=lambda x: x["at"], reverse=True)
    return {"ok": True, "total": len(items), "items": items[:limit]}


def main():
    try:
        req = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
        limit = min(MAX_ITEMS, max(1, int(req.get("limit") or 10)))
        out = asyncio.run(read(limit))
    except Exception as e:
        out = {"ok": False, "code": "NOTIF_FAILED", "error": str(e)[:200]}
    sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False).encode("utf-8")); sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
