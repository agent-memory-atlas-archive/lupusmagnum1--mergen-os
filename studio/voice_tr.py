# -*- coding: utf-8 -*-
"""Mergen - yerel ses (ag cagrisi YOK).
- Konusma (TTS): tek ses (kullanici karari 2026-10-10): Supertonic 3 (model OpenRAIL-M, paket MIT; yerel ONNX, ag yok). On bir dil
  (en, tr, de, ru, ar, ko, ja, es, fr, it, pt) AYNI sesle (M5) okunur. Dil yalniz bu sabit listeden secilir. Motor kurulu degilse
  ses uretilmez (TR_VOICE_ENGINE_MISSING); baska bir motora gecis YOKTUR. Onceki yedek ses paketi 2026-10-11'de kaldirildi.
- Tanima (STT): faster-whisper, cok dilli model (varsayilan 'small'), dil 'tr' olarak sabitlenir.
Kullanim:
  python voice_tr.py speak <cikti.wav> [dil]  (metin stdin'den, UTF-8; dil: sabit listeden, varsayilan tr)  -> JSON {ok, seconds, bytes}
  python voice_tr.py transcribe <girdi.wav>   -> JSON {ok, text, language, seconds}
  python voice_tr.py health                   -> JSON {ok, tts, stt}
  python voice_tr.py serve                    -> surekli surec: stdin'den satir basina bir JSON istek {id, out, lang, text},
                                                 stdout'a satir basina bir JSON yanit. Model bir kez yuklenir. Ag portu ACILMAZ.
Bu betik Kokoro ses politikasina BAGLI DEGILDIR ve onu degistirmez; ayri, acik cagriyla calisir.
"""
import json, os, re, sys, time

ST_DIR = os.environ.get("MERGEN_SUPERTONIC_DIR", r"E:\MERGEN\skills\studio\supertonic")
ST_VOICE = "M5"
# Secilebilir sesler (kullanici karari 2026-10-17: kurulumda paketteki seslerden biri secilir; sohbet ve video ayni sesi kullanir).
# Secim Node tarafinda (services/voice/voice-style.js) tutulur; buraya istek alani "voice" ya da MERGEN_VOICE_STYLE ile gelir.
ST_STYLES = ("F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5")


# Ingilizce sayilari sozcuge cevirir (2026-11-04: "$77,900" seslendirmeye "77900 dollars" gidiyordu; konusma taninca "$7,700"
# duyuldu. Kurusl fiyat "$1,250.50" -> "1250 dollars.50" bozuluyordu). Bagimliliksiz; 0 .. 999 trilyon.
_EN_ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
_EN_TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
def en_words(n):
    n = int(n)
    if n < 20: return _EN_ONES[n]
    if n < 100: return _EN_TENS[n // 10] + ("-" + _EN_ONES[n % 10] if n % 10 else "")
    if n < 1000: return _EN_ONES[n // 100] + " hundred" + (" " + en_words(n % 100) if n % 100 else "")
    for size, name in ((10 ** 12, "trillion"), (10 ** 9, "billion"), (10 ** 6, "million"), (1000, "thousand")):
        if n >= size: return en_words(n // size) + " " + name + (" " + en_words(n % size) if n % size else "")
    return str(n)
def _en_money(m):
    whole = int(m.group(1).replace(",", "")); cents = m.group(2)
    out = en_words(whole) + (" dollar" if whole == 1 else " dollars")
    if cents and int(cents.ljust(2, "0")): c = int(cents.ljust(2, "0")); out += " and " + en_words(c) + (" cent" if c == 1 else " cents")
    return out
def _en_plain(m):
    s = m.group(0); d = s.replace(",", "")
    if "," not in s and len(d) == 4 and 1900 <= int(d) <= 2099: return s   # yil rakam kalir
    return en_words(int(d))

def normalize_speech_text(text, lang="tr"):
    """Finans, piyasa ve kripto terimlerini, para birimlerini ve sayilari seslendirme icin fonetik hale getirir."""
    if not text: return ""
    t = str(text)
    t = re.sub(r'([A-Za-z0-9]+)\s*/\s*([A-Za-z0-9]+)', r'\1 \2', t)
    is_tr = (lang == "tr")
    if is_tr:
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Kk]', r'\1 bin dolar', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*[Kk]\s*\$', r'\1 bin dolar', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Mm]', r'\1 milyon dolar', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*[Mm]\s*\$', r'\1 milyon dolar', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Bb]', r'\1 milyar dolar', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Tt]', r'\1 trilyon dolar', t)
        t = re.sub(r'\$\s*([0-9]{1,3}(?:[,\.][0-9]{3})+)', lambda m: m.group(1).replace(',', '').replace('.', '') + ' dolar', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)', r'\1 dolar', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*\$', r'\1 dolar', t)
        t = re.sub(r'€\s*([0-9]+(?:[\.,][0-9]+)?)', r'\1 euro', t)
        t = re.sub(r'₺\s*([0-9]+(?:[\.,][0-9]+)?)', r'\1 Türk lirası', t)
        t = re.sub(r'%\s*([0-9]+(?:[\.,][0-9]+)?)', r'yüzde \1', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*%', r'yüzde \1', t)
        t = re.sub(r'\bATH\b', 'tüm zamanların en yükseği', t)
        t = re.sub(r'\bvol:\s*', 'hacim: ', t, flags=re.I)
        t = re.sub(r'\bmc:\s*', 'piyasa değeri: ', t, flags=re.I)
        t = re.sub(r'\b24h\b|\b24s\b|\b24sa\b', '24 saat', t, flags=re.I)
        t = re.sub(r'\bdk\b|\bdk\.', 'dakika', t, flags=re.I)
        t = re.sub(r'\bsn\b|\bsn\.', 'saniye', t, flags=re.I)
        t = re.sub(r'([0-9]+)\s*[xX]\b', r'\1 kat', t)
    else:
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Kk]', r'\1 thousand dollars', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*[Kk]\s*\$', r'\1 thousand dollars', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Mm]', r'\1 million dollars', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*[Mm]\s*\$', r'\1 million dollars', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Bb]', r'\1 billion dollars', t)
        t = re.sub(r'\$\s*([0-9]+(?:[\.,][0-9]+)?)\s*[Tt]', r'\1 trillion dollars', t)
        t = re.sub(r'\$\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.([0-9]{1,2}))?(?![0-9])', _en_money, t)
        t = re.sub(r'(?<![0-9.,])(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{4,})(?![0-9]|[.,][0-9])', _en_plain, t)
        t = re.sub(r'([0-9]+(?:\.[0-9]+)?)\s*\$', r'\1 dollars', t)
        t = re.sub(r'%\s*([0-9]+(?:[\.,][0-9]+)?)', r'\1 percent', t)
        t = re.sub(r'([0-9]+(?:[\.,][0-9]+)?)\s*%', r'\1 percent', t)
        t = re.sub(r'\bATH\b', 'All Time High', t)
        t = re.sub(r'\bvol:\s*', 'volume: ', t, flags=re.I)
        t = re.sub(r'\bmc:\s*', 'market cap: ', t, flags=re.I)
        t = re.sub(r'\b24h\b', '24 hours', t, flags=re.I)
        t = re.sub(r'([0-9]+)\s*[xX]\b', r'\1 times', t)
    t = re.sub(r'(?<=\d),(?=\d{3}\b)', '', t)
    t = re.sub(r'[#*_`~<>]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()


def pick_voice(v=None):
    v = v or os.environ.get("MERGEN_VOICE_STYLE") or ST_VOICE
    return v if v in ST_STYLES else None
ST_LANGS = ("en", "tr", "de", "ru", "ar", "ko", "ja", "es", "fr", "it", "pt")


def st_ready(voice=None):
    v = pick_voice(voice)
    if not v or not (os.path.isfile(os.path.join(ST_DIR, "onnx", "vector_estimator.onnx")) and os.path.isfile(os.path.join(ST_DIR, "voice_styles", v + ".json"))): return False
    try: import supertonic  # noqa: F401
    except Exception: return False
    return True


_ST = {}


def st_engine(voice=None):
    """Model surec basina bir kez yuklenir; her ses stili ilk kullanildiginda bir kez yuklenip bellekte kalir (serve kipinde)."""
    v = pick_voice(voice)
    if not v: raise ValueError("TR_VOICE_STYLE_INVALID")
    if "tts" not in _ST:
        from supertonic import TTS
        _ST["tts"] = TTS(model_dir=ST_DIR, auto_download=False)   # indirme YOK: dosyalar yerinde degilse hata verir
        _ST["styles"] = {}
    if v not in _ST["styles"]: _ST["styles"][v] = _ST["tts"].get_voice_style(v)
    return _ST["tts"], _ST["styles"][v], v


def synth_st(path, lang, text, voice=None):
    t = time.time(); tts, style, v = st_engine(voice)
    text = normalize_speech_text(text, lang)
    wav, dur = tts.synthesize(text, voice_style=style, lang=lang); tts.save_audio(wav, path)
    secs = float(dur[0]) if hasattr(dur, "__len__") else float(dur)
    return {"ok": True, "provider": "supertonic_local", "voice": v, "lang": lang, "seconds": round(secs, 2), "bytes": os.path.getsize(path), "synthSeconds": round(time.time() - t, 2)}


# Video anlatimi icin ifadeli okuma (2026-11-05, kullanici: "okumalar cok robotik, biraz daha duygu vurgulu olsun").
# Supertonic'in duygu ayari yok; canlilik cumle bazinda gelir: her cumle kendi hiziyla sentezlenir (soru ve kisa vurgu cumlesi
# biraz yavas, unlem biraz hizli, paragraf sonu yavaslar), cumle arasi duraklama noktalamaya gore degisir, adim sayisi artar.
# Kucuk sapma metnin ozetinden gelir (ayni metin hep ayni sesi verir). Sohbet sesi (synth_st) degismez.
EXPRESSIVE_STEPS = 12

def prosody_plan(text):
    """Metni cumlelere boler: [(cumle, hiz, sonraki_duraklama_sn)]. Saf hesap; model gerekmez."""
    import hashlib
    paras = [p.strip() for p in re.split(r"\n\s*\n", str(text or "")) if p.strip()]
    plan = []
    for pi, para in enumerate(paras):
        sents = [s.strip() for s in re.split(r"(?<=[.!?…])\s+", re.sub(r"\s+", " ", para)) if s.strip()]
        for si, s in enumerate(sents):
            words = len(s.split()); end = s.rstrip("\"'”’)")[-1:]
            speed = 1.03   # paket varsayilani 1.05; cumle arasi duraklamalar eklendigi icin hafif yavas, video suresi sismesin
            if end == "?": speed = 0.96
            elif end == "!": speed = 1.06
            if words <= 5: speed -= 0.04                       # kisa vurgu cumlesi: tane tane
            elif words >= 28: speed += 0.03                    # uzun aciklama: akici
            last_in_para = si == len(sents) - 1
            if last_in_para and len(sents) > 1: speed -= 0.03  # paragraf kapanisi yavaslar
            j = int(hashlib.sha1(s.encode("utf-8")).hexdigest()[:4], 16) / 65535.0
            speed = round(min(1.12, max(0.88, speed + (j - 0.5) * 0.05)), 3)
            pause = 0.62 if last_in_para else {"?": 0.46, "!": 0.40}.get(end, 0.36)
            if pi == len(paras) - 1 and last_in_para: pause = 0.0
            plan.append((s, speed, round(pause + (j - 0.5) * 0.06 if pause else 0.0, 3)))
    return plan

def synth_st_expressive(path, lang, text, voice=None):
    import numpy as np
    t = time.time(); tts, style, v = st_engine(voice)
    text = normalize_speech_text(text, lang)
    plan = prosody_plan(text)
    if len(plan) <= 1: return synth_st(path, lang, text, voice)
    parts = []
    for s, speed, pause in plan:
        wav, _ = tts.synthesize(s, voice_style=style, lang=lang, total_steps=EXPRESSIVE_STEPS, speed=speed)
        parts.append(wav.reshape(1, -1).astype(np.float32))
        if pause > 0: parts.append(np.zeros((1, int(pause * tts.sample_rate)), dtype=np.float32))
    wav = np.concatenate(parts, axis=1); tts.save_audio(wav, path)
    secs = wav.shape[1] / float(tts.sample_rate)
    return {"ok": True, "provider": "supertonic_local", "voice": v, "lang": lang, "seconds": round(secs, 2), "bytes": os.path.getsize(path), "synthSeconds": round(time.time() - t, 2), "sentences": len(plan)}


def speak_st(path, lang, text):
    out(synth_st(path, lang, text))


def serve():
    """Surekli surec. Yalniz tek ses (Supertonic) dilleri; her satir bagimsizdir, bir istegin hatasi sureci dusurmez. Cikti dosyasi var olanin uzerine yazilmaz."""
    def emit(o):
        sys.stdout.buffer.write((json.dumps(o, ensure_ascii=False) + "\n").encode("utf-8")); sys.stdout.buffer.flush()
    if not st_ready(): emit({"ready": False, "error": "TR_VOICE_ENGINE_MISSING"}); return
    try: st_engine()
    except Exception as e: emit({"ready": False, "error": "TR_VOICE_FAILED", "detail": str(e)[:160]}); return
    emit({"ready": True, "provider": "supertonic_local", "voice": pick_voice(), "styles": [v for v in ST_STYLES if st_ready(v)], "languages": list(ST_LANGS)})
    for raw in sys.stdin.buffer:
        rid = None
        try:
            j = json.loads(raw.decode("utf-8")); rid = j.get("id"); cmd = j.get("cmd")
            if cmd == "transcribe":
                in_path = j.get("in") or j.get("file") or j.get("path")
                if not in_path or not os.path.isfile(in_path):
                    emit({"id": rid, "ok": False, "error": "TR_VOICE_AUDIO_MISSING"})
                    continue
                m = get_whisper()
                beam = int(j.get("beam_size")) if j.get("beam_size") is not None else (1 if j.get("short", True) else 5)
                lang = j.get("lang")
                r = transcribe_core(m, in_path, lang=lang, beam_size=beam)
                r["id"] = rid
                emit(r)
                continue
            lang = j.get("lang"); path = j.get("out"); text = str(j.get("text") or "").strip()
            if lang not in ST_LANGS: emit({"id": rid, "ok": False, "error": "TR_VOICE_LANG_UNSUPPORTED"}); continue
            if not text: emit({"id": rid, "ok": False, "error": "TR_VOICE_TEXT_REQUIRED"}); continue
            voice = j.get("voice")
            if voice is not None and (voice not in ST_STYLES or not st_ready(voice)): emit({"id": rid, "ok": False, "error": "TR_VOICE_STYLE_INVALID"}); continue
            if len(text) > MAX_CHARS: emit({"id": rid, "ok": False, "error": "TR_VOICE_TEXT_TOO_LONG"}); continue
            if not isinstance(path, str) or not path.lower().endswith(".wav") or os.path.exists(path): emit({"id": rid, "ok": False, "error": "TR_VOICE_OUT_INVALID"}); continue
            r = synth_st(path, lang, text, voice); r["id"] = rid; emit(r)
        except Exception as e:
            emit({"id": rid, "ok": False, "error": "TR_VOICE_FAILED", "detail": str(e)[:160]})


STT_MODEL = os.environ.get("MERGEN_TR_STT_MODEL", "small")
MAX_CHARS = 1500
os.environ.setdefault("HF_HUB_OFFLINE", "1")   # modeller onbellekten; indirme denenmez

_whisper = None

def get_whisper():
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel
        _whisper = WhisperModel(STT_MODEL, device="cpu", compute_type="int8")
    return _whisper

def transcribe_core(m, path, lang=None, beam_size=1):
    t = time.time()
    beam = int(beam_size) if beam_size is not None else 1
    segs, info = m.transcribe(path, language="tr" if (not lang or lang == "tr") else (None if lang == "auto" else lang), beam_size=beam, vad_filter=True)
    segments = []
    text_parts = []
    for s in segs:
        txt = s.text.strip()
        if txt:
            text_parts.append(txt)
            segments.append({"start": round(s.start, 2), "end": round(s.end, 2), "text": txt})
    text = " ".join(text_parts).strip()
    return {"ok": True, "provider": "faster_whisper_local", "model": STT_MODEL, "language": info.language, "text": text, "segments": segments, "audioSeconds": round(info.duration, 2), "seconds": round(time.time() - t, 2)}


def out(o, code=0):
    sys.stdout.buffer.write(json.dumps(o, ensure_ascii=False).encode('utf-8')); sys.stdout.buffer.flush(); sys.exit(code)


def speak(path, lang="tr"):
    if lang not in ST_LANGS: out({"ok": False, "error": "TR_VOICE_LANG_UNSUPPORTED"}, 2)
    text = sys.stdin.buffer.read().decode("utf-8").strip()
    if not text: out({"ok": False, "error": "TR_VOICE_TEXT_REQUIRED"}, 2)
    if len(text) > MAX_CHARS: out({"ok": False, "error": "TR_VOICE_TEXT_TOO_LONG"}, 2)
    if not pick_voice(): out({"ok": False, "error": "TR_VOICE_STYLE_INVALID"}, 2)
    if not st_ready(): out({"ok": False, "error": "TR_VOICE_ENGINE_MISSING"}, 3)   # yedek motor yok: fail-closed
    return speak_st(path, lang, text)


def transcribe(path, lang=None):
    if not os.path.isfile(path): out({"ok": False, "error": "TR_VOICE_AUDIO_MISSING"}, 2)
    m = get_whisper()
    r = transcribe_core(m, path, lang=lang, beam_size=5)   # tek seferlik yol: uzun ses dosyalari da buradan gecer; kisa komut hizi icin beam 1 yalniz kalici surecte (short)
    out(r)


def health():
    tts = st_ready(); stt = True
    try: import faster_whisper  # noqa: F401
    except Exception: stt = False
    out({"ok": tts and stt, "tts": tts, "stt": stt, "voice": ST_VOICE, "sttModel": STT_MODEL, "network": False, "engine": "supertonic_local", "languages": list(ST_LANGS) if tts else []})


if __name__ == "__main__":
    a = sys.argv[1:]
    try:
        if a[:1] == ["speak"] and len(a) in (2, 3): speak(a[1], a[2] if len(a) == 3 else "tr")
        elif a[:1] == ["transcribe"] and len(a) in (2, 3): transcribe(a[1], a[2] if len(a) == 3 else None)
        elif a[:1] == ["health"]: health()
        elif a[:1] == ["serve"]: serve()
        else: out({"ok": False, "error": "TR_VOICE_USAGE"}, 2)
    except SystemExit: raise
    except Exception as e: out({"ok": False, "error": "TR_VOICE_FAILED", "detail": str(e)[:160]}, 1)
