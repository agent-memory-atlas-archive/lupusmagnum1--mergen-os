# -*- coding: utf-8 -*-
"""Mergen - sosyal medya gorseli ve karusel uretimi.
Kullanim: python social_cards.py <cikti-klasoru>   (JSON tanim stdin'den, UTF-8)  -> JSON {ok, files:[...], width, height, images:[...]}
Tanim: { kind: image|carousel, brand: ai|crypto|mergen|explains, format: square|portrait|story|landscape,
         slides: [{ kicker?, title, body?, bullets?: [..], footer?, image?: {source: stock|ai|file, query|prompt|path} }] }
Her slayt bir PNG'dir: (varsa) tam kare gorsel + marka rengine karan ortu + vurgu cizgisi + metin + logo + (karuselde) sayfa gostergesi.
Gorsel kaynaklari:
  - stock: Pexels fotograf aramasi (AG; PEXELS_API_KEY gerekir). Lisans: Pexels License; kaynak bilgisi sonuca yazilir.
  - ai:    yerel FLUX.1-schnell (stable-diffusion.cpp; ag yok, yavas). Yerel dil modeli DURDURULMAZ (STUDIO_PAUSE_LLM=0 ile cagrilir).
  - file:  cagiranin dogruladigi yerel dosya (calisma alani icinde).
Gorselsiz slayt yalniz yerel calisir. Kutuphane: Pillow. Yazi tipi ve logo depodaki studio/ klasorunden okunur.
"""
import hashlib, json, os, sys, urllib.parse
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_FILE = os.path.join(HERE, "fonts", "Montserrat.ttf")
LOGO = os.path.join(HERE, "assets", "logo.png")
SIZES = {"square": (1080, 1080), "portrait": (1080, 1350), "story": (1080, 1920), "landscape": (1200, 675)}
# FLUX uretim boyutu (4 GB ekran karti icin kucuk tutulur; slayta sigdirilirken buyutulur)
AI_SIZES = {"square": (640, 640), "portrait": (512, 640), "story": (512, 896), "landscape": (896, 512)}
# Marka kimlikleri studio.py CHANNELS ile ayni renkler
BRANDS = {
    "ai":     {"name": "Mergen AI",      "accent": (40, 217, 236), "accent2": (255, 48, 86), "bg": ((6, 14, 24), (10, 30, 48))},
    "crypto": {"name": "Mergen Markets", "accent": (56, 217, 169), "accent2": (255, 77, 103), "bg": ((5, 12, 10), (12, 34, 28))},
    "mergen": {"name": "Mergen OS",      "accent": (255, 48, 86),  "accent2": (40, 217, 236), "bg": ((12, 4, 8), (40, 8, 20))},
    "explains": {"name": "Mergen Explains", "accent": (255, 181, 71), "accent2": (40, 217, 236), "bg": ((14, 10, 4), (40, 28, 10))},
}
TEXT, MUTED = (236, 240, 246), (176, 186, 198)
_fc = {}


def out(o, code=0):
    sys.stdout.buffer.write(json.dumps(o, ensure_ascii=False).encode("utf-8")); sys.stdout.buffer.flush(); sys.exit(code)


class CardError(Exception):
    pass


def font(size, weight="ExtraBold"):
    k = (size, weight)
    if k not in _fc:
        f = ImageFont.truetype(FONT_FILE, size)
        try: f.set_variation_by_name(weight)
        except Exception: pass
        _fc[k] = f
    return _fc[k]


def wrap(d, t, f, maxw):
    lines, cur = [], ""
    for w in str(t).split():
        s = (cur + " " + w).strip()
        if d.textlength(s, font=f) <= maxw: cur = s
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines


def gradient(c1, c2, w, h):
    col = Image.new("RGB", (1, h)); px = col.load()   # tek piksel genisliginde sutun, sonra genislet (hizli)
    for y in range(h):
        k = y / max(1, h - 1); px[0, y] = tuple(int(c1[i] * (1 - k) + c2[i] * k) for i in range(3))
    return col.resize((w, h))


def cover(img, w, h):
    iw, ih = img.size; s = max(w / iw, h / ih); nw, nh = int(iw * s) + 1, int(ih * s) + 1
    im = img.resize((nw, nh), Image.LANCZOS); x, y = (nw - w) // 2, (nh - h) // 2
    return im.crop((x, y, x + w, y + h))


def fit_title(d, text, maxw, maxh, start, floor):
    """Basligi kutuya sigdiran en buyuk punto. Donus: (font, satirlar, satir yuksekligi)."""
    size = start
    while size >= floor:
        f = font(size); lines = wrap(d, text, f, maxw); lh = int(size * 1.16)
        if len(lines) * lh <= maxh and all(d.textlength(l, font=f) <= maxw for l in lines): return f, lines, lh
        size -= 4
    f = font(floor); return f, wrap(d, text, f, maxw), int(floor * 1.16)


# ---------------------------------------------------------------- gorsel kaynaklari
def stock_photo(query, w, h):
    """Pexels fotograf aramasi: ilk uygun sonuc. Donus: (PIL goruntu, kaynak bilgisi)."""
    import studio as S
    key = os.environ.get("PEXELS_API_KEY")
    if not key: raise CardError("SOCIAL_STOCK_KEY_MISSING")
    orient = "landscape" if w > h else ("square" if w == h else "portrait")
    u = "https://api.pexels.com/v1/search?" + urllib.parse.urlencode({"query": query, "per_page": 5, "orientation": orient})
    try: photos = json.loads(S.fetch(u, headers={"Authorization": key})).get("photos", [])
    except Exception: raise CardError("SOCIAL_STOCK_SEARCH_FAILED")
    if not photos: raise CardError("SOCIAL_STOCK_NO_RESULT")
    p = photos[0]
    try: path = S.cached(p["src"]["large2x"], ".jpg")
    except Exception: raise CardError("SOCIAL_STOCK_DOWNLOAD_FAILED")
    return Image.open(path).convert("RGB"), {"source": "pexels", "id": p.get("id"), "page": p.get("url"), "photographer": p.get("photographer"), "license": "Pexels License"}


def ai_photo(prompt, brand, fmt, index):
    """Yerel FLUX gorseli. Yerel dil modelini durduran zamanlanmis gorev/surec sonlandirma yolu KULLANILMAZ."""
    os.environ["STUDIO_PAUSE_LLM"] = "0"
    aw, ah = AI_SIZES[fmt]; os.environ["SDCPP_W"], os.environ["SDCPP_H"] = str(aw), str(ah)
    import studio as S
    seed = int(hashlib.sha256((prompt + "|" + brand + "|" + str(index)).encode("utf-8")).hexdigest()[:6], 16) % 999983 + 1
    try: path = S.ai_image(prompt, brand, seed=seed, comp="wide composition" if aw > ah else ("square composition" if aw == ah else "vertical composition"))
    except Exception as e: raise CardError("SOCIAL_AI_IMAGE_FAILED: " + str(e)[:160])
    return Image.open(path).convert("RGB"), {"source": "flux_local", "model": "FLUX.1-schnell", "promptHash": hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:16], "seed": seed, "aiGenerated": True}


def load_image(spec, s, i, w, h):
    im = s.get("image")
    if not isinstance(im, dict): return None, None
    src = im.get("source")
    if src == "file":
        try: return Image.open(str(im.get("path"))).convert("RGB"), {"source": "file"}
        except Exception: raise CardError("SOCIAL_IMAGE_FILE_INVALID")
    if src == "stock": return stock_photo(str(im.get("query") or "")[:80], w, h)
    if src == "ai": return ai_photo(str(im.get("prompt") or "")[:200], spec["brand"], spec["format"], i)
    raise CardError("SOCIAL_IMAGE_SOURCE_INVALID")


def scrim(b, w, h, wide):
    """Gorselin ustune marka rengine karan ortu: ustte hafif, metin bolgesinde koyu."""
    col = Image.new("RGBA", (1, h)); px = col.load(); c = b["bg"][1]
    a0, a1, base = (0.0, 0.5, 0.5) if wide else (0.22, 0.6, 0.18)
    for y in range(h):
        k = min(1.0, max(0.0, (y / h - a0) / (a1 - a0))); px[0, y] = (c[0] // 2, c[1] // 2, c[2] // 2, int(255 * (base + (0.95 - base) * k)))
    return col.resize((w, h))


def slide(spec, s, i, n, w, h):
    b = BRANDS[spec["brand"]]; photo, info = load_image(spec, s, i, w, h); wide = w > h
    if photo is not None:
        im = cover(photo, w, h).convert("RGBA"); im.alpha_composite(scrim(b, w, h, wide)); im = im.convert("RGB")
    else:
        im = gradient(b["bg"][0], b["bg"][1], w, h)
    d = ImageDraw.Draw(im, "RGBA")
    m = int(w * 0.085); u = w / 1080.0
    y = int(h * (0.30 if wide else 0.50)) if photo is not None else int(h * 0.11)
    d.rectangle([m, y, m + int(120 * u), y + int(8 * u)], fill=b["accent"]); y += int(34 * u)
    kicker = str(s.get("kicker") or b["name"]).upper()[:60]
    d.text((m, y), kicker, font=font(int(30 * u), "Bold"), fill=b["accent"]); y += int(64 * u)
    bullets = [str(x)[:160] for x in (s.get("bullets") or [])][:6]; body = str(s.get("body") or "")[:480]
    room = h - y - int(h * 0.2); share = 0.5 if (bullets or body) else 0.9
    start = int((72 if photo is not None else 92) * u)
    f, lines, lh = fit_title(d, str(s.get("title") or "")[:160], w - 2 * m, int(room * share), start, int(40 * u))
    for l in lines:
        d.text((m, y), l, font=f, fill=TEXT); y += lh
    y += int(22 * u); bs = int((34 if photo is not None else 38) * u); bf = font(bs, "Medium"); blh = int(bs * 1.42); limit = h - int(h * 0.13)
    for l in wrap(d, body, bf, w - 2 * m) if body else []:
        if y + blh > limit: break
        d.text((m, y), l, font=bf, fill=MUTED); y += blh
    if body: y += int(12 * u)
    for t in bullets:
        bl = wrap(d, t, bf, w - 2 * m - int(44 * u))
        if y + blh * len(bl) > limit: break
        d.ellipse([m, y + int(blh * 0.34), m + int(16 * u), y + int(blh * 0.34) + int(16 * u)], fill=b["accent"])
        for l in bl:
            d.text((m + int(44 * u), y), l, font=bf, fill=TEXT); y += blh
        y += int(8 * u)
    # alt bant: logo + marka + (karuselde) sayfa gostergesi
    fy = h - int(h * 0.075); ff = font(int(28 * u), "SemiBold"); x = m
    try:
        lg = Image.open(LOGO).convert("RGBA"); ls = int(56 * u); lg = lg.resize((ls, ls)); im.paste(lg, (x, fy - ls // 2), lg); x += ls + int(16 * u)
    except Exception: pass
    d.text((x, fy - int(18 * u)), str(s.get("footer") or b["name"])[:60], font=ff, fill=MUTED)
    if n > 1:
        r = int(7 * u); gap = int(26 * u); x0 = w - m - (n - 1) * gap
        for k in range(n):
            cx = x0 + k * gap; d.ellipse([cx - r, fy - r, cx + r, fy + r], fill=b["accent"] if k == i else (255, 255, 255, 70))
    return im, info


def main():
    if len(sys.argv) < 2: out({"ok": False, "error": "SOCIAL_ARGS"}, 2)
    try: spec = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    except Exception: out({"ok": False, "error": "SOCIAL_SPEC_INVALID"}, 2)
    if spec.get("brand") not in BRANDS or spec.get("format") not in SIZES or not isinstance(spec.get("slides"), list) or not spec["slides"]:
        out({"ok": False, "error": "SOCIAL_SPEC_INVALID"}, 2)
    w, h = SIZES[spec["format"]]; d = sys.argv[1]; os.makedirs(d, exist_ok=True); files = []; images = []; n = len(spec["slides"])
    real_stdout = sys.stdout; sys.stdout = sys.stderr   # studio.py gunluk satirlari JSON yanitini bozmasin
    try:
        for i, s in enumerate(spec["slides"]):
            name = "slide-%02d.png" % (i + 1); im, info = slide(spec, s if isinstance(s, dict) else {}, i, n, w, h)
            im.save(os.path.join(d, name), "PNG", optimize=True); files.append(name)
            if info: images.append(dict(info, slide=i + 1))
    except CardError as e:
        sys.stdout = real_stdout; out({"ok": False, "error": str(e).split(":")[0], "detail": str(e)[:200]}, 1)
    except Exception as e:
        sys.stdout = real_stdout; out({"ok": False, "error": "SOCIAL_RENDER_FAILED", "detail": str(e)[:200]}, 1)
    sys.stdout = real_stdout
    out({"ok": True, "files": files, "width": w, "height": h, "images": images, "bytes": sum(os.path.getsize(os.path.join(d, f)) for f in files)})


if __name__ == "__main__":
    main()
