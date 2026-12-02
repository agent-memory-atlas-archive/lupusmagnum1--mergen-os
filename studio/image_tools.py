# -*- coding: utf-8 -*-
"""Mergen - gorsel uretimi ve duzenleme (yerel).
Kullanim: python image_tools.py <cikti-dosyasi>   (JSON is tanimi stdin'den, UTF-8)  -> JSON {ok, width, height, bytes, ...}
Is tanimi:
  { mode: "generate", prompt, style: ai|crypto|mergen|explains, shape: square|portrait|landscape|story, seed? }
      Yerel FLUX.1-schnell (stable-diffusion.cpp; ag yok, yavas). Yerel dil modeli DURDURULMAZ (STUDIO_PAUSE_LLM=0).
  { mode: "edit", input: <mutlak yol; cagiran dogrular>, format: png|jpg|webp, ops: [ ... ] }
      ops: {op:"crop", x,y,w,h} | {op:"crop", aspect:"1:1"|"4:5"|"9:16"|"16:9"|"3:2"} (ortadan)
           {op:"resize", width?, height?}  (oran korunur; ikisi de verilirse o kutuya sigdirilir)
           {op:"text", text, position: top|center|bottom, size?: 0.02-0.2 (kisa kenara oran)}
           {op:"watermark", text}  (sag alt kose, yari saydam)
           {op:"remove_background"}  (rembg / u2net; yerel calisir, model ilk kullanimda bir kez indirilir; cikti saydam -> png|webp)
           {op:"remove_object", x,y,w,h}  (dikdortgen bolgeyi cevresinden doldurur; OpenCV klasik doldurma, URETKEN DEGIL: kucuk nesne, yazi, leke icin)
           {op:"extend", aspect, fill: blur|mirror}  (tuvali orana genisletir; bosluk bulanik ya da aynali kopyayla dolar, URETKEN DEGIL)
           {op:"upscale", factor: 2|3|4, quality: fast|model}  (fast: Lanczos + hafif keskinlestirme, yeni ayrinti uretmez;
                model: Real-ESRGAN x4 ile gercek ayrinti, YAVAS (640x640 ~3 dk); girdi en cok 1,1 megapiksel; model dosyasi yoksa IMAGE_UPSCALE_MODEL_MISSING)
           {op:"overlay", overlay: <mutlak yol; cagiran dogrular>, position, scale: 0.1-1.0 (tuval yuksekligine oran)}  (saydam gorseli ustune yerlestirir)
      remove_background disindakiler model GEREKTIRMEZ (Pillow / OpenCV). Kaynak dosya DEGISMEZ; cikti ayri dosyadir.
  { mode: "thumbnail", title, subtitle?, style, shape: youtube|square|story, layout: left|right|center, background?: <mutlak yol>, subject?: <mutlak yol>, badge? }
      Kucuk resim kompozisyonu, marka sablonuyla (kanal rengi, vurgu cubugu, kalin baslik). Model gerektirmez.
  { mode: "regenerate", input, prompt, style, strength: 0.2-0.95, region?: {x,y,w,h}, seed? }
      Gorselden goruntuye (yerel FLUX; yavas). region verilirse YALNIZ o dikdortgen yeniden uretilir ve kaynak cozunurlugunde yumusak kenarla geri yerlestirilir;
      bolge disi pikseller kaynakla ayni kalir. region yoksa tum gorsel isteme gore yeniden yorumlanir.
  { mode: "ocr", input: <mutlak yol> }
      Gorseldeki metni okur (RapidOCR / onnxruntime; yerel, ag yok). Dosya YAZMAZ; cikti dosyasi argumani "-" verilir.
      OCR_LATIN_MODEL ortam degiskeni var olan bir model dosyasini gosteriyorsa Latin alfabesi modeli kullanilir (Turkce harfler: s-cedilla, g-breve vb.);
      yoksa paketle gelen varsayilan model (Turkce ozel harfleri duz harfe cevirir).
Cikti dosyasinin yolu cagiran tarafindan dogrulanir; bu betik var olan dosyanin uzerine YAZMAZ.
"""
import hashlib, json, os, shutil, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_FILE = os.path.join(HERE, "fonts", "Montserrat.ttf")
GEN_SIZES = {"square": (640, 640), "portrait": (512, 640), "story": (512, 896), "landscape": (896, 512)}
ASPECTS = {"1:1": (1, 1), "4:5": (4, 5), "9:16": (9, 16), "16:9": (16, 9), "3:2": (3, 2)}
MAX_SIDE = 4096
MAX_PIXELS = 40_000_000


class ToolError(Exception):
    pass


def out(o, code=0):
    sys.stdout.buffer.write(json.dumps(o, ensure_ascii=False).encode("utf-8")); sys.stdout.buffer.flush(); sys.exit(code)


def font(size):
    f = ImageFont.truetype(FONT_FILE, max(8, int(size)))
    try: f.set_variation_by_name("ExtraBold")
    except Exception: pass
    return f


def wrap(d, t, f, maxw):
    lines, cur = [], ""
    for w in str(t).split():
        s = (cur + " " + w).strip()
        if d.textlength(s, font=f) <= maxw: cur = s
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines[:8]


def num(v, lo, hi):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi


def op_crop(im, o):
    w, h = im.size
    if "aspect" in o:
        if o["aspect"] not in ASPECTS: raise ToolError("IMAGE_OP_INVALID")
        a, b = ASPECTS[o["aspect"]]; tw, th = (w, int(round(w * b / a))) if w * b <= h * a else (int(round(h * a / b)), h)
        x, y = (w - tw) // 2, (h - th) // 2
    else:
        if not all(num(o.get(k), 0, MAX_SIDE) for k in ("x", "y", "w", "h")): raise ToolError("IMAGE_OP_INVALID")
        x, y, tw, th = int(o["x"]), int(o["y"]), int(o["w"]), int(o["h"])
    if tw < 8 or th < 8 or x < 0 or y < 0 or x + tw > w or y + th > h: raise ToolError("IMAGE_CROP_OUT_OF_BOUNDS")
    return im.crop((x, y, x + tw, y + th))


def op_resize(im, o):
    w, h = im.size; tw, th = o.get("width"), o.get("height")
    if tw is None and th is None: raise ToolError("IMAGE_OP_INVALID")
    for v in (tw, th):
        if v is not None and not num(v, 8, MAX_SIDE): raise ToolError("IMAGE_OP_INVALID")
    k = min((tw / w) if tw else float("inf"), (th / h) if th else float("inf"))
    nw, nh = max(8, int(round(w * k))), max(8, int(round(h * k)))
    if nw > MAX_SIDE or nh > MAX_SIDE: raise ToolError("IMAGE_TOO_LARGE")
    return im.resize((nw, nh), Image.LANCZOS)


def op_text(im, o, mark=False):
    text = str(o.get("text") or "").strip()[:200]
    if not text: raise ToolError("IMAGE_OP_INVALID")
    im = im.convert("RGBA"); w, h = im.size; short = min(w, h)
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    if mark:
        f = font(short * 0.028); tw = d.textlength(text[:60], font=f); m = int(short * 0.03)
        d.text((w - m - tw, h - m - f.size), text[:60], font=f, fill=(255, 255, 255, 150), stroke_width=max(1, f.size // 14), stroke_fill=(0, 0, 0, 120))
    else:
        size = o.get("size", 0.07)
        if not num(size, 0.02, 0.2): raise ToolError("IMAGE_OP_INVALID")
        pos = o.get("position", "bottom")
        if pos not in ("top", "center", "bottom"): raise ToolError("IMAGE_OP_INVALID")
        f = font(short * size); m = int(short * 0.06); lines = wrap(d, text, f, w - 2 * m); lh = int(f.size * 1.2); th = lh * len(lines)
        y = m if pos == "top" else (h - th) // 2 if pos == "center" else h - m - th
        pad = int(f.size * 0.4); d.rectangle([0, max(0, y - pad), w, min(h, y + th + pad)], fill=(0, 0, 0, 120))
        for i, ln in enumerate(lines):
            d.text(((w - d.textlength(ln, font=f)) // 2, y + i * lh), ln, font=f, fill=(255, 255, 255, 255), stroke_width=max(1, f.size // 16), stroke_fill=(0, 0, 0, 200))
    return Image.alpha_composite(im, layer)


def op_remove_background(im):
    try:
        from rembg import remove
    except Exception: raise ToolError("IMAGE_BG_NOT_INSTALLED")
    try: res = remove(im.convert("RGBA"))
    except Exception as e: raise ToolError("IMAGE_BG_FAILED: " + str(e)[:160])
    return res.convert("RGBA")


def op_remove_object(im, o):
    w, h = im.size
    if not all(num(o.get(k), 0, MAX_SIDE) for k in ("x", "y", "w", "h")): raise ToolError("IMAGE_OP_INVALID")
    x, y, tw, th = int(o["x"]), int(o["y"]), int(o["w"]), int(o["h"])
    if tw < 4 or th < 4 or x + tw > w or y + th > h: raise ToolError("IMAGE_CROP_OUT_OF_BOUNDS")
    if tw * th > w * h * 0.35: raise ToolError("IMAGE_REGION_TOO_LARGE")   # klasik doldurma buyuk bolgede leke birakir
    try:
        import numpy as np, cv2
    except Exception: raise ToolError("IMAGE_CV_NOT_INSTALLED")
    alpha = im.getchannel("A") if im.mode == "RGBA" else None
    arr = np.array(im.convert("RGB"))[:, :, ::-1].copy(); mask = np.zeros((h, w), dtype=np.uint8)
    pad = max(2, int(min(tw, th) * 0.06)); mask[max(0, y - pad):min(h, y + th + pad), max(0, x - pad):min(w, x + tw + pad)] = 255
    res = cv2.inpaint(arr, mask, max(3, int(min(tw, th) * 0.12)), cv2.INPAINT_TELEA)
    outim = Image.fromarray(res[:, :, ::-1])
    if alpha is not None: outim = outim.convert("RGBA"); outim.putalpha(alpha)
    return outim


def op_extend(im, o):
    from PIL import ImageFilter, ImageOps
    if o.get("aspect") not in ASPECTS or o.get("fill", "blur") not in ("blur", "mirror"): raise ToolError("IMAGE_OP_INVALID")
    a, b = ASPECTS[o["aspect"]]; w, h = im.size
    tw, th = (w, int(round(w * b / a))) if w * b >= h * a else (int(round(h * a / b)), h)   # tuval yalniz BUYUR
    if tw > MAX_SIDE or th > MAX_SIDE: raise ToolError("IMAGE_TOO_LARGE")
    if (tw, th) == (w, h): return im
    src = im.convert("RGB")
    if o.get("fill", "blur") == "mirror":
        canvas = Image.new("RGB", (tw, th)); ox, oy = (tw - w) // 2, (th - h) // 2; flipx, flipy = ImageOps.mirror(src), ImageOps.flip(src)
        for i in range(-2, 3):
            if tw > w: canvas.paste(src if i % 2 == 0 else flipx, (ox + i * w, oy))
            else: canvas.paste(src if i % 2 == 0 else flipy, (ox, oy + i * h))
    else:
        k = max(tw / w, th / h); big = src.resize((max(tw, int(w * k) + 1), max(th, int(h * k) + 1)), Image.BILINEAR)
        bx, by = (big.size[0] - tw) // 2, (big.size[1] - th) // 2
        canvas = big.crop((bx, by, bx + tw, by + th)).filter(ImageFilter.GaussianBlur(max(8, min(tw, th) // 28)))
        canvas = canvas.point(lambda v: int(v * 0.72)); ox, oy = (tw - w) // 2, (th - h) // 2
    canvas = canvas.convert("RGBA"); canvas.paste(im.convert("RGBA"), (ox, oy), im.convert("RGBA")); return canvas if im.mode == "RGBA" else canvas.convert("RGB")


def op_upscale(im, o):
    from PIL import ImageFilter
    f = o.get("factor", 2)
    if f not in (2, 3, 4): raise ToolError("IMAGE_OP_INVALID")
    w, h = im.size
    if w * f > MAX_SIDE or h * f > MAX_SIDE or w * f * h * f > MAX_PIXELS: raise ToolError("IMAGE_TOO_LARGE")
    q = o.get("quality", "fast")
    if q not in ("fast", "model"): raise ToolError("IMAGE_OP_INVALID")
    if q == "model":
        if w * h > 1_100_000: raise ToolError("IMAGE_TOO_LARGE_FOR_MODEL")
        import studio as S
        if not S.sd_exe(): raise ToolError("IMAGE_GENERATOR_NOT_INSTALLED")
        if not S.esrgan_model(): raise ToolError("IMAGE_UPSCALE_MODEL_MISSING")
        os.makedirs(S.CACHE, exist_ok=True); rgb = im.convert("RGB"); tag = hashlib.sha256(rgb.tobytes()).hexdigest()[:20]
        src = os.path.join(S.CACHE, "esr_in_" + tag + ".png"); dst = os.path.join(S.CACHE, "esr_out_" + tag + ".png"); rgb.save(src, "PNG")
        if not os.path.exists(dst):
            try: S.esrgan_upscale(src, dst)
            except Exception as e: raise ToolError("IMAGE_UPSCALE_FAILED: " + str(e)[:160])
        with Image.open(dst) as g: big = g.convert("RGB")
        if f != 4: big = big.resize((w * f, h * f), Image.LANCZOS)
        if im.mode == "RGBA": big = big.convert("RGBA"); big.putalpha(im.getchannel("A").resize(big.size, Image.LANCZOS))
        return big
    return im.resize((w * f, h * f), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2 * f, percent=70, threshold=2))


def load_layer(path):
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    try:
        im = Image.open(str(path)); im.load()
    except Exception: raise ToolError("IMAGE_INPUT_INVALID")
    if im.size[0] * im.size[1] > MAX_PIXELS: raise ToolError("IMAGE_TOO_LARGE")
    return im.convert("RGBA")


POSITIONS = ("left", "right", "center", "top-left", "top-right", "bottom-left", "bottom-right")


def paste_layer(base, layer, position, scale):
    w, h = base.size; lh = max(8, int(h * scale)); lw = max(8, int(layer.size[0] * lh / layer.size[1]))
    if lw > w: lw = w; lh = max(8, int(layer.size[1] * lw / layer.size[0]))
    layer = layer.resize((lw, lh), Image.LANCZOS); m = int(min(w, h) * 0.04)
    x = m if "left" in position else w - lw - m if "right" in position else (w - lw) // 2
    y = m if position.startswith("top") else h - lh - m if position.startswith("bottom") else h - lh if position in ("left", "right") else (h - lh) // 2
    base = base.convert("RGBA"); base.alpha_composite(layer, (max(0, x), max(0, y))); return base


def op_overlay(im, o):
    pos = o.get("position", "right"); scale = o.get("scale", 0.6)
    if pos not in POSITIONS or not num(scale, 0.1, 1.0): raise ToolError("IMAGE_OP_INVALID")
    return paste_layer(im, load_layer(o.get("overlay")), pos, scale)


BRANDS = {"ai": ((40, 217, 236), (6, 14, 24), (10, 30, 48)), "crypto": ((56, 217, 169), (5, 12, 10), (12, 34, 28)),
          "mergen": ((255, 48, 86), (12, 4, 8), (40, 8, 20)), "explains": ((255, 181, 71), (14, 10, 4), (40, 28, 10))}
THUMB_SIZES = {"youtube": (1280, 720), "square": (1080, 1080), "story": (1080, 1920)}


def thumbnail(job, target):
    title = str(job.get("title") or "").strip()[:90]; sub = str(job.get("subtitle") or "").strip()[:90]; badge = str(job.get("badge") or "").strip()[:18]
    style = job.get("style", "mergen"); shape = job.get("shape", "youtube"); layout = job.get("layout", "left"); fmt = job.get("format", "png")
    if not title or style not in BRANDS or shape not in THUMB_SIZES or layout not in ("left", "right", "center") or fmt not in ("png", "jpg", "webp"): raise ToolError("IMAGE_SPEC_INVALID")
    w, h = THUMB_SIZES[shape]; accent, c0, c1 = BRANDS[style]; u = min(w, h) / 720.0
    if job.get("background"):
        bg = load_layer(job["background"]).convert("RGB"); k = max(w / bg.size[0], h / bg.size[1]); bg = bg.resize((int(bg.size[0] * k) + 1, int(bg.size[1] * k) + 1), Image.LANCZOS)
        bx, by = (bg.size[0] - w) // 2, (bg.size[1] - h) // 2; im = bg.crop((bx, by, bx + w, by + h)).convert("RGBA")
    else:
        im = Image.new("RGBA", (w, h)); d0 = ImageDraw.Draw(im)
        for y in range(h):
            t = y / max(1, h - 1); d0.line([(0, y), (w, y)], fill=tuple(int(c0[i] + (c1[i] - c0[i]) * t) for i in range(3)) + (255,))
    # Okunabilirlik: basligin durdugu yana dogru koyulasan katman
    shade = Image.new("RGBA", (w, h), (0, 0, 0, 0)); ds = ImageDraw.Draw(shade)
    if layout == "center": ds.rectangle([0, 0, w, h], fill=(0, 0, 0, 120))
    else:
        for x in range(w):
            t = (1 - x / w) if layout == "left" else (x / w); ds.line([(x, 0), (x, h)], fill=(0, 0, 0, int(215 * min(1.0, t * 1.5) ** 1.3)))
    im = Image.alpha_composite(im, shade)
    textw = int(w * (0.86 if layout == "center" or shape != "youtube" else 0.56)); m = int(48 * u)
    if job.get("subject"):
        spos = "right" if layout == "left" else "left" if layout == "right" else "center"
        im = paste_layer(im, load_layer(job["subject"]), spos if shape == "youtube" else "bottom-right" if layout != "right" else "bottom-left", 0.92 if shape == "youtube" else 0.5)
    d = ImageDraw.Draw(im); size = int(92 * u); f = font(size); lines = wrap(d, title.upper() if len(title) <= 40 else title, f, textw)
    while (len(lines) > 4 or any(d.textlength(ln, font=f) > textw for ln in lines)) and size > int(40 * u):
        size = int(size * 0.9); f = font(size); lines = wrap(d, title.upper() if len(title) <= 40 else title, f, textw)
    lines = lines[:4]; lh = int(size * 1.12); fs = font(int(34 * u)); slines = wrap(d, sub, fs, textw)[:2] if sub else []; slh = int(fs.size * 1.25)
    block = int(26 * u) + lh * len(lines) + (int(18 * u) + slh * len(slines) if slines else 0)
    y = (h - block) // 2 if shape != "story" else int(h * 0.18)
    x0 = m if layout == "left" else w - m - textw if layout == "right" else (w - textw) // 2
    ax = lambda tw_: x0 if layout == "left" else x0 + textw - tw_ if layout == "right" else x0 + (textw - tw_) // 2
    bar = int(150 * u); d.rectangle([ax(bar), y, ax(bar) + bar, y + int(10 * u)], fill=accent + (255,)); y += int(26 * u)
    for i, ln in enumerate(lines):
        tw_ = d.textlength(ln, font=f); d.text((ax(tw_), y + i * lh), ln, font=f, fill=(255, 255, 255, 255) if i != len(lines) - 1 or len(lines) == 1 else accent + (255,), stroke_width=max(2, size // 14), stroke_fill=(0, 0, 0, 235))
    y += lh * len(lines) + int(18 * u)
    for i, ln in enumerate(slines):
        tw_ = d.textlength(ln, font=fs); d.text((ax(tw_), y + i * slh), ln, font=fs, fill=(232, 236, 242, 255), stroke_width=max(1, fs.size // 16), stroke_fill=(0, 0, 0, 220))
    if badge:
        fb = font(int(30 * u)); bw = int(d.textlength(badge.upper(), font=fb)) + int(36 * u); bh = int(54 * u); bx = w - m - bw if layout != "right" else m; by = m
        d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=int(10 * u), fill=accent + (255,)); d.text((bx + int(18 * u), by + (bh - fb.size) // 2 - int(2 * u)), badge.upper(), font=fb, fill=(8, 10, 14, 255))
    d.rectangle([0, h - int(8 * u), w, h], fill=accent + (255,))
    save(im, target, fmt)
    return {"ok": True, "mode": "thumbnail", "width": w, "height": h, "style": style, "shape": shape, "layout": layout, "titleLines": len(lines), "format": fmt, "bytes": os.path.getsize(target)}


def regenerate(job, target):
    from PIL import ImageFilter
    prompt = str(job.get("prompt") or "").strip()[:300]; style = job.get("style", "ai"); strength = job.get("strength", 0.6); fmt = job.get("format", "png")
    if not prompt or style not in BRANDS or not num(strength, 0.2, 0.95) or fmt not in ("png", "jpg", "webp"): raise ToolError("IMAGE_SPEC_INVALID")
    src = load_layer(job.get("input")).convert("RGB"); w, h = src.size; reg = job.get("region")
    if reg is not None:
        if not isinstance(reg, dict) or not all(num(reg.get(k), 0, MAX_SIDE) for k in ("x", "y", "w", "h")): raise ToolError("IMAGE_SPEC_INVALID")
        rx, ry, rw, rh = int(reg["x"]), int(reg["y"]), int(reg["w"]), int(reg["h"])
        if rw < 16 or rh < 16 or rx + rw > w or ry + rh > h: raise ToolError("IMAGE_CROP_OUT_OF_BOUNDS")
    os.environ["STUDIO_PAUSE_LLM"] = "0"
    k = min(1.0, 768.0 / max(w, h)); gw, gh = max(256, int(w * k) // 16 * 16), max(256, int(h * k) // 16 * 16)   # 4 GB ekran karti siniri
    seed = job.get("seed")
    if not (isinstance(seed, int) and not isinstance(seed, bool) and 0 < seed < 10**6):
        seed = int(hashlib.sha256((prompt + "|" + style + "|" + str(reg)).encode("utf-8")).hexdigest()[:6], 16) % 999983 + 1
    import studio as S
    if not S.sd_exe(): raise ToolError("IMAGE_GENERATOR_NOT_INSTALLED")
    os.makedirs(S.CACHE, exist_ok=True); tag = hashlib.sha256((str(job.get("input")) + prompt + str(reg) + str(seed)).encode("utf-8")).hexdigest()[:16]
    init = os.path.join(S.CACHE, "init_" + tag + ".png"); src.resize((gw, gh), Image.LANCZOS).save(init, "PNG"); mask = None
    if reg is not None:
        mk = Image.new("L", (gw, gh), 0); sx, sy = gw / w, gh / h
        ImageDraw.Draw(mk).rectangle([int(rx * sx), int(ry * sy), int((rx + rw) * sx), int((ry + rh) * sy)], fill=255)
        mask = os.path.join(S.CACHE, "mask_" + tag + ".png"); mk.save(mask, "PNG")
    try: path = S.ai_image_from(init, prompt, style, seed=seed, strength=float(strength), mask=mask)
    except Exception as e: raise ToolError("IMAGE_GENERATE_FAILED: " + str(e)[:160])
    with Image.open(path) as g: gen = g.convert("RGB").resize((w, h), Image.LANCZOS)
    if reg is not None:
        # Bolge disi pikseller kaynakla AYNI kalir: uretilen yalniz yumusak kenarli maskeyle geri yerlestirilir
        full = Image.new("L", (w, h), 0); ImageDraw.Draw(full).rectangle([rx, ry, rx + rw, ry + rh], fill=255)
        soft = full.filter(ImageFilter.GaussianBlur(max(2, min(rw, rh) // 12))); soft = Image.composite(soft, Image.new("L", (w, h), 0), full)
        gen = Image.composite(gen, src, soft)
    save(gen, target, fmt)
    return {"ok": True, "mode": "regenerate", "width": w, "height": h, "seed": seed, "model": "FLUX.1-schnell", "aiGenerated": True, "strength": float(strength), "region": bool(reg), "workSize": [gw, gh],
            "promptHash": hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:16], "format": fmt, "bytes": os.path.getsize(target)}


def ocr(job):
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    try:
        im = Image.open(str(job.get("input"))); im.load()
    except Exception: raise ToolError("IMAGE_INPUT_INVALID")
    if im.size[0] * im.size[1] > MAX_PIXELS: raise ToolError("IMAGE_TOO_LARGE")
    reg = job.get("region")   # istege bagli: goruntunun bir bolgesi, oran olarak {fx, fy, fw, fh} (0..1). Yalniz o bolge okunur.
    if reg is not None:
        if not isinstance(reg, dict) or not all(num(reg.get(k), 0, 1) for k in ("fx", "fy", "fw", "fh")): raise ToolError("IMAGE_OP_INVALID")
        x0, y0 = int(im.size[0] * reg["fx"]), int(im.size[1] * reg["fy"]); x1, y1 = min(im.size[0], x0 + int(im.size[0] * reg["fw"])), min(im.size[1], y0 + int(im.size[1] * reg["fh"]))
        if x1 - x0 < 16 or y1 - y0 < 16: raise ToolError("IMAGE_CROP_OUT_OF_BOUNDS")
        im = im.crop((x0, y0, x1, y1))
    w, h = im.size; im = im.convert("RGB")
    if max(w, h) > 2600: im.thumbnail((2600, 2600), Image.LANCZOS)
    try:
        import numpy as np
        from rapidocr_onnxruntime import RapidOCR
    except Exception: raise ToolError("IMAGE_OCR_NOT_INSTALLED")
    latin = os.environ.get("OCR_LATIN_MODEL", ""); use_latin = bool(latin) and os.path.isfile(latin)
    try: result, _ = RapidOCR(**({"rec_model_path": latin} if use_latin else {}))(np.array(im)[:, :, ::-1])
    except Exception as e: raise ToolError("IMAGE_OCR_FAILED: " + str(e)[:160])
    rows = []
    for box, text, conf in (result or []):
        ys = [p[1] for p in box]; xs = [p[0] for p in box]
        rows.append({"text": str(text), "conf": round(float(conf), 3), "x": int(min(xs)), "y": int(min(ys)), "h": int(max(ys) - min(ys))})
    # Okuma sirasi: satirlara grupla (yakin y), satir icinde soldan saga
    rows.sort(key=lambda r: (r["y"], r["x"])); lines, cur = [], []
    for r in rows:
        if cur and abs(r["y"] - cur[0]["y"]) > max(8, cur[0]["h"] * 0.6): lines.append(cur); cur = []
        cur.append(r)
    if cur: lines.append(cur)
    text = "\n".join(" ".join(x["text"] for x in sorted(ln, key=lambda r: r["x"])) for ln in lines)
    confs = [r["conf"] for r in rows]
    return {"ok": True, "mode": "ocr", "model": "latin_ppocrv5" if use_latin else "default", "text": text[:60000], "truncated": len(text) > 60000, "lines": len(lines), "boxes": len(rows), "meanConfidence": round(sum(confs) / len(confs), 3) if confs else None, "width": w, "height": h}


def save(im, path, fmt):
    if os.path.exists(path): raise ToolError("IMAGE_TARGET_EXISTS")
    if fmt == "jpg": im.convert("RGB").save(path, "JPEG", quality=92, optimize=True)
    elif fmt == "webp": im.save(path, "WEBP", quality=92)
    else: im.save(path, "PNG", optimize=True)


def edit(job, target):
    fmt = job.get("format", "png")
    if fmt not in ("png", "jpg", "webp"): raise ToolError("IMAGE_FORMAT_INVALID")
    ops = job.get("ops")
    if not isinstance(ops, list) or len(ops) > 8: raise ToolError("IMAGE_OP_INVALID")
    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    try:
        im = Image.open(str(job.get("input"))); im.load()
    except Exception: raise ToolError("IMAGE_INPUT_INVALID")
    if im.size[0] * im.size[1] > MAX_PIXELS: raise ToolError("IMAGE_TOO_LARGE")
    src = list(im.size); im = im.convert("RGBA") if im.mode in ("P", "LA", "RGBA") else im.convert("RGB"); done = []
    for o in ops:
        if not isinstance(o, dict): raise ToolError("IMAGE_OP_INVALID")
        k = o.get("op")
        if k == "crop": im = op_crop(im, o)
        elif k == "resize": im = op_resize(im, o)
        elif k == "text": im = op_text(im, o)
        elif k == "watermark": im = op_text(im, o, mark=True)
        elif k == "remove_background":
            if fmt == "jpg": raise ToolError("IMAGE_FORMAT_INVALID")
            im = op_remove_background(im)
        elif k == "remove_object": im = op_remove_object(im, o)
        elif k == "extend": im = op_extend(im, o)
        elif k == "upscale": im = op_upscale(im, o)
        elif k == "overlay": im = op_overlay(im, o)
        elif k == "device_mockup":
            import studio as S
            dev = str(o.get("device") or "iphone15").lower()
            if dev not in ("iphone15", "macbook", "iphone", "macbook_pro"):
                raise ToolError("IMAGE_OP_INVALID")
            dname = "iphone15" if dev in ("iphone", "iphone15") else "macbook"
            mock = S.wrap_device_mockup(im, device=dname, target_size=im.size)
            im = mock.convert("RGB") if fmt == "jpg" else mock
        elif k == "cinematic_grading":
            import studio as S
            to = bool(o.get("teal_orange", True))
            grain = float(o.get("grain", 0.02))
            vig = float(o.get("vignette", 0.20))
            im = S.apply_cinematic_grading(im, teal_orange=to, grain_opacity=grain, vignette_falloff=vig)
            im = im if fmt == "jpg" else im.convert("RGBA")
        else: raise ToolError("IMAGE_OP_UNKNOWN")
        done.append(k)
    save(im, target, fmt)
    return {"ok": True, "mode": "edit", "width": im.size[0], "height": im.size[1], "sourceSize": src, "ops": done, "format": fmt, "bytes": os.path.getsize(target)}


def generate(job, target):
    prompt = str(job.get("prompt") or "").strip()[:300]; style = job.get("style", "ai"); shape = job.get("shape", "square")
    if not prompt or shape not in GEN_SIZES or style not in ("ai", "crypto", "mergen", "explains"): raise ToolError("IMAGE_SPEC_INVALID")
    os.environ["STUDIO_PAUSE_LLM"] = "0"   # yerel dil modelini durduran zamanlanmis gorev / surec sonlandirma yolu KULLANILMAZ
    aw, ah = GEN_SIZES[shape]; os.environ["SDCPP_W"], os.environ["SDCPP_H"] = str(aw), str(ah)
    seed = job.get("seed")
    if not (isinstance(seed, int) and not isinstance(seed, bool) and 0 < seed < 10**6):
        seed = int(hashlib.sha256((prompt + "|" + style + "|" + shape).encode("utf-8")).hexdigest()[:6], 16) % 999983 + 1
    import studio as S
    if not S.sd_exe(): raise ToolError("IMAGE_GENERATOR_NOT_INSTALLED")
    try: path = S.ai_image(prompt, style, seed=seed, comp="wide composition" if aw > ah else ("square composition" if aw == ah else "vertical composition"))
    except Exception as e: raise ToolError("IMAGE_GENERATE_FAILED: " + str(e)[:160])
    if os.path.exists(target): raise ToolError("IMAGE_TARGET_EXISTS")
    shutil.copyfile(path, target)
    with Image.open(target) as im: w, h = im.size
    return {"ok": True, "mode": "generate", "width": w, "height": h, "seed": seed, "model": "FLUX.1-schnell", "aiGenerated": True, "promptHash": hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:16], "bytes": os.path.getsize(target)}


def main():
    if len(sys.argv) < 2: out({"ok": False, "error": "IMAGE_ARGS"}, 2)
    try: job = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    except Exception: out({"ok": False, "error": "IMAGE_SPEC_INVALID"}, 2)
    target = sys.argv[1]; real = sys.stdout; sys.stdout = sys.stderr   # studio.py gunluk satirlari JSON yanitini bozmasin
    try:
        if job.get("mode") == "generate": r = generate(job, target)
        elif job.get("mode") == "edit": r = edit(job, target)
        elif job.get("mode") == "ocr": r = ocr(job)
        elif job.get("mode") == "thumbnail": r = thumbnail(job, target)
        elif job.get("mode") == "regenerate": r = regenerate(job, target)
        else: raise ToolError("IMAGE_SPEC_INVALID")
    except ToolError as e:
        sys.stdout = real; out({"ok": False, "error": str(e).split(":")[0], "detail": str(e)[:200]}, 1)
    except Exception as e:
        sys.stdout = real; out({"ok": False, "error": "IMAGE_FAILED", "detail": str(e)[:200]}, 1)
    sys.stdout = real; out(r)


if __name__ == "__main__":
    main()
