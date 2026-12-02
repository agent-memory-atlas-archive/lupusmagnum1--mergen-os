"""Mergen OS - "Hey Mergen" uyandirma kelimesi (tamamen yerel, Vosk / Apache-2.0).
Mikrofonu surekli dinler; "Hey Mergen" duyunca komutu kaydeder, Mergen'e gonderir, yaniti hoparlorden okur.
Sesli sohbet akisi (kullanici kararlari 2026-10-16): Mergen konusurken araya girilebilir (hoparlorde "Hey Mergen" ya da "dur";
kulaklikta konusmaya baslamak yeter), yanit bittikten sonra 8 sn "Hey Mergen" olmadan dinler; o pencerede duyulan sozun Mergen'e
yonelik olup olmadigina Mergen'in sunucusu YERELDE karar verir (services/voice/dialog.js); yonelik degilse hicbir yere gonderilmez."""
import io, json, os, queue, subprocess, tempfile, time, wave, base64, urllib.request
import numpy as np
import sounddevice as sd
import winsound
from vosk import Model, KaldiRecognizer, SetLogLevel
import re, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SetLogLevel(-1)
import sys
if os.environ.get("MERGEN_WAKE_LOG") or sys.executable.lower().endswith("pythonw.exe"):
    sys.stdout = sys.stderr = open(os.environ.get("MERGEN_WAKE_LOG", os.path.join(os.environ.get("MERGEN_HOME", r"E:\MERGEN"), "skills", "wake", "wake.log")), "a", encoding="utf-8", buffering=1)
DEVICE = os.environ.get("MERGEN_WAKE_DEVICE", "Mikrofon Dizisi")  # dahili mikrofon; BT kulakligi hands-free moduna sokmaz
MODEL = os.environ.get("MERGEN_WAKE_MODEL", os.path.join(os.environ.get("MERGEN_HOME", r"E:\MERGEN"), "skills", "wake", "model"))
URL = os.environ.get("MERGEN_URL", "http://127.0.0.1:3000")
RATE = 16000
# Kucuk Turkce model "mergen" kelimesini bilmiyor; "Hey Mergen" tutarli olarak "hey m ergen" cozuluyor.
GRAMMAR = json.dumps(["hey", "m", "ergen", "mert", "gen", "[unk]"])
FOLLOWUP_SEC = float(os.environ.get("MERGEN_FOLLOWUP_SEC", "8"))   # kullanici karari 2026-10-16 (sunucu da followupSec doner)
BARGE = os.environ.get("MERGEN_BARGE_MODE", "auto").lower()   # auto: kulaklikta ses, hoparlorde soz | voice | word
HEADPHONE_HINTS = ("kulak", "headphone", "headset", "earphone", "earbud", "buds", "airpods", "hands-free", "handsfree")
DEBUG = os.environ.get("MERGEN_WAKE_DEBUG", "1") == "1"
STT_MODEL = os.environ.get("MERGEN_STT_MODEL", "small")
STT_PORT = int(os.environ.get("MERGEN_STT_PORT", "8768"))
_whisper, _wlock = None, threading.Lock()

def whisper():
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel
        _whisper = WhisperModel(STT_MODEL, device="cpu", compute_type="int8", cpu_threads=6)
    return _whisper

def transcribe(path_or_file):
    with _wlock:
        segs, info = whisper().transcribe(path_or_file, beam_size=1, vad_filter=True)
        return "".join(x.text for x in segs).strip(), info.language

class SttHandler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        if self.path != "/stt": self.send_response(404); self.end_headers(); return
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        f = os.path.join(tempfile.gettempdir(), "mergen_stt_%d.bin" % threading.get_ident())
        with open(f, "wb") as fh: fh.write(data)
        try: text, lang = transcribe(f); code, body = 200, {"text": text, "lang": lang}
        except Exception as e: code, body = 500, {"error": str(e)}
        out = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)

def start_stt_server():
    srv = ThreadingHTTPServer(("127.0.0.1", STT_PORT), SttHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log("Yerel STT hazir: faster-whisper", STT_MODEL, "port", STT_PORT)

def split_sentences(t):
    t = re.sub(r"[*#`_>]", "", t or "")
    t = re.sub("[\U0001F000-\U0001FAFF☀-➿︎️‍⃣]", "", t).strip()   # emoji okunmaz; U+FE0F ses motorunu bozuyordu (2026-10-17)
    parts = [p.strip() for p in re.split(r"(?<=[.!?…])\s+|\n+", t) if p.strip()]
    out = []
    for p in parts:
        if out and len(out[-1]) < 25: out[-1] += " " + p
        else: out.append(p)
    return out[:8]

VOICES = {"tr": "tr-TR-AhmetNeural", "en": "en-US-AndrewMultilingualNeural", "de": "de-DE-FlorianMultilingualNeural",
          "fr": "fr-FR-RemyMultilingualNeural", "it": "it-IT-GiuseppeMultilingualNeural", "es": "es-ES-AlvaroNeural",
          "ru": "ru-RU-DmitryNeural", "ar": "ar-SA-HamedNeural"}

def voice_for(lang):
    return os.environ.get("MERGEN_TTS_VOICE_" + (lang or "tr").upper()) or VOICES.get(lang or "tr", "en-US-AndrewMultilingualNeural")

def pick_device(pref, kind):
    """Isim parcasiyla cihaz secer (orn. 'Realtek'). Bulunamazsa Windows varsayilani."""
    if not pref: return None
    for i, d in enumerate(sd.query_devices()):
        ch = d["max_input_channels"] if kind == "input" else d["max_output_channels"]
        if ch > 0 and pref.lower() in d["name"].lower() and sd.query_hostapis(d["hostapi"])["name"] == "Windows DirectSound": return i
    for i, d in enumerate(sd.query_devices()):
        ch = d["max_input_channels"] if kind == "input" else d["max_output_channels"]
        if ch > 0 and pref.lower() in d["name"].lower(): return i
    return None

OUT_DEVICE = pick_device(os.environ.get("MERGEN_OUT_DEVICE", "Hoparl"), "output")

LOCAL_LANGS = ("tr", "en", "de", "ru", "ar", "ko", "ja", "es", "fr", "it", "pt")   # yerel tek sesin dilleri (studio/voice_tr.py ST_LANGS); zh-CN ve hi HUD'da (Kokoro)

def audio_tr(reply, lang="tr"):
    """Yanit sesi: Mergen'in yerel sesi (/api/voice-tr/speak), sorunun dilinde (kullanici karari 2026-10-16). Bulut yok. Donus: (ornekler, ornekleme hizi)."""
    text = " ".join(split_sentences(reply))[:900]
    if not text: return None, 0
    req = urllib.request.Request(URL + "/api/voice-tr/speak", data=json.dumps({"text": text, "lang": lang if lang in LOCAL_LANGS else "tr"}).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=120) as r: data = r.read()
    with wave.open(io.BytesIO(data), "rb") as w: sr = w.getframerate(); pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
    return pcm, sr

def audio_stream(reply, lang):
    """Mergen'in kendi sesi: /api/tts (Kokoro karisim). Donus: (ornekler, ornekleme hizi)."""
    import soundfile as sf
    text = " ".join(split_sentences(reply))
    if not text: return None, 0
    t0 = time.time()
    req = urllib.request.Request(URL + "/api/tts", data=json.dumps({"text": text, "lang": lang}).encode(), headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=90) as r: data = r.read()
    s, sr = sf.read(io.BytesIO(data), dtype="float32")
    log(f"ses hazir {time.time()-t0:.1f}s ({len(s)/sr:.1f}s)")
    return s, sr


def output_name():
    try: return str(sd.query_devices(OUT_DEVICE, kind="output")["name"] if OUT_DEVICE is not None else sd.query_devices(kind="output")["name"])
    except Exception: return ""

def barge_mode(name=None):
    """'voice': konusmaya baslamak araya girer (kulaklik: yanki yok) | 'word': yalniz "Hey Mergen" / "dur" (hoparlor: kendi sesini duyar)."""
    if BARGE in ("voice", "word"): return BARGE
    n = (output_name() if name is None else name).lower()
    return "voice" if any(h in n for h in HEADPHONE_HINTS) else "word"

def play_listen(q, ctx, samples=None, sr=0, est_sec=0.0):
    """Sesi calar (samples yoksa HUD calar; est_sec kadar dinlenir) ve bu sirada araya girmeyi dinler.
    "dur" / "sus" ayrica dinlenmez: araya girilen soz yerel tanimadan gecer, sunucu durdurma sozunu taniyip yanit vermez.
    Donus: (tur, gecen_sn, toplam_sn, on_kayit) - tur None (bitti) | "wake" | "voice"."""
    rec, kws, kst = ctx["rec"], ctx["kws"], ctx["kst"]; mode = ctx["mode"]
    total = (len(samples) / float(sr)) if samples is not None and sr else est_sec
    drain(q); rec.Reset()
    if samples is not None: sd.play(samples, sr, device=OUT_DEVICE)
    t0, loud, pre = time.time(), 0, []
    thr = max(600.0, ctx["noise"] * 3.0)
    while time.time() - t0 < total + 0.3:
        try: block = q.get(timeout=0.1)
        except queue.Empty: continue
        pre = (pre + [block])[-4:]
        if rec.AcceptWaveform(block): heard = json.loads(rec.Result()).get("text", "")
        else: heard = json.loads(rec.PartialResult()).get("partial", "")
        t = " " + heard + " "; kind = None
        if kws_hit(kws, kst, block) or " hey m ergen " in t or " hey ergen " in t: kind = "wake"   # konusurken "Mergen" tek basina yetmez (kendi sesi)
        elif mode == "voice":
            rms = float(np.sqrt(np.mean(np.frombuffer(block, dtype=np.int16).astype(np.float32) ** 2)))
            loud = loud + 1 if rms > thr else 0
            if loud >= 2: kind = "voice"
        if kind:
            if samples is not None: sd.stop()
            rec.Reset(); return kind, time.time() - t0, total, pre
    if samples is not None: sd.wait()
    return None, total, total, []

os.environ.setdefault("SDL_AUDIODRIVER", "directsound")  # WASAPI bu sistemde "audio open failed" veriyor
FFPLAY = os.environ.get("MERGEN_FFPLAY", "ffplay")


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def post(path, data=b"{}", ctype="application/json", timeout=180, headers=None):
    hdrs = {"Content-Type": ctype}
    if headers: hdrs.update(headers)
    req = urllib.request.Request(URL + path, data=data, headers=hdrs, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8") or "{}")


def is_wake(text):
    t = " " + text + " "
    return " m ergen " in t or " hey ergen " in t


# ---- Ikinci uyandirma motoru: sherpa-onnx anahtar sozcuk tespiti (Apache-2.0, tamamen yerel). "Hey Mergen" dogrudan tanimlidir.
# MERGEN_WAKE_ENGINE = both (varsayilan; Vosk VEYA KWS yakalarsa uyanir) | vosk | kws. Paket veya model yoksa sessizce yalniz Vosk calisir.
ENGINE = os.environ.get("MERGEN_WAKE_ENGINE", "both").lower()
KWS_DIR = os.environ.get("MERGEN_WAKE_KWS", os.path.join(os.environ.get("MERGEN_HOME", r"E:\MERGEN"), "skills", "wake", "kws"))
KWS_MODEL = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
KWS_KEYWORDS = ["\u2581HE Y \u2581ME R G EN @HEY_MERGEN", "\u2581HE Y \u2581MA R G EN @HEY_MERGEN", "\u2581HE Y \u2581ME R GE N @HEY_MERGEN"]
KWS_THRESHOLD = float(os.environ.get("MERGEN_WAKE_KWS_THRESHOLD", "0.15"))
KWS_SCORE = float(os.environ.get("MERGEN_WAKE_KWS_SCORE", "2.0"))

def kws_load():
    """Donus: (spotter, stream) veya (None, None). Hata uyandirmayi bozmaz: Vosk calismaya devam eder."""
    if ENGINE == "vosk": return None, None
    try:
        import sherpa_onnx
        d = os.path.join(KWS_DIR, KWS_MODEL)
        if not os.path.isdir(d): log("KWS modeli yok; yalniz Vosk"); return None, None
        kw = os.path.join(KWS_DIR, "keywords-mergen.txt")
        if not os.path.exists(kw):
            with open(kw, "w", encoding="utf-8") as fh: fh.write("\n".join(KWS_KEYWORDS) + "\n")
        k = sherpa_onnx.KeywordSpotter(tokens=os.path.join(d, "tokens.txt"),
            encoder=os.path.join(d, "encoder-epoch-12-avg-2-chunk-16-left-64.onnx"), decoder=os.path.join(d, "decoder-epoch-12-avg-2-chunk-16-left-64.onnx"),
            joiner=os.path.join(d, "joiner-epoch-12-avg-2-chunk-16-left-64.onnx"), num_threads=1, keywords_file=kw,
            keywords_score=KWS_SCORE, keywords_threshold=KWS_THRESHOLD, provider="cpu")
        log("KWS hazir (esik %.2f, puan %.1f)" % (KWS_THRESHOLD, KWS_SCORE)); return k, k.create_stream()
    except Exception as e:
        log("KWS yuklenemedi; yalniz Vosk:", e); return None, None

def kws_hit(k, st, block):
    """Bir ses blogunu KWS'ye verir; anahtar sozcuk bulunduysa True."""
    if k is None: return False
    try:
        st.accept_waveform(RATE, np.frombuffer(block, dtype=np.int16).astype(np.float32) / 32768.0); hit = False
        while k.is_ready(st):
            k.decode_stream(st)
            if k.get_result(st): hit = True; k.reset_stream(st)
        return hit
    except Exception as e:
        log("KWS hatasi:", e); return False


def drain(q):
    while not q.empty():
        try: q.get_nowait()
        except queue.Empty: break


def record_command(q, noise, max_s=12.0, silence_s=1.3, wait_s=6.0, preroll=None):
    """Konusmayi kaydeder. wait_s: konusma bu surede baslamazsa bos doner (dinleme penceresinde 8 sn).
    preroll: araya girerken konusma zaten basladi; o bloklar kaydin basina eklenir."""
    thr = max(120.0, noise * 2.5)
    frames, spoke, quiet_since, start = list(preroll or []), bool(preroll), time.time(), time.time()
    while time.time() - start < max_s + (wait_s if not preroll else 0):
        try: block = q.get(timeout=0.5)
        except queue.Empty: continue
        frames.append(block)
        rms = float(np.sqrt(np.mean(np.frombuffer(block, dtype=np.int16).astype(np.float32) ** 2)))
        if rms > thr: spoke, quiet_since = True, time.time()
        if spoke and time.time() - quiet_since > silence_s: break
        if not spoke and time.time() - start > wait_s: break
    if DEBUG: log(f"esik={int(thr)} konustu={spoke}")
    if not spoke: return None
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(b"".join(frames))
    return buf.getvalue()


def play_mp3(b64):
    f = os.path.join(tempfile.gettempdir(), "mergen_reply.mp3")
    with open(f, "wb") as fh: fh.write(base64.b64decode(b64))
    t = time.time(); r = subprocess.run([FFPLAY, "-nodisp", "-autoexit", "-loglevel", "error", f], creationflags=0x08000000, capture_output=True, text=True)
    log(f"ses calindi rc={r.returncode} sure={time.time()-t:.1f}s", (r.stderr or "")[:200])


def main():
    model = Model(MODEL)
    threading.Thread(target=lambda: (whisper(), log("faster-whisper yedegi hazir")), daemon=True).start()
    rec = KaldiRecognizer(model, RATE, GRAMMAR)
    kws, kst = kws_load()
    q = queue.Queue()
    stream = sd.RawInputStream(device=pick_device(DEVICE, "input"), samplerate=RATE, blocksize=4000, dtype="int16", channels=1,
                               callback=lambda d, n, t, s: q.put(bytes(d)))
    stream.start()
    log("Dinliyorum: 'Hey Mergen' | cihaz:", sd.query_devices(pick_device(DEVICE, "input"), kind="input")["name"])
    peak, t0 = 0.0, time.time()
    hist = []
    while True:
        block = q.get()
        hist.append(float(np.sqrt(np.mean(np.frombuffer(block, dtype=np.int16).astype(np.float32) ** 2)))); hist = hist[-40:]
        peak = max(peak, float(np.abs(np.frombuffer(block, dtype=np.int16)).max()))
        if time.time() - t0 > 30:
            if DEBUG: log("seviye (tepe):", int(peak))
            peak, t0 = 0.0, time.time()
        if rec.AcceptWaveform(block):
            text = json.loads(rec.Result())["text"]
            if DEBUG and text: log("duyulan:", text)
        else:
            text = json.loads(rec.PartialResult())["partial"]
        by_kws = kws_hit(kws, kst, block); by_vosk = ENGINE != "kws" and is_wake(text)
        if kws is None and ENGINE == "kws": by_vosk = is_wake(text)   # KWS istenmis ama yuklenememis: Vosk yedegi
        if not (by_vosk or by_kws): continue
        rec.Reset(); log("Uyandirma algilandi (%s)" % ("kws+vosk" if by_kws and by_vosk else "kws" if by_kws else "vosk"))
        t_wake = time.time()
        if kws is not None: kst = kws.create_stream()
        try: post("/api/wake", b'{"state":"listening"}')
        except Exception as e: log("HUD bildirimi basarisiz:", e)
        drain(q)
        noise = float(np.percentile(hist, 20)) if hist else 100.0
        t_rec = time.time()
        wake_ms = int((t_rec - t_wake) * 1000)
        audio = record_command(q, noise)
        if not audio:
            log("Komut duyulmadi")
            try: post("/api/wake", b'{"state":"idle","note":"Komut duyulmadi"}')
            except Exception: pass
            continue
        # Mikrofon artik kapanmaz (araya girme ve dinleme penceresi icin). Dusunurken gelen ses atilir.
        ctx = {"rec": rec, "kws": kws, "kst": kst, "noise": noise, "mode": barge_mode()}
        extra = {}
        try:
            while audio:
                post("/api/wake", b'{"state":"thinking"}')
                follow = bool(extra.get("followup"))
                hdrs = {"X-Wake-Ms": str(wake_ms)} if not follow and wake_ms is not None else None
                t = time.time(); j = post("/api/stt", audio, "audio/wav", headers=hdrs); text, lang = (j.get("text") or "").strip(), j.get("lang") or "tr"
                if not follow: log(f"STT {time.time()-t:.1f}s [{lang}]:", text)
                if not text:
                    post("/api/wake", json.dumps({"state": "idle", "note": "" if follow else "Anlayamadim"}).encode()); break
                r = post("/api/voice-text", json.dumps({"text": text, "lang": lang, **extra}).encode())
                if r.get("ignored") or r.get("stop"):
                    log("pencere: Mergen'e yonelik degil, gonderilmedi (%d harf)" % len(text) if r.get("ignored") else "durduruldu"); break   # duyulan metin gunluge yazilmaz
                if follow: log(f"STT [{lang}] (pencere):", text)
                reply = r.get("reply") or ""; log("Yanit:", reply[:100])
                tr = (lang or "tr") in LOCAL_LANGS   # yerel ses bu dili konusur (adi eski: "tr" = yerelde calinir)
                w = post("/api/wake", json.dumps({"state": "speaking", "text": text, "reply": reply, "play": None if tr else "hud", "lang": lang}).encode())
                ctx["mode"] = barge_mode()
                try:
                    if tr: samples, sr = audio_tr(reply, lang or "tr")
                    elif w.get("hud_clients", 0) == 0 or os.environ.get("MERGEN_WAKE_PLAY") == "local": samples, sr = audio_stream(reply, lang)
                    else: samples, sr = None, 0   # HUD caliyor; araya girilirse HUD'a "interrupted" gider
                except Exception as e:
                    log("ses uretilemedi:", e); samples, sr = None, 0   # yanit yazili kalir; tur ve dinleme penceresi bozulmaz
                kind, done_s, total_s, pre = play_listen(q, ctx, samples, sr, est_sec=min(20, 1.5 + len(reply.split()) * 0.33))
                if kind is None:   # yanit bitti: 8 sn "Hey Mergen" olmadan dinle
                    post("/api/wake", json.dumps({"state": "followup", "seconds": int(r.get("followupSec") or FOLLOWUP_SEC)}).encode())
                    drain(q); audio = record_command(q, noise, wait_s=float(r.get("followupSec") or FOLLOWUP_SEC)); extra = {"followup": True}
                    if not audio: break
                    continue
                log("Araya girildi (%s, %.1f/%.1f sn)" % (kind, done_s, total_s))
                post("/api/wake", json.dumps({"state": "interrupted", "how": kind}).encode())   # HUD caliyorsa susar
                if kind == "wake": post("/api/wake", b'{"state":"listening"}'); drain(q); audio = record_command(q, noise)
                else: audio = record_command(q, noise, preroll=pre)
                extra = {"interrupted": {"elapsed": round(done_s, 1), "total": round(total_s, 1)}}   # sunucu son yanittan soylenen kismi cumle sinirinda cikarir
            post("/api/wake", b'{"state":"idle"}')
        except Exception as e:
            log("Mergen hatasi:", e)
            try: post("/api/wake", b'{"state":"idle","note":"Hata"}')
            except Exception: pass
        drain(q); rec.Reset()


if __name__ == "__main__":
    try: start_stt_server()
    except Exception as e: log("STT sunucusu baslamadi:", e)
    while True:
        try: main()
        except Exception as e:
            log("Yeniden baslatiliyor:", e); time.sleep(5)
