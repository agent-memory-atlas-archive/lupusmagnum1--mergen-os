"""Mergen Long-form Studio — 8-12 dakikalik yatay (1920x1080) YouTube videolari. Mergen'in kendi motoru (MIT).
Bolum bolum senaryo -> sahne sahne seslendirme (Kokoro/Edge, kelime zamanlamali) -> yatay stok video / FLUX / kart / site goruntusu
-> sahne parcalari (ffmpeg) -> birlestirme -> muzik (sesle otomatik kisma) -> MP4 + kapak (1280x720) + SRT + YouTube bolum zamanlari.
Bellek dostu: her sahne ayri kodlanir, 10 dakikalik video bile 4 GB RAM ile biter.

Kullanim:  python longform.py render job.json out_dir
"""
import glob, hashlib, json, math, os, random, re, shutil, subprocess, sys, tempfile, time, urllib.parse
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import studio as S  # yardimcilar: tts, fetch, cached, font, wrap, gradient, cover, run, duration, pick_music, ai_image, clip_rank
if not hasattr(S, "log"):
    try:
        import studio.studio as S
    except Exception:
        pass

W, H, FPS = 1920, 1080, 30
log = S.log

# Provenance: render sirasinda kullanilan her medyanin kaynagi ve lisansi (media_manifest.json). Render davranisini degistirmez.
MEDIA = []
LICENSES = {"pexels": "Pexels License (ucretsiz kullanim, atif gerekmez; kisi/marka izni ayrica gerekebilir)",
            "pixabay": "Pixabay Content License (ucretsiz kullanim; kisi/marka/logo icerigi ayrica kontrol edilmeli)",
            "nasa": "NASA medyasi: genelde ABD kamu malidir; NASA logosu/onay ima edilemez; ucuncu taraf kredisi varsa ayrica kontrol edilmeli"}
def quote_of(say):
    """Alinti karti metni: 5-18 sozcuklu ilk tam cumle (visual-planner.quoteOf ile ayni kural); yoksa ilk cumle, en cok 20 sozcuk.
    Eskiden ilk 20 sozcuk alinip cumle ortasinda kesiliyordu ("...and", "...The"; #345 QC)."""
    ss = [x.strip() for x in re.split(r"(?<=[.!?])\s+", str(say or "").strip()) if x.strip()]
    pick = next((x for x in ss if 5 <= len(x.split()) <= 18), ss[0] if ss else "")
    return " ".join(pick.split()[:20])[:160]

def note_media(entry):
    try: MEDIA.append(entry)
    except Exception: pass

def music_license_info(tracks):
    """Manifest muzik lisansi: her parcanin klasorunde LISANS.txt varsa 'declared' (yine yayin oncesi bakilir), yoksa 'review'."""
    lic = [S.music_license(t) for t in tracks]
    if tracks and all(lic): return {"license": " | ".join(sorted(set(lic))), "risk": "declared"}
    return {"license": "Bilinmiyor: yerel muzik klasorunden secildi; yayin oncesi lisansi dogrulayin", "risk": "review"}
def get_encoder():
    return S.get_video_encoder() + ["-r", str(FPS)]

ENC = get_encoder()
AUD = ["-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2"]

# ------------------------------------------------------------------ yatay medya arama
def pexels_land(q, want="video", n=10):
    key = os.environ.get("PEXELS_API_KEY")
    if not key: return []
    if want == "video":
        u = "https://api.pexels.com/videos/search?" + urllib.parse.urlencode({"query": q, "per_page": n, "orientation": "landscape", "size": "medium"})
        j = json.loads(S.fetch(u, headers={"Authorization": key})); out = []
        for v in j.get("videos", []):
            fs = [f for f in v["video_files"] if f.get("width") and f["width"] > f["height"] and 1280 <= f["width"] <= 2560]
            fs = sorted(fs, key=lambda f: abs(f["width"] - 1920))
            if fs: out.append({"id": "pxv%s" % v["id"], "thumb": v["image"], "url": fs[0]["link"], "dur": v.get("duration", 0), "kind": "video"})
        return out
    u = "https://api.pexels.com/v1/search?" + urllib.parse.urlencode({"query": q, "per_page": n, "orientation": "landscape"})
    j = json.loads(S.fetch(u, headers={"Authorization": key}))
    return [{"id": "pxp%s" % p["id"], "thumb": p["src"]["medium"], "url": p["src"]["large2x"], "kind": "photo"} for p in j.get("photos", [])]

def pixabay_land(q, n=10):
    key = os.environ.get("PIXABAY_API_KEY")
    if not key: return []
    j = json.loads(S.fetch("https://pixabay.com/api/videos/?" + urllib.parse.urlencode({"key": key, "q": q, "per_page": n})))
    out = []
    for v in j.get("hits", []):
        f = v["videos"].get("large") or v["videos"].get("medium")
        if f and f.get("url") and (f.get("width", 0) >= f.get("height", 1)): out.append({"id": "pbv%s" % v["id"], "thumb": f.get("thumbnail", ""), "url": f["url"], "dur": v.get("duration", 0), "kind": "video"})
    return out

# Anahtarsiz ucretsiz kaynaklar (2026-11-04, kullanici istegi): Wikimedia Commons ve Openverse (fotograf; yalniz kamu mali / CC0 / CC BY —
# SA, NC, ND ve "non-free" alinmaz), NASA (fotograf + video). Atif gerekenler credits.txt'ye ve yukleme aciklamasina gider.
# Disariya yalniz sahnenin arama sozcukleri gider (Pexels'e gidenin aynisi). MERGEN_FREE_STOCK=0 kapatir.
FREE_UA = {"User-Agent": "MergenStudio/2.0 (local-first desktop video tool)"}
def free_stock_on(): return os.environ.get("MERGEN_FREE_STOCK", "1") != "0"
def strip_html(s): return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", str(s or ""))).strip()[:120]
def free_license(name):
    n = str(name or "").lower().strip()
    if not n or re.search(r"(sa\b|-sa|nc\b|-nc|nd\b|-nd|non-?free|fair use|copyright)", n): return False
    return bool(re.match(r"^(public domain|pd\b|pdm|cc0|cc[ -]?by\b|by\b|no restrictions)", n))
def wide(w, h): return bool(w) and bool(h) and w >= 1280 and w >= 1.2 * h

def commons_land(q, n=10):
    if not free_stock_on(): return []
    u = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "format": "json", "generator": "search", "gsrsearch": q + " filetype:bitmap",
        "gsrnamespace": 6, "gsrlimit": n, "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 1920,
        "iiextmetadatafilter": "LicenseShortName|Artist|NonFree|Restrictions|ObjectName"})
    pages = (json.loads(S.fetch(u, headers=FREE_UA, timeout=15)).get("query") or {}).get("pages") or {}; out = []
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]; md = ii.get("extmetadata") or {}; val = lambda k: (md.get(k) or {}).get("value", "")
        lic = strip_html(val("LicenseShortName"))
        w, h = ii.get("width") or 0, ii.get("height") or 0   # kisi portreleri cogu dikey ve kucuk: boyut yeter, sigdirma pick()'te
        if val("NonFree") or not free_license(lic) or ii.get("mime") not in ("image/jpeg", "image/png") or min(w, h) < 500 or max(w, h) < 700: continue
        url = ii.get("thumburl") or ii.get("url")
        out.append({"id": "wc%s" % p.get("pageid"), "src": "wikimedia_commons", "thumb": url.replace("/1920px-", "/480px-"), "url": url, "kind": "photo",
                    "license": lic, "credit": strip_html(val("Artist")) or "Wikimedia Commons", "title": strip_html(val("ObjectName")) or str(p.get("title", ""))[5:85],
                    "page": ii.get("descriptionurl", ""), "risk": "review" if val("Restrictions") else "low"})
    return out

def openverse_land(q, n=10):
    if not free_stock_on(): return []
    u = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode({"q": q, "license": "cc0,pdm,by", "aspect_ratio": "wide", "size": "large", "mature": "false", "page_size": n})
    out = []
    for r in json.loads(S.fetch(u, headers=FREE_UA, timeout=15)).get("results", []):
        lic = {"pdm": "Public domain", "cc0": "CC0"}.get(r.get("license"), ("CC %s %s" % (str(r.get("license", "")).upper(), r.get("license_version") or "")).strip())
        if not free_license(r.get("license")) or not r.get("url") or (r.get("width") and not wide(r.get("width"), r.get("height"))): continue
        out.append({"id": "ov%s" % r.get("id"), "src": "openverse", "thumb": r.get("thumbnail") or r["url"], "url": r["url"], "kind": "photo", "license": lic,
                    "credit": strip_html(r.get("creator")) or strip_html(r.get("source")) or "Openverse", "title": strip_html(r.get("title")), "page": r.get("foreign_landing_url", ""), "risk": "low"})
    return out

def nasa_asset(nasa_id, kind):
    """Secilen NASA ogesinin dosya adresi (yalniz kazanan aday icin sorulur)."""
    items = json.loads(S.fetch("https://images-api.nasa.gov/asset/" + urllib.parse.quote(nasa_id), headers=FREE_UA, timeout=15)).get("collection", {}).get("items", [])
    hrefs = [i.get("href", "") for i in items]
    for suf in ((["~large.mp4", "~medium.mp4", "~mobile.mp4", "~small.mp4"]) if kind == "video" else (["~large.jpg", "~orig.jpg", "~medium.jpg"])):
        h = next((x for x in hrefs if x.endswith(suf)), None)
        if h: return urllib.parse.quote(h.replace("http://", "https://", 1), safe=":/%~")
    raise RuntimeError("NASA dosyasi yok: " + nasa_id)

def nasa_land(q, want="photo", n=8):
    if not free_stock_on(): return []
    kind = "video" if want == "video" else "photo"
    u = "https://images-api.nasa.gov/search?" + urllib.parse.urlencode({"q": q, "media_type": "video" if kind == "video" else "image", "page_size": n})
    out = []
    for it in json.loads(S.fetch(u, headers=FREE_UA, timeout=15)).get("collection", {}).get("items", [])[:n]:
        d = (it.get("data") or [{}])[0]; th = next((l.get("href") for l in it.get("links") or [] if str(l.get("href", "")).endswith(".jpg")), None); nid = d.get("nasa_id")
        if not nid or not th: continue
        who = strip_html(d.get("secondary_creator") or d.get("photographer") or "")
        out.append({"id": "na%s" % nid, "src": "nasa", "nasa_id": nid, "thumb": th.replace("http://", "https://", 1), "url": None, "kind": kind, "license": LICENSES["nasa"],
                    "credit": ("NASA" + (" / " + who if who and "nasa" not in who.lower() else "")), "title": strip_html(d.get("title")), "page": "https://images.nasa.gov/details/" + urllib.parse.quote(nid),
                    "risk": "review" if who and "nasa" not in who.lower() else "low"})
    return out

def pick(query, want="video"):
    c = []
    try: c += pexels_land(query, want)
    except Exception as e: log("pexels:", e)
    if want == "video":
        try: c += pixabay_land(query)
        except Exception as e: log("pixabay:", e)
    else:
        for name, fn in (("commons", commons_land), ("openverse", openverse_land)):
            try: c += fn(query)
            except Exception as e: log(name + ":", e)
    try: c += nasa_land(query, want)
    except Exception as e: log("nasa:", e)
    c = [x for x in c if x["id"] not in S.USED and x.get("thumb")]
    if not c: return None
    th = []
    for x in c[:16]:
        try: th.append((x["id"], Image.open(S.cached(x["thumb"], ".jpg", FREE_UA if x.get("src") else None))))
        except Exception: pass
    order = S.clip_rank(query, th) if th else [x["id"] for x in c]
    for oid in order[:3]:   # kazanan indirilemezse (NASA dosyasi yok, zaman asimi) siradaki denenir
        best = next(x for x in c if x["id"] == oid)
        try:
            if best.get("nasa_id") and not best.get("url"): best["url"] = nasa_asset(best["nasa_id"], best["kind"])
            best["path"] = S.cached(best["url"], ".mp4" if best["kind"] == "video" else ".jpg", FREE_UA if best.get("src") else None)
        except Exception as e: log("stok indirilemedi (%s): %s" % (oid, e)); continue
        if best["kind"] == "photo":
            try: best["path"] = fit_wide(best["path"])
            except Exception as e: log("fotograf sigdirma:", e)
        S.USED.add(best["id"]); src = best.get("src") or ("pixabay" if str(best["id"]).startswith("pb") else "pexels")
        entry = {"kind": best["kind"], "source": src, "id": best["id"], "url": best["url"], "query": query, "license": best.get("license") or LICENSES[src], "risk": best.get("risk", "low")}
        if best.get("credit"): entry.update({"credit": best["credit"], "title": best.get("title", ""), "page": best.get("page", "")})
        note_media(entry); return best
    return None

def fit_wide(path):
    """Dikey/kare fotograf 16:9'a kirpilmaz (portrede bas kesilirdi): bulanik buyutulmus zemin ustunde tam sigar. Yatay fotograf aynen doner."""
    im = Image.open(path).convert("RGB")
    if im.width >= 1.5 * im.height: return path
    out = os.path.splitext(path)[0] + "_fit.jpg"
    if os.path.exists(out): return out
    from PIL import ImageOps
    bg = ImageOps.fit(im, (W, H)).filter(ImageFilter.GaussianBlur(40))
    bg = Image.eval(bg, lambda x: int(x * 0.55)); s = min((H - 80) / im.height, (W - 160) / im.width); fg = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    bg.paste(fg, ((W - fg.width) // 2, (H - fg.height) // 2)); bg.save(out, quality=92); return out

def credits_text():
    """Atif satirlari (Commons / Openverse / NASA). Pexels ve Pixabay atif istemez."""
    seen, lines = set(), []
    for m in MEDIA:
        if not m.get("credit") or m.get("id") in seen: continue
        seen.add(m.get("id")); lines.append(" - ".join(x for x in [m.get("title") or "", m["credit"], m.get("license", "").split(":")[0], m.get("page") or ""] if x))
    return "\n".join(lines)

# ------------------------------------------------------------------ kartlar (1920x1080 PNG)
def base(ch, dark=0):
    im = S.gradient(ch["bg"][0], ch["bg"][1], W, H).convert("RGBA"); d = ImageDraw.Draw(im); a = ch["accent"]
    for i in range(0, W, 96): d.line([(i, 0), (i, H)], fill=(255, 255, 255, 10))
    for j in range(0, H, 96): d.line([(0, j), (W, j)], fill=(255, 255, 255, 10))
    g = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(g).ellipse([W - 900, -500, W + 300, 700], fill=a + (46,))
    im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(120)))
    return im

def brand(im, ch, text=None):
    d = ImageDraw.Draw(im); a = ch["accent"]
    d.rectangle([80, 70, 88, 118], fill=a); d.text((106, 70), (text or ch["name"]).upper(), font=S.font(34), fill=(235, 240, 245))
    return im

def card(v, ch, chapter=None):
    t = v.get("type"); im = base(ch); d = ImageDraw.Draw(im); a, a2 = ch["accent"], ch["accent2"]; brand(im, ch, chapter)
    if t == "title":
        f = S.font(112); lines = S.wrap(d, v.get("text", ""), f, W - 360)[:3]; y = H / 2 - len(lines) * 66
        for ln in lines: d.text((180, y), ln, font=f, fill=(255, 255, 255)); y += 132
        d.rectangle([180, y + 20, 420, y + 30], fill=a)
    elif t == "stat":
        S.draw_card(im, 1.5, 2.0, v, ch)
    elif t == "chart":
        S.draw_chart(im, 1.5, 2.0, v, ch)
    elif t == "list":
        d.text((180, 190), v.get("heading", "")[:48], font=S.font(84), fill=(255, 255, 255)); y = 350; fi = S.font(56, "SemiBold")
        for i, it in enumerate((v.get("items") or [])[:6]):
            d.rounded_rectangle([180, y, 262, y + 82], 18, fill=a); d.text((206, y + 8), str(i + 1), font=S.font(56), fill=(8, 10, 14))
            ln = S.wrap(d, str(it), fi, W - 520)[:1]; d.text((300, y + 10), ln[0] if ln else "", font=fi, fill=(235, 240, 245)); y += 118
    elif t == "diagram":
        S.draw_card(im, 1.5, 2.0, v, ch)
    elif t == "quote":
        # Alinti karti (2026-11-04): anlatimdan tek cumle, buyuk tirnak isaretiyle
        d.text((150, 150), "“", font=S.font(300), fill=a)
        f = S.font(78, "SemiBold"); lines = S.wrap(d, v.get("text", ""), f, W - 420)[:4]; y = H / 2 - len(lines) * 52
        for ln in lines: d.text((210, y), ln, font=f, fill=(245, 248, 250)); y += 104
        d.rectangle([210, y + 24, 380, y + 32], fill=a2)
    elif t == "timeline":
        # Zaman cizelgesi karti: {"heading":..., "items":["Gun 1: ...", ...]} (en cok 5 durak)
        d.text((180, 180), v.get("heading", "")[:48], font=S.font(80), fill=(255, 255, 255))
        items = [str(x) for x in (v.get("items") or [])[:5]] or ["Start", "Now"]; n = len(items); x0, x1, y = 240, W - 240, 560
        d.line([(x0, y), (x1, y)], fill=a, width=8); step = (x1 - x0) / max(1, n - 1); fz = S.font(40, "SemiBold")
        for i, it in enumerate(items):
            cx = x0 + step * i if n > 1 else (x0 + x1) / 2; d.ellipse([cx - 26, y - 26, cx + 26, y + 26], fill=a if i % 2 == 0 else a2)
            ll = S.wrap(d, it, fz, int(min(360, step - 30 if n > 1 else 600)))[:3]; ty = y + 60 if i % 2 == 0 else y - 60 - len(ll) * 50
            for l in ll: d.text((cx - d.textlength(l, font=fz) / 2, ty), l, font=fz, fill=(235, 240, 245)); ty += 50
    elif t == "chapter":
        d.text((180, 380), "CHAPTER %s" % v.get("n", ""), font=S.font(54), fill=a)
        f = S.font(120); y = 470
        for ln in S.wrap(d, v.get("text", ""), f, W - 360)[:2]: d.text((180, y), ln, font=f, fill=(255, 255, 255)); y += 140
        d.rectangle([180, y + 26, 460, y + 36], fill=a2)
    elif t == "logo":
        f = S.font(96); txt = v.get("text", "Subscribe for more"); tw = d.textlength(txt, font=f)
        d.text(((W - tw) / 2, H / 2 - 60), txt, font=f, fill=(255, 255, 255))
        d.text(((W - d.textlength(ch["name"], font=S.font(48))) / 2, H / 2 + 80), ch["name"], font=S.font(48), fill=a)
    elif t == "kinetic":
        S.draw_kinetic_text(im, 0.5, 2.0, v, [], ch)
    elif t == "code_anim":
        S.draw_code_anim(im, 1.5, 2.0, v, ch, say=chapter or "")
    elif t == "audiogram":
        S.draw_audiogram(im, 1.5, 2.0, v, [], ch, is_horiz=True)
    return im.convert("RGB")

def overlay_png(v, ch, path):
    """Stok gorselin ustune alt-uc bilgi etiketi (stat/title)."""
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); a = ch["accent"]
    if v.get("type") == "stat": txt, sub = str(v.get("big", "")), str(v.get("small", ""))
    else: txt, sub = str(v.get("text", "")), ""
    f = S.font(84); tw = d.textlength(txt, font=f); fs = S.font(40, "SemiBold"); sw = d.textlength(sub, font=fs) if sub else 0
    # 2026-11-04 (#345): eskiden alt ucteydi (y=H-330) ve iki satirlik alt yaziyla (MarginV 42/288 -> alttan ~160-310 px) ustuste biniyordu;
    # artik ustte, sol ustteki bolum etiketinin (brand, y 70-118) altinda. Alt yazi bolgesi bos kalir.
    bw = max(tw, sw) + 90; y = 150
    d.rounded_rectangle([110, y, 110 + bw, y + (190 if sub else 130)], 22, fill=(6, 8, 12, 205)); d.rectangle([110, y, 122, y + (190 if sub else 130)], fill=a)
    d.text((155, y + 18), txt, font=f, fill=a if v.get("type") == "stat" else (255, 255, 255))
    if sub: d.text((158, y + 126), sub, font=fs, fill=(225, 230, 236))
    im.save(path); return path

def screen_shot(url, path):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1.2)
        try:
            resp = pg.goto(url, timeout=30000, wait_until="domcontentloaded"); pg.wait_for_timeout(2500)
            S.assert_page_ok(resp, pg, url)   # 2026-11-18: 404/hata/bos sayfa videoya girmesin; hata -> sahne yedek karta duser
            pg.screenshot(path=path)
        finally: b.close()
    return path

# Mergen'in kendi HUD sayfalari (2026-11-04): "nasil yaptim" videolarinda ucuncu taraf sitesi yerine urunun kendisi. Yalniz kisisel veri
# gostermeyen sayfalar (services/video/visual-planner.js MERGEN_PAGES ile ayni liste); yalniz yerel adres; yayin oncesi yine bakilir.
MERGEN_PAGES = ("capabilities", "store", "skills", "tools", "privacy", "self-test", "tour")   # 2026-11-04: "safety" cikti (canli guvenlik gunlugu ve yedek listesi gorunuyordu, #347)

def mergen_shot(page, path):
    if page not in MERGEN_PAGES: raise ValueError("izinli olmayan Mergen sayfasi: %s" % page)
    port = int(os.environ.get("MERGEN_HUD_PORT") or os.environ.get("PORT") or 3000)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1.2, color_scheme="dark")
        try:
            resp = pg.goto("http://127.0.0.1:%d/%s" % (port, page), timeout=20000, wait_until="load"); pg.wait_for_timeout(2500)   # HUD canli akis tuttugu icin networkidle gelmez
            S.assert_page_ok(resp, pg, page)
            pg.screenshot(path=path, full_page=True)
        finally: b.close()
    return path

def bg_scroll(img_path, dur, out):
    """Tam sayfa goruntusunde yukaridan asagi yavas kaydirma (ekran kaydi etkisi). Sayfa kisaysa yavas yakinlasmaya duser."""
    with Image.open(img_path) as im: w, h = im.size
    sh = int(h * W / w)
    if sh < H * 1.25: return bg_still(img_path, dur, out, seed=1)
    travel = min(sh - H, int(dur * 160))
    vf = f"scale={W}:-2:flags=lanczos,crop={W}:{H}:0:'min({travel},{travel}*t/{max(0.1, dur - 0.6):.3f})',fps={FPS},format=yuv420p"
    S.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", img_path, "-t", f"{dur:.3f}", "-vf", vf, "-an", *ENC, out])

# ------------------------------------------------------------------ sahne arkaplani -> mp4 (sessiz)
def bg_video(src, dur, out, darken=0.05):
    src_dur = S.duration(src)
    rem = max(0.0, dur - src_dur)
    pad = f",tpad=stop_mode=clone:stop_duration={rem:.3f}" if rem > 0 else ""
    vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}{pad},eq=brightness=-{darken}:saturation=1.05,format=yuv420p"
    S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-t", f"{dur:.3f}", "-vf", vf, "-an", *ENC, out])

def bg_still(img_path, dur, out, motion=True, seed=0):
    n = max(1, int(dur * FPS)); rnd = random.Random(seed)
    if motion:
        z = f"min(1.0+0.10*on/{n},1.10)"; cx = rnd.choice(["iw/2-(iw/zoom/2)", "0", "iw-iw/zoom"]); cy = "ih/2-(ih/zoom/2)"
        vf = f"scale={W*2}:{H*2}:force_original_aspect_ratio=increase:flags=lanczos,crop={W*2}:{H*2},zoompan=z='{z}':x='{cx}':y='{cy}':d={n}:s={W}x{H}:fps={FPS},format=yuv420p"
    else: vf = f"scale={W}:{H},fps={FPS},format=yuv420p"
    S.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", img_path, "-t", f"{dur:.3f}", "-vf", vf, "-an", *ENC, out])

def bg_kinetic(v, ch, dur, out, words=None):
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(n):
        t = fi / FPS
        im = base(ch)
        brand(im, ch)
        S.draw_kinetic_text(im, t, dur, v, words or [], ch)
        proc.stdin.write(im.convert("RGBA").tobytes())
    proc.stdin.close()
    proc.wait()

def bg_chart(v, ch, dur, out):
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(n):
        t = fi / FPS
        im = base(ch)
        brand(im, ch)
        S.draw_chart(im, t, dur, v, ch)
        proc.stdin.write(im.convert("RGBA").tobytes())
    proc.stdin.close()
    proc.wait()

def bg_stat(v, ch, dur, out):
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(n):
        t = fi / FPS
        im = base(ch)
        brand(im, ch)
        S.draw_card(im, t, dur, v, ch)
        proc.stdin.write(im.convert("RGBA").tobytes())
    proc.stdin.close()
    proc.wait()

def bg_diagram(v, ch, dur, out):
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(n):
        t = fi / FPS
        im = base(ch)
        brand(im, ch)
        S.draw_card(im, t, dur, v, ch)
        proc.stdin.write(im.convert("RGBA").tobytes())
    proc.stdin.close()
    proc.wait()

def bg_code_anim(v, ch, dur, out, say=""):
    """Renders 16:9 horizontal code_anim scene to mp4."""
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    bg = None
    try:
        bg = S.CodeAnimBG(v, dur, ch, seed=0, is_horiz=True, say=say, canvas_size=(W, H))
        for fi in range(n):
            t = fi / FPS
            im = bg.frame(t)
            if im.mode != "RGB":
                im = im.convert("RGB")
            proc.stdin.write(im.tobytes())
    except Exception as e:
        log(f"bg_code_anim fallback error: {e}")
        txt = say or (v.get("text") if isinstance(v, dict) else "") or "Mergen"
        for fi in range(n):
            t = fi / FPS
            im = base(ch)
            brand(im, ch)
            S.draw_card(im, t, dur, {"type": "title", "text": txt}, ch)
            proc.stdin.write(im.convert("RGB").tobytes())
    finally:
        if bg is not None:
            bg.close()
        proc.stdin.close()
        proc.wait()

def bg_audiogram(v, ch, dur, out, words=None, say=""):
    """Renders 16:9 horizontal audiogram scene to mp4."""
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    bg = None
    try:
        audio_p = (v.get("audio") or v.get("audio_file") or v.get("path")) if isinstance(v, dict) else None
        bg = S.AudiogramBG(v, dur, ch, seed=0, is_horiz=True, say=say, words=words, canvas_size=(W, H), audio_path=audio_p)
        for fi in range(n):
            t = fi / FPS
            im = bg.frame(t)
            if im.mode != "RGB":
                im = im.convert("RGB")
            proc.stdin.write(im.tobytes())
    except Exception as e:
        log(f"bg_audiogram fallback error: {e}")
        txt = say or (v.get("title") if isinstance(v, dict) else "") or (v.get("speaker") if isinstance(v, dict) else "") or "Podcast"
        for fi in range(n):
            t = fi / FPS
            im = base(ch)
            brand(im, ch)
            S.draw_card(im, t, dur, {"type": "title", "text": txt}, ch)
            proc.stdin.write(im.convert("RGB").tobytes())
    finally:
        if bg is not None:
            bg.close()
        proc.stdin.close()
        proc.wait()

def bg_screen_tutorial(v, ch, dur, out, say=""):
    """Renders 16:9 horizontal screen_tutorial scene to mp4."""
    n = max(1, int(round(dur * FPS)))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    bg = None
    try:
        bg = S.ScreenTutorialBG(v, dur, ch, seed=0, is_horiz=True, say=say, canvas_size=(W, H))
        for fi in range(n):
            t = fi / FPS
            im = bg.frame(t)
            if im.mode != "RGB":
                im = im.convert("RGB")
            proc.stdin.write(im.tobytes())
    except Exception as e:
        log(f"bg_screen_tutorial fallback error: {e}")
        txt = say or (v.get("title") if isinstance(v, dict) else "") or (v.get("windowTitle") if isinstance(v, dict) else "") or "Ekran Öğreticisi"
        for fi in range(n):
            t = fi / FPS
            im = base(ch)
            brand(im, ch)
            S.draw_card(im, t, dur, {"type": "title", "text": txt}, ch)
            proc.stdin.write(im.convert("RGB").tobytes())
    finally:
        if bg is not None:
            bg.close()
        proc.stdin.close()
        proc.wait()

def scene_visual(v, ch, dur, tmp, k, chapter_title, seed, say="", words=None):
    """Sahnenin gorselini uretir. Donus: (tip, mp4, orta_kare_png)"""
    t = (v or {}).get("type", "stock"); out = os.path.join(tmp, f"bg{k}.mp4"); still = os.path.join(tmp, f"st{k}.png")
    try:
        # 1. Kullanici ozel gorseli (path / file)
        if t in ("image", "photo") or (isinstance(v, dict) and (v.get("path") or v.get("file"))):
            p_file = v.get("path") or v.get("file")
            if p_file and os.path.exists(p_file):
                if str(v.get("source", "")).startswith("cloud_"):
                    note_media({"kind": "ai_image", "source": "bulut AI (" + v["source"][6:] + ")", "scene": k + 1, "license": "Google gorsel modeli uretimi; SynthID filigranli", "risk": "low"})
                else:
                    note_media({"kind": "user_image", "source": "kullanici", "path": p_file, "scene": k + 1, "license": "Kullanici ozel gorseli", "risk": "none"})
                bg_still(p_file, dur, out, motion=True, seed=seed)
                return "user_image", out

        # 2. Yerel FLUX.1 difuzyon modeli ile bosluk doldurma (AI Infill)
        if t in ("ai_image", "flux") or (isinstance(v, dict) and v.get("infill") == "flux"):
            if S.sd_exe():
                try:
                    os.environ["SDCPP_W"], os.environ["SDCPP_H"] = os.environ.get("LONG_IMG_W", "1024"), os.environ.get("LONG_IMG_H", "576")
                    prompt = (v.get("prompt") if isinstance(v, dict) else "") or chapter_title
                    p = S.ai_image(prompt, ch.get("key", "ai"), seed=seed, comp="wide cinematic 16:9 composition")
                    note_media({"kind": "ai_image", "source": "yerel AI (sd.cpp FLUX.1)", "scene": k + 1, "license": "Yerel FLUX uretimi", "risk": "low"})
                    bg_still(p, dur, out, motion=True, seed=seed)
                    return "ai_image", out
                except Exception as ex:
                    log(f"FLUX uretim yedege dustu: {ex}")

        if t in ("stock", "video"):
            m = pick(v.get("query") or chapter_title, "video")
            if m: bg_video(m["path"], dur, out); return "stock", out
            t = "photo"
        if t == "photo":
            m = pick(v.get("query") or chapter_title, "photo")
            if m: bg_still(m["path"], dur, out, seed=seed); return "photo", out
            t = "ai_image" if v.get("prompt") else "title"
        if t == "ai_image" and S.sd_exe():
            os.environ["SDCPP_W"], os.environ["SDCPP_H"] = "896", "512"   # yedek deneme: buyuk boyut ekran kartina sigmazsa eski boyut
            p = S.ai_image(v.get("prompt") or v.get("query") or chapter_title, ch.get("key", "ai"), seed=seed, comp="wide cinematic 16:9 composition")
            note_media({"kind": "ai_image", "source": "yerel AI (sd.cpp)", "scene": k + 1, "license": "Yerel uretim; ucuncu taraf telif kaynagi yok (model lisansina tabi)", "risk": "low"})
            bg_still(p, dur, out, seed=seed); return "ai_image", out
        if t == "mergen_screen" and v.get("page"):
            note_media({"kind": "screenshot", "source": "mergen_hud", "page": v["page"], "scene": k + 1, "license": "Mergen'in kendi arayuzu; yayin oncesi ekranda kisisel veri olmadigini kontrol edin", "risk": "review"})
            bg_scroll(mergen_shot(v["page"], still), dur, out); return "screen", out
        if t == "screen" and v.get("url"):
            note_media({"kind": "screenshot", "source": "web", "url": v["url"], "scene": k + 1, "license": "Web sitesi ekran goruntusu: icerik sahibine aittir; yayin oncesi kullanim hakkini kontrol edin", "risk": "review"})
            bg_still(screen_shot(v["url"], still), dur, out, seed=seed); return "screen", out
        if t == "kinetic":
            bg_kinetic(v, ch, dur, out, words=words)
            return "kinetic", out
        if t == "chart":
            bg_chart(v, ch, dur, out)
            return "chart", out
        if t == "stat":
            bg_stat(v, ch, dur, out)
            return "stat", out
        if t == "diagram":
            bg_diagram(v, ch, dur, out)
            return "diagram", out
        if t == "code_anim":
            bg_code_anim(v, ch, dur, out, say=say)
            return "code_anim", out
        if t == "audiogram":
            bg_audiogram(v, ch, dur, out, words=words, say=say)
            return "audiogram", out
        if t == "screen_tutorial":
            bg_screen_tutorial(v, ch, dur, out, say=say)
            return "screen_tutorial", out
    except Exception as e: log(f"sahne {k} gorsel yedege dustu ({t}): {e}")
    if t not in ("title", "stat", "list", "diagram", "chapter", "logo", "quote", "timeline"):
        if t not in ("audiogram", "screen_tutorial", "kinetic", "code_anim", "chart"):
            # Yedek kart sahnenin kendi anlatimindan kurulur (bolum adi tekrar etmesin; #345'te ayni kart 5 kez cikti)
            hl = " ".join(re.sub(r"[.!?,;:]+$", "", re.split(r"(?<=[.!?])\s+", say.strip())[0] if say.strip() else "").split()[:7])
            v = {"type": "title", "text": v.get("text") or hl or chapter_title}; t = "title"
    card(v, ch, chapter_title).save(still); bg_still(still, dur, out, motion=True, seed=seed); return t, out

# ------------------------------------------------------------------ altyazi / zaman
def ts(sec, srt=True):
    ms = int(round(sec * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}" if srt else (f"{h}:{m:02}:{s:02}" if h else f"{m:02}:{s:02}")

HOOK_SEC = 6.0   # acilis: bu sureye kadar altyazi en cok HOOK_MAXW sozcuk
HOOK_MAXW = 4

def hook_motion_vf(dur, push=0.08):
    """Ilk sahne: siyah kareyle baslamaz, ilk 5 sn icinde %push yavas yaklasma, sonra sabit. 2x olcekten zoompan (titreme olmaz)."""
    n = max(1, int(round(dur * FPS))); steps = 5 * FPS
    z = f"1+{push}*min(on/{steps},1)"
    return (f"scale={W*2}:{H*2}:force_original_aspect_ratio=increase:flags=lanczos,crop={W*2}:{H*2},"
            f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS},trim=end_frame={n},format=yuv420p")

def srt_lines(words, offset, maxw=9, maxgap=0.6, hook_until=0):
    out, cur = [], []
    for w in words:
        lim = HOOK_MAXW if hook_until and cur and cur[0]["t"] < hook_until else maxw
        if cur and (len(cur) >= lim or w["t"] - (cur[-1]["t"] + cur[-1]["d"]) > maxgap or re.search(r"[.!?]$", cur[-1]["w"])): out.append(cur); cur = []
        cur.append(w)
    if cur: out.append(cur)
    return [(offset + c[0]["t"], offset + c[-1]["t"] + c[-1]["d"], " ".join(x["w"] for x in c)) for c in out]

# ------------------------------------------------------------------ kapak (1280x720)
# Kapak kalitesi (2026-11-05, kullanici: "video kalitesi: kapak gorseli"): videodan alinan karede ust/alt siyah bant kaliyordu
# ve yalniz ilk gorsel sahne kullaniliyordu. Simdi bantlar kirpilir, adaylardan en canli/kontrastli kare secilir, hafif renk/kontrast.
def crop_bars(im, thr=14, min_keep=0.6):
    """Kenarlardaki neredeyse siyah satir/sutunlari kirpar (letterbox). Goruntunun en az min_keep kadari kalir."""
    g = im.convert("L"); w, h = g.size; px = g.load()
    def dark_row(y): return sum(px[x, y] for x in range(0, w, 8)) / len(range(0, w, 8)) < thr
    def dark_col(x): return sum(px[x, y] for y in range(0, h, 8)) / len(range(0, h, 8)) < thr
    t, b, l, r = 0, h - 1, 0, w - 1
    while t < h * (1 - min_keep) / 2 and dark_row(t): t += 1
    while h - 1 - b < h * (1 - min_keep) / 2 and dark_row(b): b -= 1
    while l < w * (1 - min_keep) / 2 and dark_col(l): l += 1
    while w - 1 - r < w * (1 - min_keep) / 2 and dark_col(r): r -= 1
    return im.crop((l, t, r + 1, b + 1)) if (t or l or b < h - 1 or r < w - 1) else im

def thumb_score(im):
    """Kapak adayi puani: renk canliligi (Hasler-Susstrunk) + parlaklik yayilimi; cok karanlik/cok parlak kare cezalanir."""
    import numpy as np
    a = np.asarray(im.convert("RGB").resize((160, 90)), dtype=np.float32); R, G, B = a[..., 0], a[..., 1], a[..., 2]
    rg, yb = R - G, 0.5 * (R + G) - B
    colorful = float(np.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * np.sqrt(rg.mean() ** 2 + yb.mean() ** 2))
    lum = 0.299 * R + 0.587 * G + 0.114 * B; m = float(lum.mean())
    return colorful + 0.5 * float(lum.std()) - (40 if m < 45 or m > 210 else 0)

def thumbnail(job, ch, bg_path, out):
    from PIL import ImageEnhance
    paths = [p for p in (bg_path if isinstance(bg_path, (list, tuple)) else [bg_path]) if p and os.path.exists(p)]
    cands = []
    for p in paths:
        try: cands.append(crop_bars(Image.open(p).convert("RGB")))
        except Exception: pass
    if cands:   # konuyla bag: ilk 3 aday, sonrakilere sira cezasi (yalniz renk olcutu konu disi kareyi secebiliyordu)
        cands = cands[:3]; im = max(cands, key=lambda c: thumb_score(c) - 18 * cands.index(c))
        im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.12)).enhance(1.18)
    else: im = S.gradient(ch["bg"][0], ch["bg"][1], 1280, 720)
    im = S.cover(im, 1280, 720).convert("RGBA")
    shade = Image.new("RGBA", (1280, 720), (0, 0, 0, 0)); sd = ImageDraw.Draw(shade)
    for x in range(1280): sd.line([(x, 0), (x, 720)], fill=(4, 6, 10, int(235 * max(0, 1 - x / 900))))
    im = Image.alpha_composite(im, shade); d = ImageDraw.Draw(im); a = ch["accent"]
    txt = (job.get("thumb_text") or job.get("title", "")).upper(); words = txt.split()[:6]
    f = S.font(104); lines = S.wrap(d, " ".join(words), f, 700)[:3]; y = 360 - len(lines) * 60
    for i, ln in enumerate(lines):   # kalin kontur + yumusak gölge: her arka planda okunur
        d.text((64 + 6, y + 6), ln, font=f, fill=(0, 0, 0))
        d.text((64, y), ln, font=f, fill=(a if i == len(lines) - 1 else (255, 255, 255)), stroke_width=6, stroke_fill=(0, 0, 0))
        y += 120
    d.rectangle([64, 40, 72, 84], fill=a); d.text((86, 40), ch["name"].upper(), font=S.font(34), fill=(235, 240, 245))
    im.convert("RGB").save(out, quality=92); return out

def contact(frames, path):
    tw, th, cols = 480, 270, 4; rows = math.ceil(len(frames) / cols)
    sheet = Image.new("RGB", (cols * tw, rows * th)); d = ImageDraw.Draw(sheet)
    for i, im in enumerate(frames):
        x, y = (i % cols) * tw, (i // cols) * th; sheet.paste(im.resize((tw, th)), (x, y))
        d.rectangle([x, y, x + 52, y + 34], fill=(255, 48, 86)); d.text((x + 8, y + 2), str(i + 1), font=S.font(26), fill=(255, 255, 255))
    sheet.save(path, quality=80)

def frame_at(mp4, sec, out):
    S.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{sec:.2f}", "-i", mp4, "-frames:v", "1", out]); return Image.open(out).convert("RGB")

# ------------------------------------------------------------------ ana isleyici
def render(job, out_dir):
    t0 = time.time(); os.makedirs(out_dir, exist_ok=True); tmp = tempfile.mkdtemp(prefix="long_"); seen_titles = set()
    key = job.get("channel", "ai"); ch = dict(S.CHANNELS.get(key, S.CHANNELS["ai"])); ch["key"] = key; ch.update(job.get("brand", {}))
    voice = job.get("voice") or ch["voice"]; rate = job.get("rate", "+4%")
    S.USED.clear()
    try: S.ensure_sfx()
    except Exception: pass
    segs, subs, chapters, timeline, mids = [], [], [], [], []; tcur = 0.0; k = 0; first_visual = None
    thumb_cands = []
    sfx_ev, sfx_last = [], -999.0   # gecis efektleri (2026-11-05): seviyesi S.sfx_track'te olculerek ayarlanir
    chaps = job.get("chapters") or []
    user_audio = job.get("audio_file") or job.get("audio")
    total_audio_dur = None
    if user_audio and os.path.exists(user_audio):
        log("kullanici ses kaydi bulundu:", user_audio)
        try: total_audio_dur = S.duration(user_audio)
        except Exception as e: log("ses suresi olculemedi:", e)
        if total_audio_dur and total_audio_dur > 5.0:
            job["chapter_cards"] = False  # ozel ses kaydinda araya whoosh karti girip senkronu bozmasin

    all_scenes = [sc for cp in chaps for sc in (cp.get("scenes") or []) if str(sc.get("say", "")).strip() or sc.get("visual")]
    n_scenes = max(1, len(all_scenes))
    base_dur = (total_audio_dur / n_scenes) if total_audio_dur else None

    for ci, cp in enumerate(chaps):
        ctitle = cp.get("title") or f"Part {ci + 1}"; chapters.append((tcur, ctitle))
        if ci > 0 and job.get("chapter_cards", True):  # 2.4 sn bolum karti (whoosh kaldirildi, sessiz gecis)
            png = os.path.join(tmp, f"ch{ci}.png"); card({"type": "chapter", "n": ci, "text": ctitle}, ch).save(png)
            cv = os.path.join(tmp, f"chv{ci}.mp4"); bg_still(png, 2.4, cv, seed=ci)
            seg = os.path.join(tmp, f"seg{k:03}.mp4")
            ain = ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]
            S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", cv, *ain, "-map", "0:v", "-map", "1:a", "-t", "2.4", "-c:v", "copy", *AUD, seg])
            sfx_ev.append((tcur, "whoosh", "music")); sfx_last = tcur
            segs.append(seg); tcur += 2.4; k += 1
        for si, sc in enumerate(cp.get("scenes") or []):
            say = str(sc.get("say", "")).strip()
            if not say and not sc.get("visual"): continue
            if k == 0 and job.get("hook_motion", True): sfx_ev.append((0.0, "impact", "speech")); sfx_last = 0.0   # acilis vurgusu (konusmanin <= %30'u)
            if si > 0 and tcur - sfx_last >= 20.0: sfx_ev.append((max(0.0, tcur - 0.15), ("whoosh", "shimmer")[len(sfx_ev) % 2], "speech")); sfx_last = tcur
            mp3 = os.path.join(tmp, f"v{k}.mp3")
            if total_audio_dur:
                dur = base_dur
                S.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{tcur:.3f}", "-t", f"{dur:.3f}", "-i", user_audio, "-ar", "44100", "-ac", "2", mp3])
                words = [{"w": w, "t": i * 0.35, "d": 0.3} for i, w in enumerate((say or ctitle).split()[:14])]
            else:
                words = S.tts(say, voice, rate, mp3); vd = S.duration(mp3); dur = vd + 0.35
            v = sc.get("visual") or {"type": "stock", "query": ctitle}
            if isinstance(v, dict) and v.get("type") == "title":   # ayni baslik karti ikinci kez gelirse alinti kartina doner
                tk = str(v.get("text", "")).strip().lower()
                if tk in seen_titles and len(say.split()) >= 5: v = {"type": "quote", "text": quote_of(say)}
                seen_titles.add(tk)
            typ, bgv = scene_visual(v, ch, dur, tmp, k, ctitle, seed=k * 7 + 1, say=say, words=words)
            if typ in ("user_image", "photo", "ai_image", "stock") and len(thumb_cands) < 6:   # kapak adaylari (en canlisi secilir)
                try:
                    p = os.path.join(tmp, f"thumb{len(thumb_cands)}.png"); frame_at(bgv, min(1.0, dur / 2), p); thumb_cands.append(p)
                    if first_visual is None: first_visual = p
                except Exception as e: log("kapak adayi alinamadi:", e)
            seg = os.path.join(tmp, f"seg{k:03}.mp4"); ov = v.get("overlay") if isinstance(v, dict) else None
            vin = ["-i", bgv]; fc = "[0:v]fade=t=in:st=0:d=0.25,fade=t=out:st=%.3f:d=0.25[v0]" % max(0, dur - 0.25)
            if k == 0 and job.get("hook_motion", True):   # ilk 5 sn (2026-11-05): siyah kareyle acilmaz, ilk sahne yavasca yaklasir
                fc = "[0:v]" + hook_motion_vf(dur) + ",fade=t=out:st=%.3f:d=0.25[v0]" % max(0, dur - 0.25)
            if ov and typ in ("stock", "photo", "ai_image", "screen"):
                vin += ["-i", overlay_png(ov, ch, os.path.join(tmp, f"ov{k}.png"))]; fc = fc.replace("[v0]", "[b0];[b0][1:v]overlay=0:0[v0]")
            hook = HOOK_SEC if k == 0 else 0   # acilista kisa, tempolu altyazi parcalari
            sc_subs = srt_lines(words, 0, hook_until=hook)
            if typ != "audiogram":
                if sc_subs and job.get("subtitles", True) and typ != "kinetic" and not (isinstance(v, dict) and v.get("nosubs")):
                    sc_srt = os.path.join(tmp, f"sub{k}.srt")
                    with open(sc_srt, "w", encoding="utf-8") as sf:
                        for si_idx, (sa, sb, st) in enumerate(sc_subs, 1):
                            sf.write(f"{si_idx}\n{ts(sa)} --> {ts(sb)}\n{st}\n\n")
                    sub_esc = sc_srt.replace('\\', '/').replace(':', '\\:').replace('/', '\\/')
                    sub_filt = f"subtitles='{sub_esc}':force_style='FontSize=20,PrimaryColour=&H00FFFFFF,OutlineColour=&H80000000,BorderStyle=1,Outline=1.5,Shadow=0.5,MarginV=42,Alignment=2'"
                    fc = fc.replace("[v0]", f"[vsub];[vsub]{sub_filt}[v0]")
            ai = len(vin) // 2
            S.run(["ffmpeg", "-y", "-loglevel", "error", *vin, "-i", mp3, "-filter_complex", fc + f";[{ai}:a]apad,atrim=0:{dur:.3f}[a]", "-map", "[v0]", "-map", "[a]", "-t", f"{dur:.3f}", *ENC, *AUD, seg])
            segs.append(seg); subs += srt_lines(words, tcur, hook_until=hook); timeline.append({"scene": k + 1, "chapter": ci + 1, "type": typ, "start": round(tcur, 2), "dur": round(dur, 2), "say": say[:320]})
            if si == 0 or len(mids) < 16 and si % 3 == 1: mids.append((seg, dur / 2, k + 1))   # sahne no: QC anlatimi bu kareyle eslestirir
            tcur += dur; k += 1
            if k % 5 == 0: log(f"{k} sahne hazir, {tcur/60:.1f} dk")
    outro = job.get("outro") if not user_audio else None
    if outro:
        sfx_ev.append((tcur, "shimmer", "music"))
        png = os.path.join(tmp, "outro.png"); card(outro, ch).save(png); cv = os.path.join(tmp, "outro.mp4"); bg_still(png, 4.0, cv, seed=99)
        seg = os.path.join(tmp, f"seg{k:03}.mp4"); S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", cv, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "4", "-c:v", "copy", *AUD, seg]); segs.append(seg); tcur += 4.0
    if S._paused[0]: S.llm_pause(False); S._paused[0] = False
    lst = os.path.join(tmp, "list.txt")
    with open(lst, "w", encoding="utf-8") as f: f.writelines(f"file '{s.replace(os.sep, '/')}'\n" for s in segs)
    body = os.path.join(tmp, "body.mp4"); S.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", body])
    total = S.duration(body); out = os.path.join(out_dir, "video.mp4"); music, music_tracks, tone = None, [], None
    if user_audio and os.path.exists(user_audio):
        S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", body, "-i", user_audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out])
    else:
        tone = job.get("music_mood") or S.music_tone(job.get("title"), job.get("topic"), *[t for _, t in chapters])   # ruh haline gore klasor (2026-11-05)
        S.log("muzik tonu:", tone or "genel")
        music = S.pick_music(job.get("music_dirs") or [], mood=job.get("title") or job.get("channel"), tone=tone); music_tracks = [music] if music else []
        try:   # bolumlere gore degisen altlik (2026-11-05); olmazsa tek parca dongu aynen
            bed = S.music_bed(job.get("music_dirs") or [], job.get("title") or job.get("channel"), total, [s for s, _ in chapters[1:]], os.path.join(tmp, "music_bed.wav"), tone=tone)
            if bed: music, music_tracks = bed["file"], bed["tracks"]; S.log("muzik altligi:", len(bed["tracks"]), "parca, gecisler", [round(c) for c in bed["cuts"][1:]])
        except Exception as e: S.log("muzik altligi atlandi:", e)
        vol = float(job.get("music_volume", 0.16)) * 2.0; sfx = None
        if sfx_ev and job.get("sfx", True):
            try:
                sfx = S.sfx_track(sfx_ev, total, body, music, vol, os.path.join(tmp, "sfx.wav"))
                if sfx: S.log("gecis efektleri:", len(sfx_ev), "(konusma ustunde en cok %", int(S.SFX_SPEECH_RATIO * 100), ")")
            except Exception as e: S.log("gecis efektleri atlandi:", e); sfx = None
        sin, smix = (["-i", sfx], "[2:a]") if sfx else ([], "")
        if music:  # muzik: sesle otomatik kisma (sidechain -14dB, duraklamada +6dB swell), bastan sona dongu, EBU R128 (-14 LUFS, -1.5 dB TP)
            fc = (f"[1:a]volume={vol},afade=t=out:st={max(0, total - 3):.2f}:d=3[m];[0:a]asplit=2[vo][sc];"
                  f"[m][sc]sidechaincompress=threshold=0.015:ratio=10:attack=10:release=350[md];"
                  f"[vo][md]{smix}amix=inputs={3 if sfx else 2}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=7[a]")
            S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", body, "-stream_loop", "-1", "-i", music, *sin, "-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-t", f"{total:.3f}", "-c:v", "copy", *AUD, "-movflags", "+faststart", out])
        elif sfx:
            S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", body, "-i", sfx, "-filter_complex", "[0:a][1:a]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=7[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out])
        else:
            S.run(["ffmpeg", "-y", "-loglevel", "error", "-i", body, "-af", "loudnorm=I=-14:TP=-1.5:LRA=7", "-map", "0:v", "-map", "0:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out])
    srt = os.path.join(out_dir, "captions.srt")
    with open(srt, "w", encoding="utf-8") as f:
        for i, (a, b, t) in enumerate(subs, 1): f.write(f"{i}\n{ts(a)} --> {ts(b)}\n{t}\n\n")
    chap_txt = "\n".join(f"{ts(0 if i == 0 else s, False)} {t}" for i, (s, t) in enumerate(chapters))
    with open(os.path.join(out_dir, "chapters.txt"), "w", encoding="utf-8") as f: f.write(chap_txt)
    thumb = thumbnail(job, ch, thumb_cands or first_visual, os.path.join(out_dir, "thumbnail.jpg"))
    frames = []
    contact_scenes = []
    for i, (sg, sec, sn) in enumerate(mids[:16]):
        try: frames.append(frame_at(sg, sec, os.path.join(tmp, f"m{i}.png"))); contact_scenes.append(sn)
        except Exception: pass
    sheet = os.path.join(out_dir, "contact.jpg")
    if frames: contact(frames, sheet)
    shutil.rmtree(tmp, ignore_errors=True)
    manifest = os.path.join(out_dir, "media_manifest.json")
    try:
        with open(manifest, "w", encoding="utf-8") as f:
            json.dump({"media": MEDIA, "music": ({"file": ", ".join(os.path.basename(m) for m in music_tracks) or os.path.basename(music), **music_license_info(music_tracks), "tone": tone} if music else None),
                       "generated": "Kart/baslik/diyagram sahneleri Mergen tarafindan uretildi"}, f, ensure_ascii=False, indent=1)
    except Exception as e: log("manifest:", e)
    credits = credits_text()
    if credits:
        with open(os.path.join(out_dir, "credits.txt"), "w", encoding="utf-8") as f: f.write(credits)
    return {"ok": True, "format": "long", "media_manifest": manifest, "video": out, "thumb": thumb, "srt": srt, "chapters": chap_txt, "credits": credits, "contact": sheet if frames else None, "contact_scenes": contact_scenes,
            "timeline": timeline, "duration": round(total, 2), "scenes": k, "render_s": round(time.time() - t0, 1), "size_mb": round(os.path.getsize(out) / 1e6, 1)}

if __name__ == "__main__":
    if len(sys.argv) >= 4 and sys.argv[1] == "render":
        with open(sys.argv[2], encoding="utf-8") as f: job = json.load(f)
        import render_ticket
        S._TICKET = render_ticket.check(sys.argv[2], sys.argv[3])   # gecersiz/eksik bilet: seslendirme engelli kalir
        try: r = render(job, sys.argv[3])
        except Exception as e:
            import traceback; traceback.print_exc(); r = {"ok": False, "error": str(e)[:800]}
        with open(os.path.join(sys.argv[3], "result.json"), "w", encoding="utf-8") as f: json.dump(r, f, ensure_ascii=False)
        print(json.dumps({k: v for k, v in r.items() if k != "timeline"}, ensure_ascii=False))
    else: print(__doc__)
