# -*- coding: utf-8 -*-
"""Mergen - yerel altyazi cikarma (faster-whisper; ag YOK: yalniz onbellekteki model kullanilir).
Kullanim: python subtitle_tool.py <ses-dosyasi> <cikti.srt> <dil: en|tr|auto>  -> JSON {ok, lines, language, seconds}
          python subtitle_tool.py <ses-dosyasi> - <dil>   -> dosya YAZMAZ; JSON {ok, rows: [[bas, son, metin], ...], language}
Kisa satirlar uretir (dikey video icin): satir basina en cok ~32 karakter ve ~2.8 saniye. Var olan dosyanin uzerine YAZMAZ.
"""
import json, os, sys, time

os.environ.setdefault("HF_HUB_OFFLINE", "1")   # model indirme yok; onbellekte yoksa hata verir
MAX_CHARS, MAX_SECONDS = 32, 2.8


def out(o, code=0):
    sys.stdout.buffer.write(json.dumps(o, ensure_ascii=False).encode("utf-8")); sys.stdout.buffer.flush(); sys.exit(code)


def stamp(t):
    t = max(0.0, float(t)); ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return "%02d:%02d:%02d,%03d" % (h, m, s, ms)


def lines_from(words):
    """[(kelime, bas, son)] -> [(bas, son, metin)]"""
    res, cur, start, end = [], [], None, None
    for w, a, b in words:
        w = w.strip()
        if not w: continue
        text = " ".join(cur + [w])
        if cur and (len(text) > MAX_CHARS or b - start > MAX_SECONDS or a - end > 0.8):
            res.append((start, end, " ".join(cur))); cur, start = [], None
        if start is None: start = a
        cur.append(w); end = b
    if cur: res.append((start, end, " ".join(cur)))
    return res


def main():
    if len(sys.argv) < 4: out({"ok": False, "error": "SUBTITLE_ARGS"}, 2)
    audio, target, lang = sys.argv[1], sys.argv[2], sys.argv[3]
    if lang not in ("en", "tr", "auto") or not os.path.isfile(audio): out({"ok": False, "error": "SUBTITLE_ARGS"}, 2)
    if target != "-" and os.path.exists(target): out({"ok": False, "error": "SUBTITLE_TARGET_EXISTS"}, 1)
    t = time.time()
    try:
        from faster_whisper import WhisperModel
        dev = os.environ.get("STUDIO_DEVICE", "cuda")
        try:
            model = WhisperModel("base.en" if lang == "en" else "small", device=dev, device_index=0, compute_type="float16" if dev == "cuda" else "int8")
        except Exception:
            model = WhisperModel("base.en" if lang == "en" else "small", device="cpu", compute_type="int8")
        segs, info = model.transcribe(audio, word_timestamps=True, beam_size=1, language=None if lang == "auto" else lang, vad_filter=True)
        words = [(w.word, w.start, w.end) for sg in segs for w in (sg.words or [])]
    except Exception as e:
        out({"ok": False, "error": "SUBTITLE_TRANSCRIBE_FAILED", "detail": str(e)[:200]}, 1)
    rows = lines_from(words)
    if not rows: out({"ok": False, "error": "SUBTITLE_NO_SPEECH"}, 1)
    if target == "-": out({"ok": True, "rows": [[round(a, 2), round(b, 2), t_] for a, b, t_ in rows][:4000], "lines": len(rows), "language": getattr(info, "language", lang), "seconds": round(time.time() - t, 2)})
    with open(target, "x", encoding="utf-8") as f:
        for i, (a, b, text) in enumerate(rows):
            f.write("%d\n%s --> %s\n%s\n\n" % (i + 1, stamp(a), stamp(max(b, a + 0.3)), text.replace("-->", "->")))
    out({"ok": True, "lines": len(rows), "language": getattr(info, "language", lang), "seconds": round(time.time() - t, 2)})


if __name__ == "__main__":
    main()
