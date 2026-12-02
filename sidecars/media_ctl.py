# Mergen OS - medya kumandasi (media-ctl/1). Tek seferlik calisir: argv[1] = JSON istek, stdout = tek satir JSON yanit.
# PowerShell YOK. Uc yol:
#   1) Windows medya oturumu (SMTC): calan parcayi okur, oynat/duraklat/sonraki/onceki/durdur ve ileri-geri sarma. Spotify, Deezer,
#      tarayicidaki YouTube / YouTube Music / Dailymotion gibi oturum bildiren her uygulamada gecerlidir.
#   2) Medya tuslari (SendInput): oturum yoksa ya da paket yuklu degilse yedek yol; ana ses ac/kis/sessiz.
#   3) Uygulama basina ses ve ana ses duzeyi (pycaw).
#   4) Ses cikisi: etkin cikis aygitlarini listeler, varsayilan aygiti degistirir ("kulakliga gec"). Aygit yalniz LISTEDEKI adlardan secilir.
# Ag yok, dosya yazimi yok, baska surec baslatmaz. Yalniz medya ve ses; baska tus gonderilmez.
import sys, json, ctypes, asyncio

VK = {"toggle": 0xB3, "play": 0xB3, "pause": 0xB3, "next": 0xB0, "previous": 0xB1, "stop": 0xB2, "volume_up": 0xAF, "volume_down": 0xAE, "mute": 0xAD}
TICKS = 10_000_000  # saniyede 100 ns'lik adim


def key(vk, times=1):
    user32 = ctypes.windll.user32
    for _ in range(max(1, min(50, int(times)))):
        user32.keybd_event(vk, 0, 1, 0); user32.keybd_event(vk, 0, 3, 0)  # KEYEVENTF_EXTENDEDKEY, sonra KEYUP


def secs(td):
    try: return round(td.total_seconds(), 1)
    except Exception: return None


async def sessions():
    from winrt.windows.media.control import GlobalSystemMediaTransportControlsSessionManager as M
    mgr = await M.request_async(); cur = mgr.get_current_session(); cur_id = cur.source_app_user_model_id if cur else None
    return [s for s in mgr.get_sessions()], cur_id


async def describe(s, cur_id):
    info = s.get_playback_info(); tl = s.get_timeline_properties(); st = int(info.playback_status) if info else 0
    try: p = await s.try_get_media_properties_async()
    except Exception: p = None
    app = s.source_app_user_model_id or ""
    return {"app": app, "current": app == cur_id, "playing": st == 4, "status": {0: "closed", 1: "opened", 2: "changing", 3: "stopped", 4: "playing", 5: "paused"}.get(st, "unknown"),
            "title": (p.title if p else "") or "", "artist": (p.artist if p else "") or "", "album": (p.album_title if p else "") or "",
            "positionSec": secs(tl.position) if tl else None, "durationSec": secs(tl.end_time) if tl else None,
            "canSeek": bool(info and info.controls and info.controls.is_playback_position_enabled)}


def pick(items, raw, app):
    # app verilmisse adinda gecen ilk oturum; yoksa calan, o da yoksa Windows'un "gecerli" dedigi oturum
    pairs = list(zip(items, raw))
    if app:
        a = str(app).lower(); hit = [x for x in pairs if a in x[0]["app"].lower()]
        return hit[0] if hit else (None, None)
    for want in (lambda d: d["playing"] and d["current"], lambda d: d["playing"], lambda d: d["current"], lambda d: True):
        hit = [x for x in pairs if want(x[0])]
        if hit: return hit[0]
    return (None, None)


async def smtc(req):
    raw, cur_id = await sessions(); items = [await describe(s, cur_id) for s in raw]; act = req.get("action")
    if act == "now": return {"ok": True, "sessions": items, "via": "session"}
    d, s = pick(items, raw, req.get("app"))
    if act == "hold":   # calan her seyi duraklat; hangilerinin duraklatildigini bildir (release ile geri acilir)
        held = []
        for it, ss in zip(items, raw):
            if it["playing"] and await ss.try_pause_async(): held.append(it["app"])
        return {"ok": True, "held": held, "via": "session"}
    if act == "release":
        want = set(req.get("apps") or []); done = []
        for it, ss in zip(items, raw):
            if it["app"] in want and not it["playing"] and await ss.try_play_async(): done.append(it["app"])
        return {"ok": True, "released": done, "via": "session"}
    if s is None: return None   # oturum yok: cagiran medya tusuna duser
    if act in ("seek", "seek_to"):
        if not d["canSeek"]: return {"ok": False, "code": "SEEK_UNSUPPORTED", "app": d["app"], "via": "session"}
        tl = s.get_timeline_properties(); pos = tl.position.total_seconds(); end = tl.end_time.total_seconds()
        if act == "seek" and d["playing"]:
            try:
                import datetime; pos += max(0.0, (datetime.datetime.now(datetime.timezone.utc) - tl.last_updated_time).total_seconds())   # konum son bildirimden beri ilerledi
            except Exception: pass
        target = float(req.get("seconds") or 0) if act == "seek_to" else pos + float(req.get("seconds") or 0)
        target = max(0.0, min(target, end - 1 if end > 1 else target))
        ok = await s.try_change_playback_position_async(int(target * TICKS))
        return {"ok": bool(ok), "code": None if ok else "SEEK_REFUSED", "app": d["app"], "positionSec": round(target, 1), "via": "session"}
    fn = {"toggle": s.try_toggle_play_pause_async, "play": s.try_play_async, "pause": s.try_pause_async, "next": s.try_skip_next_async, "previous": s.try_skip_previous_async, "stop": s.try_stop_async}.get(act)
    if not fn: return None
    ok = await fn()
    return {"ok": bool(ok), "code": None if ok else "REFUSED", "app": d["app"], "title": d["title"], "artist": d["artist"], "via": "session"}


def volume(req):
    from pycaw.pycaw import AudioUtilities
    act = req.get("action"); level = max(0.0, min(1.0, float(req.get("level", 50)) / 100.0))
    if act == "volume_set":
        dev = AudioUtilities.GetSpeakers(); ep = getattr(dev, "EndpointVolume", None)
        if ep is None:
            from ctypes import cast, POINTER; from comtypes import CLSCTX_ALL; from pycaw.pycaw import IAudioEndpointVolume
            ep = cast(dev.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None), POINTER(IAudioEndpointVolume))
        ep.SetMasterVolumeLevelScalar(level, None); return {"ok": True, "level": round(level * 100), "via": "mixer"}
    rows = []
    for s in AudioUtilities.GetAllSessions():
        name = s.Process.name() if s.Process else "system"
        rows.append((name, s.SimpleAudioVolume))
    if act == "volume_list": return {"ok": True, "apps": [{"app": n, "level": round(v.GetMasterVolume() * 100), "muted": bool(v.GetMute())} for n, v in rows], "via": "mixer"}
    a = str(req.get("app") or "").lower(); hit = [(n, v) for n, v in rows if a and a in n.lower()]
    if not hit: return {"ok": False, "code": "APP_NOT_PLAYING_AUDIO", "apps": sorted({n for n, _ in rows}), "via": "mixer"}
    for n, v in hit:
        if act == "app_mute": v.SetMute(1 if req.get("mute", True) else 0, None)
        else: v.SetMasterVolume(level, None)
    return {"ok": True, "apps": sorted({n for n, _ in hit}), "level": None if act == "app_mute" else round(level * 100), "via": "mixer"}


def outputs(req):
    from pycaw.pycaw import AudioUtilities
    from pycaw.constants import EDataFlow, DEVICE_STATE, ERole
    devs = [d for d in AudioUtilities.GetAllDevices(EDataFlow.eRender.value, DEVICE_STATE.ACTIVE.value) if d is not None]
    cur = AudioUtilities.GetSpeakers(); cur_id = getattr(cur, "id", None)
    if cur_id is None:
        try: cur_id = cur.GetId()
        except Exception: cur_id = None
    rows = [{"name": str(d.FriendlyName or ""), "default": d.id == cur_id} for d in devs]
    if req.get("action") == "output_list": return {"ok": True, "devices": rows, "via": "mixer"}
    want = str(req.get("device") or "").strip().casefold()
    hit = [d for d in devs if want and want in str(d.FriendlyName or "").casefold()]
    exact = [d for d in hit if str(d.FriendlyName or "").casefold() == want]
    if len(exact) == 1: hit = exact
    if not hit: return {"ok": False, "code": "OUTPUT_NOT_FOUND", "devices": rows, "via": "mixer"}
    if len(hit) > 1: return {"ok": False, "code": "OUTPUT_AMBIGUOUS", "devices": [{"name": str(d.FriendlyName or ""), "default": d.id == cur_id} for d in hit], "via": "mixer"}
    if hit[0].id == cur_id: return {"ok": True, "device": str(hit[0].FriendlyName or ""), "already": True, "via": "mixer"}
    AudioUtilities.SetDefaultDevice(hit[0].id, [ERole.eConsole, ERole.eMultimedia, ERole.eCommunications])
    now = AudioUtilities.GetSpeakers(); now_id = getattr(now, "id", None)
    return {"ok": now_id is None or now_id == hit[0].id, "code": None if now_id is None or now_id == hit[0].id else "OUTPUT_REFUSED", "device": str(hit[0].FriendlyName or ""), "via": "mixer"}


def main():
    try: req = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
    except Exception: req = {}
    act = req.get("action")
    try:
        if act in ("volume_up", "volume_down", "mute"): key(VK[act], req.get("times", 5 if act != "mute" else 1)); out = {"ok": True, "via": "key"}
        elif act in ("volume_set", "volume_list", "app_volume", "app_mute"): out = volume(req)
        elif act in ("output_list", "output_set"): out = outputs(req)
        elif act in ("now", "toggle", "play", "pause", "next", "previous", "stop", "seek", "seek_to", "hold", "release"):
            try: out = asyncio.run(smtc(req))
            except ImportError: out = None if act in VK else {"ok": False, "code": "SESSION_API_MISSING"}
            if out is None:
                if act in VK and not req.get("app"): key(VK[act]); out = {"ok": True, "via": "key", "note": "medya oturumu yok; medya tusu gonderildi"}
                else: out = {"ok": False, "code": "NO_MEDIA_SESSION"}
        else: out = {"ok": False, "code": "UNKNOWN_ACTION"}
    except Exception as e:
        out = {"ok": False, "code": "MEDIA_FAILED", "error": str(e)[:200]}
    sys.stdout.write(json.dumps(out, ensure_ascii=False)); sys.stdout.flush()


if __name__ == "__main__":
    main()
