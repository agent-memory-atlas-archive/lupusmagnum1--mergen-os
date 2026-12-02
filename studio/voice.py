"""Mergen Voice — Mergen'in TEK etkin yerel ses saglayicisi: Kokoro-82M (Apache-2.0, tamamen yerel).
Diller ve sesler config/kokoro-manifest.json icindeki `locales` tablosundan gelir: her dil icin TEK resmi ses; ses karisimi,
capraz dil ses kullanimi ve ses klonlama YOKTUR. Tabloda olmayan dil (tr, ar, ru, ko dahil) reddedilir: VOICE_LOCALE_NOT_SUPPORTED.
Politika karari B (2026-10-04) geregi edge-tts yedegi KAPALIDIR; hicbir kosulda buluta veya baska saglayiciya dusulmez.
Model dosyalari kullanilmadan once config/kokoro-manifest.json icindeki boyut + SHA-256 ile dogrulanir; uyusmazsa model yuklenmez.
- Kutuphane olarak: synth(text, locale, context=..., voice=None) -> (float32 numpy, 24000)
- Sunucu olarak: python voice.py serve  -> 127.0.0.1:8769  GET /health (JSON), POST /tts {"text","locale","context","voice"?} -> audio/wav
"""
import hashlib, io, json, os, re, sys, threading, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
KDIR = os.environ.get("KOKORO_DIR", os.path.join(os.environ.get("MERGEN_HOME", r"E:\MERGEN"), "skills", "studio", "kokoro"))
MANIFEST = os.environ.get("KOKORO_MANIFEST", os.path.join(HERE, "..", "config", "kokoro-manifest.json"))
SPEED = float(os.environ.get("MERGEN_VOICE_SPEED", "1.05"))
SR = 24000
MAX_CHARS = 1500
_k, _lock = None, threading.Lock()
ALIASES = {"en": "en-US", "pt": "pt-BR", "zh": "zh-CN"}
# Izinli baglamlar (voice-policy/3). Liste disi her baglam (baglamsiz cagri dahil) sentezden ONCE reddedilir.
CONTEXTS = {"explicit_user_hud_preview": 1500, "assistant_explicit_voice_reply": 1500, "approved_video_canary": 1500, "approved_video_render": 1500, "approved_local_upload_preparation": 1500}
VIDEO_CONTEXTS = ("approved_video_canary", "approved_video_render", "approved_local_upload_preparation")
_verified, _manifest = None, {}


def verify_model():
    """Manifestteki her dosya icin boyut + SHA-256 dogrular. Sonuc surec boyunca onbellekte tutulur."""
    global _verified, _manifest
    if _verified is None:
        try:
            with open(MANIFEST, encoding="utf-8") as fh: m = json.load(fh)
            files = m.get("files") or []
            ok = len(files) >= 2
            for f in files:
                p = os.path.join(KDIR, os.path.basename(f["name"]))
                if not ok or os.path.getsize(p) != int(f["bytes"]): ok = False; break
                h = hashlib.sha256()
                with open(p, "rb") as fh:
                    for b in iter(lambda: fh.read(1 << 20), b""): h.update(b)
                if h.hexdigest().lower() != str(f["sha256"]).lower(): ok = False; break
            _verified, _manifest = ok, m
        except Exception:
            _verified = False
    return _verified


def kokoro():
    global _k
    if _k is None:
        if not verify_model(): raise RuntimeError("VOICE_MODEL_UNVERIFIED")
        from kokoro_onnx import Kokoro
        _k = Kokoro(os.path.join(KDIR, "kokoro-v1.0.onnx"), os.path.join(KDIR, "voices-v1.0.bin"))
    return _k


def locales():
    """Manifestteki dil -> {lang, voice} tablosu. Manifest dogrulanamiyorsa bos (her dil reddedilir)."""
    return (_manifest.get("locales") or {}) if verify_model() else {}


def resolve(locale, voice=None):
    """Dil + ses uyumu. Bilinmeyen dil -> VOICE_LOCALE_NOT_SUPPORTED; tablodaki sesten farkli ses -> KOKORO_VOICE_LOCALE_MISMATCH."""
    loc = ALIASES.get(locale, locale) if isinstance(locale, str) else None
    row = locales().get(loc) if loc else None
    if not row: raise RuntimeError("VOICE_LOCALE_NOT_SUPPORTED")
    if voice is not None and voice != row["voice"]: raise RuntimeError("KOKORO_VOICE_LOCALE_MISMATCH")
    return loc, row["lang"], row["voice"]


def clean(t, lang="en"):
    t = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", t or "")
    t = re.sub(r"[*#`_>|~]", "", t)
    # Finans / market rakamlari ve kisaltmalar
    t = re.sub(r'([A-Za-z0-9]+)\s*/\s*([A-Za-z0-9]+)', r'\1 \2', t)
    t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Kk]', r'\1 thousand dollars', t)
    t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*[Kk]\s*\$', r'\1 thousand dollars', t)
    t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Mm]', r'\1 million dollars', t)
    t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*[Mm]\s*\$', r'\1 million dollars', t)
    t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Bb]', r'\1 billion dollars', t)
    t = re.sub(r'\$\s*([0-9]{1,3}(?:,[0-9]{3})+)', lambda m: m.group(1).replace(',', '') + ' dollars', t)
    t = re.sub(r'\$\s*([0-9]+(?:\.[0-9]+)?)', r'\1 dollars', t)
    t = re.sub(r'([0-9]+(?:\.[0-9]+)?)\s*\$', r'\1 dollars', t)
    t = re.sub(r'%\s*([0-9]+(?:[\.,][0-9]+)?)', r'\1 percent', t)
    t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*%', r'\1 percent', t)
    t = re.sub(r'(?<=\d),(?=\d{3}\b)', '', t)
    return re.sub(r"\s+", " ", t).strip()


PREVIEW_CONTEXT = "explicit_user_hud_preview"


def synth(text, locale=None, speed=None, context=None, voice=None):
    # Yalniz izinli baglamlar (voice-policy/3). Baglamsiz cagri ve yayin/workflow/arka plan vb. her baglam sentezden ONCE reddedilir.
    # Dil ZORUNLUDUR ve manifest tablosunda olmalidir; dil tahmini yapilmaz, ses baska dile zorlanmaz, yedege dusulmez.
    if context not in CONTEXTS: raise RuntimeError("KOKORO_CONTEXT_BLOCKED")
    loc, lang, vid = resolve(locale, voice)
    if context in VIDEO_CONTEXTS and not loc.startswith("en-"): raise RuntimeError("VIDEO_LOCALE_NOT_SUPPORTED")
    text = clean(text)
    if not text: return np.zeros(1, dtype=np.float32), SR
    k = kokoro()
    with _lock:
        s, sr = k.create(text, voice=vid, speed=speed or SPEED, lang=lang)
    return s.astype(np.float32), sr


def wav_bytes(samples, sr):
    import soundfile as sf
    b = io.BytesIO(); sf.write(b, samples, sr, format="WAV", subtype="PCM_16"); return b.getvalue()


def serve(port=8769):
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def _send(self, code, body, ctype="application/json"):
            self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(body)
        def do_GET(self):
            if self.path != "/health": return self._send(404, b"{}")
            ok = verify_model()
            self._send(200, json.dumps({"ok": True, "provider": "kokoro_local", "model": _manifest.get("model"), "version": _manifest.get("version"),
                                        "model_verified": bool(ok), "languages": sorted(locales().keys()), "voices": {k: v["voice"] for k, v in locales().items()}, "voice_blend": False, "voice_cloning": False, "fallback": False}).encode())
        def do_POST(self):
            if self.path != "/tts": return self._send(404, b"{}")
            try:
                j = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
                if len(str(j.get("text", ""))) > MAX_CHARS: raise RuntimeError("VOICE_PREVIEW_TOO_LONG")
                if any(x in j for x in ("reference_audio", "audio_prompt", "speaker_embedding", "voice_clone", "voice_mix")): raise RuntimeError("VOICE_CLONING_BLOCKED")
                t = time.time(); s, sr = synth(j.get("text", ""), j.get("locale"), j.get("speed"), j.get("context"), j.get("voice")); out = wav_bytes(s, sr)
                self.send_response(200); self.send_header("Content-Type", "audio/wav"); self.send_header("Content-Length", str(len(out)))
                self.send_header("Cache-Control", "no-store"); self.send_header("X-Synth-Seconds", f"{time.time()-t:.2f}"); self.end_headers(); self.wfile.write(out)
            except Exception as e:
                m = str(e)[:120]
                known = m.startswith(("VOICE_", "KOKORO_", "VIDEO_"))
                code = 503 if m.startswith("VOICE_MODEL_UNVERIFIED") else 422 if known else 500
                self._send(code, json.dumps({"error": m if known else "VOICE_ADAPTER_FAILED"}).encode())
    try: kokoro()
    except Exception as e: print(time.strftime("%H:%M:%S"), "Mergen Voice: model yuklenemedi (%s); /health model_verified=false" % str(e)[:80], flush=True)
    print(time.strftime("%H:%M:%S"), "Mergen Voice hazir: 127.0.0.1:%d (Kokoro; %d dil; yalniz yerel; yedek yok)" % (port, len(locales())), flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "serve": serve(int(os.environ.get("MERGEN_VOICE_PORT", "8769")))
    elif len(sys.argv) > 1 and sys.argv[1] == "verify": print(json.dumps({"model_verified": bool(verify_model()), "dir_exists": os.path.isdir(KDIR)}))
    else: print("kullanim: voice.py serve | verify  (dogrudan sentez yok; ses yalniz onizleme ucu uzerinden)")
