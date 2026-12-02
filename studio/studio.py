"""Mergen Video Studio 2.0 — Mergen'in kendi video motoru (MIT).
Senaryo (storyboard JSON) -> sahne sahne seslendirme (kelime zamanlamali) -> gorsel katmanlar
(stok video/fotograf + CLIP eslestirme, bilgi kartlari, canli grafik, site kaydi, HUD) -> kelime kelime altyazi
-> muzik (otomatik kisma) -> 1080x1920 MP4.

Kullanim:  python studio.py render job.json out_dir
Bagimliliklar: Pillow, numpy, edge-tts, ffmpeg (PATH). Istege bagli: open_clip_torch (gorsel eslestirme), playwright (site kaydi).
"""
import asyncio, glob, hashlib, io, json, math, os, random, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request

# Heterogeneous Architecture: NVIDIA dGPU (NVENC, Whisper CUDA) + AMD Ryzen CPU (FLUX 16GB RAM)
os.environ.setdefault("CUDA_VISIBLE_DEVICES", "0")
os.environ.setdefault("NVIDIA_VISIBLE_DEVICES", "all")
os.environ.setdefault("CUDA_DEVICE_ORDER", "PCI_BUS_ID")
os.environ.setdefault("GGML_CUDA_DEVICE", "0")
os.environ.setdefault("GGML_CUDA_FORCE_DEVICE", "0")
os.environ.setdefault("STUDIO_GPU", "0")
os.environ.setdefault("STUDIO_ENCODER", "nvenc")
os.environ.setdefault("DXGI_GPU_PREFERENCE", "2")
os.environ.setdefault("SDCPP_BACKEND", "cpu")
os.environ["HIP_VISIBLE_DEVICES"] = ""
os.environ["ROCR_VISIBLE_DEVICES"] = ""

# Add CUDA 12 dlls (cublas64_12.dll, cudart64_12.dll) to PATH/DLL directory for ctranslate2 / Faster-Whisper
_sdcpp_bin = r"E:\MERGEN\skills\sdcpp\bin"
if os.path.exists(_sdcpp_bin):
    if _sdcpp_bin not in os.environ.get("PATH", ""):
        os.environ["PATH"] = _sdcpp_bin + os.pathsep + os.environ.get("PATH", "")
    if hasattr(os, "add_dll_directory"):
        try: os.add_dll_directory(_sdcpp_bin)
        except Exception: pass
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1080, 1920, 30
LANG = "en"
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("STUDIO_CACHE", os.path.join(HERE, "cache"))
os.makedirs(CACHE, exist_ok=True)
NOWIN = 0x08000000 if os.name == "nt" else 0

# ------------------------------------------------------------------ kanal kimlikleri
CHANNELS = {
    "ai":     {"name": "Mergen",         "accent": (40, 217, 236), "accent2": (255, 48, 86), "bg": ((6, 14, 24), (10, 30, 48)),  "voice": os.environ.get("STUDIO_VOICE", "mergen"), "tag": "MERGEN"},
    "crypto": {"name": "Mergen Markets", "accent": (56, 217, 169), "accent2": (255, 77, 103), "bg": ((5, 12, 10), (12, 34, 28)), "voice": os.environ.get("STUDIO_VOICE", "mergen"), "tag": "MARKETS"},
    "explains": {"name": "Mergen Explains", "accent": (255, 181, 71), "accent2": (40, 217, 236), "bg": ((14, 10, 4), (40, 28, 10)), "voice": os.environ.get("STUDIO_VOICE", "mergen"), "tag": "EXPLAINS"},
    "mergen": {"name": "Mergen",         "accent": (255, 48, 86),  "accent2": (40, 217, 236), "bg": ((12, 4, 8), (40, 8, 20)),   "voice": os.environ.get("STUDIO_VOICE", "mergen"), "tag": "MERGEN"},
}

def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)

# ------------------------------------------------------------------ yazi tipleri
FONT_FILE = None
for c in [os.path.join(HERE, "fonts", "Montserrat.ttf"), r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf",
          "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]:
    if os.path.exists(c): FONT_FILE = c; break
_fc = {}
def font(size, weight="ExtraBold"):
    k = (size, weight)
    if k not in _fc:
        f = ImageFont.truetype(FONT_FILE, size)
        try: f.set_variation_by_name(weight)
        except Exception: pass
        _fc[k] = f
    return _fc[k]

# Platform guvenli alani ve yerlesim kaydi (V5): cizilen yazi kutularinin birlesimi render sonunda layout.json'a yazilir;
# Node tarafindaki platform denetimi (services/video/platform-qc.js) bunu TikTok/Reels/Shorts arayuz bolgeleriyle karsilastirir.
SAFE_X0, SAFE_X1, HEADER_Y = 120, 920, 232
LAYOUT = {}
def _lay(key, box):
    x0, y0, x1, y1 = [float(v) for v in box]; b = LAYOUT.get(key)
    LAYOUT[key] = [x0, y0, x1, y1] if not b else [min(b[0], x0), min(b[1], y0), max(b[2], x1), max(b[3], y1)]

EMOJI_FONT_FILE = next((c for c in [r"C:\Windows\Fonts\seguiemj.ttf"] if os.path.exists(c)), None)
_efc = {}
def emoji_font(size):
    """Renkli emoji yazi tipi (Segoe UI Emoji, COLR); yoksa None."""
    if not EMOJI_FONT_FILE: return None
    if size not in _efc:
        try: _efc[size] = ImageFont.truetype(EMOJI_FONT_FILE, size)
        except Exception: _efc[size] = None
    return _efc[size]

def text_w(d, t, f):
    return d.textlength(t, font=f)

def wrap(d, t, f, maxw):
    words, lines, cur = t.split(), [], ""
    for w in words:
        s = (cur + " " + w).strip()
        if text_w(d, s, f) <= maxw: cur = s
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines

def tr_upper(s):
    return s.replace("i", "İ").replace("ı", "I").upper()

def ease(t):  # easeOutCubic
    t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3

# ------------------------------------------------------------------ yardimcilar
def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, creationflags=NOWIN, **kw)
    if r.returncode: raise RuntimeError(" ".join(cmd[:3]) + " -> " + (r.stderr or "")[-400:])
    return r

def fetch(url, dest=None, headers=None, timeout=40):
    req = urllib.request.Request(url, headers={"User-Agent": "MergenStudio/2.0", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
    if dest:
        with open(dest, "wb") as f: f.write(data)
        return dest
    return data

def cached(url, ext, headers=None):
    p = os.path.join(CACHE, hashlib.md5(url.encode()).hexdigest() + ext)
    if not os.path.exists(p) or os.path.getsize(p) < 1000: fetch(url, p, headers, timeout=120)
    return p

def gradient(c1, c2, w=W, h=H):
    y = np.linspace(0, 1, h)[:, None, None]
    a = np.array(c1, dtype=np.float32)[None, None, :]; b = np.array(c2, dtype=np.float32)[None, None, :]
    g = (a * (1 - y) + b * y).repeat(w, axis=1)
    return Image.fromarray(g.astype(np.uint8), "RGB")

def cover(img, w=W, h=H, zoom=1.0, cx=0.5, cy=0.5):
    iw, ih = img.size; s = max(w / iw, h / ih) * zoom
    nw, nh = int(iw * s) + 1, int(ih * s) + 1
    im = img.resize((nw, nh), Image.BILINEAR)
    x = int((nw - w) * cx); y = int((nh - h) * cy)
    return im.crop((x, y, x + w, y + h))

# ------------------------------------------------------------------ seslendirme (kelime zamanlamali)
# Politika karari B (2026-10-04): edge-tts ile video seslendirme / render / export ENGELLI (fail-closed).
# Bulut seslendirme yolu kaldirildi; yalnizca yerel "mergen" (Kokoro) sesi kullanilabilir.
VOICE_NARRATION_BLOCK = "VOICE_EXPORT_BLOCKED: video seslendirme engelli; yerel ses yalniz onizleme icindir (KOKORO_PREVIEW_ONLY)."
EDGE_TTS_BLOCK = "EDGE_TTS_EXPORT_BLOCKED: edge-tts video seslendirme icin kullanilamaz (politika karari B). Yalniz yerel 'mergen' sesi desteklenir."
# Onayli render bileti (render_ticket.py). Yalniz `render` girisinde, gecerli biletle True olur; aksi halde seslendirme engelli kalir.
_TICKET = False

def _whisper_device():
    dev = os.environ.get("STUDIO_DEVICE")
    if dev in ("cuda", "cpu"):
        return dev, ("float16" if dev == "cuda" else "int8")
    try:
        import ctranslate2
        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16"
    except Exception:
        pass
    try:
        import torch
        if torch.cuda.is_available():
            return "cuda", "float16"
    except Exception:
        pass
    return "cpu", "int8"

_fw = None
def align_words(wav):
    """Yerel ses (Kokoro) kelime zamani vermez: faster-whisper ile kelime kelime hizalanir."""
    global _fw
    from faster_whisper import WhisperModel
    if _fw is None:
        dev, ctype = _whisper_device()
        try:
            kwargs = {"device_index": 0} if dev == "cuda" else {}
            _fw = WhisperModel(os.environ.get("STUDIO_ALIGN_MODEL", "base.en"), device=dev, compute_type=ctype, local_files_only=True, **kwargs)
        except Exception:
            try:
                _fw = WhisperModel(os.environ.get("STUDIO_ALIGN_MODEL", "base.en"), device="cpu", compute_type="int8", local_files_only=True)
            except Exception:
                _fw = WhisperModel(os.environ.get("STUDIO_ALIGN_MODEL", "base.en"), device="cpu", compute_type="int8")
    segs, _ = _fw.transcribe(wav, word_timestamps=True, beam_size=1, language="en")
    return [{"w": w.word.strip(), "t": w.start, "d": max(0.05, w.end - w.start)} for sg in segs for w in (sg.words or []) if w.word.strip()]

def snap_to_script(text, heard, total):
    """Altyazida Whisper'in duydugu degil, senaryodaki DOGRU kelimeler gorunsun; zamanlar Whisper'dan alinir."""
    import difflib
    norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())
    script = text.split()
    if not heard: return [{"w": w, "t": i * total / len(script), "d": total / len(script) * 0.9} for i, w in enumerate(script)]
    sm = difflib.SequenceMatcher(None, [norm(w) for w in script], [norm(h["w"]) for h in heard], autojunk=False)
    times = [None] * len(script)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag in ("equal", "replace"):
            for k in range(i2 - i1):
                j = j1 + min(k * max(1, j2 - j1) // max(1, i2 - i1), max(0, j2 - j1 - 1))
                if j < len(heard) and j2 > j1: times[i1 + k] = (heard[j]["t"], heard[j]["d"])
    for i in range(len(script)):  # eslesmeyenleri komsulardan doldur
        if times[i] is None:
            prev = next((times[k] for k in range(i - 1, -1, -1) if times[k]), (0.0, 0.2))
            times[i] = (prev[0] + prev[1] + 0.02, 0.25)
    return [{"w": w, "t": t, "d": d} for w, (t, d) in zip(script, times)]

def tts(text, voice, rate, out):
    # Faz 1A (2026-10-04): video seslendirme / render / export icin HICBIR ses saglayicisi onayli degil.
    # Yerel Kokoro yalniz acik HUD onizlemesi icindir (KOKORO_PREVIEW_ONLY). Sentez cagrisi yapilmaz.
    # Yerel render modu (2026-10-09): onaya bagli tek seferlik render bileti dogrulandiysa yerel Kokoro (yalniz Ingilizce) kullanilir.
    if _TICKET is not True:
        log("seslendirme engellendi:", voice)
        raise RuntimeError(VOICE_NARRATION_BLOCK)
    if voice == "mergen" and os.environ.get("STUDIO_NARRATION_ENGINE") == "supertonic":
        # Kullanici karari (2026-10-10): video sesi sohbetle ayni ses (Supertonic 3, M5; yerel, ag yok). Motor render basinda secilir;
        # dosyalar yerinde degilse render HATA verir, render ortasinda baska sese GECILMEZ. Bilet kurali yukarida aynen uygulanir.
        _hf = os.environ.get("HF_HUB_OFFLINE"); sys.path.insert(0, HERE); import voice_tr as vt
        if _hf is None: os.environ.pop("HF_HUB_OFFLINE", None)   # voice_tr bu bayragi kendi icin acar; render'in diger modelleri (hizalama, gorsel eslestirme) etkilenmesin
        if not vt.st_ready(): raise RuntimeError("NARRATION_ENGINE_MISSING: secilen video sesi (Supertonic) kurulu degil.")
        wav = out[:-4] + "_k.wav"
        if os.path.exists(wav): os.remove(wav)
        info = vt.synth_st_expressive(wav, "en", text); dur = float(info["seconds"])   # cumle bazinda hiz/duraklama (2026-11-05)
        # R1.1: Vocal mastering chain
        master_voice(wav, wav)
        aligned = True
        try: words = snap_to_script(text, align_words(wav), dur)
        except Exception as e:
            log("hizalama hatasi:", e); n = max(1, len(text.split())); aligned = False
            words = [{"w": w, "t": i * dur / n, "d": dur / n * 0.9} for i, w in enumerate(text.split())]
        # R1.3: Snappy breath & dead-air scrubber (ayri adim: basarisiz olursa hizalama ve ses oldugu gibi kalir).
        # Hizalama yoksa kirpilmaz: esit aralikli tahmini zamanlarla kesmek kelime yutar (2026-10-31).
        if aligned:
            try: wav, words, dur = scrub_dead_air(wav, words, sentence_pause=(0.8, 0.5), comma_pause=(0.45, 0.26))   # cumle/virgul sonu nefesi korunur
            except Exception as e: log("bosluk kirpma atlandi:", e)
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-b:a", "192k", out])
        return words
    if voice == "mergen":   # Kokoro video sesi 2026-10-17'de kaldirildi: videolar yalniz secili Supertonic sesiyle; baska sese GECILMEZ
        raise RuntimeError("NARRATION_ENGINE_MISSING: video sesi yalniz Supertonic (STUDIO_NARRATION_ENGINE=supertonic).")
    log("seslendirme engellendi:", voice)
    raise RuntimeError(EDGE_TTS_BLOCK)

def duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(r.stdout.strip() or 0)

# ------------------------------------------------------------------ Neuro-Acoustics & Vocal Mastering (Agenda 1: R1.1 - R1.5)
MASTER_VOCAL_FILTER = (
    "highpass=f=80,"
    "equalizer=f=220:t=q:w=1.0:g=2.5,"
    "equalizer=f=500:t=q:w=2.0:g=-3.0,"
    "highshelf=f=10000:g=3.0,"
    "acompressor=threshold=-16dB:ratio=3.5:attack=5:release=50,"
    "alimiter=limit=-1.5dB:level=false"
)

def master_voice(raw_wav_path, mastered_wav_path=None):
    """R1.1 Studio Vocal Mastering Chain: 80Hz HPF, 220Hz warmth, 500Hz mud notch, 10kHz air shelf, limiter/compressor."""
    if not mastered_wav_path:
        mastered_wav_path = raw_wav_path
    tmp_out = mastered_wav_path + ".tmp.wav" if mastered_wav_path == raw_wav_path else mastered_wav_path
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw_wav_path, "-af", MASTER_VOCAL_FILTER, "-ar", "44100", "-ac", "1", tmp_out])
    if tmp_out != mastered_wav_path:
        shutil.move(tmp_out, mastered_wav_path)
    return mastered_wav_path

def scrub_dead_air(wav_path, words_timeline, max_pause=0.32, target_pause=0.18, out_wav_path=None, sentence_pause=None, comma_pause=None):
    """R1.3 Snappy Breath & Dead-Air Scrubber: Trims silences >140ms down to 60ms without pitch distortion.
    sentence_pause / comma_pause = (esik, hedef): noktalama sonrasi bosluk icin ayri sinir (2026-11-05: her cumle sonu nefesini
    0,18 sn'ye indirmek okumayi robotiklestiriyordu). Verilmezse eski davranis aynen."""
    import soundfile as sf
    audio, sr = sf.read(wav_path)
    total_len = len(audio)
    total_dur = total_len / sr

    if not words_timeline:
        if out_wav_path and out_wav_path != wav_path:
            sf.write(out_wav_path, audio, sr)
            return out_wav_path, words_timeline, total_dur
        return wav_path, words_timeline, total_dur

    orig_words = [dict(w) for w in words_timeline]
    adj_words = [dict(w) for w in words_timeline]

    # Yutulan kelime korumasi (2026-10-31): hizalayicinin zamanlari yanilabilir; bir aralik yalniz GERCEKTEN sessizse kesilir
    # (10 ms pencerelerin hepsi tepe seviyesinin 40 dB altinda). Konusma varsa o aralik kesilmez, kayma da uygulanmaz.
    mono = np.abs(audio if audio.ndim == 1 else audio.mean(axis=1)).astype(np.float32)
    hop = max(1, int(sr * 0.01))
    peak = float(mono.max()) if len(mono) else 0.0
    thr = max(peak * (10 ** (-40 / 20)), 1e-4)
    def quiet(a, b):
        a, b = max(0, int(a)), min(total_len, int(b))
        if b <= a: return True
        seg = mono[a:b]; n = len(seg) // hop
        if n == 0: return float(np.sqrt(np.mean(seg ** 2))) < thr
        rms = np.sqrt(np.mean(seg[:n * hop].reshape(n, hop) ** 2, axis=1))
        return bool(rms.max() < thr)

    kept_slices = []
    cur_sample = 0
    cum_shift = 0.0

    # 1. Leading pause
    first_w = orig_words[0]
    lead_silence = first_w["t"]
    if lead_silence > max_pause and quiet(0, (first_w["t"] - target_pause) * sr):
        excess = lead_silence - target_pause
        cur_sample = max(0, int((first_w["t"] - target_pause) * sr))
        cum_shift += excess
        adj_words[0]["t"] = target_pause
    else:
        adj_words[0]["t"] = orig_words[0]["t"]

    # 2. Inter-word silences
    # Symmetrically distribute target_pause: 50% trailing coda room for previous word ending,
    # and 50% leading onset room for next word attack so syllables are never clipped
    for i in range(1, len(orig_words)):
        prev_end = orig_words[i-1]["t"] + orig_words[i-1]["d"]
        curr_start = orig_words[i]["t"]
        gap = curr_start - prev_end
        mp, tp = max_pause, target_pause
        pw = str(orig_words[i-1].get("w", "")).rstrip("\"'”’)")
        if sentence_pause and pw[-1:] in ".!?…": mp, tp = sentence_pause
        elif comma_pause and pw[-1:] in ",;:": mp, tp = comma_pause
        p_half = tp * 0.5

        if gap > mp and quiet((prev_end + p_half) * sr, (curr_start - p_half) * sr):
            excess = gap - tp
            keep_until = min(total_len, int((prev_end + p_half) * sr))
            if keep_until > cur_sample:
                kept_slices.append((cur_sample, keep_until))
            cur_sample = max(0, int((curr_start - p_half) * sr))
            if cur_sample < keep_until:
                cur_sample = keep_until
            cum_shift += excess

        adj_words[i]["t"] = max(0.0, orig_words[i]["t"] - cum_shift)

    # 3. Trailing pause
    last_end = orig_words[-1]["t"] + orig_words[-1]["d"]
    tail_silence = total_dur - last_end
    if tail_silence > max_pause and quiet((last_end + target_pause) * sr, total_len):
        keep_until = int((last_end + target_pause) * sr)
        kept_slices.append((cur_sample, keep_until))
    else:
        kept_slices.append((cur_sample, total_len))

    parts = [audio[s:e] for s, e in kept_slices if e > s]
    scrubbed = np.concatenate(parts, axis=0) if parts else audio

    if not out_wav_path:
        out_wav_path = wav_path.replace(".wav", "_scrubbed.wav")
        if out_wav_path == wav_path:
            out_wav_path = wav_path + "_scrubbed.wav"

    sf.write(out_wav_path, scrubbed, sr)
    new_dur = len(scrubbed) / sr
    return out_wav_path, adj_words, new_dur

def inject_silence_drop(audio_plan, climax_time, drop_dur=0.15):
    """R1.2 Silence Drop / Micro-Cut Impact: Mutes music and dialogue tracks during [climax_time - drop_dur, climax_time].
    Uyari (2026-10-31): bu yardimci hazir parcayi susturur; konusma o araliktaysa kelime yutar. Render hatti bunun yerine
    sessizligi sahneye EKLER (bkz. render: plan[climax_idx - 1]["dur"] += drop_dur)."""
    drop_start = max(0.0, climax_time - drop_dur)
    drop_end = climax_time

    if isinstance(audio_plan, dict):
        plan = dict(audio_plan)
        import soundfile as sf
        for k in ("dialogue", "dialogue_track", "voice", "voice_wav", "music", "music_track", "music_file"):
            track = plan.get(k)
            if track and os.path.exists(track):
                out_p = track.replace(".wav", "_dropped.wav").replace(".mp3", "_dropped.wav")
                data, sr = sf.read(track)
                s_idx = int(drop_start * sr)
                e_idx = int(drop_end * sr)
                if s_idx < len(data):
                    data[s_idx:min(len(data), e_idx)] = 0.0
                sf.write(out_p, data, sr)
                plan[k] = out_p
        plan.setdefault("silence_drops", []).append({
            "start": round(drop_start, 4),
            "end": round(drop_end, 4),
            "duration": drop_dur,
            "climax_time": climax_time
        })
        return plan
    elif isinstance(audio_plan, list):
        return audio_plan
    return audio_plan

def detect_climax_time(scenes, plan):
    """Detects climax/punchline scene time and returns (climax_time, scene_index)."""
    climax_idx = None
    for i, s in enumerate(scenes):
        if s.get("climax") or s.get("punchline") or s.get("revelation") or s.get("highlight"):
            climax_idx = i; break
        if (s.get("visual") or {}).get("type") in ("climax", "punchline", "revelation"):
            climax_idx = i; break
    if climax_idx is None:
        if len(scenes) >= 3:
            climax_idx = len(scenes) - 2
        else:
            climax_idx = max(0, len(scenes) - 1)
    t_climax = sum(plan[k]["dur"] for k in range(min(climax_idx, len(plan))))
    return t_climax, climax_idx

def mix_audio_master(dialogue_track, music_track, sfx_events, output_path, target_lufs=-14.0, true_peak=-1.5, lra=7.0):
    """R1.5 Dynamic Ducking (-14dB dialogue, +6dB pause swell) & EBU R128 (-14 LUFS, -1.5 dB True Peak)."""
    tot_dur = duration(dialogue_track) if (dialogue_track and os.path.exists(dialogue_track)) else 10.0

    sfx_wav = None
    if isinstance(sfx_events, list) and sfx_events:
        sfx_dict = ensure_sfx()
        ins = []; fl = []
        for k2, ev in enumerate(sfx_events[:60]):
            at, name = ev[0], ev[1]
            vol = ev[2] if len(ev) > 2 else 0.8
            p = sfx_dict.get(name) or (name if os.path.exists(name) else None)
            if p:
                ins += ["-i", p]
                ms = int(at * 1000)
                fl.append(f"[{len(ins)//2 - 1}:a]adelay={ms}|{ms},volume={(vol * 0.25):.3f}[e{k2}]")
        if fl:
            sfx_wav = output_path + ".sfx.tmp.wav"
            mix_line = "".join(f"[e{k2}]" for k2 in range(len(fl))) + f"amix=inputs={len(fl)}:normalize=0,atrim=0:{tot_dur:.2f}[s]"
            fl.append(mix_line)
            run(["ffmpeg", "-y", "-loglevel", "error", *ins, "-filter_complex", ";".join(fl), "-map", "[s]", "-ar", "44100", "-ac", "2", sfx_wav])
    elif isinstance(sfx_events, str) and os.path.exists(sfx_events):
        sfx_wav = sfx_events

    loud_filter = f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}"

    if music_track and os.path.exists(music_track):
        if sfx_wav and os.path.exists(sfx_wav):
            fc = (
                f"[1:a]aloop=loop=-1:size=2e9,atrim=0:{tot_dur:.2f},volume=2.0[m_boost];"
                f"[0:a]asplit=2[dia_mix][dia_sc];"
                f"[m_boost][dia_sc]sidechaincompress=threshold=0.015:ratio=10:attack=10:release=350[m_ducked];"
                f"[dia_mix][m_ducked][2:a]amix=inputs=3:duration=first:normalize=0,{loud_filter}[a]"
            )
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", dialogue_track, "-i", music_track, "-i", sfx_wav,
                 "-filter_complex", fc, "-map", "[a]", "-ar", "44100", "-ac", "2", output_path])
        else:
            fc = (
                f"[1:a]aloop=loop=-1:size=2e9,atrim=0:{tot_dur:.2f},volume=2.0[m_boost];"
                f"[0:a]asplit=2[dia_mix][dia_sc];"
                f"[m_boost][dia_sc]sidechaincompress=threshold=0.015:ratio=10:attack=10:release=350[m_ducked];"
                f"[dia_mix][m_ducked]amix=inputs=2:duration=first:normalize=0,{loud_filter}[a]"
            )
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", dialogue_track, "-i", music_track,
                 "-filter_complex", fc, "-map", "[a]", "-ar", "44100", "-ac", "2", output_path])
    else:
        if sfx_wav and os.path.exists(sfx_wav):
            fc = f"[0:a][1:a]amix=inputs=2:duration=first:normalize=0,{loud_filter}[a]"
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", dialogue_track, "-i", sfx_wav,
                 "-filter_complex", fc, "-map", "[a]", "-ar", "44100", "-ac", "2", output_path])
        else:
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", dialogue_track, "-af", loud_filter,
                 "-ar", "44100", "-ac", "2", output_path])

    if sfx_wav and sfx_wav.endswith(".sfx.tmp.wav") and os.path.exists(sfx_wav):
        try: os.remove(sfx_wav)
        except Exception: pass

    return output_path

# ------------------------------------------------------------------ Agenda 4: Extreme Hardware Utilization & Kinetic Motion Graphics (R4.1 - R4.5)

# R4.1 NVENC Hardware Acceleration
NVENC_FLAGS = ["-c:v", "h264_nvenc", "-preset", "p5", "-cq", "21", "-pix_fmt", "yuv420p"]
CPU_FALLBACK_FLAGS = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"]
_DETECTED_ENCODER = None

def get_video_encoder(probe=True):
    """R4.1: Auto-probe GPU and installed FFmpeg for h264_nvenc support, with graceful libx264 fallback."""
    global _DETECTED_ENCODER
    env_enc = os.environ.get("STUDIO_ENCODER")
    if env_enc:
        if env_enc.lower() in ("nvenc", "h264_nvenc", "gpu"):
            return list(NVENC_FLAGS)
        elif env_enc.lower() in ("cpu", "libx264"):
            return list(CPU_FALLBACK_FLAGS)

    if _DETECTED_ENCODER is not None:
        return list(_DETECTED_ENCODER)

    if probe:
        try:
            r = subprocess.run(["ffmpeg", "-encoders"], capture_output=True, text=True, creationflags=NOWIN)
            if "h264_nvenc" in r.stdout:
                test = subprocess.run([
                    "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "nullsrc=s=64x64:d=0.04",
                    "-c:v", "h264_nvenc", "-preset", "p5", "-cq", "21", "-f", "null", "-"
                ], capture_output=True, creationflags=NOWIN)
                if test.returncode == 0:
                    _DETECTED_ENCODER = list(NVENC_FLAGS)
                    return list(_DETECTED_ENCODER)
        except Exception as e:
            log("NVENC probe error, falling back to CPU:", e)

    _DETECTED_ENCODER = list(CPU_FALLBACK_FLAGS)
    return list(_DETECTED_ENCODER)

detect_video_encoder = get_video_encoder

# R4.2 RAM-Disk / In-Memory VFS Pipeline
def get_vfs_temp_dir():
    """R4.2: High-speed RAM-disk or VFS cache directory."""
    ram_disk = os.environ.get("STUDIO_RAMDISK")
    if ram_disk and os.path.isdir(ram_disk):
        p = os.path.join(ram_disk, f"studio_vfs_{os.getpid()}_{int(time.time()*1000)}")
        os.makedirs(p, exist_ok=True)
        return p, True
    if os.name == "nt" and os.path.exists("R:\\"):
        p = os.path.join("R:\\", f"studio_vfs_{os.getpid()}_{int(time.time()*1000)}")
        os.makedirs(p, exist_ok=True)
        return p, True
    p = tempfile.mkdtemp(prefix="studio_vfs_")
    return p, False

def compose_audio_in_memory(plan, sfx_events=None, silence_drop=None, sfx_dict=None, sr=44100):
    """R4.2: In-memory audio compositing: dialogue concatenation, silence drop, and SFX mixing in RAM."""
    import soundfile as sf
    tot_dur = sum(p["dur"] for p in plan)
    tot_samples = int(round(tot_dur * sr))
    master = np.zeros((tot_samples, 2), dtype=np.float32)

    cur_sample = 0
    for p in plan:
        dur_samples = int(round(p["dur"] * sr))
        mp3 = p.get("mp3")
        if mp3 and os.path.exists(mp3):
            try:
                data, in_sr = sf.read(mp3)
                if data.ndim == 1:
                    data = np.column_stack((data, data))
                if in_sr != sr:
                    # Dogrusal aradegerleme (2026-10-31): eskiden en yakin ornek secimi "s/s" seslerini bozuyordu
                    new_len = int(len(data) * sr / in_sr); xi = np.linspace(0, len(data) - 1, new_len); x0 = np.arange(len(data))
                    data = np.column_stack([np.interp(xi, x0, data[:, c]) for c in range(data.shape[1])]).astype(np.float32)
                if len(data) > dur_samples + int(0.01 * sr):
                    log(f"UYARI: sahne sesi ayrilan sureden uzun ({len(data) / sr:.2f}s > {p['dur']:.2f}s); son kisim kesilecek: {os.path.basename(mp3)}")
                n_copy = min(len(data), dur_samples)
                master[cur_sample : cur_sample + n_copy] = data[:n_copy]
            except Exception as e:
                log(f"In-memory audio decode fallback for {mp3}: {e}")
                r = subprocess.run([
                    "ffmpeg", "-loglevel", "error", "-i", mp3, "-f", "f32le", "-ar", str(sr), "-ac", "2", "pipe:1"
                ], stdout=subprocess.PIPE, creationflags=NOWIN)
                if r.stdout:
                    raw = np.frombuffer(r.stdout, dtype=np.float32).reshape((-1, 2))
                    n_copy = min(len(raw), dur_samples)
                    master[cur_sample : cur_sample + n_copy] = raw[:n_copy]
        cur_sample += dur_samples

    if silence_drop:
        if isinstance(silence_drop, dict):
            t_climax = float(silence_drop.get("climax_t") or silence_drop.get("start_time") or 0.0)
            drop_dur = float(silence_drop.get("duration") or 0.15)
            if "start_time" in silence_drop and "climax_t" not in silence_drop:
                s_drop = max(0, int(round(t_climax * sr)))
                e_drop = min(tot_samples, int(round((t_climax + drop_dur) * sr)))
            else:
                s_drop = max(0, int(round((t_climax - drop_dur) * sr)))
                e_drop = min(tot_samples, int(round(t_climax * sr)))
        elif isinstance(silence_drop, (list, tuple)):
            t_climax, drop_dur = float(silence_drop[0]), float(silence_drop[1])
            s_drop = max(0, int(round((t_climax - drop_dur) * sr)))
            e_drop = min(tot_samples, int(round(t_climax * sr)))
        else:
            s_drop, e_drop = 0, 0
        if e_drop > s_drop:
            master[s_drop:e_drop] = 0.0

    if sfx_events and sfx_dict:
        for ev in sfx_events[:60]:
            if isinstance(ev, dict):
                at = float(ev.get("time") if ev.get("time") is not None else ev.get("start", 0.0))
                name = ev.get("type") or ev.get("name")
                vol = float(ev.get("vol", 1.0))
            elif isinstance(ev, (list, tuple)):
                at = float(ev[0])
                name = ev[1]
                vol = float(ev[2]) if len(ev) > 2 else 1.0
            else:
                continue
            if name in ("whoosh", "whoosh_swoosh"):
                continue
            p = sfx_dict.get(name) or (name if os.path.exists(str(name)) else None)
            if p and os.path.exists(p):
                try:
                    sfx_data, sfx_sr = sf.read(p)
                    if sfx_data.ndim == 1:
                        sfx_data = np.column_stack((sfx_data, sfx_data))
                    start_s = int(at * sr)
                    end_s = min(tot_samples, start_s + len(sfx_data))
                    if end_s > start_s:
                        copy_len = end_s - start_s
                        master[start_s:end_s] += sfx_data[:copy_len] * float(vol * 0.125)
                except Exception as e:
                    log(f"In-memory SFX mix error ({name}):", e)

    return master

# R4.3 Hormozi / MrBeast Kinetic Subtitles Math & Geometry
CANVAS_9_16 = {
    "width": 1080,
    "height": 1920,
    "safe_top": 250,
    "safe_bottom": 1620,
}

KEYWORD_EMOJI_MAP = {
    "money": "💰", "cash": "💵", "profit": "📈", "rich": "🤑", "price": "🏷️", "cost": "💳", "million": "💎",
    "ai": "🤖", "bot": "🤖", "robot": "🤖", "algorithm": "⚡", "code": "💻", "tech": "📱", "data": "📊",
    "rocket": "🚀", "launch": "🚀", "growth": "📈", "grow": "📈", "fire": "🔥", "hot": "🔥", "insane": "🤯", "crazy": "🤯",
    "warning": "⚠️", "alert": "🚨", "danger": "🚨", "stop": "⛔", "secret": "🤫", "hack": "🔓", "lock": "🔒",
    "crypto": "🪙", "bitcoin": "🪙", "automation": "⚡", "star": "⭐", "time": "⏱️", "clock": "⏰",
    "save": "💾", "bookmark": "🔖", "brain": "🧠", "think": "💡", "developer": "👨‍💻", "chart": "📊",
    "fast": "⚡", "slow": "🐢", "error": "❌", "success": "✅", "win": "🏆",
    # Turkish keyword synonyms
    "para": "💰", "uyari": "⚠️", "tehlike": "🚨", "sifre": "🔒", "roket": "🚀", "kod": "💻", "yapay": "🤖",
    "indirim": "🏷️", "yapayzeka": "🤖",
}

TURKISH_TRANSLIT_MAP = str.maketrans({
    "ı": "i", "İ": "i", "I": "i",
    "ğ": "g", "Ğ": "g",
    "ü": "u", "Ü": "u",
    "ş": "s", "Ş": "s",
    "ö": "o", "Ö": "o",
    "ç": "c", "Ç": "c",
})

def transliterate_turkish(text: str) -> str:
    if not text:
        return ""
    return text.translate(TURKISH_TRANSLIT_MAP)

def get_keyword_emoji(raw_word):
    """R4.3: Automated keyword-to-emoji mapping for viral short-form subtitles."""
    if not raw_word or not isinstance(raw_word, str):
        return None
    trans = transliterate_turkish(raw_word).lower()
    clean = re.sub(r"[^a-zA-Z0-9]", "", trans)
    if clean in KEYWORD_EMOJI_MAP:
        return KEYWORD_EMOJI_MAP[clean]
    words = [w for w in re.split(r"[^a-zA-Z0-9]+", trans) if w]
    for w in words:
        if w in KEYWORD_EMOJI_MAP:
            return KEYWORD_EMOJI_MAP[w]
    return None

def calculate_spring_bounce(dt):
    """R4.3: Micro-scale spring bounce scale: 1.0 + 0.15 * exp(-14 * dt) * cos(22 * dt)."""
    if dt < 0:
        return 1.0
    decay = math.exp(-14.0 * dt)
    oscillation = math.cos(22.0 * dt)
    scale = 1.0 + 0.15 * decay * oscillation
    return round(scale, 4)

calculate_spring_bounce_scale = calculate_spring_bounce

def clamp_vertical_safe_zone(y, element_height=60):
    """R4.3: 9:16 vertical video safe zone enforcement (250px < y < 1620px)."""
    min_y = CANVAS_9_16["safe_top"]
    max_y = CANVAS_9_16["safe_bottom"] - element_height
    return int(min(max_y, max(min_y, y)))

# R4.4 Pattern Interrupt & Dual-Focus Stimulation
PATTERN_INTERRUPT_SPECS = {
    "trigger_threshold_sec": 3.2,
    "trigger_time_offset_sec": 3.0,
    "min_zoom_scale": 1.05,
    "max_zoom_scale": 1.15,
}

def evaluate_pattern_interrupt(scene_dur, elapsed_time=3.0):
    """R4.4 Pattern Interrupt: Scenes >3.2s trigger micro-zoom punch at t ≈ 3.0s."""
    if scene_dur > PATTERN_INTERRUPT_SPECS["trigger_threshold_sec"] and elapsed_time >= 2.9:
        return {
            "trigger": True,
            "type": "micro_zoom",
            "scale": 1.10,
            "timestamp": 3.0,
            "ambient_texture_active": True,
            "ambientTextureActive": True,
        }
    return {
        "trigger": False,
        "type": None,
        "scale": 1.0,
        "timestamp": None,
        "ambient_texture_active": False,
        "ambientTextureActive": False,
    }

check_pattern_interrupt = evaluate_pattern_interrupt

def apply_ambient_motion_texture(im, t, ch=None):
    """R4.4: Secondary ambient motion texture (floating micro-particles) for Gen-Z retention."""
    d = ImageDraw.Draw(im, "RGBA")
    accent = ch.get("accent", (40, 217, 236)) if ch else (40, 217, 236)
    for idx in range(18):
        x0 = (idx * 67 + 31) % W
        y0 = (idx * 103 + 59) % H
        vx = 14 + (idx % 7) * 4
        vy = 22 + (idx % 5) * 5
        px = int((x0 + vx * t + 15 * math.sin(0.8 * t + idx)) % W)
        py = int((y0 - vy * t) % H)
        radius = 2 + (idx % 3)
        alpha = int(35 + 20 * math.sin(t * 2 + idx))
        d.ellipse([px - radius, py - radius, px + radius, py + radius], fill=accent + (alpha,))
    return im

# R4.5 Cinematic Grading & Device Mockups
CINEMATIC_GRADING_SPECS = {
    "teal_orange_lut": True,
    "film_grain_opacity": 0.02,
    "vignette_falloff": 0.22,
}

def apply_cinematic_grading(im, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.22):
    """R4.5 Cinematic Grading:
    - Teal & Orange contrast curve (shadows -> cyan/teal, highlights -> warm amber/orange)
    - 2% organic film grain
    - Soft radial vignette (falloff 15%-25%)
    """
    has_alpha = (im.mode == "RGBA")
    if has_alpha:
        alpha = np.array(im.getchannel("A"), dtype=np.uint8)
        rgb_im = im.convert("RGB")
    else:
        rgb_im = im.convert("RGB")
        alpha = None

    w, h = rgb_im.size
    arr = np.array(rgb_im, dtype=np.float32) / 255.0

    if teal_orange:
        lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
        shadow_weight = np.clip(1.0 - 2.0 * lum, 0.0, 1.0)[..., None]
        arr[..., 0] = np.clip(arr[..., 0] - 0.08 * shadow_weight[..., 0], 0.0, 1.0)
        arr[..., 1] = np.clip(arr[..., 1] + 0.03 * shadow_weight[..., 0], 0.0, 1.0)
        arr[..., 2] = np.clip(arr[..., 2] + 0.08 * shadow_weight[..., 0], 0.0, 1.0)

        highlight_weight = np.clip(2.0 * lum - 1.0, 0.0, 1.0)[..., None]
        arr[..., 0] = np.clip(arr[..., 0] + 0.08 * highlight_weight[..., 0], 0.0, 1.0)
        arr[..., 1] = np.clip(arr[..., 1] + 0.03 * highlight_weight[..., 0], 0.0, 1.0)
        arr[..., 2] = np.clip(arr[..., 2] - 0.06 * highlight_weight[..., 0], 0.0, 1.0)

    if grain_opacity and grain_opacity > 0:
        rng = random.Random(42)
        tile_w, tile_h = 270, 480
        tile_vals = [rng.gauss(0.0, grain_opacity) for _ in range(tile_w * tile_h)]
        tile = np.array(tile_vals, dtype=np.float32).reshape((tile_h, tile_w, 1))
        tiled_noise = np.tile(tile, (h // tile_h + 1, w // tile_w + 1, 3))[:h, :w, :]
        arr = np.clip(arr + tiled_noise, 0.0, 1.0)

    if vignette_falloff and vignette_falloff > 0:
        cx, cy = w / 2.0, h / 2.0
        max_dist_sq = cx * cx + cy * cy
        y_coords, x_coords = np.ogrid[:h, :w]
        dist_sq = (x_coords - cx) ** 2 + (y_coords - cy) ** 2
        vignette = 1.0 - float(vignette_falloff) * (dist_sq / max_dist_sq)
        arr = arr * vignette[..., None]

    out_arr = (np.clip(arr, 0.0, 1.0) * 255.0).astype(np.uint8)
    res = Image.fromarray(out_arr, "RGB")
    if has_alpha:
        res = res.convert("RGBA")
        res.putalpha(Image.fromarray(alpha, "L"))
    return res

DEVICE_MOCKUP_SPECS = {
    "iphone15": {
        "bezelWidth": 24,
        "cornerRadius": 48,
        "dynamicIsland": {"x": 540, "y": 80, "width": 220, "height": 60},
    },
    "macbook": {
        "bezelWidth": 32,
        "cornerRadius": 16,
        "notch": {"x": 540, "y": 35, "width": 180, "height": 35},
    },
}

def wrap_device_mockup(demo_frame, device="iphone15", target_size=(W, H)):
    """R4.5 Device Mockups: Realistic iPhone 15 Pro and MacBook Pro frame wrappers."""
    if device not in DEVICE_MOCKUP_SPECS:
        device = "iphone15"

    tw, th = target_size
    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)

    if device == "iphone15":
        specs = DEVICE_MOCKUP_SPECS["iphone15"]
        bezel = specs["bezelWidth"]
        radius = specs["cornerRadius"]
        phone_w = min(tw - 100, 960)
        phone_h = min(th - 200, 1680)
        x0 = (tw - phone_w) // 2
        y0 = (th - phone_h) // 2
        x1 = x0 + phone_w
        y1 = y0 + phone_h

        sh = Image.new("RGBA", (phone_w + 50, phone_h + 50), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle([25, 25, phone_w + 25, phone_h + 25], radius + 8, fill=(0, 0, 0, 160))
        sh = sh.filter(ImageFilter.GaussianBlur(20))
        canvas.paste(sh, (x0 - 25, y0 - 15), sh)

        d.rounded_rectangle([x0, y0, x1, y1], radius, fill=(35, 38, 44), outline=(85, 90, 100), width=4)

        screen_x0 = x0 + bezel
        screen_y0 = y0 + bezel
        screen_w = phone_w - bezel * 2
        screen_h = phone_h - bezel * 2
        screen_radius = max(8, radius - bezel // 2)

        df_w, df_h = demo_frame.size
        scale = min(screen_w / df_w, screen_h / df_h)
        nw, nh = max(1, int(df_w * scale)), max(1, int(df_h * scale))
        scaled_demo = demo_frame.resize((nw, nh), Image.LANCZOS)

        screen_img = Image.new("RGBA", (screen_w, screen_h), (10, 14, 22, 255))
        screen_img.paste(scaled_demo, ((screen_w - nw) // 2, (screen_h - nh) // 2))

        di = specs["dynamicIsland"]
        di_w = di["width"]
        di_h = di["height"]
        di_x0 = (screen_w - di_w) // 2
        di_y0 = 36
        ImageDraw.Draw(screen_img).rounded_rectangle([di_x0, di_y0, di_x0 + di_w, di_y0 + di_h], di_h // 2, fill=(0, 0, 0, 255))
        ImageDraw.Draw(screen_img).ellipse([di_x0 + di_w - 48, di_y0 + di_h // 2 - 8, di_x0 + di_w - 32, di_y0 + di_h // 2 + 8], fill=(22, 26, 36))

        mask = Image.new("L", (screen_w, screen_h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, screen_w, screen_h], screen_radius, fill=255)
        canvas.paste(screen_img, (screen_x0, screen_y0), mask)

    elif device == "macbook":
        specs = DEVICE_MOCKUP_SPECS["macbook"]
        bezel = specs["bezelWidth"]
        radius = specs["cornerRadius"]
        lap_w = min(tw - 80, 1000)
        lap_h = int(lap_w * 0.65)
        x0 = (tw - lap_w) // 2
        y0 = (th - lap_h) // 2 - 40
        x1 = x0 + lap_w
        y1 = y0 + lap_h

        sh = Image.new("RGBA", (lap_w + 60, lap_h + 60), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle([30, 30, lap_w + 30, lap_h + 30], radius + 6, fill=(0, 0, 0, 170))
        sh = sh.filter(ImageFilter.GaussianBlur(24))
        canvas.paste(sh, (x0 - 30, y0 - 15), sh)

        d.rounded_rectangle([x0, y0, x1, y1], radius, fill=(28, 30, 34), outline=(80, 84, 90), width=3)

        screen_x0 = x0 + bezel
        screen_y0 = y0 + bezel
        screen_w = lap_w - bezel * 2
        screen_h = lap_h - bezel * 2 - 12
        screen_radius = max(6, radius - 4)

        df_w, df_h = demo_frame.size
        if df_h > df_w * 1.05:  # 2026-11-18: dikey kare laptop ekraninda minik portre kalmasin: ekran oranina ustten kirp
            ch_ = max(1, int(df_w * screen_h / screen_w)); demo_frame = demo_frame.crop((0, 0, df_w, min(df_h, ch_))); df_w, df_h = demo_frame.size
        scale = min(screen_w / df_w, screen_h / df_h)
        nw, nh = max(1, int(df_w * scale)), max(1, int(df_h * scale))
        scaled_demo = demo_frame.resize((nw, nh), Image.LANCZOS)

        screen_img = Image.new("RGBA", (screen_w, screen_h), (8, 10, 14, 255))
        screen_img.paste(scaled_demo, ((screen_w - nw) // 2, (screen_h - nh) // 2))

        notch = specs["notch"]
        nw_w = notch["width"]
        nw_h = notch["height"]
        nw_x0 = (screen_w - nw_w) // 2
        ImageDraw.Draw(screen_img).rounded_rectangle([nw_x0, 0, nw_x0 + nw_w, nw_h], 8, fill=(15, 17, 20, 255))

        mask = Image.new("L", (screen_w, screen_h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, screen_w, screen_h], screen_radius, fill=255)
        canvas.paste(screen_img, (screen_x0, screen_y0), mask)

        deck_y0 = y1 + 2
        deck_y1 = deck_y0 + 16
        deck_w = lap_w + 50
        deck_x0 = (tw - deck_w) // 2
        d.rounded_rectangle([deck_x0, deck_y0, deck_x0 + deck_w, deck_y1], 8, fill=(45, 48, 54), outline=(75, 78, 85), width=2)
        d.rounded_rectangle([tw // 2 - 50, deck_y0, tw // 2 + 50, deck_y0 + 5], 3, fill=(20, 22, 26))

    return canvas

def synthesize_smart_thumbnail(job, out_path, hero_frame=None, format="jpg"):
    """R4.5 Dedicated High-CTR Smart Thumbnail Synthesizer:
    - Bold contrast typography with 8px stroke and drop shadow
    - Gold / white fills with neon accent badge
    - Teal & Orange background contrast
    - Auto-scales typography to prevent text overflow
    """
    w, h = 1080, 1920
    if hero_frame is not None:
        if isinstance(hero_frame, str) and os.path.exists(hero_frame):
            base = Image.open(hero_frame).convert("RGB")
        elif isinstance(hero_frame, Image.Image):
            base = hero_frame.convert("RGB")
        else:
            base = Image.new("RGB", (w, h), (14, 18, 28))
        base = cover(base, w=w, h=h)
    else:
        bg_cand = None
        for s in job.get("scenes", []):
            p = (s.get("visual") or {}).get("path")
            if p and os.path.exists(p):
                bg_cand = p
                break
        if bg_cand:
            base = cover(Image.open(bg_cand).convert("RGB"), w=w, h=h)
        else:
            base = Image.new("RGB", (w, h), (12, 16, 26))

    graded = apply_cinematic_grading(base, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.25)
    thumb = graded.convert("RGBA")

    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ds = ImageDraw.Draw(shade)
    for y in range(h):
        if y < 700:
            alpha = int(180 * (1.0 - y / 700.0) ** 0.8)
        elif y > 1100:
            alpha = int(220 * ((y - 1100.0) / 820.0) ** 1.2)
        else:
            alpha = 60
        ds.line([(0, y), (w, y)], fill=(0, 0, 0, alpha))
    thumb = Image.alpha_composite(thumb, shade)

    d = ImageDraw.Draw(thumb)
    titles = job.get("titles") or {}
    headline = titles.get("curiosity_gap") or titles.get("direct_utility") or job.get("title") or "THE SECRET AI HACK"
    headline = headline.upper().strip()
    badge_text = job.get("badge") or "AI SECRET"

    badge_f = font(38, "Black")
    bw = int(text_w(d, badge_text, badge_f)) + 36
    bh = 58
    bx = (w - bw) // 2
    by = 380
    accent_gold = (255, 215, 0)
    d.rounded_rectangle([bx, by, bx + bw, by + bh], 20, fill=accent_gold + (255,), outline=(0, 0, 0), width=3)
    d.text((bx + 18, by + 10), badge_text, font=badge_f, fill=(0, 0, 0))

    max_w = w - 140
    size = 110
    f = font(size, "Black")
    lines = wrap(d, headline, f, max_w)
    while (len(lines) > 4 or any(text_w(d, ln, f) > max_w for ln in lines)) and size > 48:
        size = int(size * 0.9)
        f = font(size, "Black")
        lines = wrap(d, headline, f, max_w)

    line_h = int(size * 1.15)
    start_y = 520

    for i, ln in enumerate(lines[:4]):
        lw = text_w(d, ln, f)
        lx = (w - lw) // 2
        ly = start_y + i * line_h
        fill_col = accent_gold if (i == len(lines) - 1 or len(lines) == 1) else (255, 255, 255)
        d.text((lx + 6, ly + 6), ln, font=f, fill=(0, 0, 0, 240), stroke_width=8, stroke_fill=(0, 0, 0))
        d.text((lx, ly), ln, font=f, fill=fill_col, stroke_width=8, stroke_fill=(0, 0, 0))

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    thumb_rgb = thumb.convert("RGB")
    if format.lower() in ("jpg", "jpeg"):
        thumb_rgb.save(out_path, "JPEG", quality=92)
    else:
        thumb_rgb.save(out_path, "PNG")

    return out_path


# ------------------------------------------------------------------ CLIP ile gorsel eslestirme (istege bagli)
_clip = None
def clip_rank(query, images):
    """images: [(key, PIL)] -> en uygun sirada key listesi. CLIP yoksa gelen sira korunur."""
    global _clip
    try:
        import torch, open_clip
        if _clip is None:
            m, _, pre = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k")
            _clip = (m.eval(), pre, open_clip.get_tokenizer("ViT-B-32"))
        m, pre, tok = _clip
        with torch.no_grad():
            t = m.encode_text(tok([query])); t /= t.norm(dim=-1, keepdim=True)
            x = torch.stack([pre(im.convert("RGB")) for _, im in images])
            v = m.encode_image(x); v /= v.norm(dim=-1, keepdim=True)
            s = (v @ t.T).squeeze(1).tolist()
        return [k for _, k in sorted(zip(s, [k for k, _ in images]), reverse=True)]
    except ImportError:
        return [k for k, _ in images]

# ------------------------------------------------------------------ stok kaynaklari
def pexels_videos(q, n=8):
    key = os.environ.get("PEXELS_API_KEY")
    if not key: return []
    u = "https://api.pexels.com/videos/search?" + urllib.parse.urlencode({"query": q, "per_page": n, "orientation": "portrait"})
    j = json.loads(fetch(u, headers={"Authorization": key}))
    out = []
    for v in j.get("videos", []):
        files = [f for f in v["video_files"] if f.get("width") and f["width"] < f["height"] and f["width"] >= 720]
        files = sorted(files, key=lambda f: abs(f["width"] - 1080)) or sorted(v["video_files"], key=lambda f: -(f.get("width") or 0))
        if files: out.append({"id": "pxv%s" % v["id"], "thumb": v["image"], "url": files[0]["link"], "dur": v.get("duration", 0), "kind": "video"})
    return out

def pexels_photos(q, n=8):
    key = os.environ.get("PEXELS_API_KEY")
    if not key: return []
    u = "https://api.pexels.com/v1/search?" + urllib.parse.urlencode({"query": q, "per_page": n, "orientation": "portrait"})
    j = json.loads(fetch(u, headers={"Authorization": key}))
    return [{"id": "pxp%s" % p["id"], "thumb": p["src"]["medium"], "url": p["src"]["large2x"], "kind": "photo"} for p in j.get("photos", [])]

def pixabay_videos(q, n=8):
    key = os.environ.get("PIXABAY_API_KEY")
    if not key: return []
    u = "https://pixabay.com/api/videos/?" + urllib.parse.urlencode({"key": key, "q": q, "per_page": n})
    j = json.loads(fetch(u))
    out = []
    for v in j.get("hits", []):
        f = v["videos"].get("large") or v["videos"].get("medium")
        if f and f.get("url"): out.append({"id": "pbv%s" % v["id"], "thumb": f.get("thumbnail") or v["videos"]["tiny"].get("thumbnail", ""), "url": f["url"], "dur": v.get("duration", 0), "kind": "video"})
    return out

USED = set()
def pick_media(query, want="video"):
    cands = []
    try: cands += pexels_videos(query) if want == "video" else pexels_photos(query)
    except Exception as e: log("pexels:", e)
    try:
        if want == "video": cands += pixabay_videos(query)
    except Exception as e: log("pixabay:", e)
    cands = [c for c in cands if c["id"] not in USED and c.get("thumb")]
    if not cands: return None
    thumbs = []
    for c in cands[:12]:
        try: thumbs.append((c["id"], Image.open(cached(c["thumb"], ".jpg"))))
        except Exception: pass
    order = clip_rank(query, thumbs) if thumbs else [c["id"] for c in cands]
    best = next(c for c in cands if c["id"] == order[0]); USED.add(best["id"])
    best["path"] = cached(best["url"], ".mp4" if best["kind"] == "video" else ".jpg")
    return best


# ------------------------------------------------------------------ yapay zeka gorselleri (FLUX.1-schnell, stable-diffusion.cpp, yerel)
_sd_cands = [
    os.environ.get("SDCPP_DIR"),
    os.path.join(os.environ.get("MERGEN_HOME", r"E:\MERGEN"), "skills", "sdcpp"),
    r"E:\MERGEN\skills\sdcpp"
]
SD_DIR = next((p for p in _sd_cands if p and os.path.exists(p)), r"E:\MERGEN\skills\sdcpp")
STYLE = {"ai": "sleek futuristic tech aesthetic, cyan and deep blue neon accents, cinematic lighting, ultra detailed",
         "crypto": "cinematic finance aesthetic, emerald green and dark tones, dramatic volumetric light, ultra detailed",
         "mergen": "dark crimson and cyan sci-fi command center aesthetic, holographic, cinematic, ultra detailed",
         "explains": "clean editorial illustration aesthetic, warm amber light on dark background, simple clear shapes, ultra detailed"}

def sd_exe():
    for n in ("sd-cli.exe", "sd.exe", "sd"):
        f = os.path.join(SD_DIR, "bin", n)
        if os.path.exists(f): return f
    return None

def llm_pause(on):
    """4 GB ekran kartinda FLUX ile yerel dil modeli ayni anda sigmaz: gorsel uretimi sirasinda yerel model duraklatilir."""
    if os.name != "nt" or os.environ.get("STUDIO_PAUSE_LLM", "1") != "1": return
    try:
        if on:
            subprocess.run(["schtasks", "/End", "/TN", "Mergen Yerel Model"], capture_output=True, creationflags=NOWIN)
            subprocess.run(["taskkill", "/F", "/IM", "llama-server.exe"], capture_output=True, creationflags=NOWIN); time.sleep(2)
        else:
            subprocess.run(["schtasks", "/Run", "/TN", "Mergen Yerel Model"], capture_output=True, creationflags=NOWIN)
    except Exception as e: log("llm pause:", e)

_paused = [False]
def ai_image(prompt, channel, seed=0, comp="vertical composition"):
    exe = sd_exe()
    if not exe: raise RuntimeError("stable-diffusion.cpp yok")
    full = f"{prompt}, {STYLE.get(channel, STYLE['ai'])}, {comp}, no text, no watermark, no letters"
    out = os.path.join(CACHE, "ai_" + hashlib.md5((full + str(seed)).encode()).hexdigest() + ".png")
    if os.path.exists(out): return out
    if not _paused[0]: llm_pause(True); _paused[0] = True
    m = os.path.join(SD_DIR, "models")

    # Engine secimi: SDXL-Lightning (NVIDIA 4GB optimize) veya FLUX (pasif/yedek)
    engine = os.environ.get("IMAGE_ENGINE", "sdxl").lower()
    sdxl_file = os.environ.get("SDXL_MODEL", os.path.join(m, "sdxl_lightning_4step.q4_0.gguf"))
    if engine == "sdxl" and os.path.isfile(sdxl_file):
        cmd = [exe, "-m", sdxl_file,
               "-p", full, "--cfg-scale", "1.0", "--sampling-method", "euler", "--steps", "4",
               "-W", os.environ.get("SDCPP_W", "512"), "-H", os.environ.get("SDCPP_H", "896"),
               "--seed", str(seed or random.randint(1, 10**6)), "--backend", "CUDA0", "--vae-tiling", "-o", out]
        extra = os.environ.get("SDCPP_ARGS", "").split()
        t = time.time(); r = subprocess.run(cmd + extra, capture_output=True, text=True, creationflags=NOWIN, timeout=300)
        if r.returncode or not os.path.exists(out): raise RuntimeError("SDXL hata: " + (r.stderr or r.stdout)[-300:])
        log(f"SDXL-Lightning gorsel {time.time()-t:.0f}s (NVIDIA CUDA0): {prompt[:60]}")
        return out

    # FLUX (Pasif / Guvenli Yedek Motor)
    backend = os.environ.get("SDCPP_BACKEND", "cpu")
    cmd = [exe, "--diffusion-model", os.path.join(m, "flux1-schnell-Q4_0.gguf"), "--vae", os.path.join(m, "ae.safetensors"),
           "--clip_l", os.path.join(m, "clip_l-Q8_0.gguf"), "--t5xxl", os.path.join(m, "t5xxl-Q4_0.gguf"),
           "-p", full, "--cfg-scale", "1.0", "--sampling-method", "euler", "--steps", "4", "-W", os.environ.get("SDCPP_W", "512"), "-H", os.environ.get("SDCPP_H", "896"),
           "--seed", str(seed or random.randint(1, 10**6)), "--vae-tiling", "-o", out]
    if backend and backend.lower() != "cpu":
        cmd += ["--backend", backend]
    else:
        cmd += ["--offload-to-cpu", "--clip-on-cpu"]
    extra = os.environ.get("SDCPP_ARGS", "").split()
    t = time.time(); r = subprocess.run(cmd + extra, capture_output=True, text=True, creationflags=NOWIN, timeout=900)
    if r.returncode or not os.path.exists(out): raise RuntimeError("FLUX hata: " + (r.stderr or r.stdout)[-300:])
    log(f"FLUX gorsel (pasif) {time.time()-t:.0f}s ({backend.upper()}): {prompt[:60]}")
    return out

def ai_image_from(init, prompt, channel, seed=0, strength=0.6, mask=None):
    """Var olan gorselden uretim (img2img); mask verilirse yalniz beyaz bolge yeniden uretilir. Ayni yerel FLUX; ag yok.
    init/mask: boyutlari 16'nin kati olan PNG dosyalari (cagiran hazirlar). Cikti onbellege yazilir."""
    exe = sd_exe()
    if not exe: raise RuntimeError("stable-diffusion.cpp yok")
    with Image.open(init) as im: w, h = im.size
    full = f"{prompt}, {STYLE.get(channel, STYLE['ai'])}, no text, no watermark, no letters"
    with open(init, "rb") as fh: key = hashlib.md5(fh.read()).hexdigest()
    if mask:
        with open(mask, "rb") as fh: key += hashlib.md5(fh.read()).hexdigest()
    out = os.path.join(CACHE, "ai2_" + hashlib.md5((full + str(seed) + f"{strength:.2f}" + key).encode()).hexdigest() + ".png")
    if os.path.exists(out): return out
    if not _paused[0]: llm_pause(True); _paused[0] = True
    m = os.path.join(SD_DIR, "models")

    # Engine secimi: SDXL-Lightning (NVIDIA 4GB optimize) veya FLUX (pasif/yedek)
    engine = os.environ.get("IMAGE_ENGINE", "sdxl").lower()
    sdxl_file = os.environ.get("SDXL_MODEL", os.path.join(m, "sdxl_lightning_4step.q4_0.gguf"))
    if engine == "sdxl" and os.path.isfile(sdxl_file):
        cmd = [exe, "-m", sdxl_file,
               "-p", full, "-i", init, "--strength", f"{strength:.2f}", "--cfg-scale", "1.0", "--sampling-method", "euler", "--steps", "6",
               "-W", str(w), "-H", str(h),
               "--seed", str(seed or random.randint(1, 10**6)), "--backend", "CUDA0", "--vae-tiling", "-o", out]
        if mask: cmd += ["--mask", mask]
        extra = os.environ.get("SDCPP_ARGS", "").split()
        t = time.time(); r = subprocess.run(cmd + extra, capture_output=True, text=True, creationflags=NOWIN, timeout=300)
        if r.returncode or not os.path.exists(out): raise RuntimeError("SDXL hata: " + (r.stderr or r.stdout)[-300:])
        log(f"SDXL-Lightning img2img {time.time()-t:.0f}s (NVIDIA CUDA0): {prompt[:60]}")
        return out

    # FLUX (Pasif / Guvenli Yedek Motor)
    backend = os.environ.get("SDCPP_BACKEND", "cpu")
    cmd = [exe, "--diffusion-model", os.path.join(m, "flux1-schnell-Q4_0.gguf"), "--vae", os.path.join(m, "ae.safetensors"),
           "--clip_l", os.path.join(m, "clip_l-Q8_0.gguf"), "--t5xxl", os.path.join(m, "t5xxl-Q4_0.gguf"),
           "-p", full, "-i", init, "--strength", f"{strength:.2f}", "--cfg-scale", "1.0", "--sampling-method", "euler", "--steps", "6", "-W", str(w), "-H", str(h),
           "--seed", str(seed or random.randint(1, 10**6)), "--vae-tiling", "-o", out]
    if backend and backend.lower() != "cpu":
        cmd += ["--backend", backend]
    else:
        cmd += ["--offload-to-cpu", "--clip-on-cpu"]
    if mask: cmd += ["--mask", mask]
    extra = os.environ.get("SDCPP_ARGS", "").split()
    t = time.time(); r = subprocess.run(cmd + extra, capture_output=True, text=True, creationflags=NOWIN, timeout=900)
    if r.returncode or not os.path.exists(out): raise RuntimeError("FLUX hata: " + (r.stderr or r.stdout)[-300:])
    log(f"FLUX img2img (pasif) {time.time()-t:.0f}s ({backend.upper()}): {prompt[:60]}")
    return out

ESRGAN_FILE = "RealESRGAN_x4plus.pth"   # BSD-3-Clause; kullanici onayiyla 2026-10-10'da indirildi. Yalniz sd-cli (C++) okur; Python ile ACILMAZ.
def esrgan_model():
    f = os.path.join(SD_DIR, "models", "esrgan", ESRGAN_FILE)
    return f if os.path.isfile(f) else None

def esrgan_upscale(src, out):
    """Model tabanli 4 kat buyutme (Real-ESRGAN, yerel; ag yok). src/out: PNG yollari. Yavas: 640x640 icin yaklasik 3 dakika."""
    exe = sd_exe(); mdl = esrgan_model()
    if not exe: raise RuntimeError("stable-diffusion.cpp yok")
    if not mdl: raise RuntimeError("ESRGAN modeli yok")
    t = time.time(); r = subprocess.run([exe, "-M", "upscale", "--upscale-model", mdl, "-i", src, "-o", out, "--upscale-repeats", "1"], capture_output=True, text=True, creationflags=NOWIN, timeout=900)
    if r.returncode or not os.path.exists(out): raise RuntimeError("ESRGAN hata: " + (r.stderr or r.stdout)[-300:])
    log(f"ESRGAN buyutme {time.time()-t:.0f}s")
    return out

# ------------------------------------------------------------------ katman uretecleri: her biri f(t, dur) -> PIL RGB (W,H)
class VideoBG:
    """Stok video: 1080x1920'e kirpilir, sahne suresine uzatilir; hafif yakinlasma ve karartma."""
    def __init__(self, path, dur, seed=0):
        self.dur = dur; self.proc = None; self.path = path
        src = max(0.1, duration(path))
        rem = max(0.0, dur - src)
        pad = f",tpad=stop_mode=clone:stop_duration={rem:.3f}" if rem > 0 else ""
        vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}{pad},eq=brightness=-0.06:saturation=1.08"
        self.proc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", path, "-t", f"{dur:.3f}", "-vf", vf, "-an",
                                      "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], stdout=subprocess.PIPE, creationflags=NOWIN)
        self.last = Image.new("RGB", (W, H)); self.z0 = 1.0; self.z1 = 1.06 + random.Random(seed).random() * 0.04
    def frame(self, t):
        buf = self.proc.stdout.read(W * H * 3)
        if len(buf) == W * H * 3: self.last = Image.frombuffer("RGB", (W, H), buf, "raw", "RGB", 0, 1)
        z = self.z0 + (self.z1 - self.z0) * (t / max(self.dur, 0.01))
        return cover(self.last, zoom=z) if z > 1.001 else self.last.copy()
    def close(self):
        if self.proc: self.proc.stdout.close(); self.proc.wait()

class PhotoBG:
    """Fotograf: Ken Burns (yavas yakinlasma + kayma). vary=True: sahneden sahneye yakinlasma/uzaklasma ve hiz degisir (uretilmis gorsel kipi)."""
    def __init__(self, path, dur, seed=0, vary=False):
        self.img = Image.open(path).convert("RGB"); self.dur = dur; r = random.Random(seed)
        self.z = (1.0, 1.14); self.c0 = (r.random(), r.random()); self.c1 = (r.random(), r.random())
        if vary:
            amt = 1.10 + r.random() * 0.12; self.z = (1.0, amt) if seed % 3 else (amt, 1.0)   # her ucuncu sahne uzaklasir
            if seed % 2: self.c1 = (self.c0[0], self.c1[1])                                          # bazi sahneler yalniz dikey kayar
        if self.img.width < W: self.img = self.img.resize((W, int(self.img.height * W / self.img.width)), Image.LANCZOS)
    def frame(self, t):
        k = t / max(self.dur, 0.01)
        return cover(self.img, zoom=self.z[0] + (self.z[1] - self.z[0]) * k, cx=self.c0[0] + (self.c1[0] - self.c0[0]) * k, cy=self.c0[1] + (self.c1[1] - self.c0[1]) * k)
    def close(self): pass

class BrandBG:
    """Kanal renklerinde hareketli arka plan (izgara + parcaciklar)."""
    def __init__(self, ch, dur, seed=0, canvas_size=None):
        cw, ch_h = canvas_size if canvas_size else (W, H)
        self.w, self.h = cw, ch_h
        self.base = gradient(*ch["bg"], w=cw, h=ch_h); self.ch = ch; r = random.Random(seed)
        self.pts = [(r.random() * cw, r.random() * ch_h, 1 + r.random() * 3, 10 + r.random() * 40) for _ in range(70)]
        g = Image.new("RGBA", (cw, ch_h), (0, 0, 0, 0)); d = ImageDraw.Draw(g); a = ch["accent"]
        for x in range(0, cw, 90): d.line([(x, 0), (x, ch_h)], fill=a + (16,), width=1)
        for y in range(0, ch_h, 90): d.line([(0, y), (cw, y)], fill=a + (16,), width=1)
        self.grid = g
    def frame(self, t):
        im = self.base.copy(); ov = self.grid.copy(); d = ImageDraw.Draw(ov); a = self.ch["accent"]
        sx = int((t * 18) % 90); ov = ov.transform(ov.size, Image.AFFINE, (1, 0, sx, 0, 1, sx)); d = ImageDraw.Draw(ov)
        for x, y, s, v in self.pts:
            yy = (y - t * v) % self.h; d.ellipse([x - s, yy - s, x + s, yy + s], fill=a + (90,))
        im.paste(ov, (0, 0), ov); return im
    def close(self): pass

_BAD_PAGE_RX = re.compile(r"(\b404\b|\b403\b|\b410\b|\b50[0-4]\b|not found|page (isn.t|is not|can.t be) (available|found)|no longer available|access denied|forbidden|bad gateway|"
                          r"sayfa bulunamad|sayfa mevcut de|bulunamad[ıi]|eri[sş]im engellendi|this site can.t be reached|err_[a-z_]+|just a moment|attention required|enable javascript)", re.I)

def assert_page_ok(resp, pg, url=""):
    """2026-11-18: 404/hata/bos/bot-engeli sayfasi videoya girmesin. Ekran goruntusunden ONCE cagrilir; sorun varsa RuntimeError
    (cagiran sahne gorselini yedege dusurur: marka arka plani / baslik karti)."""
    st = getattr(resp, "status", None) if resp is not None else None
    if resp is None or (st is not None and st >= 400):
        raise RuntimeError("sayfa kullanilamaz: HTTP %s (%s)" % (st if st is not None else "yanit yok", str(url)[:80]))
    try: title = pg.title() or ""
    except Exception: title = ""
    try: body = pg.evaluate("() => (document.body && document.body.innerText || '').slice(0, 4000)") or ""
    except Exception: body = ""
    try: media = pg.evaluate("() => document.querySelectorAll('img,video,canvas,svg').length") or 0
    except Exception: media = 0
    if _BAD_PAGE_RX.search(title) or (len(body) < 1500 and _BAD_PAGE_RX.search(body)):
        raise RuntimeError("sayfa hata/404/engel sayfasi gibi (%s): %s" % (str(url)[:80], (title or body)[:60].replace("\n", " ")))
    if len(body.strip()) < 20 and media == 0:
        raise RuntimeError("sayfa bos (%s)" % str(url)[:80])

class ScreenBG:
    """Bir web sayfasinin gercek goruntusu (Playwright), yukaridan asagi yavas kaydirma — ozgun ekran icerigi."""
    def __init__(self, url, dur, ch, seed=0):
        self.dur = dur; self.ch = ch
        p = os.path.join(CACHE, hashlib.md5(url.encode()).hexdigest() + "_page.png")
        if not os.path.exists(p):
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                b = pw.chromium.launch(channel=os.environ.get("STUDIO_BROWSER") or None)
                pg = b.new_page(viewport={"width": 720, "height": 1280}, device_scale_factor=1.5)
                try:
                    resp = pg.goto(url, wait_until="networkidle", timeout=45000); pg.wait_for_timeout(1200)
                    assert_page_ok(resp, pg, url)
                    pg.screenshot(path=p, full_page=True)
                finally: b.close()
        img = Image.open(p).convert("RGB")
        self.w = W - 120; img = img.resize((self.w, int(img.height * self.w / img.width)), Image.LANCZOS)
        self.img = img.crop((0, 0, self.w, min(img.height, 6000))); self.bg = BrandBG(ch, dur, seed)
        self.view_h = 1320
    def frame(self, t):
        im = self.bg.frame(t); k = ease(t / max(self.dur, 0.01)); maxs = max(0, self.img.height - self.view_h)
        y = int(maxs * min(1.0, k * 0.9)); crop = self.img.crop((0, y, self.w, y + self.view_h))
        mockup = wrap_device_mockup(crop, device="iphone15", target_size=(W, H))
        im.paste(mockup, (0, 0), mockup)
        return im
    def close(self): pass


class DemoBG:
    """Canli arac demosu: gercek tarayicida sayfayi acar, imlecle gezinir, tiklar, yazar ve KAYDEDER (Playwright video).
    actions: [{"do":"wait","s":1}, {"do":"scroll","px":900}, {"do":"click","text":"Pricing"}, {"do":"type","selector":"input","text":"..."}, {"do":"hover","text":"..."}]"""
    CURSOR_JS = """(() => { if (window.__mc) return; const c = document.createElement('div'); window.__mc = c;
      c.style.cssText = 'position:fixed;left:0;top:0;width:26px;height:26px;border-radius:50%;background:rgba(40,217,236,.35);border:3px solid #28d9ec;box-shadow:0 0 18px #28d9ec;z-index:2147483647;pointer-events:none;transform:translate(-50%,-50%);transition:left .05s linear,top .05s linear';
      document.documentElement.appendChild(c);
      document.addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
      document.addEventListener('mousedown', () => { c.animate([{transform:'translate(-50%,-50%) scale(1)'},{transform:'translate(-50%,-50%) scale(1.8)',background:'rgba(255,48,86,.5)'},{transform:'translate(-50%,-50%) scale(1)'}], {duration:420}); }, true); })()"""
    def __init__(self, v, dur, ch, seed=0):
        self.dur = dur; self.ch = ch; self.bg = BrandBG(ch, dur, seed)
        desktop = v.get("viewport") == "desktop"; vw, vh = (1280, 800) if desktop else (540, 960)
        key = hashlib.md5(json.dumps([v.get("url"), v.get("actions"), vw, round(dur, 1)], sort_keys=True).encode()).hexdigest()
        mp4 = os.path.join(CACHE, "demo_" + key + ".mp4")
        if not os.path.exists(mp4): self.record(v, vw, vh, dur, mp4)
        self.fw, self.fh = W - 120, 1320; self.desktop = desktop
        if desktop:  # 2026-11-18: yatay kayit YATAY kalir (eskiden dikey 960x1320'ye kirpilip laptop cercevesinde portre gorunuyordu)
            self.fh = int(self.fw * vh / vw) // 2 * 2; self.sw = self.fw; vf = f"scale={self.fw}:{self.fh},fps={FPS}"
        else:
            self.sw = self.fw; vf = f"scale={self.fw}:{self.fh}:force_original_aspect_ratio=increase,crop={self.fw}:{self.fh},fps={FPS}"
        self.proc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", mp4, "-t", f"{dur:.3f}", "-vf", vf, "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
                                     stdout=subprocess.PIPE, creationflags=NOWIN)
        self.last = Image.new("RGB", (self.sw, self.fh), (10, 14, 20))
        self.mask = Image.new("L", (self.fw, self.fh), 0); ImageDraw.Draw(self.mask).rounded_rectangle([0, 0, self.fw, self.fh], 26, fill=255)

    def record(self, v, vw, vh, dur, mp4):
        from playwright.sync_api import sync_playwright
        tmpd = tempfile.mkdtemp(prefix="demo_")
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel=os.environ.get("STUDIO_BROWSER") or None)
            ctx = b.new_context(viewport={"width": vw, "height": vh}, record_video_dir=tmpd, record_video_size={"width": vw, "height": vh}, device_scale_factor=1)
            pg = ctx.new_page(); t0 = time.time()
            try:
                resp = pg.goto(v["url"], wait_until="domcontentloaded", timeout=45000)
                pg.wait_for_timeout(1500); assert_page_ok(resp, pg, v["url"])
            except Exception as e:
                log("demo goto/sayfa denetimi:", str(e)[:120])
                try: ctx.close(); b.close()
                except Exception: pass
                shutil.rmtree(tmpd, ignore_errors=True); raise
            pg.evaluate(self.CURSOR_JS); mx, my = vw / 2, vh / 2; pg.mouse.move(mx, my)
            def glide(x, y, steps=18):
                nonlocal mx, my; pg.mouse.move(x, y, steps=steps); mx, my = x, y
            for a in (v.get("actions") or [{"do": "scroll", "px": 1400}]):
                if time.time() - t0 > dur + 3: break
                try:
                    kind = a.get("do")
                    if kind == "wait": pg.wait_for_timeout(int(float(a.get("s", 1)) * 1000))
                    elif kind == "scroll":
                        px = int(a.get("px", 800)); n = max(6, abs(px) // 60)
                        for _ in range(n): pg.mouse.wheel(0, px / n); pg.wait_for_timeout(45)
                    elif kind in ("click", "hover"):
                        loc = pg.get_by_text(a["text"], exact=False).first if a.get("text") else pg.locator(a["selector"]).first
                        box = loc.bounding_box(timeout=4000)
                        if box:
                            glide(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); pg.wait_for_timeout(250)
                            if kind == "click": pg.mouse.down(); pg.mouse.up(); pg.wait_for_timeout(1200); pg.evaluate(self.CURSOR_JS)
                    elif kind == "type":
                        loc = pg.locator(a.get("selector", "input, textarea")).first; box = loc.bounding_box(timeout=4000)
                        if box: glide(box["x"] + 30, box["y"] + box["height"] / 2); pg.mouse.down(); pg.mouse.up()
                        pg.keyboard.type(str(a.get("text", "")), delay=55)
                        if a.get("enter"): pg.keyboard.press("Enter"); pg.wait_for_timeout(1500)
                    pg.wait_for_timeout(350)
                except Exception as e: log("demo adim atlandi:", a.get("do"), str(e)[:80])
            rest = dur + 0.8 - (time.time() - t0)
            if rest > 0: pg.wait_for_timeout(int(rest * 1000))
            vid = pg.video.path(); ctx.close(); b.close()
        # webm -> mp4, ilk 1.2 sn (sayfa yuklenmesi) kirpilir (R4.1 hardware encoder)
        encargs = get_video_encoder()
        run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "1.2", "-i", vid, *encargs, "-an", mp4])
        shutil.rmtree(tmpd, ignore_errors=True); log("demo kaydedildi:", v.get("url"))

    def frame(self, t):
        buf = self.proc.stdout.read(self.sw * self.fh * 3)
        if len(buf) == self.sw * self.fh * 3: self.last = Image.frombuffer("RGB", (self.sw, self.fh), buf, "raw", "RGB", 0, 1)
        im = self.bg.frame(t)
        if self.desktop:
            crop = self.last
            mockup = wrap_device_mockup(crop, device="macbook", target_size=(W, H))
        else:
            crop = self.last
            mockup = wrap_device_mockup(crop, device="iphone15", target_size=(W, H))
        im.paste(mockup, (0, 0), mockup)
        return im
    def close(self):
        try: self.proc.stdout.close(); self.proc.wait()
        except Exception: pass

# ------------------------------------------------------------------ V4 Kod Animasyonu (Playwright offline sandbox)
FORBIDDEN_CODE_PATTERN = re.compile(
    r'(https?:|ftp:|\/\/|fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|'
    r'<script[^>]+src|<iframe|<link[^>]+href|@import|\bimport\s+|require\s*\(|import\s*\(|'
    r'<\/?object|<\/?embed|\beval\s*\(|\bFunction\s*\(|'
    r'setTimeout\s*\(\s*[\'"`]|setInterval\s*\(\s*[\'"`])',
    re.IGNORECASE
)
MAX_CODE_ANIM_BYTES = 61440

def validate_code_anim(code):
    """Pre-execution static security scanner: dis ag, script-src, eval, buyuk boyut yasak."""
    if not isinstance(code, str) or not code.strip():
        return False, "code_anim code must be a non-empty string"
    raw_bytes = code.encode("utf-8")
    if len(raw_bytes) > MAX_CODE_ANIM_BYTES:
        return False, f"code size exceeds limit ({len(raw_bytes)} bytes > {MAX_CODE_ANIM_BYTES})"
    if FORBIDDEN_CODE_PATTERN.search(code):
        return False, "forbidden patterns detected (external URLs, network calls, dynamic scripts, or eval)"
    return True, ""

def prepare_code_anim_html(code, width, height, ch=None):
    """Normalize HTML/SVG document with proper CSS reset, background, and sizing."""
    code = code.strip()
    accent = "#28d9ec"
    accent2 = "#ff3056"
    bg_color = "#080c14"
    if ch:
        if "accent" in ch and len(ch["accent"]) >= 3:
            accent = f"#{ch['accent'][0]:02x}{ch['accent'][1]:02x}{ch['accent'][2]:02x}"
        if "accent2" in ch and len(ch["accent2"]) >= 3:
            accent2 = f"#{ch['accent2'][0]:02x}{ch['accent2'][1]:02x}{ch['accent2'][2]:02x}"
        if "bg" in ch and len(ch["bg"]) >= 1 and len(ch["bg"][0]) >= 3:
            bg_color = f"#{ch['bg'][0][0]:02x}{ch['bg'][0][1]:02x}{ch['bg'][0][2]:02x}"

    inject_css = f"""<style>
      :root {{ --accent: {accent}; --accent2: {accent2}; --bg: {bg_color}; }}
      * {{ box-sizing: border-box; }}
      html, body {{ margin: 0; padding: 0; width: {width}px; height: {height}px; overflow: hidden; background: {bg_color}; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }}
      svg {{ display: block; width: 100%; height: 100%; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }}
    </style>"""

    if "<html" in code.lower() or "<!doctype" in code.lower():
        if "</head>" in code.lower():
            idx = code.lower().find("</head>")
            return code[:idx] + inject_css + code[idx:]
        else:
            return inject_css + code
    else:
        return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  {inject_css}
</head>
<body>
  {code}
</body>
</html>"""

class CodeAnimBG:
    """Mergen kod animasyonu (V4): Playwright headless Chromium cevrimdisi kum havuzu.
    Ag erisimi kesinlikle engellenir (page.route abort).
    Dis kaynak, fetch, XHR, WebSocket, import, script-src, eval yasaktir.
    Deterministik kare yakalama: document.getAnimations() duraklatilir ve currentTime kare kare ilerletilir.
    Hata veya kural ihlalinde BrandBG uzerine baslik kartina duser (render asla cokmez).
    """
    def __init__(self, v, dur, ch, seed=0, is_horiz=False, say="", canvas_size=None):
        self.dur = max(0.1, float(dur))
        self.ch = ch
        self.seed = seed
        self.say = say or (v.get("text") if isinstance(v, dict) else "") or (v.get("say") if isinstance(v, dict) else "") or "Mergen"
        self.v = v if isinstance(v, dict) else {}

        # Tuval boyutunu belirle (9:16: 1080x1920, 16:9: 1920x1080)
        if canvas_size:
            self.w, self.h = canvas_size
        elif is_horiz or self.v.get("aspect") == "16:9":
            self.w, self.h = 1920, 1080
        else:
            self.w, self.h = W, H

        self.fallback = False
        self.fallback_bg = None
        self.pw = None
        self.browser = None
        self.context = None
        self.page = None

        code = self.v.get("code") or ""
        valid, err = validate_code_anim(code)
        if not valid:
            log(f"code_anim statik dogrulama basarisiz ({err}), karta dusuluyor")
            self.fallback = True
            self.fallback_bg = BrandBG(ch, self.dur, seed, canvas_size=(self.w, self.h))
            return

        html_doc = prepare_code_anim_html(code, self.w, self.h, ch)

        try:
            from playwright.sync_api import sync_playwright
            self.pw = sync_playwright().start()
            browser_channel = os.environ.get("STUDIO_BROWSER") or None
            self.browser = self.pw.chromium.launch(headless=True, channel=browser_channel)
            self.context = self.browser.new_context(
                viewport={"width": self.w, "height": self.h},
                device_scale_factor=1.0,
                offline=True,
            )
            self.page = self.context.new_page()

            # Cevrimdisi ag engeli: yalniz data: ve about: izinli, diger her istek iptal (abort)
            def handle_route(route):
                url = route.request.url
                if url.startswith("data:") or url.startswith("about:"):
                    route.continue_()
                else:
                    route.abort()

            self.page.route("**/*", handle_route)
            self.page.set_content(html_doc, wait_until="domcontentloaded", timeout=10000)

            # Deterministik animasyon ayari: tum animasyonlari duraklat
            self.page.evaluate("""() => {
                document.querySelectorAll('svg').forEach(s => {
                    if (typeof s.pauseAnimations === 'function') s.pauseAnimations();
                });
                document.getAnimations().forEach(a => a.pause());
            }""")
            _lay("code_anim", (0, 0, self.w, self.h))
        except Exception as e:
            log(f"code_anim Playwright baslatma hatasi ({e}), karta dusuluyor")
            self._cleanup_browser()
            self.fallback = True
            self.fallback_bg = BrandBG(ch, self.dur, seed, canvas_size=(self.w, self.h))

    def frame(self, t):
        if self.fallback:
            im = self.fallback_bg.frame(t)
            draw_card(im, t, self.dur, {"type": "title", "text": self.say}, self.ch)
            return im

        try:
            ms = float(t) * 1000.0
            self.page.evaluate("""(ms) => {
                document.querySelectorAll('svg').forEach(s => {
                    if (typeof s.setCurrentTime === 'function') s.setCurrentTime(ms / 1000.0);
                });
                document.getAnimations().forEach(a => {
                    a.currentTime = ms;
                });
            }""", ms)
            buf = self.page.screenshot(type="png")
            im = Image.open(io.BytesIO(buf)).convert("RGB")
            if im.size != (self.w, self.h):
                im = im.resize((self.w, self.h), Image.LANCZOS)
            return im
        except Exception as e:
            log(f"code_anim kare yakalama hatasi t={t:.2f} ({e}), karta dusuluyor")
            if self.fallback_bg is None:
                self.fallback_bg = BrandBG(self.ch, self.dur, self.seed, canvas_size=(self.w, self.h))
            im = self.fallback_bg.frame(t)
            draw_card(im, t, self.dur, {"type": "title", "text": self.say}, self.ch)
            return im

    def _cleanup_browser(self):
        try:
            if self.page: self.page.close()
        except Exception: pass
        try:
            if self.context: self.context.close()
        except Exception: pass
        try:
            if self.browser: self.browser.close()
        except Exception: pass
        try:
            if self.pw: self.pw.stop()
        except Exception: pass
        self.page = self.context = self.browser = self.pw = None

    def close(self):
        self._cleanup_browser()

def draw_code_anim(im, t, dur, v, ch, seed=0, say=""):
    """Renders code_anim frame onto im (in-place). If code is invalid or fails, falls back to draw_card."""
    W_c, H_c = im.size
    code = v.get("code") if isinstance(v, dict) else ""
    valid, err = validate_code_anim(code)
    txt = say or (v.get("text") if isinstance(v, dict) else "") or (v.get("say") if isinstance(v, dict) else "") or "Mergen"
    if not valid:
        draw_card(im, t, dur, {"type": "title", "text": txt}, ch)
        return im
    bg = None
    try:
        bg = CodeAnimBG(v, dur, ch, seed=seed, say=txt, canvas_size=(W_c, H_c))
        f = bg.frame(t)
        im.paste(f, (0, 0))
    except Exception as e:
        log(f"draw_code_anim error: {e}")
        draw_card(im, t, dur, {"type": "title", "text": txt}, ch)
    finally:
        if bg is not None:
            bg.close()
    return im

# ------------------------------------------------------------------ grafik ve kart ciziciler (arka plan uzerine)
def binance_klines(symbol, interval="1h", limit=48):
    u = f"https://data-api.binance.vision/api/v3/klines?symbol={symbol}&interval={interval}&limit={limit}"
    return [(k[0], float(k[1]), float(k[2]), float(k[3]), float(k[4])) for k in json.loads(fetch(u))]

def draw_local_chart(im, t, dur, v, ch):
    """Pure Pillow + numpy motion infographic chart renderer.
    Supports bar, line, and pie charts with smooth ease animations,
    brand palette coloring, axis labels, value labels, and auto-adapts
    to both 9:16 vertical (1080x1920) and 16:9 horizontal (1920x1080) layouts.
    """
    W_c, H_c = im.size
    is_vert = (H_c > W_c)

    kind = str(v.get("kind", "bar")).lower()
    if kind not in ("bar", "line", "pie"):
        kind = "bar"

    raw_series = v.get("series")
    if raw_series is None:
        raw_series = [10, 25, 40]
    values = []
    extracted_labels = []
    for item in raw_series:
        if isinstance(item, (int, float)):
            values.append(float(item))
            extracted_labels.append("")
        elif isinstance(item, dict):
            values.append(float(item.get("value", 0.0)))
            extracted_labels.append(str(item.get("label", "")))
        else:
            try:
                values.append(float(item))
                extracted_labels.append("")
            except Exception:
                values.append(0.0)
                extracted_labels.append("")

    if not values:
        values = [10.0, 20.0, 30.0]
        extracted_labels = ["A", "B", "C"]

    labels = v.get("labels")
    if labels and isinstance(labels, list):
        for idx, l in enumerate(labels):
            if idx < len(extracted_labels):
                extracted_labels[idx] = str(l)
            else:
                extracted_labels.append(str(l))

    for idx in range(len(values)):
        if idx >= len(extracted_labels) or not extracted_labels[idx]:
            if idx < len(extracted_labels):
                extracted_labels[idx] = str(idx + 1)
            else:
                extracted_labels.append(str(idx + 1))

    unit = str(v.get("unit") or "")
    title = str(v.get("title") or "")

    # Outer Card & Plot Area Bounds
    if is_vert:
        bx0, by0, bx1, by1 = 70, 360, W_c - 70, 1440
        px0, py0, px1, py1 = 120, 520, W_c - 120, 1360
    else:
        bx0, by0, bx1, by1 = 160, 130, W_c - 160, 950
        px0, py0, px1, py1 = 240, 250, W_c - 240, 870

    d = ImageDraw.Draw(im, "RGBA")
    card_bg = (10, 16, 26, 220)
    accent = tuple(ch.get("accent", (40, 217, 236)))[:3]
    accent2 = tuple(ch.get("accent2", (255, 48, 86)))[:3]

    d.rounded_rectangle([bx0, by0, bx1, by1], radius=32 if is_vert else 24, fill=card_bg, outline=accent + (130,), width=3)
    _lay("chart", (bx0, by0, bx1, by1))

    # Header / Title
    if title:
        f_title = font(52 if is_vert else 42, "Bold")
        d.text((bx0 + 36, by0 + 28), title, font=f_title, fill=(240, 246, 252, 255))
        tw_t = min(320, text_w(d, title, f_title))
        d.rectangle([bx0 + 36, by0 + (90 if is_vert else 80), bx0 + 36 + tw_t, by0 + (94 if is_vert else 84)], fill=accent + (255,))
    else:
        ch_name = str(ch.get("name", "MERGEN")).upper()
        f_sub = font(34 if is_vert else 28, "Bold")
        hdr_txt = f"{ch_name} STATS"
        d.text((bx0 + 36, by0 + 28), hdr_txt, font=f_sub, fill=(180, 195, 210, 220))
        d.rectangle([bx0 + 36, by0 + (72 if is_vert else 66), bx0 + 130, by0 + (76 if is_vert else 70)], fill=accent + (255,))

    pw = px1 - px0
    ph = py1 - py0
    N = len(values)

    if kind == "bar":
        min_val = min(0.0, min(values))
        max_val = max(values)
        if max_val <= min_val:
            max_val = min_val + 1.0

        base_y = py1 - (50 if is_vert else 40)
        top_limit = py0 + (25 if is_vert else 20)
        avail_h = base_y - top_limit

        # Horizontal grid lines
        for g in range(1, 4):
            gy = base_y - avail_h * (g / 4.0)
            d.line([(px0, gy), (px1, gy)], fill=(255, 255, 255, 24), width=1)
            grid_val = min_val + (max_val - min_val) * (g / 4.0)
            g_str = f"{int(grid_val):,}" if abs(grid_val) >= 10 else f"{grid_val:.1f}"
            d.text((px0 + 6, gy - 20), g_str, font=font(20, "SemiBold"), fill=(140, 155, 170, 140))

        # Bottom baseline
        d.line([(px0 - 15, base_y), (px1 + 15, base_y)], fill=(200, 215, 230, 90), width=2)

        slot_w = pw / max(1, N)
        bar_w = min(110 if is_vert else 130, max(24, slot_w * 0.62))

        for i in range(N):
            val = values[i]
            delay = i * 0.08
            anim_dur = min(1.4, max(0.4, dur * 0.65))
            growth = ease(max(0.0, min(1.0, (t - delay) / anim_dur)))
            cur_val = val * growth
            h = avail_h * ((val - min_val) / (max_val - min_val)) * growth
            cx = px0 + slot_w * (i + 0.5)
            top_y = base_y - h
            bar_col = accent if i % 2 == 0 else accent2

            if growth > 0.005:
                d.rounded_rectangle([cx - bar_w / 2, min(top_y, base_y - 2), cx + bar_w / 2, base_y],
                                    radius=min(14, int(bar_w / 3)), fill=bar_col + (235,), outline=(255, 255, 255, 80), width=1)

            # Value label on top
            if growth > 0.15:
                if abs(cur_val) >= 100:
                    val_txt = f"{int(round(cur_val)):,}"
                elif abs(cur_val) >= 10:
                    val_txt = f"{cur_val:.1f}"
                else:
                    val_txt = f"{cur_val:.2f}"
                if unit:
                    val_txt = f"{val_txt} {unit}"
                f_val = font(28 if is_vert else 24, "Bold")
                vw = text_w(d, val_txt, f_val)
                d.text((cx - vw / 2, top_y - (36 if is_vert else 30)), val_txt, font=f_val, fill=(245, 250, 255, int(255 * growth)))

            # Category label below axis
            lbl = extracted_labels[i]
            f_lbl = font(26 if is_vert else 22, "SemiBold")
            lw = text_w(d, lbl, f_lbl)
            d.text((cx - lw / 2, base_y + 12), lbl, font=f_lbl, fill=(180, 195, 210, 220))

    elif kind == "line":
        min_val = min(values)
        max_val = max(values)
        val_range = max_val - min_val if max_val != min_val else 1.0

        base_y = py1 - (50 if is_vert else 40)
        top_y = py0 + (40 if is_vert else 30)
        plot_h = base_y - top_y

        for g in range(1, 4):
            gy = base_y - plot_h * (g / 4.0)
            d.line([(px0, gy), (px1, gy)], fill=(255, 255, 255, 24), width=1)
            grid_val = min_val + val_range * (g / 4.0)
            g_str = f"{int(grid_val):,}" if abs(grid_val) >= 10 else f"{grid_val:.1f}"
            d.text((px0 + 6, gy - 20), g_str, font=font(20, "SemiBold"), fill=(140, 155, 170, 140))

        d.line([(px0 - 15, base_y), (px1 + 15, base_y)], fill=(200, 215, 230, 90), width=2)

        pts = []
        for i in range(N):
            xi = px0 + (pw / max(1, N - 1)) * i
            yi = base_y - ((values[i] - min_val) / val_range) * plot_h
            pts.append((xi, yi))

        anim_dur = min(1.6, max(0.4, dur * 0.75))
        prog = ease(max(0.0, min(1.0, t / anim_dur)))
        lead_x = px0 + pw * prog

        drawn_pts = []
        lead_pt = None
        for i in range(N - 1):
            p1 = pts[i]
            p2 = pts[i + 1]
            if lead_x >= p2[0]:
                if not drawn_pts:
                    drawn_pts.append(p1)
                drawn_pts.append(p2)
            elif lead_x >= p1[0]:
                if not drawn_pts:
                    drawn_pts.append(p1)
                frac = (lead_x - p1[0]) / (p2[0] - p1[0]) if p2[0] > p1[0] else 1.0
                interp_y = p1[1] + (p2[1] - p1[1]) * frac
                lead_pt = (lead_x, interp_y)
                drawn_pts.append(lead_pt)
                break
        if not drawn_pts:
            drawn_pts = [pts[0]]
            lead_pt = pts[0]
        elif lead_pt is None:
            lead_pt = drawn_pts[-1]

        # Translucent gradient area fill below line using numpy and Pillow
        if len(drawn_pts) >= 2:
            poly = [(drawn_pts[0][0], base_y)] + drawn_pts + [(drawn_pts[-1][0], base_y)]
            poly_tuples = [(int(round(x)), int(round(y))) for x, y in poly]
            min_x = max(0, int(min(p[0] for p in poly_tuples)))
            max_x = min(W_c, int(max(p[0] for p in poly_tuples)) + 1)
            min_y = max(0, int(min(p[1] for p in poly_tuples)))
            max_y = min(H_c, int(base_y) + 1)

            if max_x > min_x and max_y > min_y:
                patch_w = max_x - min_x
                patch_h = max_y - min_y
                mask_patch = Image.new("L", (patch_w, patch_h), 0)
                shifted_poly = [(x - min_x, y - min_y) for x, y in poly_tuples]
                ImageDraw.Draw(mask_patch).polygon(shifted_poly, fill=255)

                alphas = np.linspace(80, 15, patch_h, dtype=np.uint8)
                alpha_2d = np.tile(alphas[:, np.newaxis], (1, patch_w))
                mask_arr = np.array(mask_patch)
                combined_alpha = ((alpha_2d.astype(np.float32) * mask_arr.astype(np.float32)) / 255.0).astype(np.uint8)

                patch_rgba = np.zeros((patch_h, patch_w, 4), dtype=np.uint8)
                patch_rgba[:, :, 0] = accent[0]
                patch_rgba[:, :, 1] = accent[1]
                patch_rgba[:, :, 2] = accent[2]
                patch_rgba[:, :, 3] = combined_alpha

                grad_img = Image.fromarray(patch_rgba, "RGBA")
                im.paste(grad_img, (min_x, min_y), grad_img)

            d = ImageDraw.Draw(im, "RGBA")
            d.line(drawn_pts, fill=accent + (255,), width=5 if is_vert else 4)

        for i in range(N):
            xi, yi = pts[i]
            if xi <= lead_pt[0] + 1.0:
                d.ellipse([xi - 7, yi - 7, xi + 7, yi + 7], fill=(255, 255, 255), outline=accent + (255,), width=3)
                v_num = values[i]
                v_txt = f"{v_num:,.0f}" if abs(v_num) >= 10 else f"{v_num:.1f}"
                if unit:
                    v_txt += f" {unit}"
                f_pt = font(24 if is_vert else 20, "Bold")
                d.text((xi - text_w(d, v_txt, f_pt) / 2, yi - 32), v_txt, font=f_pt, fill=(240, 248, 255, 230))

            lbl = extracted_labels[i]
            f_lbl = font(26 if is_vert else 22, "SemiBold")
            d.text((xi - text_w(d, lbl, f_lbl) / 2, base_y + 12), lbl, font=f_lbl, fill=(180, 195, 210, 220))

        # Glowing leading dot
        lx, ly = lead_pt
        pulse = 1.0 + 0.3 * math.sin(t * 8)
        r_glow = int(16 * pulse)
        glow_alpha = int(70 + 40 * math.sin(t * 8))
        d.ellipse([lx - r_glow, ly - r_glow, lx + r_glow, ly + r_glow], fill=accent + (glow_alpha,))
        d.ellipse([lx - 9, ly - 9, lx + 9, ly + 9], fill=(255, 255, 255), outline=accent + (255,), width=2)

    elif kind == "pie":
        S = sum(max(0.0001, abs(v_val)) for v_val in values)
        angles = [(abs(v_val) / S) * 360.0 for v_val in values]

        palette = [
            accent,
            accent2,
            (255, 181, 71),   # Amber
            (56, 217, 169),   # Emerald
            (140, 100, 255),  # Violet
            (255, 90, 150),   # Pink
            (50, 180, 255),   # Sky blue
            (240, 220, 80),   # Yellow
            (100, 220, 180),  # Mint
            (255, 120, 80),   # Coral
            (180, 140, 240),  # Lavender
            (90, 210, 240)    # Cyan
        ]

        anim_dur = min(1.6, max(0.4, dur * 0.75))
        sweep_prog = ease(max(0.0, min(1.0, t / anim_dur)))
        total_sweep = 360.0 * sweep_prog

        if is_vert:
            cx = W_c / 2
            cy = py0 + ph * 0.35
            R = min(ph * 0.28, pw * 0.38)
        else:
            cx = px0 + pw * 0.30
            cy = (py0 + py1) / 2
            R = min(ph * 0.38, pw * 0.25)

        start_base = -90.0
        accum = 0.0
        for i in range(N):
            target_span = angles[i]
            col = palette[i % len(palette)]
            if accum < total_sweep:
                cur_span = min(target_span, total_sweep - accum)
                s_ang = start_base + accum
                e_ang = s_ang + cur_span
                if cur_span > 0.5:
                    d.pieslice([cx - R, cy - R, cx + R, cy + R], start=s_ang, end=e_ang, fill=col + (235,), outline=(10, 16, 26, 255), width=2)
            accum += target_span

        # Donut center cutout
        r_in = int(R * 0.52)
        d.ellipse([cx - r_in, cy - r_in, cx + r_in, cy + r_in], fill=card_bg, outline=accent + (100,), width=2)

        f_pct = font(42 if is_vert else 36, "Bold")
        pct_str = f"{int(round(100 * sweep_prog))}%"
        pw_str = text_w(d, pct_str, f_pct)
        d.text((cx - pw_str / 2, cy - (26 if is_vert else 22)), pct_str, font=f_pct, fill=(245, 250, 255))

        f_tot = font(22 if is_vert else 18, "SemiBold")
        tot_lbl = unit or "TOTAL"
        tw_tot = text_w(d, tot_lbl, f_tot)
        d.text((cx - tw_tot / 2, cy + (20 if is_vert else 16)), tot_lbl, font=f_tot, fill=(160, 175, 190))

        # Legend
        f_leg = font(24 if is_vert else 22, "SemiBold")
        if is_vert:
            ly_start = cy + R + 35
            two_col = (N > 4)
            col_w = (pw - 20) / 2 if two_col else pw
            for i in range(N):
                c_idx = i % 2 if two_col else 0
                r_idx = i // 2 if two_col else i
                lx = px0 + 10 + c_idx * col_w
                ly = ly_start + r_idx * 44
                if ly + 25 > by1:
                    break
                pct = (abs(values[i]) / S) * 100.0
                col = palette[i % len(palette)]
                lbl = extracted_labels[i]
                d.rounded_rectangle([lx, ly, lx + 20, ly + 20], radius=4, fill=col + (255,))
                leg_txt = f"{lbl} ({pct:.1f}%)"
                d.text((lx + 30, ly - 3), leg_txt, font=f_leg, fill=(235, 240, 248))
        else:
            lx = cx + R + 60
            two_col = (N > 6)
            col_w = (px1 - lx - 20) / 2 if two_col else (px1 - lx)
            ly_start = max(py0 + 20, cy - (min(N, 6) * 44) // 2)
            for i in range(N):
                c_idx = i % 2 if two_col else 0
                r_idx = i // 2 if two_col else i
                cur_lx = lx + c_idx * col_w
                ly = ly_start + r_idx * 44
                if ly + 25 > by1:
                    break
                pct = (abs(values[i]) / S) * 100.0
                col = palette[i % len(palette)]
                lbl = extracted_labels[i]
                d.rounded_rectangle([cur_lx, ly, cur_lx + 20, ly + 20], radius=4, fill=col + (255,))
                leg_txt = f"{lbl} ({pct:.1f}%)"
                d.text((cur_lx + 30, ly - 3), leg_txt, font=f_leg, fill=(235, 240, 248))

    return im

def draw_chart(im, t, dur, v, ch):
    if v.get("kind") or v.get("series") is not None:
        draw_local_chart(im, t, dur, v, ch)
        return
    # Backward compatibility: legacy Binance chart fallback
    if "_k" not in v and v.get("symbol"):
        try:
            v["_k"] = binance_klines(v.get("symbol", "BTCUSDT"), v.get("interval", "1h"), int(v.get("limit", 48)))
        except Exception as e:
            log("binance_klines fallback error:", e)
    if "_k" not in v:
        return
    k = v["_k"]; d = ImageDraw.Draw(im, "RGBA"); x0, y0, x1, y1 = 70, 420, W - 70, 1180
    d.rounded_rectangle([x0 - 20, y0 - 150, x1 + 20, y1 + 40], 30, fill=(0, 0, 0, 120), outline=ch["accent"] + (80,), width=2)
    lo = min(c[3] for c in k); hi = max(c[2] for c in k); n = len(k); show = max(2, int(n * ease(t / min(dur, 2.2))))
    sy = lambda p: y1 - (p - lo) / (hi - lo or 1) * (y1 - y0); cw = (x1 - x0) / n
    for i in range(1, 5):
        yy = y0 + (y1 - y0) * i / 5; d.line([(x0, yy), (x1, yy)], fill=(255, 255, 255, 22))
    for i, (_, o, h_, l, c) in enumerate(k[:show]):
        col = ch["accent"] if c >= o else ch["accent2"]; cx = x0 + cw * (i + 0.5)
        d.line([(cx, sy(h_)), (cx, sy(l))], fill=col + (220,), width=3)
        d.rectangle([cx - cw * 0.34, sy(max(o, c)), cx + cw * 0.34, sy(min(o, c)) + 2], fill=col + (255,))
    # destek / direnc ve son fiyat isareti
    if show >= n * 0.6:
        kk2 = ease((t - 1.6) / 0.5)
        for val, lab, col in ((hi, "R", ch["accent2"]), (lo, "S", ch["accent"])):
            yy = sy(val); xx = x0
            while xx < x0 + (x1 - x0) * kk2: d.line([(xx, yy), (min(xx + 18, x1), yy)], fill=col + (200,), width=3); xx += 30
            if kk2 > 0.5: d.rounded_rectangle([x1 - 150, yy - 22, x1, yy + 22], 10, fill=col + (230,)); d.text((x1 - 140, yy - 18), f"{lab} {val:,.0f}" if val >= 100 else f"{lab} {val:.3f}", font=font(26), fill=(5, 10, 16))
    lx = x0 + cw * (show - 0.5); ly = sy(k[show - 1][4]); rr_ = 10 + 6 * abs(math.sin(t * 4))
    d.ellipse([lx - rr_, ly - rr_, lx + rr_, ly + rr_], outline=(255, 255, 255, 220), width=3); d.ellipse([lx - 6, ly - 6, lx + 6, ly + 6], fill=(255, 255, 255))
    last = k[show - 1][4]; first = k[0][1]; pct = (last - first) / first * 100
    sym = v.get("label") or v["symbol"].replace("USDT", "/USDT")
    d.text((x0, y0 - 128), sym, font=font(46), fill=(230, 237, 243))
    dec = 0 if last >= 1000 else 2 if last >= 1 else 4
    ps = f"{last:,.{dec}f}"
    d.text((x0, y0 - 72), "$" + ps, font=font(58), fill=(255, 255, 255))
    pc = ch["accent"] if pct >= 0 else ch["accent2"]; tag = f"{'+' if pct >= 0 else ''}{pct:.2f}%"
    tw = text_w(d, tag, font(44)); d.rounded_rectangle([x1 - tw - 40, y0 - 120, x1, y0 - 56], 20, fill=pc + (60,), outline=pc + (255,), width=2)
    d.text((x1 - tw - 20, y0 - 116), tag, font=font(44), fill=pc)
    d.text((x0, y1 + 6), v.get("period", "Last 48h · Binance"), font=font(28, "SemiBold"), fill=(160, 175, 190))

def draw_diagram_graph(im, t, dur, v, ch):
    """V3 Beyaz Tahta / Sema Anlatimi cizicisi.
    - 2 ila 12 dugum (12'den fazla ise 12'ye kirpilir).
    - String veya {"id": "...", "label": "..."} nesneleri desteklenir.
    - Belirtilen kenarlar (edges: [["a", "b", "label?"]]) veya varsayilan dogrusal akis.
    - Adim adim ortaya cikma (steps: [["a"], ["a", "b"], ...]) veya t/dur ile sirali animasyon.
    - 9:16 dikey (1080x1920): 2 kolonlu akis semasi X in [120, 960], Y in [360, 1500].
    - 16:9 yatay (1920x1080): yatay boru hatti veya 3 kolonlu yerlesim X in [200, 1720], Y in [200, 880].
    - Aktif dugumler ease() egrisiyle buyuyerek acilir, koyu kart arka plani ve ch['accent'] cercevesi.
    - Baglanti oklari kaynaktan hedefe dogru animasyonla uzanir ve ok ucu poligonu olusturulur.
    """
    W_c, H_c = im.size
    is_vert = (H_c > W_c)
    d = ImageDraw.Draw(im, "RGBA")
    a = ch.get("accent", (40, 217, 236))
    a2 = ch.get("accent2", (255, 48, 86))

    # Clamp nodes to max 12 (min 2 fallback)
    raw_nodes = list(v.get("nodes") or [])[:12]
    if len(raw_nodes) < 2:
        raw_nodes = raw_nodes + ["Finish"] if len(raw_nodes) == 1 else ["Start", "Finish"]

    # Normalize nodes: [{"id": "...", "label": "...", "sub": "...", "index": i}, ...]
    nodes = []
    id_to_index = {}
    for i, n in enumerate(raw_nodes):
        if isinstance(n, dict):
            nid = str(n.get("id", i))
            lbl = str(n.get("label", n.get("text", nid)))
            sub = str(n.get("sub", ""))
        else:
            nid = str(n)
            lbl = str(n)
            sub = ""
        lookup_key = nid
        if lookup_key in id_to_index:
            lookup_key = f"{nid}_{i}"
        node_obj = {"id": nid, "key": lookup_key, "label": lbl, "sub": sub, "index": i}
        nodes.append(node_obj)
        id_to_index[nid] = i
        id_to_index[lookup_key] = i

    N = len(nodes)

    def find_node_idx(ref):
        ref_s = str(ref)
        if ref_s in id_to_index:
            return id_to_index[ref_s]
        for idx, nd in enumerate(nodes):
            if nd["label"] == ref_s:
                return idx
        try:
            val_int = int(ref)
            if 0 <= val_int < N:
                return val_int
        except (ValueError, TypeError):
            pass
        return None

    # Parse edges
    raw_edges = v.get("edges")
    edges = []
    if raw_edges is not None and isinstance(raw_edges, list):
        for e in raw_edges:
            if isinstance(e, (list, tuple)) and len(e) >= 2:
                u = find_node_idx(e[0])
                to_node = find_node_idx(e[1])
                lbl = str(e[2]) if len(e) >= 3 and e[2] is not None else ""
                if u is not None and to_node is not None and u != to_node:
                    edges.append({"from": u, "to": to_node, "label": lbl})
    else:
        # Default linear pipeline
        for i in range(N - 1):
            edges.append({"from": i, "to": i + 1, "label": ""})

    # Steps / Reveal Timing
    raw_steps = v.get("steps")
    node_start_time = [0.0] * N
    if raw_steps and isinstance(raw_steps, list) and len(raw_steps) > 0:
        S_steps = len(raw_steps)
        step_dt = dur / max(1, S_steps)
        for i, nd in enumerate(nodes):
            first_s = S_steps - 1
            for s_idx, st in enumerate(raw_steps):
                if isinstance(st, (list, tuple)):
                    st_str = [str(item) for item in st]
                    if nd["id"] in st_str or nd["label"] in st_str or str(i) in st_str:
                        first_s = s_idx
                        break
            node_start_time[i] = first_s * step_dt
    else:
        step_dt = min(0.65, max(0.18, (dur * 0.72) / max(1, N)))
        for i in range(N):
            node_start_time[i] = i * step_dt

    # Node progress k_node[i]
    k_node = [0.0] * N
    for i in range(N):
        k_node[i] = ease(max(0.0, min(1.0, (t - node_start_time[i]) / 0.35)))

    # Heading / Title Area (strictly separated from node canvas)
    heading_text = v.get("heading") or v.get("title")
    title_box = None
    if heading_text:
        h_str = str(heading_text).strip()
        f_hd = font(50 if is_vert else 42, "Bold")
        max_title_w = (W_c - 240) if is_vert else 1400
        title_lines = wrap(d, h_str, f_hd, max_title_w)[:4]
        line_h = 58 if is_vert else 48
        # Dikeyde kanal adi satiri HEADER_Y..HEADER_Y+56 araliginda; baslik onun altindan baslar
        hy0 = (HEADER_Y + 96) if is_vert else 130

        max_lw = max((text_w(d, ln, f_hd) for ln in title_lines), default=0)
        title_x0 = 120 if is_vert else 200
        title_y0 = hy0
        title_x1 = title_x0 + max_lw
        title_y1 = hy0 + len(title_lines) * line_h
        title_box = (title_x0, title_y0, title_x1, title_y1)
        _lay("diagram_title", title_box)

        for li, ln in enumerate(title_lines):
            d.text((title_x0, hy0 + li * line_h), ln, font=f_hd, fill=(255, 255, 255))

    # Layout computation (guaranteed non-overlapping below title area)
    boxes = [{} for _ in range(N)]

    if is_vert:
        # 9:16 vertical layout within X in [120, 960], Y in [top_y, 1500]
        top_y = max(360, (title_box[3] + 35) if title_box else 360)
        bot_y = 1500
        avail_h = max(200, bot_y - top_y)

        if N <= 4:
            # Single-column vertical stack
            bw = 640
            bh = min(130, max(75, int((avail_h - (N - 1) * 50) / max(1, N))))
            bh = (bh // 2) * 2
            gap = int((avail_h - N * bh) / max(1, N - 1)) if N > 1 else 0
            cx = 540
            for i in range(N):
                cy = top_y + i * (bh + gap) + bh // 2
                boxes[i] = {
                    "cx": cx, "cy": cy, "bw": bw, "bh": bh,
                    "bx0": cx - bw // 2, "by0": cy - bh // 2,
                    "bx1": cx + bw // 2, "by1": cy + bh // 2
                }
        else:
            # 2-column flowchart (fit within X in [120, 960], Y in [top_y, 1500])
            num_cols = 2
            num_rows = (N + 1) // 2
            bw = 360
            col_gap = 90
            cx0 = 135 + bw // 2         # bx0 = 135 >= 120, bx1 = 495
            cx1 = cx0 + bw + col_gap    # bx0 = 585, bx1 = 945 <= 960
            bh = min(115, max(70, int((avail_h - (num_rows - 1) * 30) / num_rows)))
            bh = (bh // 2) * 2
            row_gap = int((avail_h - num_rows * bh) / max(1, num_rows - 1)) if num_rows > 1 else 0

            for i in range(N):
                row = i // 2
                col = i % 2
                cx = cx0 if col == 0 else cx1
                cy = top_y + row * (bh + row_gap) + bh // 2
                boxes[i] = {
                    "cx": cx, "cy": cy, "bw": bw, "bh": bh,
                    "bx0": cx - bw // 2, "by0": cy - bh // 2,
                    "bx1": cx + bw // 2, "by1": cy + bh // 2
                }
    else:
        # 16:9 horizontal layout within X in [200, 1720], Y in [top_y, 880]
        top_y = max(200, (title_box[3] + 25) if title_box else 200)
        bot_y = 880
        avail_h = max(200, bot_y - top_y)
        left_x = 220
        right_x = 1700
        avail_w = right_x - left_x

        if N <= 5:
            # Horizontal pipeline (1 row)
            bh = min(170, max(110, avail_h - 80))
            bh = (bh // 2) * 2
            bw = min(260, max(140, int((avail_w - (N - 1) * 40) / max(1, N))))
            bw = (bw // 2) * 2
            gap = int((avail_w - N * bw) / max(1, N - 1)) if N > 1 else 0
            cy = top_y + avail_h // 2
            for i in range(N):
                cx = left_x + i * (bw + gap) + bw // 2
                boxes[i] = {
                    "cx": cx, "cy": cy, "bw": bw, "bh": bh,
                    "bx0": cx - bw // 2, "by0": cy - bh // 2,
                    "bx1": cx + bw // 2, "by1": cy + bh // 2
                }
        else:
            # 3-column layout (fit within X in [200, 1720], Y in [top_y, 880])
            num_cols = 3
            num_rows = (N + 2) // 3
            bw = 410
            col_gap = int((avail_w - num_cols * bw) / max(1, num_cols - 1))
            bh = min(115, max(70, int((avail_h - (num_rows - 1) * 25) / num_rows)))
            bh = (bh // 2) * 2
            row_gap = int((avail_h - num_rows * bh) / max(1, num_rows - 1)) if num_rows > 1 else 0

            for i in range(N):
                row = i // 3
                col = i % 3
                cx = left_x + col * (bw + col_gap) + bw // 2
                cy = top_y + row * (bh + row_gap) + bh // 2
                boxes[i] = {
                    "cx": cx, "cy": cy, "bw": bw, "bh": bh,
                    "bx0": cx - bw // 2, "by0": cy - bh // 2,
                    "bx1": cx + bw // 2, "by1": cy + bh // 2
                }

    # Draw Connecting Arrows
    for e in edges:
        u = e["from"]
        v_idx = e["to"]
        if u >= N or v_idx >= N:
            continue

        b_u = boxes[u]
        b_v = boxes[v_idx]

        t_arrow_start = max(node_start_time[u] + 0.1, node_start_time[v_idx] - 0.22)
        k_edge = ease(max(0.0, min(1.0, (t - t_arrow_start) / 0.3)))
        if k_edge <= 0.0:
            continue

        cx_u, cy_u = b_u["cx"], b_u["cy"]
        cx_v, cy_v = b_v["cx"], b_v["cy"]
        dx = cx_v - cx_u
        dy = cy_v - cy_u
        dist = math.hypot(dx, dy)
        if dist < 1.0:
            continue

        ux = dx / dist
        uy = dy / dist

        # Intersect ray with box_u boundary
        hw_u, hh_u = b_u["bw"] / 2.0, b_u["bh"] / 2.0
        tx_u = (hw_u / abs(ux)) if abs(ux) > 1e-5 else 1e9
        ty_u = (hh_u / abs(uy)) if abs(uy) > 1e-5 else 1e9
        t_bound_u = min(tx_u, ty_u)
        p0_x = cx_u + ux * (t_bound_u + 6)
        p0_y = cy_u + uy * (t_bound_u + 6)

        # Intersect ray with box_v boundary
        hw_v, hh_v = b_v["bw"] / 2.0, b_v["bh"] / 2.0
        tx_v = (hw_v / abs(ux)) if abs(ux) > 1e-5 else 1e9
        ty_v = (hh_v / abs(uy)) if abs(uy) > 1e-5 else 1e9
        t_bound_v = min(tx_v, ty_v)
        p1_x = cx_v - ux * (t_bound_v + 6)
        p1_y = cy_v - uy * (t_bound_v + 6)

        # Progressive tip point
        ptip_x = p0_x + (p1_x - p0_x) * k_edge
        ptip_y = p0_y + (p1_y - p0_y) * k_edge

        arr_color = a + (int(255 * k_edge),)
        d.line([(p0_x, p0_y), (ptip_x, ptip_y)], fill=arr_color, width=4 if is_vert else 5)

        # Arrowhead polygon
        if k_edge > 0.8:
            head_len = 16
            head_hw = 10
            bx = ptip_x - ux * head_len
            by = ptip_y - uy * head_len
            c1_x = bx - uy * head_hw
            c1_y = by + ux * head_hw
            c2_x = bx + uy * head_hw
            c2_y = by - ux * head_hw
            d.polygon([(ptip_x, ptip_y), (c1_x, c1_y), (c2_x, c2_y)], fill=arr_color)

        # Edge label
        if e.get("label") and k_edge > 0.85:
            e_lbl = str(e["label"]).strip()
            if e_lbl:
                f_el = font(22 if is_vert else 20, "Bold")
                tw_el = text_w(d, e_lbl, f_el)
                mid_x = (p0_x + p1_x) / 2.0
                mid_y = (p0_y + p1_y) / 2.0
                badge_w = tw_el + 20
                badge_h = 28
                d.rounded_rectangle([mid_x - badge_w / 2, mid_y - badge_h / 2, mid_x + badge_w / 2, mid_y + badge_h / 2],
                                    radius=8, fill=(10, 16, 26, int(220 * k_edge)), outline=a + (int(180 * k_edge),), width=1)
                d.text((mid_x - tw_el / 2, mid_y - 12), e_lbl, font=f_el, fill=(240, 248, 255, int(255 * k_edge)))

    # Draw Nodes
    min_x_drawn = W_c
    min_y_drawn = H_c
    max_x_drawn = 0
    max_y_drawn = 0

    for i in range(N):
        kk = k_node[i]
        if kk <= 0:
            continue

        b = boxes[i]
        nd = nodes[i]

        sc = 0.80 + 0.20 * kk
        cx = b["cx"]
        cy = b["cy"]
        w = b["bw"] * sc
        h = b["bh"] * sc
        bx0 = cx - w / 2
        by0 = cy - h / 2
        bx1 = cx + w / 2
        by1 = cy + h / 2

        min_x_drawn = min(min_x_drawn, bx0)
        min_y_drawn = min(min_y_drawn, by0)
        max_x_drawn = max(max_x_drawn, bx1)
        max_y_drawn = max(max_y_drawn, by1)

        fill_col = (10, 16, 26, int(230 * kk))
        border_col = a + (int(255 * kk),)
        radius = 18 if b["bh"] < 100 else 24
        d.rounded_rectangle([bx0, by0, bx1, by1], radius=radius, fill=fill_col, outline=border_col, width=3 if is_vert else 4)

        # Index badge
        badge_r = 16 if b["bh"] < 100 else 20
        badge_cx = bx0 + badge_r + 14
        badge_cy = by0 + badge_r + 12
        d.ellipse([badge_cx - badge_r, badge_cy - badge_r, badge_cx + badge_r, badge_cy + badge_r],
                  fill=a + (int(255 * kk),))
        f_idx = font(22 if badge_r <= 16 else 26, "Bold")
        idx_txt = str(i + 1)
        tw_idx = text_w(d, idx_txt, f_idx)
        d.text((badge_cx - tw_idx / 2, badge_cy - (12 if badge_r <= 16 else 14)), idx_txt, font=f_idx, fill=(5, 10, 16))

        # Node Label
        label_text = nd["label"]
        f_sz = 36 if b["bh"] >= 130 else 30 if b["bh"] >= 100 else 24
        f_lbl = font(f_sz, "Bold")
        max_txt_w = max(40, int(w - badge_r * 2 - 50))
        lines = wrap(d, label_text, f_lbl, max_txt_w)[:2]

        line_h = f_sz + 8
        txt_start_y = cy - (len(lines) * line_h) / 2
        txt_start_x = bx0 + badge_r * 2 + 28

        for li, ln in enumerate(lines):
            d.text((txt_start_x, txt_start_y + li * line_h), ln, font=f_lbl, fill=(240, 245, 252, int(255 * kk)))

    if min_x_drawn < max_x_drawn and min_y_drawn < max_y_drawn:
        _lay("diagram", (min_x_drawn, min_y_drawn, max_x_drawn, max_y_drawn))

    return im

def draw_card(im, t, dur, v, ch):
    W_c, H_c = im.size
    is_vert = (H_c > W_c)
    d = ImageDraw.Draw(im, "RGBA"); a = ch["accent"]; typ = v["type"]; k = ease(t / 0.6)
    if typ == "stat":
        big_raw = str(v.get("big", ""))
        small_text = str(v.get("small", ""))
        start_val = float(v.get("start", 0))
        target_val = v.get("target")

        m = re.match(r"^([^0-9]*?)([\-]?(?:[0-9][0-9,]*(?:\.[0-9]+)?|\.[0-9]+))(.*)$", big_raw.strip())
        anim_dur = min(1.5, max(0.4, dur * 0.75))
        prog = ease(max(0.0, min(1.0, t / anim_dur)))
        # Kare denetimi 2026-11-09 (video 425): "1000s of micro-commits" ara karede "784s" gorunuyordu. Sayiya yapisik
        # cogul/onluk eki ("1000s", "1990s", "90's") yaklasik ifadedir, sayilmaz: metin oldugu gibi gosterilir.
        if m and re.match(r"^['’]?s(?![A-Za-z])", m.group(3)):
            m = None

        if m:
            prefix = m.group(1)
            num_str = m.group(2)
            suffix = m.group(3)
            has_comma = ("," in num_str)
            dec_places = len(num_str.split(".")[1]) if "." in num_str else 0
            parsed_num = float(num_str.replace(",", ""))

            if target_val is None:
                target_val = parsed_num
            else:
                target_val = float(target_val)

            scale_factor = 1.0
            s_upper = suffix.strip().upper()
            if (s_upper.startswith("M") or s_upper == "M") and abs(target_val) >= 100000:
                scale_factor = 1000000.0
            elif (s_upper.startswith("B") or s_upper == "B") and abs(target_val) >= 100000000:
                scale_factor = 1000000000.0
            elif (s_upper.startswith("K") or s_upper == "K") and abs(target_val) >= 10000:
                scale_factor = 1000.0

            cur_raw = start_val + (target_val - start_val) * prog
            cur_display = cur_raw / scale_factor

            fmt = v.get("format")
            is_curr = (fmt == "currency") or any(c in prefix for c in ("$", "€", "₺", "£", "¥")) or any(c in suffix for c in ("$", "€", "₺", "£", "¥"))
            is_pct = (fmt == "percent") or ("%" in suffix)

            if is_curr:
                if has_comma or abs(cur_display) >= 1000:
                    val_str = f"{cur_display:,.{dec_places}f}" if dec_places > 0 else f"{int(round(cur_display)):,}"
                else:
                    val_str = f"{cur_display:.{dec_places}f}" if dec_places > 0 else f"{int(round(cur_display))}"
            elif is_pct:
                val_str = f"{cur_display:.{dec_places}f}" if dec_places > 0 else f"{int(round(cur_display))}"
            elif fmt == "integer":
                val_str = f"{int(round(cur_display)):,}" if has_comma else f"{int(round(cur_display))}"
            elif fmt == "decimal":
                d_p = max(1, dec_places)
                val_str = f"{cur_display:,.{d_p}f}" if has_comma else f"{cur_display:.{d_p}f}"
            else:
                if has_comma:
                    val_str = f"{cur_display:,.{dec_places}f}" if dec_places > 0 else f"{int(round(cur_display)):,}"
                else:
                    val_str = f"{cur_display:.{dec_places}f}" if dec_places > 0 else f"{int(round(cur_display))}"

            big = prefix + val_str + suffix
        else:
            big = big_raw

        f_size = 240 if len(big) <= 5 else 170 if len(big) <= 8 else 130
        if not is_vert:
            f_size = int(f_size * 0.9)
        f = font(f_size, "Black")

        tw = text_w(d, big, f)
        base_y = 520 if is_vert else (H_c // 2 - 140)
        y = base_y + int((1 - k) * 70) + int(math.sin(t * 1.6) * 10)

        # Pulsating aura in channel accent
        glow_pulse = int(45 + 30 * math.sin(t * 3.8))
        glow = Image.new("RGBA", (W_c, H_c), (0, 0, 0, 0))
        gw = 380 if is_vert else 460
        ImageDraw.Draw(glow).ellipse([W_c / 2 - gw, y - 60, W_c / 2 + gw, y + 330], fill=a + (glow_pulse,))
        im.paste(glow.filter(ImageFilter.GaussianBlur(80)), (0, 0), glow.filter(ImageFilter.GaussianBlur(80)))

        # Big counter text
        d.text(((W_c - tw) / 2, y), big, font=f, fill=a + (int(255 * k),))

        # Small descriptive text below
        f_small = font(56 if is_vert else 46, "SemiBold")
        small_lines = wrap(d, small_text, f_small, W_c - (180 if is_vert else 360))[:3]
        small_y = y + (300 if is_vert else 240)
        for i, ln in enumerate(small_lines):
            lw = text_w(d, ln, f_small)
            d.text(((W_c - lw) / 2, small_y + i * (70 if is_vert else 58)), ln, font=f_small, fill=(235, 240, 248, int(255 * k)))

        _lay("stat", ((W_c - max(tw, 400)) / 2, y - 40, (W_c + max(tw, 400)) / 2, small_y + len(small_lines) * 70))
    elif typ == "list":
        items = v.get("items", [])[:5]; y = 360
        if v.get("heading"):
            for ln in wrap(d, v["heading"], font(64), W - 160):
                d.text((80, y), ln, font=font(64), fill=(255, 255, 255)); y += 78
            y += 30
        per = max(0.35, min(0.9, dur / max(1, len(items)) * 0.6))
        for i, it in enumerate(items):
            kk = ease((t - i * per) / 0.4)
            if kk <= 0: continue
            x = 80 + int((1 - kk) * -120)
            d.rounded_rectangle([x, y, W - 80, y + 128], 26, fill=(0, 0, 0, int(140 * kk)), outline=a + (int(200 * kk),), width=3)
            d.ellipse([x + 26, y + 30, x + 94, y + 98], fill=a + (int(255 * kk),))
            n = str(i + 1); d.text((x + 60 - text_w(d, n, font(44)) / 2, y + 36), n, font=font(44), fill=(5, 10, 16))
            lines = wrap(d, it, font(42, "Bold"), W - 300)[:2]
            for j, ln in enumerate(lines): d.text((x + 122, y + (40 if len(lines) == 1 else 18) + j * 50), ln, font=font(42, "Bold"), fill=(240, 244, 248, int(255 * kk)))
            y += 150
    elif typ == "headline":
        y = 520; box = [70, y - 60, W - 70, y + 560]
        d.rounded_rectangle(box, 32, fill=(8, 12, 18, int(215 * k)), outline=a + (int(255 * k),), width=3)
        d.rounded_rectangle([110, y - 20, 110 + text_w(d, v.get("kicker", "BREAKING"), font(30)) + 40, y + 34], 14, fill=ch["accent2"] + (255,))
        d.text((130, y - 16), v.get("kicker", "BREAKING"), font=font(30), fill=(255, 255, 255))
        yy = y + 70
        for ln in wrap(d, v.get("text", ""), font(62), W - 240)[:6]:
            d.text((110, yy), ln, font=font(62), fill=(255, 255, 255, int(255 * k))); yy += 78
        if v.get("source"): d.text((110, box[3] - 70), "Source: " + v["source"], font=font(30, "SemiBold"), fill=(160, 175, 190))
    elif typ == "title":
        lines = wrap(d, v.get("text", ""), font(96), W - 140)[:5]; y = 700 - len(lines) * 55
        for i, ln in enumerate(lines):
            kk = ease((t - i * 0.12) / 0.5); lw = text_w(d, ln, font(96))
            d.text(((W - lw) / 2, y + i * 112 + int((1 - kk) * 60)), ln, font=font(96, "Black"), fill=(255, 255, 255, int(255 * kk)), stroke_width=4, stroke_fill=(0, 0, 0, int(200 * kk)))
        d.rectangle([(W - 240) / 2, y + len(lines) * 112 + 20, (W + 240) / 2, y + len(lines) * 112 + 30], fill=a + (255,))
    elif typ == "diagram":
        nodes_raw = v.get("nodes", [])
        is_legacy = (is_vert and
                     not v.get("edges") and
                     not v.get("steps") and
                     len(nodes_raw) <= 5 and
                     all(isinstance(x, str) for x in nodes_raw))
        if is_legacy:
            nodes = [str(x) for x in nodes_raw][:5]; y = 360
            if v.get("heading"):
                for ln in wrap(d, v["heading"], font(60), W - 160): d.text((80, y), ln, font=font(60), fill=(255, 255, 255)); y += 74
                y += 30
            per = max(0.4, min(1.0, dur / max(1, len(nodes)) * 0.7)); bh = 120; gap = 70
            for i2, nd in enumerate(nodes):
                kk = ease((t - i2 * per) / 0.35)
                if kk <= 0: break
                by = y + i2 * (bh + gap); bx0, bx1 = 140, W - 140
                if i2 > 0:  # ok animasyonu
                    ay0 = by - gap + 8; ay1 = ay0 + (gap - 16) * kk
                    d.line([(W / 2, ay0), (W / 2, ay1)], fill=a + (255,), width=6)
                    if kk > 0.9: d.polygon([(W / 2 - 16, ay1 - 14), (W / 2 + 16, ay1 - 14), (W / 2, ay1 + 4)], fill=a + (255,))
                sc = 0.85 + 0.15 * kk; cx_ = W / 2; hw = (bx1 - bx0) / 2 * sc
                d.rounded_rectangle([cx_ - hw, by, cx_ + hw, by + bh * sc], 28, fill=(8, 14, 22, int(230 * kk)), outline=a + (int(255 * kk),), width=4)
                lines = wrap(d, nd, font(44, "Bold"), int(hw * 2 - 60))[:2]
                for j, ln in enumerate(lines):
                    lw = text_w(d, ln, font(44, "Bold")); d.text((cx_ - lw / 2, by + (36 if len(lines) == 1 else 12) + j * 52), ln, font=font(44, "Bold"), fill=(240, 244, 248, int(255 * kk)))
            _lay("diagram", (140, 360, W - 140, y + len(nodes) * (bh + gap)))
        else:
            draw_diagram_graph(im, t, dur, v, ch)
    elif typ == "fng":
        val = int(v.get("value", 50)); lab = v.get("label", ""); cur = val * ease(t / 1.2); cx_, cy_, R = W / 2, 900, 360
        d.text(((W - text_w(d, "FEAR & GREED INDEX", font(46))) / 2, 380), "FEAR & GREED INDEX", font=font(46), fill=(230, 237, 243))
        cols = [(255, 77, 103), (255, 150, 80), (245, 190, 65), (150, 210, 90), (56, 217, 169)]
        for i2, c_ in enumerate(cols): d.arc([cx_ - R, cy_ - R, cx_ + R, cy_ + R], 180 + i2 * 36 + 2, 180 + (i2 + 1) * 36 - 2, fill=c_ + (255,), width=46)
        ang = math.radians(180 + 180 * cur / 100); nx, ny = cx_ + math.cos(ang) * (R - 70), cy_ + math.sin(ang) * (R - 70)
        d.line([(cx_, cy_), (nx, ny)], fill=(255, 255, 255), width=10); d.ellipse([cx_ - 22, cy_ - 22, cx_ + 22, cy_ + 22], fill=(255, 255, 255))
        num = str(int(round(cur))); d.text(((W - text_w(d, num, font(170))) / 2, cy_ + 40), num, font=font(170), fill=(255, 255, 255))
        if t > 1.0 and lab: d.text(((W - text_w(d, lab.upper(), font(56))) / 2, cy_ + 240), lab.upper(), font=font(56), fill=cols[min(4, val // 20)])
    elif typ == "hook":
        # kinetik kanca: kelime kelime zoom-punch, en onemli kelime renkli
        words = str(v.get("text", "")).split()[:8]; hl = set(str(v.get("highlight", "")).lower().split())
        f = font(118, "Black"); lines, cur = [], []
        for w in words:
            if cur and text_w(d, " ".join(cur + [w]), f) > W - 120: lines.append(cur); cur = []
            cur.append(w)
        if cur: lines.append(cur)
        y = 760 - len(lines) * 70; idx = 0
        for ln in lines:
            lw = text_w(d, " ".join(ln), f); x = (W - lw) / 2
            for w in ln:
                kk = ease((t - idx * 0.12) / 0.18); idx += 1
                if kk <= 0: break
                col = a if w.lower().strip(".,!?") in hl else (255, 255, 255)
                ff_ = font(max(20, int(118 * (1.35 - 0.35 * kk))), "Black")
                d.text((x, y - (1 - kk) * 30), w, font=ff_, fill=col + (int(255 * kk),), stroke_width=6, stroke_fill=(0, 0, 0, int(220 * kk)))
                x += text_w(d, w + " ", f)
            y += 140
    elif typ == "logo":
        lg = v.get("_logo")
        if lg is not None:
            s = 0.8 + 0.2 * ease(t / 0.8); sz = int(520 * s); im2 = lg.resize((sz, sz), Image.LANCZOS)
            glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(glow).ellipse([W / 2 - 330, 620 - 330, W / 2 + 330, 620 + 330], fill=a + (70,))
            im.paste(glow.filter(ImageFilter.GaussianBlur(60)), (0, 0), glow.filter(ImageFilter.GaussianBlur(60)))
            im.paste(im2, (int(W / 2 - sz / 2), int(620 - sz / 2)), im2)
        elif v.get("brand_title") or ch.get("name"):
            bt = v.get("brand_title") or ch.get("name") or ""
            if bt:
                f_bt = font(80, "Bold")
                lw = text_w(d, bt, f_bt)
                d.rounded_rectangle([(W - lw - 80) / 2, 540, (W + lw + 80) / 2, 680], 32, fill=(15, 23, 42, 220), outline=a + (255,), width=4)
                d.text(((W - lw) / 2, 570), bt, font=f_bt, fill=a + (255,))
        if v.get("text"):
            f = font(84, "Black")
            for i, ln in enumerate(wrap(d, v["text"], f, W - 140)[:3]):
                lw = text_w(d, ln, f); d.text(((W - lw) / 2, 960 + i * 100), ln, font=f, fill=(255, 255, 255))
    elif typ == "chart":
        draw_chart(im, t, dur, v, ch)
    elif typ == "code_anim":
        draw_code_anim(im, t, dur, v, ch)
    elif typ == "audiogram":
        draw_audiogram(im, t, dur, v, [], ch)
    elif typ == "screen_tutorial":
        draw_screen_tutorial(im, t, dur, v, ch, is_horiz=(W_c > H_c))

# ------------------------------------------------------------------ altyazi ve sabit katmanlar
def chunk_words(words, maxn=3, maxgap=0.45):
    chunks, cur = [], []
    for w in words:
        if cur and (len(cur) >= maxn or w["t"] - (cur[-1]["t"] + cur[-1]["d"]) > maxgap or re.search(r"[.!?,:;]$", cur[-1]["w"])):
            chunks.append(cur); cur = []
        cur.append(w)
    if cur: chunks.append(cur)
    return chunks

def draw_kinetic_subtitle(im, t, chunks=None, ch=None, y=1330):
    """R4.3 Hormozi / MrBeast Kinetic Subtitles:
    - Active spoken word neon pill background bounding box badge
    - Micro-scale spring bounce (1.15x -> 1.0x pop) using damped harmonic oscillation
    - Automated keyword-to-emoji mapping
    - Strict 9:16 vertical video safe-zone enforcement (250px < y < 1620px)
    - Inactive words rendered with dimmed baseline contrast
    """
    if isinstance(t, (list, tuple)) and (isinstance(chunks, (int, float)) or chunks is None):
        t, chunks = (float(chunks) if chunks is not None else 0.0), t

    if not chunks:
        return im

    # If chunks is a flat list of words: [[...]] vs [{...}]
    if isinstance(chunks, list) and len(chunks) > 0 and isinstance(chunks[0], dict):
        norm_words = []
        for item in chunks:
            w_str = str(item.get("w") or item.get("word") or "")
            t_val = float(item.get("t") if item.get("t") is not None else item.get("start", 0.0))
            if item.get("d") is not None:
                d_val = float(item["d"])
            elif item.get("end") is not None:
                d_val = max(0.01, float(item["end"]) - t_val)
            else:
                d_val = 0.3
            norm_words.append({"w": w_str, "t": t_val, "d": d_val})
        chunks = [norm_words]

    cur = None
    for c in chunks:
        if len(c) > 0 and c[0]["t"] - 0.05 <= t <= c[-1]["t"] + c[-1]["d"] + 0.25:
            cur = c
            break
    if not cur:
        return im

    # Strict 9:16 safe zone clamp
    y_safe = clamp_vertical_safe_zone(y, element_height=110)
    d = ImageDraw.Draw(im, "RGBA")
    f = font(84, "Black")
    words = [(tr_upper(w["w"]) if LANG == "tr" else w["w"].upper()) for w in cur]
    gap = 22
    ws = [text_w(d, w, f) for w in words]
    tot = sum(ws) + gap * (len(ws) - 1)
    # Platform guvenli alani (V5): sagdaki dugme sutunu (TikTok/Reels/Shorts, x > ~950) altyazinin ustune binmesin
    maxw = SAFE_X1 - SAFE_X0
    if tot > maxw:   # kelime araliklari sabit: yalniz kelime genislikleri olceklenir (eski hesap araligi da olcekliyordu, satir tasiyordu)
        f = font(max(20, int(84 * (maxw - gap * (len(ws) - 1)) / max(1, sum(ws)))), "Black")
        ws = [text_w(d, w, f) for w in words]
        tot = sum(ws) + gap * (len(ws) - 1)

    x = SAFE_X0 + (maxw - tot) / 2
    _lay("subs", (x - 24, y_safe - 70, x + tot + 24, y_safe + 112))
    # Vurgu rengi YALNIZ kanalin marka aksanindan gelir (keyfi renk yok)
    neon_pill_color = tuple((ch or {}).get("accent", (40, 217, 236)))[:3]

    for w, wi, meta in zip(words, ws, cur):
        on = meta["t"] - 0.03 <= t <= meta["t"] + meta["d"] + 0.08
        if on:
            dt = max(0.0, t - meta["t"])
            scale = calculate_spring_bounce(dt)
            render_scale = 1.0 + (scale - 1.0) * 0.28
            # Kutu ve dikey konum yazi boyutuna gore (2026-11-04: kucultulmus satirda kutu 84 px kaliyor, kelime tepeye yapisiyordu)
            base_px = getattr(f, "size", 84); hh = base_px / 2
            cx = x + wi / 2
            cy = y_safe + hh
            pad_x = 10 * render_scale   # 2*pad_x < gap(22): yan yana iki etkin kelimenin kutusu birbirine degmez
            pad_y = 8 * render_scale
            pill_rect = [cx - (wi / 2 + pad_x), cy - (hh + pad_y), cx + (wi / 2 + pad_x), cy + (hh + pad_y)]
            radius = int(18 * render_scale)

            # Draw Neon Pill Badge
            d.rounded_rectangle(pill_rect, radius=radius, fill=neon_pill_color + (255,))

            # Render Active Text inside pill in high-contrast black
            # Boyut kucultulmus satirin boyutundan buyur (2026-11-04: uzun satirda etkin kelime 84 px cizilip komsusuna biniyordu: "FINDYOUR")
            f_active = font(int(base_px * render_scale), "Black") if abs(render_scale - 1.0) > 0.005 else f
            tw_active = text_w(d, w, f_active)
            d.text((cx - tw_active / 2, cy - hh * render_scale - 4 * base_px / 84), w, font=f_active, fill=(0, 0, 0, 255))

            # Contextual auto-emoji mapping
            # Ana yazi tipinde (Montserrat) emoji glifi yok: renkli emoji yazi tipi yoksa emoji cizilmez (kutucuk cikmasin)
            emoji = get_keyword_emoji(meta["w"])
            emoji_f = emoji_font(int(48 * scale)) if emoji else None
            if emoji_f:
                ew = text_w(d, emoji, emoji_f)
                ey = clamp_vertical_safe_zone(y_safe - 65, element_height=48)
                d.rounded_rectangle([cx - ew / 2 - 10, ey - 4, cx + ew / 2 + 10, ey + 48], 14, fill=(15, 20, 28, 220), outline=neon_pill_color + (200,), width=2)
                try: d.text((cx - ew / 2, ey), emoji, font=emoji_f, embedded_color=True)
                except Exception: pass
        else:
            # Inactive words: dimmed baseline contrast (0.45 opacity), thick outline
            d.text((x, y_safe), w, font=f, fill=(255, 255, 255, 120), stroke_width=9, stroke_fill=(0, 0, 0, 200))

        x += wi + gap

    return im

def draw_subs(im, t, chunks, ch, y=1330):
    return draw_kinetic_subtitle(im, t, chunks, ch, y=y)

def draw_kinetic_text(im, t, dur, v, words, ch):
    """V1 Kinetik Yazi: Buyuk, dikkat cekici tipografi animasyonu.
    - align_words sozcuk zamanlamasiyla senkronize calisir.
    - Etkin kelime calculate_spring_bounce ile yaylanarak acilir (pop-in).
    - Kanal marka paleti (ch['accent']) ve neon pill rozeti ile one cikarilir.
    - 9:16 dikey (Y in [500, 1400]) ve 16:9 yatay (X in [300, 1620], Y in [300, 780]) guvenli alanlarini destekler.
    """
    if not isinstance(v, dict):
        v = {}
    ch = ch or {}
    cur_w, cur_h = im.size
    is_horiz = cur_w > cur_h

    # 1. Sozcukleri normalize et
    norm_words = []
    if words and isinstance(words, list):
        for item in words:
            if isinstance(item, dict):
                w_str = str(item.get("w") or item.get("word") or "").strip()
                if not w_str:
                    continue
                t_val = float(item.get("t") if item.get("t") is not None else item.get("start", 0.0))
                if item.get("d") is not None:
                    d_val = float(item["d"])
                elif item.get("end") is not None:
                    d_val = max(0.01, float(item["end"]) - t_val)
                else:
                    d_val = 0.35
                norm_words.append({"w": w_str, "t": t_val, "d": d_val})

    if not norm_words:
        raw_text = str(v.get("text", "")).strip()
        if raw_text:
            raw_tokens = raw_text.split()
            step = max(0.1, dur / max(1, len(raw_tokens)))
            norm_words = [{"w": w, "t": i * step, "d": step * 0.85} for i, w in enumerate(raw_tokens)]

    if not norm_words:
        return im

    # 2. Vurgulanacak kelimeler (highlight)
    hl_raw = v.get("highlight", [])
    if isinstance(hl_raw, str):
        hl_set = {x.lower().strip(".,!?:;\"'()[]{}") for x in hl_raw.split()}
    elif isinstance(hl_raw, (list, tuple)):
        hl_set = {str(x).lower().strip(".,!?:;\"'()[]{}") for x in hl_raw}
    else:
        hl_set = set()

    # 3. Renk paleti
    neon_pill_color = None
    if v.get("accentColor"):
        ac = v["accentColor"]
        if isinstance(ac, (tuple, list)) and len(ac) >= 3:
            neon_pill_color = tuple(int(x) for x in ac[:3])
        elif isinstance(ac, str) and ac.startswith("#") and len(ac) == 7:
            try:
                neon_pill_color = tuple(int(ac[i:i+2], 16) for i in (1, 3, 5))
            except Exception:
                pass
    if not neon_pill_color:
        neon_pill_color = tuple(ch.get("accent", (40, 217, 236)))[:3]
    accent2 = tuple(ch.get("accent2", (255, 48, 86)))[:3]

    # 4. Parcalama (chunking)
    maxn = 5 if is_horiz else 3
    chunks = chunk_words(norm_words, maxn=maxn, maxgap=0.5)
    if not chunks:
        chunks = [norm_words]

    # Etkin parca t'ye gore belirlenir
    active_chunk = None
    for c in chunks:
        if len(c) > 0 and c[0]["t"] - 0.05 <= t < c[-1]["t"] + c[-1]["d"]:
            active_chunk = c
            break
    if not active_chunk:
        for idx, c in enumerate(chunks):
            next_start = chunks[idx + 1][0]["t"] if idx + 1 < len(chunks) else float("inf")
            if c[0]["t"] - 0.1 <= t < next_start:
                active_chunk = c
                break
    if not active_chunk:
        if t < chunks[0][0]["t"]:
            active_chunk = chunks[0]
        else:
            active_chunk = chunks[-1]

    # 5. Geometri & Guvenli Alanlar
    # 9:16 dikey: X in [120, 960], Y in [500, 1400]
    # 16:9 yatay: X in [300, 1620], Y in [300, 780]
    if is_horiz:
        safe_x0, safe_x1 = 300, 1620
        safe_y0, safe_y1 = 300, 780
        base_size = 96
        gap = 26
    else:
        safe_x0, safe_x1 = 120, 960
        safe_y0, safe_y1 = 500, 1400
        base_size = 108
        gap = 22

    max_line_w = safe_x1 - safe_x0
    layout_mode = str(v.get("layout", "center")).lower()

    d = ImageDraw.Draw(im, "RGBA")

    # Kelimelerin genisliklerini hesapla, sigana kadar fontu ayarla ve satirlara bol
    lines = []
    f_base = None
    while base_size >= 36:
        f_base = font(base_size, "Black")
        lines = []
        cur_line = []
        for item in active_chunk:
            w_text = tr_upper(item["w"]) if LANG == "tr" else item["w"].upper()
            w_width = text_w(d, w_text, f_base)
            line_w_cand = sum(x["width"] for x in cur_line) + gap * len(cur_line) + w_width
            if cur_line and line_w_cand > max_line_w:
                lines.append(cur_line)
                cur_line = []
            cur_line.append({"text": w_text, "width": w_width, "meta": item})
        if cur_line:
            lines.append(cur_line)
        max_lw = max((sum(x["width"] for x in ln) + gap * (len(ln) - 1)) for ln in lines)
        if max_lw * 1.15 + 40 <= max_line_w or base_size <= 36:
            break
        base_size -= 4

    line_h = int(base_size * 1.38)
    tot_h = len(lines) * line_h

    # Dikey yerlesim hesabi ve guvenli alan sinirlamasi
    if layout_mode == "top":
        y_start = safe_y0 + 40
    elif layout_mode == "bottom":
        y_start = safe_y1 - tot_h - 40
    else:  # center
        y_start = safe_y0 + (safe_y1 - safe_y0 - tot_h) // 2

    y_start = max(safe_y0, min(safe_y1 - tot_h, y_start))

    # Cizim
    y_cur = y_start
    min_drawn_x, max_drawn_x = cur_w, 0
    for line in lines:
        tot_lw = sum(x["width"] for x in line) + gap * (len(line) - 1)
        x_cur = safe_x0 + (max_line_w - tot_lw) / 2
        min_drawn_x = min(min_drawn_x, x_cur)
        max_drawn_x = max(max_drawn_x, x_cur + tot_lw)

        for item in line:
            w_str = item["text"]
            wi = item["width"]
            meta = item["meta"]
            is_active = meta["t"] - 0.04 <= t <= meta["t"] + meta["d"] + 0.10
            is_highlighted = meta["w"].lower().strip(".,!?:;\"'()[]{}") in hl_set

            if is_active:
                dt = max(0.0, t - meta["t"])
                scale = calculate_spring_bounce(dt)
                render_scale = 1.0 + (scale - 1.0) * 0.32
                act_size = max(24, int(base_size * render_scale))
                f_act = font(act_size, "Black")
                tw_act = text_w(d, w_str, f_act)

                cx = x_cur + wi / 2
                cy = y_cur + line_h / 2
                pad_x = 18 * render_scale
                pad_y = 12 * render_scale
                pill_rect = [cx - tw_act / 2 - pad_x, cy - base_size / 2 - pad_y,
                             cx + tw_act / 2 + pad_x, cy + base_size / 2 + pad_y]
                radius = int(22 * render_scale)

                # Neon Pill Badge: kanal vurgusu
                d.rounded_rectangle(pill_rect, radius=radius, fill=neon_pill_color + (255,))

                # Etkin yazi (kontrast icin koyu)
                ty_act = cy - act_size / 2 - 2
                d.text((cx - tw_act / 2, ty_act), w_str, font=f_act, fill=(10, 14, 22, 255))

                # Baglamsal emoji (varsa)
                emoji = get_keyword_emoji(meta["w"])
                emoji_f = emoji_font(int(48 * scale)) if emoji else None
                if emoji_f and not is_horiz:
                    ew = text_w(d, emoji, emoji_f)
                    ey = pill_rect[1] - 56
                    if ey >= safe_y0 - 40:
                        d.rounded_rectangle([cx - ew / 2 - 10, ey - 4, cx + ew / 2 + 10, ey + 48], 14,
                                            fill=(15, 20, 28, 220), outline=neon_pill_color + (200,), width=2)
                        try:
                            d.text((cx - ew / 2, ey), emoji, font=emoji_f, embedded_color=True)
                        except Exception:
                            pass
            else:
                # Pasif kelimeler
                if is_highlighted:
                    d.text((x_cur, y_cur + (line_h - base_size) / 2), w_str, font=f_base,
                           fill=accent2 + (245,), stroke_width=7, stroke_fill=(0, 0, 0, 230))
                else:
                    d.text((x_cur, y_cur + (line_h - base_size) / 2), w_str, font=f_base,
                           fill=(255, 255, 255, 240), stroke_width=7, stroke_fill=(0, 0, 0, 230))

            x_cur += wi + gap

        y_cur += line_h

    if min_drawn_x < max_drawn_x:
        _lay("kinetic", (min_drawn_x - 20, y_start - 20, max_drawn_x + 20, y_cur + 20))

    return im

# ------------------------------------------------------------------ podcast ses karti (audiogram)
def compute_audio_waveform(audio_path, dur=None, num_bars=48, fps=FPS):
    """Computes 2D energy array (frames x num_bars) from audio file.
    Each row is normalized in [0.05, 1.0].
    If audio is missing, unreadable, or silent, generates procedural reactive frequency bands."""
    if dur is None or dur <= 0:
        dur = 3.0
        if audio_path and os.path.exists(audio_path):
            try: dur = max(0.1, duration(audio_path))
            except Exception: pass
    total_frames = max(1, int(round(dur * fps)))

    if audio_path and os.path.exists(audio_path):
        try:
            import soundfile as sf
            data, sr = sf.read(audio_path)
            if data.ndim > 1:
                data = np.mean(data, axis=1)
            audio_samples = len(data)
            if audio_samples > 0:
                frames = []
                half = num_bars // 2
                win_len = int(max(256, 0.08 * sr))
                for fi in range(total_frames):
                    t = fi / fps
                    center = int(t * sr)
                    s_idx = max(0, center - win_len // 2)
                    e_idx = min(audio_samples, s_idx + win_len)
                    if e_idx > s_idx:
                        chunk = data[s_idx:e_idx]
                        if len(chunk) < win_len:
                            chunk = np.pad(chunk, (0, win_len - len(chunk)), mode='constant')
                        w_chunk = chunk * np.hanning(len(chunk))
                        fft_mag = np.abs(np.fft.rfft(w_chunk))
                        fft_len = len(fft_mag)
                        band_energies = []
                        for b in range(half):
                            f_start = int((b / half) ** 1.6 * (fft_len - 1))
                            f_end = max(f_start + 1, int(((b + 1) / half) ** 1.6 * (fft_len - 1)))
                            e_val = float(np.mean(fft_mag[f_start:f_end]))
                            band_energies.append(e_val)
                        b_arr = np.array(band_energies, dtype=np.float32)
                        mx = float(np.max(b_arr)) if len(b_arr) else 0.0
                        if mx > 1e-5:
                            b_arr = np.clip(b_arr / mx, 0.06, 1.0)
                        else:
                            b_arr = np.full(half, 0.08, dtype=np.float32)
                        full_row = np.concatenate([b_arr[::-1], b_arr])
                        if len(full_row) < num_bars:
                            full_row = np.pad(full_row, (0, num_bars - len(full_row)), mode='edge')
                        elif len(full_row) > num_bars:
                            full_row = full_row[:num_bars]
                        frames.append(full_row)
                    else:
                        frames.append(np.full(num_bars, 0.08, dtype=np.float32))
                if len(frames) == total_frames:
                    return np.array(frames, dtype=np.float32)
        except Exception as e:
            log(f"compute_audio_waveform exception: {e}")

    # Procedural reactive harmonic bars fallback
    res = []
    for fi in range(total_frames):
        t = fi / fps
        row = []
        for b in range(num_bars):
            dist = abs(b - (num_bars - 1) / 2.0) / (num_bars / 2.0)
            center_factor = 1.0 - 0.40 * (dist ** 1.4)
            wave = (
                0.52 * math.sin(2.4 * math.pi * t + b * 0.28) +
                0.31 * math.sin(4.8 * math.pi * t - b * 0.38) +
                0.17 * math.cos(7.2 * math.pi * t + b * 0.16)
            )
            val = float(np.clip((0.30 + 0.70 * (wave ** 2)) * center_factor, 0.08, 1.0))
            row.append(val)
        res.append(np.array(row, dtype=np.float32))
    return np.array(res, dtype=np.float32)

def draw_audiogram(im, t, dur, v, words, ch, audio_path=None, is_horiz=False, waveform_data=None):
    """V5 Podcast Ses Karti (audiogram):
    - Background: Procedural channel gradient or blurred cover art.
    - Avatar / Speaker badge: Circular cropped avatar with glowing accent ring & speaker name label.
    - Waveform visualizer: Animated audio waveform centered on canvas (RMS/FFT or procedural).
    - Scrolling word-level subtitles: Synchronized with acoustic word timings, active word spring bounce pop.
    - Supports 9:16 vertical (1080x1920) and 16:9 horizontal (1920x1080).
    """
    if not isinstance(v, dict):
        v = {}
    ch = ch or CHANNELS.get("ai", {})
    w, h = im.size
    is_horiz = bool(is_horiz or w > h or v.get("aspect") == "16:9")
    d = ImageDraw.Draw(im)

    accent = ch.get("accent", (40, 217, 236))
    accent2 = ch.get("accent2", (255, 48, 86))

    wf_color_arg = v.get("waveformColor")
    wf_color = None
    if wf_color_arg:
        if isinstance(wf_color_arg, (tuple, list)) and len(wf_color_arg) >= 3:
            wf_color = tuple(int(c) for c in wf_color_arg[:3])
        elif isinstance(wf_color_arg, str) and wf_color_arg.startswith("#") and len(wf_color_arg) == 7:
            try:
                wf_color = tuple(int(wf_color_arg[i:i+2], 16) for i in (1, 3, 5))
            except Exception: pass

    # 1. Waveform data
    num_bars = 64 if is_horiz else 48
    if waveform_data is None:
        audio = audio_path or v.get("audio") or v.get("audio_file")
        waveform_data = compute_audio_waveform(audio, dur=dur, num_bars=num_bars, fps=FPS)

    frame_idx = int(round(float(t) * FPS))
    frame_idx = max(0, min(len(waveform_data) - 1, frame_idx)) if len(waveform_data) else 0
    current_bars = waveform_data[frame_idx] if len(waveform_data) else np.full(num_bars, 0.2, dtype=np.float32)
    avg_energy = float(np.mean(current_bars))

    # 2. Avatar / Speaker Badge
    speaker = str(v.get("speaker") or "Speaker").strip()
    title = str(v.get("title") or "Podcast Audiogram").strip()
    cover_path = v.get("cover")

    cx = w // 2
    if is_horiz:
        R = 76
        cy = 230
        y_speaker = cy + R + 22
        y_title = y_speaker + 48
        y_wave = 560
        wave_total_w = min(1280, w - 320)
        max_bar_h = 190
        min_bar_h = 10
        y_sub = 780
        sub_box_w = min(1400, w - 240)
    else:
        R = 110
        cy = 580
        y_speaker = cy + R + 32
        y_title = y_speaker + 62
        y_wave = 1040
        wave_total_w = min(880, w - 160)
        max_bar_h = 240
        min_bar_h = 12
        y_sub = 1320
        sub_box_w = min(880, w - 160)

    # Glowing channel accent ring
    pulse_extra = int(6 * avg_energy)
    ring_r = R + 8 + pulse_extra
    glow_w = 4 + int(3 * avg_energy)
    d.ellipse([cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r], outline=accent, width=glow_w)
    d.ellipse([cx - ring_r - 3, cy - ring_r - 3, cx + ring_r + 3, cy + ring_r + 3], outline=accent2, width=2)

    # Avatar circle
    avatar_loaded = False
    if cover_path and os.path.exists(cover_path):
        try:
            cov = Image.open(cover_path).convert("RGBA")
            md = min(cov.size)
            left = (cov.size[0] - md) // 2
            top = (cov.size[1] - md) // 2
            cov = cov.crop((left, top, left + md, top + md)).resize((2 * R, 2 * R), Image.LANCZOS)
            mask = Image.new("L", (2 * R, 2 * R), 0)
            ImageDraw.Draw(mask).ellipse([0, 0, 2 * R, 2 * R], fill=255)
            im.paste(cov.convert("RGB"), (cx - R, cy - R), mask=mask)
            avatar_loaded = True
        except Exception as e:
            log(f"audiogram avatar load error: {e}")

    if not avatar_loaded:
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(20, 26, 38))
        d.ellipse([cx - R + 2, cy - R + 2, cx + R - 2, cy + R - 2], outline=(*accent[:3],), width=2)
        initials = "".join([p[0] for p in speaker.split()[:2]]).upper() or "M"
        f_init = font(int(R * 0.75), "Bold")
        tw_i = text_w(d, initials, f_init)
        d.text((cx - tw_i / 2, cy - int(R * 0.48)), initials, font=f_init, fill=accent)

    # Speaker Name
    f_sp = font(44 if is_horiz else 52, "Bold")
    tw_sp = text_w(d, speaker, f_sp)
    d.text((cx - tw_sp / 2, y_speaker), speaker, font=f_sp, fill=(255, 255, 255), stroke_width=4, stroke_fill=(0, 0, 0))

    # Title label
    f_ti = font(28 if is_horiz else 34, "SemiBold")
    ti_lines = wrap(d, title, f_ti, sub_box_w)[:2]
    cur_yt = y_title
    for ln in ti_lines:
        tw_t = text_w(d, ln, f_ti)
        d.text((cx - tw_t / 2, cur_yt), ln, font=f_ti, fill=accent, stroke_width=3, stroke_fill=(0, 0, 0))
        cur_yt += 38 if is_horiz else 44

    # 3. Waveform Visualizer
    step = wave_total_w / num_bars
    bar_w = max(4, int(step * 0.65))
    start_x = cx - (num_bars * step) / 2

    # Baseline
    d.line([start_x, y_wave, start_x + num_bars * step, y_wave], fill=(*accent[:3],), width=1)

    for i in range(num_bars):
        b_val = float(current_bars[i])
        bar_h = min_bar_h + (max_bar_h - min_bar_h) * b_val
        bx0 = start_x + i * step + (step - bar_w) / 2
        bx1 = bx0 + bar_w
        by0 = y_wave - bar_h / 2
        by1 = y_wave + bar_h / 2

        if wf_color:
            c_bar = wf_color
        else:
            ratio = i / max(1, num_bars - 1)
            c_bar = tuple(int(accent[k] * (1 - ratio) + accent2[k] * ratio) for k in range(3))

        d.rounded_rectangle([bx0, by0, bx1, by1], radius=bar_w // 2, fill=c_bar)

    # 4. Scrolling Word-Level Subtitles
    norm_words = []
    if words and isinstance(words, list):
        for item in words:
            if isinstance(item, dict):
                w_str = str(item.get("w") or item.get("word") or "").strip()
                if not w_str: continue
                t_val = float(item.get("t") if item.get("t") is not None else item.get("start", 0.0))
                d_val = float(item.get("d") or (max(0.01, float(item["end"]) - t_val) if item.get("end") is not None else 0.35))
                norm_words.append({"w": w_str, "t": t_val, "d": d_val})

    if not norm_words:
        raw_text = str(v.get("text") or v.get("say") or title or "").strip()
        if raw_text:
            tokens = raw_text.split()
            step_w = max(0.1, dur / max(1, len(tokens)))
            norm_words = [{"w": w, "t": i * step_w, "d": step_w * 0.85} for i, w in enumerate(tokens)]

    if norm_words:
        active_idx = 0
        for idx, item in enumerate(norm_words):
            if item["t"] - 0.05 <= t <= item["t"] + item["d"] + 0.10:
                active_idx = idx
                break
            elif item["t"] <= t:
                active_idx = idx

        win_size = 7 if is_horiz else 5
        start_w = max(0, active_idx - win_size // 2)
        end_w = min(len(norm_words), start_w + win_size)
        if end_w - start_w < win_size:
            start_w = max(0, end_w - win_size)
        phrase = norm_words[start_w:end_w]

        base_sz = 38 if is_horiz else 46
        f_base = font(base_sz, "SemiBold")
        word_spacing = 18 if is_horiz else 22

        items_draw = []
        for idx_in_p, w_item in enumerate(phrase):
            real_idx = start_w + idx_in_p
            is_active = (real_idx == active_idx)
            w_text = w_item["w"]
            if is_active:
                dt = max(0.0, t - w_item["t"])
                scale = calculate_spring_bounce(dt)
                render_scale = 1.0 + (scale - 1.0) * 0.35
                act_sz = max(24, int(base_sz * render_scale * 1.12))
                f_act = font(act_sz, "Bold")
                tw = text_w(d, w_text, f_act)
                items_draw.append({"text": w_text, "font": f_act, "width": tw, "active": True, "scale": render_scale, "size": act_sz})
            else:
                tw = text_w(d, w_text, f_base)
                items_draw.append({"text": w_text, "font": f_base, "width": tw, "active": False, "past": real_idx < active_idx})

        tot_phrase_w = sum(it["width"] for it in items_draw) + word_spacing * (len(items_draw) - 1)
        cur_x = cx - tot_phrase_w / 2

        for it in items_draw:
            if it["active"]:
                r_sc = it["scale"]
                pad_x = 16 * r_sc
                pad_y = 10 * r_sc
                tw = it["width"]
                act_sz = it["size"]
                pill_rect = [cur_x - pad_x, y_sub - pad_y, cur_x + tw + pad_x, y_sub + act_sz + pad_y]
                d.rounded_rectangle(pill_rect, radius=int(18 * r_sc), fill=accent, outline=(255, 255, 255), width=2)
                d.text((cur_x, y_sub), it["text"], font=it["font"], fill=(10, 14, 22), stroke_width=0)
            else:
                fill_c = (170, 185, 200) if it.get("past") else (255, 255, 255)
                d.text((cur_x, y_sub + (base_sz * 0.1)), it["text"], font=f_base, fill=fill_c, stroke_width=4, stroke_fill=(0, 0, 0))
            cur_x += it["width"] + word_spacing

    _lay("audiogram", (start_x, cy - R, start_x + num_bars * step, y_sub + 80))
    return im

class AudiogramBG:
    """Mergen Podcast Ses Karti (V5 - audiogram):
    Ses dalgasi, konusmaci rozeti, kayan sozcuk zamanli altyazi.
    """
    def __init__(self, v, dur, ch, seed=0, is_horiz=False, say="", words=None, canvas_size=None, audio_path=None):
        self.v = v if isinstance(v, dict) else {}
        self.dur = max(0.1, float(dur))
        self.ch = ch or CHANNELS.get("ai", {})
        self.seed = seed
        self.say = say or self.v.get("title", "") or self.v.get("speaker", "") or "Podcast"
        self.is_horiz = bool(is_horiz or self.v.get("aspect") == "16:9")
        if canvas_size:
            self.w, self.h = canvas_size
        elif self.is_horiz:
            self.w, self.h = 1920, 1080
        else:
            self.w, self.h = W, H

        self.audio_path = audio_path or self.v.get("audio") or self.v.get("audio_file")
        self.words = words if words is not None else (self.v.get("words") or [])
        num_bars = 64 if self.is_horiz else 48
        self.waveform_data = compute_audio_waveform(self.audio_path, self.dur, num_bars=num_bars, fps=FPS)

        cover_path = self.v.get("cover")
        self.bg_base = None
        if cover_path and os.path.exists(cover_path):
            try:
                cov = Image.open(cover_path).convert("RGB")
                cov = cover(cov, self.w, self.h)
                cov = cov.filter(ImageFilter.GaussianBlur(radius=28))
                shade = Image.new("RGB", (self.w, self.h), (10, 14, 22))
                self.bg_base = Image.blend(cov, shade, 0.55)
            except Exception as e:
                log(f"audiogram cover blur hatasi: {e}")
        if self.bg_base is None:
            self.bg_base = gradient(*self.ch["bg"], w=self.w, h=self.h)

    def frame(self, t):
        im = self.bg_base.copy()
        draw_audiogram(im, t, self.dur, self.v, self.words, self.ch, audio_path=self.audio_path, is_horiz=self.is_horiz, waveform_data=self.waveform_data)
        return im

    def close(self):
        pass

def render_audiogram(job, out_mp4):
    """Renders a standalone podcast audiogram MP4 with waveform, avatar badge, and scrolling subtitles."""
    if isinstance(job, str):
        with open(job, encoding="utf-8") as f:
            job = json.load(f)
    if not isinstance(job, dict):
        raise ValueError("job must be a dictionary or path to json")

    audio = job.get("audio") or job.get("audio_file")
    if not audio or not os.path.exists(audio):
        raise FileNotFoundError(f"Audiogram audio file not found: {audio}")

    dur = float(job.get("duration") or duration(audio) or 6.0)
    dur = max(0.5, dur)

    aspect = job.get("aspect") or "9:16"
    is_horiz = aspect == "16:9"
    cw, ch_h = (1920, 1080) if is_horiz else (W, H)

    key = job.get("channel", "ai")
    ch = dict(CHANNELS.get(key, CHANNELS["ai"]))
    if "brand" in job and isinstance(job["brand"], dict):
        ch.update(job["brand"])

    words = job.get("words")
    if not words:
        try:
            words = align_words(audio)
            script_txt = job.get("transcript") or job.get("text")
            if script_txt and words:
                words = snap_to_script(str(script_txt), words, dur)
        except Exception as e:
            log(f"audiogram align_words fallback: {e}")
            txt = job.get("transcript") or job.get("text") or job.get("title") or job.get("speaker") or "Mergen Podcast Audiogram"
            tokens = txt.split()
            step = dur / max(1, len(tokens))
            words = [{"w": w, "t": i * step, "d": step * 0.85} for i, w in enumerate(tokens)]

    bg = AudiogramBG(job, dur, ch, seed=0, is_horiz=is_horiz, say=job.get("title", ""), words=words, canvas_size=(cw, ch_h), audio_path=audio)

    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    out_png = os.path.splitext(out_mp4)[0] + ".png"

    nframes = int(round(dur * FPS))
    mid_frame_idx = nframes // 2
    hero_img = None

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{cw}x{ch_h}", "-r", str(FPS),
        "-i", "-",
        "-i", audio,
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        "-c:a", "aac", "-b:a", "192k",
        "-shortest",
        out_mp4
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(nframes):
        t = fi / FPS
        im = bg.frame(t)
        if fi == mid_frame_idx:
            hero_img = im.copy()
        proc.stdin.write(im.convert("RGB").tobytes())

    proc.stdin.close()
    proc.wait()
    bg.close()

    if hero_img is not None:
        hero_img.save(out_png)

    return {"ok": True, "video": out_mp4, "hero": out_png, "duration": dur, "aspect": aspect}

# ------------------------------------------------------------------ V6 Ekran Kaydı Öğreticisi (screen_tutorial)
PRIVATE_PROCS = {
    '1password.exe', 'keepass.exe', 'keepassxc.exe', 'bitwarden.exe',
    'lastpass.exe', 'dashlane.exe', 'enpass.exe', 'nordpass.exe',
    'proton pass.exe', 'credentialuibroker.exe', 'consent.exe',
    'logonui.exe', 'lockapp.exe'
}

K0_APPS = {
    'notepad.exe', 'calc.exe', 'calculatorapp.exe', 'mspaint.exe',
    'wordpad.exe', 'write.exe', 'explorer.exe'
}

def is_k0_app(proc_name):
    if not proc_name:
        return False
    base = os.path.basename(str(proc_name)).lower()
    return base in K0_APPS

def is_privacy_sensitive(proc_name="", title="", is_password=False):
    base = os.path.basename(str(proc_name)).lower() if proc_name else ""
    if base in PRIVATE_PROCS:
        return True, "PRIVATE_PROCESS"
    if is_password:
        return True, "PASSWORD_FIELD"
    tl = str(title or "").lower()
    if any(k in tl for k in ("mergen kasa", "mergen vault", "/accounts", "/vault", "/kasa", "parola", "password", "şifre", "sifre")):
        return True, "MERGEN_KASA"
    return False, None

def build_gdigrab_cmd(window_title, duration=10.0, fps=30, out_path="out.mp4", input_arg=None):
    raw_in = str(input_arg or "").lower().strip()
    wt = str(window_title or "").strip()
    if raw_in == "desktop" or "desktop" in raw_in or wt.lower() == "desktop":
        raise ValueError("Full desktop capture (-i desktop) is strictly forbidden; single window only.")
    if not wt:
        raise ValueError("Single window capture requires a specific windowTitle.")
    return [
        "ffmpeg", "-f", "gdigrab", "-framerate", str(fps),
        "-i", f"title={wt}", "-t", f"{float(duration):.3f}",
        "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
        "-y", out_path
    ]

def draw_screen_tutorial(im, t, dur, v, ch=None, is_horiz=False, say=""):
    """Draws screen tutorial overlays (step narration card, focus rectangle & pointer arrow,
    smooth gliding cursor, and pulsating click ripple effect).
    """
    W_c, H_c = im.size
    is_horiz = is_horiz or (W_c > H_c)
    ch = ch or CHANNELS.get("ai", {})
    accent = tuple(ch.get("accent", (40, 217, 236)))[:3]
    accent2 = tuple(ch.get("accent2", (255, 48, 86)))[:3]

    steps = v.get("steps") if isinstance(v, dict) else None
    if not steps or not isinstance(steps, list):
        steps = [{"title": "Adım 1", "say": say or "Hedef öğeyi seçin", "point": [160, 480, 400, 80]}]

    n_steps = max(1, len(steps))
    step_dur = float(dur) / n_steps
    step_idx = min(n_steps - 1, max(0, int(t / max(0.01, step_dur))))
    step = steps[step_idx] if isinstance(steps[step_idx], dict) else {}
    step_t = t - (step_idx * step_dur)
    step_k = max(0.0, min(1.0, step_t / max(0.01, step_dur)))
    mode = (v.get("mode") if isinstance(v, dict) else "") or "web"

    # Coordinates for simulated window mockup
    if is_horiz:
        wx0, wy0, wx1, wy1 = 120, 140, W_c - 120, 840
    else:
        # 2026-11-18: eskiden 960x1120 DIKEY pencereydi (PC penceresi telefon gibi gorunuyordu); simdi yatay (~16:10) pencere, dikey tuvalde ortada
        wx0, wy0, wx1, wy1 = 60, 560, W_c - 60, 560 + int((W_c - 120) * 0.64)

    d = ImageDraw.Draw(im, "RGBA")

    # 1. Procedural Window Mockup (Windows 11 Notepad / Web Browser layout)
    win_bg = (22, 27, 36, 245) if mode != "web" else (14, 20, 32, 235)
    d.rounded_rectangle([wx0, wy0, wx1, wy1], radius=16, fill=win_bg, outline=(45, 60, 82, 230), width=2)

    # Title bar (Windows 11 style)
    tb_h = 52
    d.rounded_rectangle([wx0, wy0, wx1, wy0 + tb_h], radius=16, fill=(18, 22, 30, 255))
    d.rectangle([wx0, wy0 + 16, wx1, wy0 + tb_h], fill=(18, 22, 30, 255))
    d.line([(wx0, wy0 + tb_h), (wx1, wy0 + tb_h)], fill=(40, 52, 70, 220), width=1)

    # Windows 11 window caption buttons (Minimize: ─, Maximize: □, Close: ✕) on top-right
    btn_w = 46
    for bi in range(3):
        bx_c = wx1 - (3 - bi) * btn_w + btn_w / 2
        by_c = wy0 + tb_h / 2
        if bi == 0:
            # Minimize ─
            d.line([(bx_c - 7, by_c), (bx_c + 7, by_c)], fill=(190, 205, 220), width=2)
        elif bi == 1:
            # Maximize □
            d.rectangle([bx_c - 6, by_c - 6, bx_c + 6, by_c + 6], outline=(190, 205, 220), width=2)
        else:
            # Close ✕
            d.line([(bx_c - 6, by_c - 6), (bx_c + 6, by_c + 6)], fill=(210, 220, 235), width=2)
            d.line([(bx_c + 6, by_c - 6), (bx_c - 6, by_c + 6)], fill=(210, 220, 235), width=2)

    if mode == "web":
        url_txt = str(v.get("url") or "http://127.0.0.1:3000/")
        f_bar = font(22, "SemiBold")
        bar_w = min(wx1 - wx0 - 240, text_w(d, url_txt, f_bar) + 60)
        bar_cx = (wx0 + wx1) / 2
        d.rounded_rectangle([bar_cx - bar_w / 2, wy0 + 10, bar_cx + bar_w / 2, wy0 + tb_h - 10], radius=14, fill=(10, 15, 25, 220), outline=(50, 70, 95, 180), width=1)
        d.text((bar_cx - bar_w / 2 + 20, wy0 + 15), url_txt[:48], font=f_bar, fill=(180, 200, 220))
        con_y = wy0 + tb_h + 30
        d.line([(wx0 + 40, con_y + 40), (wx1 - 40, con_y + 40)], fill=(30, 42, 60, 150), width=1)
        d.text((wx0 + 50, con_y), "Mergen HUD", font=font(28, "Bold"), fill=(210, 225, 240))
    else:
        # Windows 11 Notepad icon & active tab in title bar
        win_title = str(v.get("windowTitle") or "Not Defteri")
        # Small Notepad icon on top-left
        ic_x, ic_y = wx0 + 18, wy0 + 14
        d.rounded_rectangle([ic_x, ic_y, ic_x + 22, ic_y + 24], radius=4, fill=accent + (230,))
        for li_ic in range(3):
            d.line([(ic_x + 5, ic_y + 7 + li_ic * 5), (ic_x + 17, ic_y + 7 + li_ic * 5)], fill=(10, 16, 24), width=2)

        # Active tab ("Adsız - Not Defteri")
        tab_x0, tab_y0, tab_x1, tab_y1 = wx0 + 52, wy0 + 8, wx0 + 340, wy0 + tb_h
        d.rounded_rectangle([tab_x0, tab_y0, tab_x1, tab_y1 + 6], radius=10, fill=(28, 35, 48, 255), outline=(50, 65, 88, 200), width=1)
        d.rectangle([tab_x0, tab_y1 - 4, tab_x1, tab_y1], fill=(28, 35, 48, 255))
        f_tab = font(20, "SemiBold")
        tab_label = f"Adsız - {win_title}" if "adsız" not in win_title.lower() else win_title
        d.text((tab_x0 + 16, tab_y0 + 10), tab_label[:26], font=f_tab, fill=(230, 238, 248))
        # Tab close 'x' and new tab '+'
        d.text((tab_x1 - 28, tab_y0 + 10), "×", font=font(20, "Bold"), fill=(160, 175, 195))
        d.text((tab_x1 + 14, tab_y0 + 8), "+", font=font(24, "Bold"), fill=(180, 195, 215))

        # Menu Bar: Dosya   Düzenle   Görünüm
        mb_y0 = wy0 + tb_h
        mb_h = 48
        d.rectangle([wx0 + 2, mb_y0, wx1 - 2, mb_y0 + mb_h], fill=(28, 35, 48, 255))
        d.line([(wx0, mb_y0 + mb_h), (wx1, mb_y0 + mb_h)], fill=(42, 54, 72, 220), width=1)
        f_menu = font(21, "Medium")
        menu_items = ["Dosya", "Düzenle", "Görünüm"]
        mx_cur = wx0 + 24
        menu_boxes = {}
        for m_item in menu_items:
            mw_i = text_w(d, m_item, f_menu)
            menu_boxes[m_item] = (mx_cur - 10, mb_y0 + 6, mx_cur + mw_i + 10, mb_y0 + mb_h - 6)
            d.text((mx_cur, mb_y0 + 11), m_item, font=f_menu, fill=(215, 225, 238))
            mx_cur += mw_i + 38

        # Editor text area & Bottom Status Bar
        sb_h = 38
        ed_y0 = mb_y0 + mb_h
        ed_y1 = wy1 - sb_h
        d.rectangle([wx0 + 2, ed_y0, wx1 - 2, ed_y1], fill=(22, 27, 36, 255))

        # Status Bar at bottom of Notepad
        d.line([(wx0, ed_y1), (wx1, ed_y1)], fill=(42, 54, 72, 220), width=1)
        f_sb = font(17, "Medium")
        d.text((wx0 + 24, ed_y1 + 9), "St 3, Stn 42" if step_idx >= 1 else "St 1, Stn 1", font=f_sb, fill=(145, 160, 180))
        d.text((wx1 - 290, ed_y1 + 9), "100%   |   Windows (CRLF)   |   UTF-8", font=f_sb, fill=(145, 160, 180))

        # Document text content (written in Step 2 and preserved in Step 3)
        doc_lines = step.get("editorText") or v.get("editorText")
        if not doc_lines:
            doc_lines = [
                "Toplantı Notları — 9 Kasım 2026",
                "",
                "1. Yeni video türleri (V1-V6) denetimi tamamlandı.",
                "2. Not Defteri ekran öğreticisi gerçek düzene geçirildi.",
                "3. Tüm birim testleri (npm test) 0 hata ile doğrulandı."
            ]
        f_ed = font(24, "Medium")
        tx_x = wx0 + 36
        tx_y = ed_y0 + 32
        if step_idx == 0:
            # Step 1: Empty document with blinking caret
            if int(t * 2.5) % 2 == 0:
                d.line([(tx_x, tx_y), (tx_x, tx_y + 28)], fill=accent + (240,), width=3)
        elif step_idx == 1:
            # Step 2 ("Notları Yaz"): Progressive typing effect in text area
            full_doc = "\n".join(doc_lines)
            type_prog = min(1.0, max(0.15, step_t / max(0.01, step_dur * 0.78)))
            n_chars = int(len(full_doc) * type_prog)
            typed_Lines = full_doc[:n_chars].split("\n")
            for li_d, d_ln in enumerate(typed_Lines):
                ly_d = tx_y + li_d * 38
                d.text((tx_x, ly_d), d_ln, font=f_ed, fill=(230, 238, 248))
                if li_d == len(typed_Lines) - 1:
                    cw_d = text_w(d, d_ln, f_ed)
                    d.line([(tx_x + cw_d + 4, ly_d + 2), (tx_x + cw_d + 4, ly_d + 30)], fill=accent + (255,), width=3)
        else:
            # Step 3 ("Belgeyi Kaydet"): Full text remains visible + Dosya menu dropdown
            for li_d, d_ln in enumerate(doc_lines):
                ly_d = tx_y + li_d * 38
                d.text((tx_x, ly_d), d_ln, font=f_ed, fill=(215, 225, 238))
            # Dosya menu open dropdown showing real Notepad commands
            dd_x0, dd_y0, dd_x1, dd_y1 = wx0 + 16, ed_y0 + 4, wx0 + 270, ed_y0 + 190
            d.rounded_rectangle([dd_x0, dd_y0, dd_x1, dd_y1], radius=10, fill=(32, 40, 56, 250), outline=(65, 85, 115, 230), width=1)
            dd_items = [("Yeni Sekme", "Ctrl+N"), ("Aç", "Ctrl+O"), ("Kaydet", "Ctrl+S"), ("Farklı Kaydet", "Ctrl+ÜstKrkt+S")]
            for di, (d_lbl, d_sc) in enumerate(dd_items):
                diy = dd_y0 + 12 + di * 42
                if d_lbl == "Kaydet":
                    d.rounded_rectangle([dd_x0 + 8, diy - 4, dd_x1 - 8, diy + 32], radius=6, fill=accent + (55,))
                d.text((dd_x0 + 18, diy), d_lbl, font=font(19, "SemiBold" if d_lbl == "Kaydet" else "Medium"), fill=(255, 255, 255) if d_lbl == "Kaydet" else (205, 215, 230))
                sc_w = text_w(d, d_sc, font(16, "Medium"))
                d.text((dd_x1 - sc_w - 16, diy + 3), d_sc, font=font(16, "Medium"), fill=(150, 168, 190))

        con_y = ed_y0

    # 2. Target Element Coordinates (Point)
    pt = step.get("point")
    if isinstance(pt, dict):
        hx = float(pt.get("x", 0))
        hy = float(pt.get("y", 0))
        hw = float(pt.get("w", 0))
        hh = float(pt.get("h", 0))
    elif isinstance(pt, (list, tuple)) and len(pt) == 4:
        hx, hy, hw, hh = float(pt[0]), float(pt[1]), float(pt[2]), float(pt[3])
    elif mode != "web":
        # Default realistic targets for Windows 11 Notepad steps:
        if step_idx == 0:
            # Step 1: Highlight active tab / Dosya menu
            hx, hy, hw, hh = wx0 + 16, wy0 + tb_h + 6, 95, 38
        elif step_idx == 1:
            # Step 2: Highlight the text editing area where notes are being typed
            hx, hy, hw, hh = wx0 + 24, con_y + 18, (wx1 - wx0) - 48, 230
        else:
            # Step 3: Highlight "Kaydet (Ctrl+S)" in Dosya menu
            hx, hy, hw, hh = wx0 + 20, con_y + 92, 242, 40
    else:
        if is_horiz:
            hx = wx0 + 240 + (step_idx % 3) * 380
            hy = con_y + 160 + (step_idx // 3) * 140
            hw = 320
            hh = 74
        else:
            hx = wx0 + 60
            hh = 84
            hy = min(con_y + 150 + step_idx * 110, wy1 - hh - 24)   # yatay pencere kisa: tasmasin
            hw = (wx1 - wx0) - 120

    # 3. Focus Highlight Rectangle (with pulsating glow border)
    glow_pulse = 2.0 * math.sin(step_t * 6.0)
    pulse_alpha = int(180 + 60 * math.sin(step_t * 5.0))
    d.rounded_rectangle(
        [hx - glow_pulse, hy - glow_pulse, hx + hw + glow_pulse, hy + hh + glow_pulse],
        radius=14,
        fill=accent + (35,),
        outline=accent + (pulse_alpha,),
        width=3
    )

    # Focus Arrow Pointer (pointing to top of highlight box)
    arrow_pulse = 5.0 * math.sin(step_t * 7.0)
    tip_x = hx + hw / 2.0
    tip_y = hy - 6.0
    base_arr_y = hy - 38.0 - arrow_pulse
    arr_poly = [
        (tip_x, tip_y),
        (tip_x - 12, base_arr_y),
        (tip_x - 4, base_arr_y),
        (tip_x - 4, base_arr_y - 18),
        (tip_x + 4, base_arr_y - 18),
        (tip_x + 4, base_arr_y),
        (tip_x + 12, base_arr_y)
    ]
    d.polygon(arr_poly, fill=accent + (240,), outline=(0, 0, 0, 200))

    # 4. Animated Gliding Cursor & Pulsating Ripple Click Effect
    glide_dur = min(1.1, step_dur * 0.42)
    glide_k = ease(max(0.0, min(1.0, step_t / max(0.01, glide_dur))))

    start_cx = wx0 + (wx1 - wx0) * 0.2
    start_cy = wy0 + (wy1 - wy0) * 0.3
    target_cx = hx + hw / 2.0
    target_cy = hy + hh / 2.0

    cur_cx = start_cx + (target_cx - start_cx) * glide_k
    cur_cy = start_cy + (target_cy - start_cy) * glide_k

    # Pulsating click ripple
    if step_t >= glide_dur:
        click_t = step_t - glide_dur
        ripple_phase = (click_t * 2.2) % 1.0
        r_ripple = 12.0 + 44.0 * ripple_phase
        alpha_ripple = int(220 * (1.0 - ripple_phase))
        d.ellipse(
            [target_cx - r_ripple, target_cy - r_ripple, target_cx + r_ripple, target_cy + r_ripple],
            outline=accent2 + (alpha_ripple,),
            width=3
        )

    # Cursor Pointer Arrow
    cur_poly = [
        (cur_cx, cur_cy),
        (cur_cx, cur_cy + 26),
        (cur_cx + 7, cur_cy + 20),
        (cur_cx + 14, cur_cy + 30),
        (cur_cx + 18, cur_cy + 27),
        (cur_cx + 11, cur_cy + 17),
        (cur_cx + 20, cur_cy + 17)
    ]
    d.polygon(cur_poly, fill=(255, 255, 255, 255), outline=(0, 0, 0, 255))

    # 5. Step Callout Banner Card (Step narration, title, badge)
    if is_horiz:
        cb_x0, cb_y0, cb_x1, cb_y1 = 140, 880, W_c - 140, 1030
    else:
        cb_x0, cb_y0, cb_x1, cb_y1 = 70, 130, W_c - 70, 320

    d.rounded_rectangle([cb_x0, cb_y0, cb_x1, cb_y1], radius=22, fill=(12, 18, 30, 245), outline=accent + (180,), width=2)
    # Step Badge
    badge_txt = f"ADIM {step_idx + 1} / {n_steps}"
    f_badge = font(22 if is_horiz else 24, "Bold")
    bw = text_w(d, badge_txt, f_badge) + 28
    d.rounded_rectangle([cb_x0 + 28, cb_y0 + 20, cb_x0 + 28 + bw, cb_y0 + 56], radius=10, fill=accent + (240,))
    d.text((cb_x0 + 42, cb_y0 + 25), badge_txt, font=f_badge, fill=(5, 12, 20))

    # Step Title
    step_title = str(step.get("title") or f"Adım {step_idx + 1}: Seçim")
    f_title = font(28 if is_horiz else 30, "Bold")
    d.text((cb_x0 + 42 + bw + 18, cb_y0 + 22), step_title[:45], font=f_title, fill=(255, 255, 255))

    # Step Say / Narration Text
    step_say = str(step.get("say") or step.get("text") or say or "")
    f_say = font(24 if is_horiz else 26, "Medium")
    max_txt_w = (cb_x1 - cb_x0) - 70
    say_lines = wrap(d, step_say, f_say, max_txt_w)[:2]
    for li, ln in enumerate(say_lines):
        d.text((cb_x0 + 32, cb_y0 + 68 + li * 34), ln, font=f_say, fill=(200, 218, 238))

    _lay("screen_tutorial", (cb_x0, cb_y0, cb_x1, cb_y1))
    return im

class ScreenTutorialBG:
    """Ekran kaydı öğreticisi sahne yöneticisi (9:16 ve 16:9).
    Web ve masaüstü modlarını destekler; adım anlatımı, odak çerçeveleri ve imleç gezinmesi üretir.
    """
    def __init__(self, v, dur, ch, seed=0, is_horiz=False, say="", canvas_size=None):
        self.v = v if isinstance(v, dict) else {}
        self.dur = max(0.1, float(dur))
        self.ch = ch or CHANNELS.get("ai", {})
        self.seed = seed
        self.say = say or self.v.get("say", "")
        self.is_horiz = bool(is_horiz or self.v.get("aspect") == "16:9")
        if canvas_size:
            self.w, self.h = canvas_size
        elif self.is_horiz:
            self.w, self.h = 1920, 1080
        else:
            self.w, self.h = W, H
        self.bg = BrandBG(self.ch, self.dur, seed, canvas_size=(self.w, self.h))
        self.proc = None

        vid_path = self.v.get("video_path") or self.v.get("path")
        if vid_path and os.path.exists(vid_path):
            try:
                cmd = [
                    "ffmpeg", "-loglevel", "error", "-i", vid_path,
                    "-t", f"{self.dur:.3f}",
                    "-vf", f"scale={self.w}:{self.h}:force_original_aspect_ratio=decrease,pad={self.w}:{self.h}:(ow-iw)/2:(oh-ih)/2,fps={FPS}",
                    "-an", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"
                ]
                self.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, creationflags=NOWIN)
            except Exception as e:
                log(f"ScreenTutorialBG stream init error: {e}")
                self.proc = None

    def frame(self, t):
        im = None
        if self.proc:
            buf = self.proc.stdout.read(self.w * self.h * 3)
            if len(buf) == self.w * self.h * 3:
                im = Image.frombuffer("RGB", (self.w, self.h), buf, "raw", "RGB", 0, 1)
        if im is None:
            im = self.bg.frame(t)
        draw_screen_tutorial(im, t, self.dur, self.v, self.ch, is_horiz=self.is_horiz, say=self.say)
        return im

    def close(self):
        if self.proc:
            try:
                self.proc.stdout.close()
                self.proc.wait()
            except Exception:
                pass

def render_screen_tutorial(job, out_mp4):
    """Renders a standalone screen recording tutorial MP4 video with step callouts and animated cursor."""
    if isinstance(job, str):
        with open(job, encoding="utf-8") as f:
            job = json.load(f)
    if not isinstance(job, dict):
        raise ValueError("job must be a dictionary or path to json")

    dur = float(job.get("duration") or 6.0)
    dur = max(0.5, dur)
    aspect = job.get("aspect") or "9:16"
    is_horiz = aspect == "16:9"
    cw, ch_h = (1920, 1080) if is_horiz else (W, H)

    key = job.get("channel", "ai")
    ch = dict(CHANNELS.get(key, CHANNELS["ai"]))
    if "brand" in job and isinstance(job["brand"], dict):
        ch.update(job["brand"])

    bg = ScreenTutorialBG(job, dur, ch, seed=0, is_horiz=is_horiz, say=job.get("title", ""), canvas_size=(cw, ch_h))

    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    out_png = os.path.splitext(out_mp4)[0] + ".png"

    nframes = int(round(dur * FPS))
    mid_frame_idx = nframes // 2
    hero_img = None

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{cw}x{ch_h}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        out_mp4
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(nframes):
        t = fi / FPS
        im = bg.frame(t)
        if fi == mid_frame_idx:
            hero_img = im.copy()
        proc.stdin.write(im.convert("RGB").tobytes())

    proc.stdin.close()
    proc.wait()
    bg.close()

    if hero_img is not None:
        hero_img.save(out_png)

    return {"ok": True, "video": out_mp4, "hero": out_png, "duration": dur, "aspect": aspect}

def overlay_static(ch, logo=None, enabled=True):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    if not enabled:
        return ov
    top = Image.new("RGBA", (W, 340), (0, 0, 0, 0)); td = ImageDraw.Draw(top)
    for i in range(340): td.line([(0, i), (W, i)], fill=(0, 0, 0, int(150 * (1 - i / 340))))
    ov.paste(top, (0, 0))
    bot = Image.new("RGBA", (W, 760), (0, 0, 0, 0)); bd = ImageDraw.Draw(bot)
    for i in range(760): bd.line([(0, i), (W, i)], fill=(0, 0, 0, int(190 * (i / 760) ** 1.4)))
    ov.paste(bot, (0, H - 760), bot)
    # Kanal adi ve etiketi platformlarin ust cubugunun (TikTok/Reels: ilk ~220 px) altinda kalmasin diye HEADER_Y'de (V5)
    x, hy = 60, HEADER_Y
    if logo is not None:
        lg = logo.resize((64, 64), Image.LANCZOS); ov.paste(lg, (60, hy - 8), lg); x = 140
    if ch.get("name"):
        d.text((x, hy), ch["name"], font=font(40), fill=(255, 255, 255)); _lay("header", (60, hy - 8, x + text_w(d, ch["name"], font(40)), hy + 56))
    if ch.get("tag"):
        tw = text_w(d, ch["tag"], font(24)); d.rounded_rectangle([W - 60 - tw - 36, hy, W - 60, hy + 46], 14, outline=ch["accent"] + (255,), width=2)
        d.text((W - 60 - tw - 18, hy + 8), ch["tag"], font=font(24), fill=ch["accent"]); _lay("header", (W - 60 - tw - 36, hy, W - 60, hy + 46))
    return ov

# ------------------------------------------------------------------ muzik
def _level(path, max_sec=180.0):
    """(etkin RMS, tepe) - sessiz pencereler (tepenin 40 dB alti) RMS'e katilmaz. mp3 dahil her girdi ffmpeg ile okunur."""
    import numpy as np
    r = subprocess.run(["ffmpeg", "-v", "error", "-t", f"{max_sec}", "-i", path, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], capture_output=True)
    a = np.frombuffer(r.stdout, dtype=np.float32)
    if not len(a): return 0.0, 0.0
    peak = float(np.abs(a).max()); hop = 441; n = len(a) // hop
    if n == 0: return float(np.sqrt(np.mean(a ** 2))), peak
    rms = np.sqrt(np.mean(a[:n * hop].reshape(n, hop) ** 2, axis=1))
    act = rms[rms > max(peak * 0.01, 1e-5)]
    return (float(np.sqrt(np.mean(act ** 2))) if len(act) else 0.0), peak

SFX_SPEECH_RATIO = 0.30   # kullanici karari 2026-11-05: konusma uzerindeki efekt konusma seviyesinin %30'unu gecmez
SFX_MUSIC_RATIO = 0.85    # yalniz muzik olan yerde efekt muzigin biraz altinda: muzigi bastirmaz

def sfx_track(events, total, voice_audio, music_audio, music_gain, out):
    """events: [(saniye, ad, 'speech'|'music')]. Her efektin kazanci OLCULEREK secilir: konusma ustunde RMS ve tepe konusmanin
    SFX_SPEECH_RATIO katini, muzik ustunde (muzik kisilmis degil) muzigin SFX_MUSIC_RATIO katini gecmez. Efekt yoksa None."""
    lib = ensure_sfx(); v_rms, v_peak = _level(voice_audio) if voice_audio else (0.0, 0.0)
    m_rms, m_peak = _level(music_audio) if music_audio else (0.0, 0.0); m_rms *= music_gain; m_peak *= music_gain
    ins, fl = [], []
    for at, name, kind in events[:60]:
        p = lib.get(name)
        if not p or at >= total: continue
        s_rms, s_peak = _level(p, 10.0)
        if s_rms <= 0 or s_peak <= 0: continue
        if kind == "music" and m_rms > 0: g = min(SFX_MUSIC_RATIO * m_rms / s_rms, m_peak / s_peak)
        elif v_rms > 0: g = min(SFX_SPEECH_RATIO * v_rms / s_rms, SFX_SPEECH_RATIO * v_peak / s_peak)
        else: continue
        ms = int(at * 1000); ins += ["-i", p]
        fl.append(f"[{len(ins) // 2 - 1}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume={g:.4f},adelay={ms}|{ms}[e{len(fl)}]")
    if not fl: return None
    fl.append("".join(f"[e{i}]" for i in range(len(fl))) + f"amix=inputs={len(fl)}:normalize=0,apad,atrim=0:{total:.3f}[s]")
    run(["ffmpeg", "-y", "-loglevel", "error", *ins, "-filter_complex", ";".join(fl), "-map", "[s]", "-ar", "44100", "-ac", "2", out])
    return out


def music_bed(dirs, mood, total, starts, out, xfade=3.0, min_seg=45.0, max_tracks=3, tone=None):
    """Bolumlere gore degisen muzik altligi (2026-11-05, kullanici: "arka plan sesleri bu kadar tek duze olmamali").
    starts: bolum baslangic saniyeleri. En az min_seg uzunlukta en cok max_tracks parca secilir, gecislerde xfade sn yumusak gecis.
    Tek parcaya yetecek kadar kisa video ya da tek dosyalik kitaplikta None doner (cagiran eski tek parca donguyle devam eder)."""
    cuts = [0.0]
    for s in sorted(float(x) for x in (starts or [])):
        if s - cuts[-1] >= min_seg and total - s >= min_seg and len(cuts) < max_tracks: cuts.append(s)
    if len(cuts) < 2: return None
    tracks, avoid = [], []
    for k in range(len(cuts)):
        m = pick_music(dirs, mood=f"{mood or ''}#{k}", avoid=avoid, tone=tone)
        if not m or m in avoid: break
        tracks.append(m); avoid.append(m)
    if len(tracks) < 2: return None
    cuts = cuts[:len(tracks)]
    lens = [(cuts[i + 1] if i + 1 < len(cuts) else total) - cuts[i] for i in range(len(cuts))]
    args, fc, prev = ["ffmpeg", "-y", "-loglevel", "error"], [], "0:a"
    for i, (tr, ln) in enumerate(zip(tracks, lens)):
        args += ["-stream_loop", "-1", "-t", f"{ln + (xfade if i + 1 < len(tracks) else 0):.3f}", "-i", tr]
    for i in range(1, len(tracks)):
        lab = f"x{i}"; fc.append(f"[{prev}][{i}:a]acrossfade=d={xfade}:c1=tri:c2=tri[{lab}]"); prev = lab
    run(args + ["-filter_complex", ";".join(fc), "-map", f"[{prev}]", "-ac", "2", "-ar", "44100", out])
    return {"file": out, "tracks": tracks, "cuts": cuts}


# Ruh haline gore muzik klasorleri (kullanici karari 2026-11-05): studio/music/<ton>/ icindeki parcalar o tondaki videolarda
# kullanilir; tona uyan klasor bossa genel klasor (studio/music/*.mp3) kullanilir. Ton, video basligi ve bolum basliklarindan
# anahtar sozcukle bulunur (Ingilizce + Turkce); is "music_mood" verirse o gecerlidir. Klasordeki LISANS.txt manifeste yazilir.
MUSIC_TONES = {
    "gerilimli": ("crash", "collapse", "war", "crisis", "scandal", "fraud", "scam", "warning", "danger", "risk", "secret", "mystery",
                  "dark", "fear", "panic", "hack", "threat", "lawsuit", "fall", "dead", "death", "kriz", "çöküş", "savaş", "tehlike", "gizem", "skandal", "uyarı"),
    "enerjik": ("boom", "record", "breakthrough", "rally", "surge", "skyrocket", "fastest", "biggest", "win", "explode", "viral", "pump",
                "all-time high", "top 10", "top 5", "rekor", "patlama", "rekor kırdı", "zirve", "uçuş"),
    "ilham": ("future", "dream", "journey", "success", "lesson", "growth", "inspire", "story of", "how to", "guide", "learn", "build",
              "gelecek", "başarı", "hikaye", "yolculuk", "nasıl", "rehber", "öğren"),
    "sakin": ("calm", "relax", "sleep", "nature", "explain", "history of", "simple", "beginner", "basics", "meditation",
              "sakin", "doğa", "tarihi", "basit", "temel", "açıklama"),
}
MUSIC_EXT = ("*.mp3", "*.wav", "*.m4a", "*.ogg")

def music_tone(*texts):
    """Metinlerden ton: en cok anahtar sozcugu eslesen ton; esitlikte MUSIC_TONES sirasi. Esleme yoksa None (genel klasor)."""
    t = " ".join(str(x or "") for x in texts).lower()
    if not t.strip(): return None
    # ekli bicimler de eslesir ("Building", "crashes", "krizi"): 5+ harfli sozcuk her eki alir; kisa sozcuk yalniz Ingilizce
    # cekim ekini alir ("war" -> "wars", "warm" degil; "win" -> "wins", "window" degil)
    suf = lambda w: r"\w*" if len(w) >= 5 else r"(?:s|es|ed|ing|er|ers)?"
    score = {k: sum(1 for w in ws if re.search(r"(?<![\w])" + re.escape(w) + suf(w) + r"(?![\w])", t)) for k, ws in MUSIC_TONES.items()}
    best = max(score.values())
    return next(k for k in MUSIC_TONES if score[k] == best) if best > 0 else None

def music_license(path):
    """Parcanin klasorundeki LISANS.txt (ya da LICENSE.txt) ilk 300 karakteri; yoksa None."""
    for n in ("LISANS.txt", "LICENSE.txt"):
        p = os.path.join(os.path.dirname(path or ""), n)
        if os.path.isfile(p):
            try:
                with open(p, encoding="utf-8", errors="replace") as f: return re.sub(r"\s+", " ", f.read(300)).strip() or None
            except Exception: return None
    return None

def pick_music(dirs=None, mood=None, avoid=None, tone=None):
    files = []
    root_dir = os.path.dirname(os.path.dirname(HERE))
    default_dirs = [
        os.path.join(HERE, "music"),
        os.path.join(root_dir, "skills", "MoneyPrinterTurbo", "resource", "songs"),
        "E:/MERGEN/skills/MoneyPrinterTurbo/resource/songs",
    ]
    all_dirs = list(dirs or []) + default_dirs
    if tone:   # once tona uyan alt klasor; bossa genel klasore dusulur
        for dd in all_dirs:
            if dd and os.path.isdir(os.path.join(dd, tone)):
                for ext in MUSIC_EXT: files += glob.glob(os.path.join(dd, tone, ext))
    if not files:
        for dd in all_dirs:
            if dd and os.path.isdir(dd):
                for ext in MUSIC_EXT: files += glob.glob(os.path.join(dd, ext))
    if not files: return None
    files = sorted(list(set(files)))
    if avoid:
        cand = [f for f in files if f not in avoid]
        if cand: files = cand
    if mood:
        h = sum(ord(c) for c in str(mood))
        return files[h % len(files)]
    return random.choice(files)


# ------------------------------------------------------------------ ses efektleri (organik akustik master WAV kitapligi)
SFX_DIR = os.path.join(HERE, "sfx")

def ensure_sfx():
    """R1.4 Organic Layered Sound Design: Master sampled acoustic WAV library (sub-bass drop, mechanical ticks, foley, risers)."""
    os.makedirs(SFX_DIR, exist_ok=True)
    required = [
        "sub_bass_drop", "mechanical_tick", "whoosh_swoosh", "tension_riser",
        "impact", "whoosh", "tick", "riser", "pop", "glitch", "shimmer"
    ]
    sfx = {}
    for name in required:
        p = os.path.join(SFX_DIR, f"{name}.wav")
        if os.path.exists(p):
            sfx[name] = p
        else:
            alt = {
                "sub_bass_drop": "impact.wav", "mechanical_tick": "tick.wav",
                "whoosh_swoosh": "whoosh.wav", "tension_riser": "riser.wav",
                "tick": "mechanical_tick.wav", "whoosh": "whoosh_swoosh.wav",
                "riser": "tension_riser.wav", "impact": "sub_bass_drop.wav"
            }.get(name)
            if alt and os.path.exists(os.path.join(SFX_DIR, alt)):
                sfx[name] = os.path.join(SFX_DIR, alt)
    sfx["shock_hook"] = sfx.get("sub_bass_drop", sfx.get("impact"))
    sfx["sub_bass"] = sfx.get("sub_bass_drop", sfx.get("impact"))
    return sfx

# ------------------------------------------------------------------ sahne gecisleri
TRANS = ["slide", "zoom", "flash", "glitch", "slide_up"]
TR_DUR = 0.32
def apply_transition(kind, prev, cur, k):
    """k: 0 -> 1 gecis ilerlemesi. prev: onceki sahnenin son karesi."""
    e = ease(k)
    if kind == "flash":
        im = Image.blend(prev, cur, min(1, k * 2)) if k < 0.5 else cur
        a = max(0.0, 1 - abs(k - 0.35) / 0.35) * 0.85
        return Image.blend(im, Image.new("RGB", (W, H), (255, 255, 255)), a)
    if kind == "zoom":
        z = 1.25 - 0.25 * e; c = cover(cur, zoom=z)
        return Image.blend(prev, c, min(1, e * 1.3))
    if kind in ("slide", "slide_up"):
        out = Image.new("RGB", (W, H))
        if kind == "slide":
            off = int(W * e); out.paste(prev.filter(ImageFilter.BoxBlur(12 * (1 - abs(0.5 - k) * 2) + 0.1)), (-off, 0)); out.paste(cur, (W - off, 0))
        else:
            off = int(H * e); out.paste(prev, (0, -off)); out.paste(cur, (0, H - off))
        return out
    if kind == "glitch":
        base = prev if k < 0.45 else cur; r, g, b = base.split(); sh = int(28 * (1 - abs(k - 0.45) / 0.55))
        im = Image.merge("RGB", (r.transform(r.size, Image.AFFINE, (1, 0, sh, 0, 1, 0)), g, b.transform(b.size, Image.AFFINE, (1, 0, -sh, 0, 1, 0))))
        if sh > 6:
            d = ImageDraw.Draw(im); rr = random.Random(int(k * 100))
            for _ in range(6):
                y = rr.randint(0, H - 40); h_ = rr.randint(8, 40); strip = im.crop((0, y, W, y + h_)); im.paste(strip, (rr.randint(-60, 60), y))
        return im
    return cur

def contact_sheet(frames, path):
    tw, th = 216, 384; cols = 5; rows = math.ceil(len(frames) / cols)
    sheet = Image.new("RGB", (cols * tw, rows * th), (0, 0, 0)); d = ImageDraw.Draw(sheet)
    for i, im in enumerate(frames):
        x, y = (i % cols) * tw, (i // cols) * th; sheet.paste(im.resize((tw, th), Image.BILINEAR), (x, y))
        d.rectangle([x, y, x + 44, y + 30], fill=(255, 48, 86)); d.text((x + 8, y + 2), str(i + 1), font=font(24), fill=(255, 255, 255))
    sheet.save(path, quality=82)

# ------------------------------------------------------------------ ana isleyici
def render(job, out_dir):
    t0 = time.time(); os.makedirs(out_dir, exist_ok=True); tmp, is_vfs = get_vfs_temp_dir()
    global LANG; LANG = job.get("lang", "en"); LAYOUT.clear()
    ch_key = job.get("channel", "ai")
    is_mergen = (ch_key in ("ai", "crypto", "mergen", "explains")) and bool(job.get("brand_overlay", True)) and not bool(job.get("client_mode", False))
    ch = dict(CHANNELS.get(ch_key, CHANNELS["ai"]))
    if not is_mergen:
        ch["name"] = job.get("brand_name", "")
        ch["tag"] = job.get("brand_tag", "")
        if job.get("accent_rgb"): ch["accent"] = tuple(job["accent_rgb"])
        if "brand" in job: ch.update(job["brand"])
    else:
        ch.update(job.get("brand", {}))
    voice = job.get("voice") or ch["voice"]; rate = job.get("rate", "+0%")
    logo = None
    if is_mergen:
        for lp in [job.get("logo"), os.path.join(HERE, "assets", "logo.png")]:
            if lp and os.path.exists(lp): logo = Image.open(lp).convert("RGBA"); break
    elif job.get("logo") and os.path.exists(job.get("logo")):
        logo = Image.open(job.get("logo")).convert("RGBA")
    scenes = job["scenes"]; plan = []
    # 0) yapay zeka gorselleri toplu uretilir (yerel dil modeli bu sirada duraklatilir)
    for s_ in scenes:  # kanca arka plani da yapay zeka gorseli olabilir
        vb = (s_.get("visual") or {}).get("bg") or {}
        if (s_.get("visual") or {}).get("type") == "hook" and vb.get("prompt"): s_["_hookbg"] = vb
    ai_scenes = [s_ for s_ in scenes if (s_.get("visual") or {}).get("type") in ("ai_image", "flux") and (s_["visual"].get("prompt") or s_["visual"].get("query"))]
    ai_scenes = [s_ for s_ in scenes if s_.get("_hookbg")] + ai_scenes
    if job.get("infill") == "none":
        ai_scenes = []
    generated = job.get("visual_mode") == "generated"   # tum gorseller uretilir: stok arama ve stok yedegi yok
    if generated and ai_scenes and not sd_exe(): raise RuntimeError("STUDIO_GENERATOR_NOT_INSTALLED: yerel gorsel uretici bulunamadi")
    max_ai = int(job.get("max_ai_images", 4 if job.get("infill") == "flux" else 2))
    for s_ in ai_scenes[max_ai:]:  # fazlasi stoga doner (uretilmis kipte marka kartina)
        if s_.get("_hookbg"): s_.pop("_hookbg")
        else: s_["visual"]["type"] = "brand" if generated else ("title" if job.get("infill") == "cards" else "stock")
    ai_scenes = ai_scenes[:max_ai]
    if ai_scenes and sd_exe():
        try:
            for k2, s_ in enumerate(ai_scenes):
                try:
                    if s_.get("_hookbg"): s_["_hookbg"]["path"] = ai_image(s_["_hookbg"]["prompt"], job.get("channel", "ai"), k2 + 1)
                    else: s_["visual"]["path"] = ai_image(s_["visual"].get("prompt") or s_["visual"]["query"], job.get("channel", "ai"), k2 + 1)
                except Exception as e: log("ai_image hatasi:", str(e)[:200])
                log(f"gorsel {k2 + 1}/{len(ai_scenes)} hazir")
        finally:
            if _paused[0]: llm_pause(False); _paused[0] = False
    # 1) seslendirme
    user_audio = job.get("audio_file") or job.get("audio")
    if user_audio and os.path.exists(user_audio):
        log("kullanici ses kaydi bulundu:", user_audio)
        voice_wav = os.path.join(tmp, "voice.wav")
        run(["ffmpeg", "-y", "-loglevel", "error", "-i", user_audio, "-ar", "44100", "-ac", "2", voice_wav])
        total_audio_dur = duration(voice_wav)
        n_scenes = max(1, len(scenes))
        scene_dur = max(1.0, total_audio_dur / n_scenes)
        for i, s in enumerate(scenes):
            mp3 = os.path.join(tmp, f"s{i}.mp3")
            t_start = i * scene_dur
            run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{t_start:.2f}", "-t", f"{scene_dur:.2f}", "-i", voice_wav, mp3])
            plan.append({"words": [], "dur": scene_dur, "mp3": mp3, "v": s.get("visual", {"type": "brand"})})
            log(f"sahne {i+1}/{len(scenes)} ses {scene_dur:.1f}s")
    else:
        for i, s in enumerate(scenes):
            say = s.get("say", "").strip(); mp3 = os.path.join(tmp, f"s{i}.mp3")
            if s.get("audio") and os.path.exists(s["audio"]):
                run(["ffmpeg", "-y", "-loglevel", "error", "-i", s["audio"], "-ar", "24000", "-ac", "1", mp3])
                words = []
                dur = duration(mp3) + float(s.get("pad", 0.1))
            elif say: words = tts(say, voice, rate, mp3); dur = duration(mp3) + float(s.get("pad", 0.08))
            else: words = []; dur = float(s.get("dur", 2.0)); run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{dur:.2f}", mp3])
            plan.append({"words": words, "dur": dur, "mp3": mp3, "v": s.get("visual", {"type": "brand"})})
            log(f"sahne {i+1}/{len(scenes)} ses {dur:.1f}s")
        # 2) R4.2 In-Memory Audio Compositing: concat, silence drop, and SFX in RAM
        t_climax, climax_idx = detect_climax_time(scenes, plan)
        has_silence_drop = job.get("silence_drop", True) and (climax_idx > 0) and (t_climax >= 0.15)
        drop_dur = float(job.get("silence_drop_dur", 0.15))
        if has_silence_drop:
            # Yutulan kelime duzeltmesi (2026-10-31): sessizlik onceki sahnenin SONUNA EKLENIR; eskiden konusmanin son
            # 0.15 sn'si susturuluyordu (sahne boslugu yalniz 0.08 sn -> son hece kesiliyordu). Susturulan aralik artik yalniz bu ek sessizlik.
            plan[climax_idx - 1]["dur"] += drop_dur; t_climax += drop_dur
            log(f"R1.2 Silence drop aktif: {t_climax - drop_dur:.2f}s - {t_climax:.2f}s (sahne {climax_idx + 1})")
        total = sum(p["dur"] for p in plan)

        # Pre-compute events for in-memory mixing
        sfx = ensure_sfx() if job.get("sfx", True) else {}
        events = []
        T_acc = 0.0
        rr = random.Random(job.get("title", ""))
        for i, p in enumerate(plan):
            v = dict(p["v"]); typ = v.get("type", "brand"); dur = p["dur"]
            trans = v.get("transition") or (None if i == 0 else rr.choice(TRANS))
            p["transition"] = trans
            # Gecis "whoosh" (wouvv) efekti kaldirildi; yalniz acikca istenen glitch kalir
            if i > 0 and trans == "glitch": events.append((max(0, T_acc - 0.12), "glitch", 0.55))
            if has_silence_drop and i == climax_idx: events.append((T_acc, "sub_bass_drop", 0.95))
            if typ == "hook": events.append((T_acc + 0.02, "sub_bass_drop", 0.95))
            elif typ == "stat": events.append((T_acc + 0.12, "impact", 0.8))
            elif typ == "title": events.append((T_acc + 0.05, "impact" if i == 0 else "pop", 0.7))
            elif typ == "diagram":
                per = max(0.4, min(1.0, dur / max(1, len(v.get("nodes", []))) * 0.7))
                for k2 in range(len(v.get("nodes", [])[:5])): events.append((T_acc + k2 * per + 0.05, "mechanical_tick" if k2 else "pop", 0.6))
            elif typ in ("fng", "chart"): events.append((T_acc + 0.1, "tension_riser", 0.45))
            elif typ == "headline": events.append((T_acc + 0.05, "glitch", 0.45))
            elif typ == "logo": events.append((T_acc + 0.05, "shimmer", 0.6))
            elif typ == "list":
                per = max(0.35, min(0.9, dur / max(1, len(v.get("items", []))) * 0.6))
                for k2 in range(len(v.get("items", [])[:5])): events.append((T_acc + k2 * per + 0.05, "pop", 0.55))
            # R4.4: 3.2s pattern interrupt acoustic cue
            if dur > 3.2:
                events.append((T_acc + 3.0, "mechanical_tick", 0.65))
            T_acc += dur

        voice_wav = os.path.join(tmp, "voice_master.wav")
        import soundfile as sf
        master_audio = compose_audio_in_memory(
            plan,
            sfx_events=events if sfx else None,
            silence_drop=(t_climax, drop_dur) if has_silence_drop else None,
            sfx_dict=sfx,
            sr=44100
        )
        sf.write(voice_wav, master_audio, 44100)
        del master_audio

    total = sum(p["dur"] for p in plan)

    # 3) R4.1 NVENC Hardware Acceleration & R4.2 Single-pass muxing
    out = os.path.join(out_dir, job.get("out_name", "final.mp4"))
    encargs = get_video_encoder()
    music = job.get("music_file") or pick_music(job.get("music_dirs", [os.path.join(HERE, "music")]), mood=job.get("topic") or job.get("title"),
                                                tone=job.get("music_mood") or music_tone(job.get("title"), job.get("topic")))
    has_music = bool(music and job.get("music", True))
    single_pass = bool(job.get("single_pass", True))

    video_raw = os.path.join(tmp, "video.mp4")
    if single_pass:
        cmd_inputs = ["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "pipe:0",
                      "-i", voice_wav]
        if has_music:
            vol = float(job.get("music_volume", 0.22)) * 2.0
            mute_flt = f",volume=enable='between(t,{t_climax - drop_dur:.3f},{t_climax:.3f})':volume=0" if has_silence_drop else ""
            fc = (f"[2:a]aloop=loop=-1:size=2e9,atrim=0:{total:.2f},volume={vol}{mute_flt}[m];"
                  f"[m][1:a]sidechaincompress=threshold=0.015:ratio=10:attack=10:release=350[md];"
                  f"[1:a][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=7[a]")
            ff_cmd = ["ffmpeg", "-y", "-loglevel", "error", *cmd_inputs, "-i", music, "-filter_complex", fc,
                      "-map", "0:v", "-map", "[a]", *encargs, "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]
        else:
            ff_cmd = ["ffmpeg", "-y", "-loglevel", "error", *cmd_inputs, "-af", "loudnorm=I=-14:TP=-1.5:LRA=7",
                      "-map", "0:v", "-map", "1:a", *encargs, "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]
        ff = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, creationflags=NOWIN)
    else:
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "pipe:0",
                               *encargs, video_raw], stdin=subprocess.PIPE, creationflags=NOWIN)

    brand_overlay_enabled = is_mergen or bool(job.get("brand_overlay", False))
    static = overlay_static(ch, logo, enabled=brand_overlay_enabled); T = 0.0; nframes = 0
    prev_last = None; mids = []; timeline = []; loop_img = None; clean_hero = None

    for i, p in enumerate(plan):
        v = dict(p["v"]); typ = v.get("type", "brand"); dur = p["dur"]; bg = None
        try:
            if typ in ("stock", "video"):
                m = pick_media(v.get("query", job.get("title", "technology")), "video")
                if m: bg = VideoBG(m["path"], dur, i)
            elif typ == "ai_image":
                if v.get("path") and os.path.exists(v["path"]): bg = PhotoBG(v["path"], dur, i, vary=job.get("visual_mode") in ("generated", "mixed"))
                elif job.get("visual_mode") == "generated": bg = None
                else:
                    m = pick_media(v.get("query") or v.get("prompt", "technology")[:60], "video")
                    if m: bg = VideoBG(m["path"], dur, i)
            elif typ in ("photo", "image", "user_image"):
                p_file = v.get("path") or v.get("file")
                if p_file and os.path.exists(p_file): bg = PhotoBG(p_file, dur, i, vary=True)
                else:
                    m = pick_media(v.get("query", "technology"), "photo")
                    if m: bg = PhotoBG(m["path"], dur, i)
            elif typ == "screen" and v.get("url"): bg = ScreenBG(v["url"], dur, ch, i)
            elif typ == "demo" and v.get("url"): bg = DemoBG(v, dur, ch, i)
            elif typ == "hook" and v.get("bg"):
                bv = v["bg"]
                if bv.get("path") and os.path.exists(bv["path"]): bg = PhotoBG(bv["path"], dur, i)
                elif bv.get("query"):
                    m = pick_media(bv["query"], "video")
                    if m: bg = VideoBG(m["path"], dur, i)
            elif typ == "chart":
                if not (v.get("kind") or v.get("series") is not None) and v.get("symbol"):
                    v["_k"] = binance_klines(v.get("symbol", "BTCUSDT"), v.get("interval", "1h"), int(v.get("limit", 48)))
            elif typ == "logo": v["_logo"] = logo
            elif typ == "code_anim":
                bg = CodeAnimBG(v, dur, ch, i, say=scenes[i].get("say", ""))
            elif typ == "audiogram":
                bg = AudiogramBG(v, dur, ch, i, is_horiz=False, say=scenes[i].get("say", ""), words=p["words"], audio_path=v.get("audio") or p.get("mp3"))
            elif typ == "screen_tutorial":
                bg = ScreenTutorialBG(v, dur, ch, i, is_horiz=False, say=scenes[i].get("say", ""))
        except Exception as e:
            log(f"sahne {i+1} gorsel hatasi ({typ}):", str(e)[:200])
            if typ in ("screen", "demo"):   # 2026-11-18: 404/bos/engelli sayfa -> 13 sn bos arka plan yerine anlatimdan baslik karti
                say_ = str(scenes[i].get("say", "")).strip(); hl = " ".join(re.sub(r"[.!?,;:]+$", "", re.split(r"(?<=[.!?])\s+", say_)[0] if say_ else "").split()[:7])
                v = dict(v); v["type"] = "title"; v["text"] = v.get("text") or hl or "Mergen"; typ = "title"; p = dict(p); p["v"] = v
        if bg is None: bg = BrandBG(ch, dur, i)
        dim = typ in ("stock", "video", "photo", "image", "ai_image", "user_image") and v.get("overlay")
        chunks = chunk_words(p["words"]); n = int(round(dur * FPS))
        trans = p.get("transition") or (None if i == 0 else rr.choice(TRANS))
        timeline.append({"scene": i + 1, "start": round(T, 2), "dur": round(dur, 2), "type": typ, "transition": trans, "say": scenes[i].get("say", "")})

        for fi in range(n):
            t = fi / FPS; im = bg.frame(t)
            # R4.4 Pattern Interrupt: micro-zoom punch on scenes > 3.2s at t ≈ 3.0s
            if dur > 3.2 and 2.8 <= t <= 3.4:
                # Yumusak ve kucuk itme (kullanici sikayeti 2026-11-01): eskisi 2.8 sn'de birden 1.04'e sicrayip 3.4'te birden 1.0'a donuyordu
                z_punch = 1.0 + 0.03 * math.sin(math.pi * (t - 2.8) / 0.6)
                im = cover(im, zoom=z_punch)
            # R4.4 Secondary ambient motion texture (floating micro-particles)
            im = apply_ambient_motion_texture(im, t, ch)

            if (clean_hero is None or i == 0) and fi == n // 2:
                clean_hero = im.copy()

            if dim or typ in ("stat", "list", "headline", "title", "diagram", "fng", "hook", "kinetic", "chart", "audiogram") and isinstance(bg, (VideoBG, PhotoBG)):
                im = Image.blend(im, Image.new("RGB", (W, H), (0, 0, 0)), 0.45)
            if typ == "chart": draw_chart(im, t, dur, v, ch)
            if loop_img is not None and i == len(plan) - 1 and t > dur - 0.45: im = Image.blend(im, loop_img, ease((t - (dur - 0.45)) / 0.45) * 0.85)
            elif typ in ("stat", "list", "headline", "title", "logo", "diagram", "fng", "hook"): draw_card(im, t, dur, v, ch)
            elif typ == "kinetic": draw_kinetic_text(im, t, dur, v, p["words"], ch)
            elif typ == "audiogram":
                if not isinstance(bg, AudiogramBG):
                    draw_audiogram(im, t, dur, v, p["words"], ch, audio_path=v.get("audio") or p.get("mp3"))
            if dim and v.get("overlay"): draw_card(im, t, dur, dict(v["overlay"]), ch)
            im.paste(static, (0, 0), static)
            prog = (T + t) / total; ImageDraw.Draw(im).rectangle([0, H - 10, int(W * prog), H], fill=ch["accent"])
            if typ != "audiogram":
                if not v.get("nosubs") and typ not in ("hook", "kinetic"): draw_subs(im, t, chunks, ch)
            if prev_last is not None and trans and t < TR_DUR: im = apply_transition(trans, prev_last, im, t / TR_DUR)

            # R4.5 Cinematic Grading (Teal & Orange, 2% grain, radial vignette)
            if job.get("cinematic", True):
                im = apply_cinematic_grading(im, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.22)

            if fi == n // 2: mids.append(im.copy())
            if i == 0 and fi == 2 and job.get("loop", True): loop_img = im.copy()
            if fi == n - 1: prev_last = im.copy()
            ff.stdin.write(im.tobytes()); nframes += 1
        bg.close(); T += dur
        log(f"sahne {i+1}/{len(plan)} goruntu tamam ({typ})")
    ff.stdin.close(); ff.wait()

    if not single_pass:
        # Two-pass audio muxing fallback
        if has_music:
            vol = float(job.get("music_volume", 0.22)) * 2.0
            mute_flt = f",volume=enable='between(t,{t_climax - drop_dur:.3f},{t_climax:.3f})':volume=0" if has_silence_drop else ""
            fc = (f"[2:a]aloop=loop=-1:size=2e9,atrim=0:{total:.2f},volume={vol}{mute_flt}[m];"
                  f"[m][1:a]sidechaincompress=threshold=0.015:ratio=10:attack=10:release=350[md];"
                  f"[1:a][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=7[a]")
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", video_raw, "-i", voice_wav, "-i", music, "-filter_complex", fc, "-map", "0:v", "-map", "[a]",
                 "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out])
        else:
            run(["ffmpeg", "-y", "-loglevel", "error", "-i", video_raw, "-i", voice_wav, "-af", "loudnorm=I=-14:TP=-1.5:LRA=7", "-map", "0:v", "-map", "1:a",
                 "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out])

    # R4.5 Dedicated High-CTR Smart Thumbnail Synthesizer
    thumb = os.path.join(out_dir, "thumb.jpg")
    try:
        synthesize_smart_thumbnail(job, thumb, hero_frame=clean_hero if clean_hero is not None else (mids[0] if mids else None))
    except Exception as e:
        log("smart thumbnail fallback:", e)
        try: run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "1.0", "-i", out, "-frames:v", "1", "-q:v", "3", thumb])
        except Exception: thumb = None

    srt = os.path.join(out_dir, "subtitles.srt"); T = 0.0; idx = 1
    with open(srt, "w", encoding="utf-8") as f:
        fmt = lambda s: "%02d:%02d:%02d,%03d" % (s // 3600, s % 3600 // 60, s % 60, (s - int(s)) * 1000)
        for p in plan:
            for c in chunk_words(p["words"], 6):
                a = T + c[0]["t"]; b = T + c[-1]["t"] + c[-1]["d"]
                f.write(f"{idx}\n{fmt(a)} --> {fmt(b)}\n{' '.join(w['w'] for w in c)}\n\n"); idx += 1
            T += p["dur"]
    shutil.rmtree(tmp, ignore_errors=True)
    sheet = os.path.join(out_dir, "contact.jpg")
    try: contact_sheet(mids, sheet)
    except Exception: sheet = None
    with open(os.path.join(out_dir, "timeline.json"), "w", encoding="utf-8") as f: json.dump(timeline, f, ensure_ascii=False)
    layout = os.path.join(out_dir, "layout.json")
    try:
        with open(layout, "w", encoding="utf-8") as f: json.dump({"canvas": [W, H], "boxes": {k: [round(v) for v in b] for k, b in LAYOUT.items()}}, f)
    except Exception as e: log("layout:", e); layout = None
    res = {"ok": True, "video": out, "thumb": thumb, "srt": srt, "contact": sheet, "timeline": timeline, "layout": layout, "sfx_events": len(events), "duration": round(total, 2), "frames": nframes, "render_s": round(time.time() - t0, 1)}
    log("BITTI", json.dumps(res, ensure_ascii=False)); return res

if __name__ == "__main__":
    if len(sys.argv) >= 4 and sys.argv[1] == "render":
        with open(sys.argv[2], encoding="utf-8") as f: job = json.load(f)
        import render_ticket
        _TICKET = render_ticket.check(sys.argv[2], sys.argv[3])
        try:
            r = render(job, sys.argv[3])
        except Exception as e:
            r = {"ok": False, "error": str(e)[:800]}; log("HATA", r["error"])
        with open(os.path.join(sys.argv[3], "result.json"), "w", encoding="utf-8") as f: json.dump(r, f, ensure_ascii=False)
        sys.exit(0 if r.get("ok") else 1)
    elif len(sys.argv) >= 3 and sys.argv[1] == "master-voice":
        out = sys.argv[3] if len(sys.argv) > 3 else sys.argv[2]
        master_voice(sys.argv[2], out)
        print(json.dumps({"ok": True, "out": out}))
    elif len(sys.argv) >= 4 and sys.argv[1] == "scrub-dead-air":
        with open(sys.argv[3], encoding="utf-8") as f: words = json.load(f)
        out_p = sys.argv[4] if len(sys.argv) > 4 else None
        out_wav, adj_w, dur = scrub_dead_air(sys.argv[2], words, out_wav_path=out_p)
        print(json.dumps({"ok": True, "wav": out_wav, "words": adj_w, "duration": dur}))
    elif len(sys.argv) >= 4 and sys.argv[1] == "silence-drop":
        with open(sys.argv[2], encoding="utf-8") as f: plan = json.load(f)
        climax_t = float(sys.argv[3])
        dur = float(sys.argv[4]) if len(sys.argv) > 4 else 0.15
        res = inject_silence_drop(plan, climax_t, dur)
        print(json.dumps(res))
    elif len(sys.argv) >= 4 and sys.argv[1] == "mix-master":
        dia = sys.argv[2]
        mus = sys.argv[3] if sys.argv[3] != "null" else None
        sfx_arg = None
        if len(sys.argv) > 4 and sys.argv[4] != "null":
            try: sfx_arg = json.loads(sys.argv[4])
            except Exception: sfx_arg = sys.argv[4]
        out = sys.argv[5] if len(sys.argv) > 5 else "master.wav"
        mix_audio_master(dia, mus, sfx_arg, out)
        print(json.dumps({"ok": True, "out": out}))
    elif len(sys.argv) >= 2 and sys.argv[1] == "get-video-encoder":
        print(json.dumps(get_video_encoder()))
    elif len(sys.argv) >= 3 and sys.argv[1] == "spring-bounce":
        print(json.dumps(calculate_spring_bounce(float(sys.argv[2]))))
    elif len(sys.argv) >= 3 and sys.argv[1] == "safe-zone":
        h_arg = int(sys.argv[3]) if len(sys.argv) > 3 else 60
        print(json.dumps(clamp_vertical_safe_zone(int(sys.argv[2]), h_arg)))
    elif len(sys.argv) >= 3 and sys.argv[1] == "emoji":
        print(json.dumps(get_keyword_emoji(sys.argv[2])))
    elif len(sys.argv) >= 3 and sys.argv[1] == "pattern-interrupt":
        el = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0
        print(json.dumps(evaluate_pattern_interrupt(float(sys.argv[2]), el)))
    elif len(sys.argv) >= 4 and sys.argv[1] == "smart-thumb":
        with open(sys.argv[2], encoding="utf-8") as f: j = json.load(f)
        out_p = synthesize_smart_thumbnail(j, sys.argv[3])
        print(json.dumps({"ok": True, "thumb": out_p}))
    elif len(sys.argv) >= 4 and sys.argv[1] == "device-mockup":
        im = Image.open(sys.argv[2])
        dev = sys.argv[4] if len(sys.argv) > 4 else "iphone15"
        res = wrap_device_mockup(im, device=dev)
        res.save(sys.argv[3])
        print(json.dumps({"ok": True, "out": sys.argv[3]}))
    elif len(sys.argv) >= 4 and sys.argv[1] == "cinematic-grade":
        im = Image.open(sys.argv[2])
        res = apply_cinematic_grading(im)
        res.save(sys.argv[3])
        print(json.dumps({"ok": True, "out": sys.argv[3]}))
    elif len(sys.argv) >= 4 and sys.argv[1] == "audiogram":
        res = render_audiogram(sys.argv[2], sys.argv[3])
        print(json.dumps(res))
    else:
        print(__doc__)
