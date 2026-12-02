#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Mergen OS - Video Turleri Ornek Medya Ureticisi
workspace/video-types-samples/ altinda 6 video turu icin ornek klipleri uretir:
- Her video 5-10 saniye (varsayilan hedef: 6.0 sn, 30 fps = 180 kare)
- Her video icin t=3.0 sn (90. kare) orta nokta kahraman karesi (.png)
- 9:16 dikey (1080x1920) ve 16:9 yatay (1920x1080)
"""

import sys
import os
import json
import argparse
import subprocess
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUDIO_DIR = os.path.join(ROOT, "studio")
WORKSPACE_SAMPLES = os.path.join(ROOT, "workspace", "video-types-samples")

if STUDIO_DIR not in sys.path:
    sys.path.insert(0, STUDIO_DIR)

import studio as S  # noqa: E402


def get_static_logo_overlay(ch):
    logo = None
    logo_path = os.path.join(STUDIO_DIR, "assets", "logo.png")
    if os.path.exists(logo_path):
        logo = Image.open(logo_path).convert("RGBA")
    return S.overlay_static(ch, logo, enabled=True)


def get_sample_channel():
    return {**S.CHANNELS["ai"], "name": "Mergen", "tag": "MERGEN"}


def generate_kinetic(out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30):
    os.makedirs(out_dir, exist_ok=True)
    out_mp4 = os.path.join(out_dir, "kinetic.mp4")
    out_png = os.path.join(out_dir, "kinetic.png")

    W, H = 1080, 1920
    n_frames = int(round(dur * fps))
    mid_fi = int(round((dur / 2.0) * fps))

    ch = get_sample_channel()
    v = {
        "type": "kinetic",
        "text": "OTONOM AJANLAR",
        "highlight": ["OTONOM", "AJANLAR"],
        "layout": "center"
    }
    words = [
        {"w": "MERGEN", "t": 0.2, "d": 0.6},
        {"w": "İLE", "t": 0.9, "d": 0.4},
        {"w": "YEREL", "t": 1.4, "d": 0.7},
        {"w": "OTONOM", "t": 2.5, "d": 0.9},
        {"w": "AJANLAR", "t": 3.4, "d": 0.9},
        {"w": "VİDEO", "t": 4.5, "d": 0.6},
        {"w": "ÜRETİMİ", "t": 5.2, "d": 0.6}
    ]

    bg = S.BrandBG(ch, dur, seed=42)
    static = get_static_logo_overlay(ch)
    encargs = S.get_video_encoder()

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(fps),
        "-i", "pipe:0",
        *encargs,
        "-movflags", "+faststart",
        out_mp4
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, creationflags=S.NOWIN)

    hero_saved = False
    for fi in range(n_frames):
        t = fi / fps
        im = bg.frame(t)
        im = S.apply_ambient_motion_texture(im, t, ch)
        S.LAYOUT.clear()
        S.draw_kinetic_text(im, t, dur, v, words, ch)
        im.paste(static, (0, 0), static)
        im = S.apply_cinematic_grading(im, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.22)

        if fi == mid_fi:
            im.save(out_png, "PNG")
            hero_saved = True

        proc.stdin.write(im.convert("RGB").tobytes())

    proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed with exit code {proc.returncode}")

    print(f"[OK] kinetic: {out_mp4} ({dur}s), hero: {out_png}")
    return out_mp4, out_png


def generate_chart(out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30):
    os.makedirs(out_dir, exist_ok=True)
    out_mp4 = os.path.join(out_dir, "chart.mp4")
    out_png = os.path.join(out_dir, "chart.png")

    W, H = 1080, 1920
    n_frames = int(round(dur * fps))
    mid_fi = int(round((dur / 2.0) * fps))

    ch = get_sample_channel()
    v = {
        "type": "chart",
        "kind": "bar",
        "title": "Otonom Üretim Artışı",
        "series": [25, 45, 70, 95],
        "labels": ["Ç1", "Ç2", "Ç3", "Ç4"],
        "unit": "%"
    }

    bg = S.BrandBG(ch, dur, seed=42)
    static = get_static_logo_overlay(ch)
    encargs = S.get_video_encoder()

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(fps),
        "-i", "pipe:0",
        *encargs,
        "-movflags", "+faststart",
        out_mp4
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, creationflags=S.NOWIN)

    hero_saved = False
    for fi in range(n_frames):
        t = fi / fps
        im = bg.frame(t)
        im = S.apply_ambient_motion_texture(im, t, ch)
        S.LAYOUT.clear()
        S.draw_card(im, t, dur, v, ch)
        im.paste(static, (0, 0), static)
        im = S.apply_cinematic_grading(im, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.22)

        if fi == mid_fi:
            im.save(out_png, "PNG")
            hero_saved = True

        proc.stdin.write(im.convert("RGB").tobytes())

    proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed with exit code {proc.returncode}")

    print(f"[OK] chart: {out_mp4} ({dur}s), hero: {out_png}")
    return out_mp4, out_png


def generate_stat(out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30):
    os.makedirs(out_dir, exist_ok=True)
    out_mp4 = os.path.join(out_dir, "stat.mp4")
    out_png = os.path.join(out_dir, "stat.png")

    W, H = 1080, 1920
    n_frames = int(round(dur * fps))
    mid_fi = int(round((dur / 2.0) * fps))

    ch = get_sample_channel()
    v = {
        "type": "stat",
        "big": "$2.5M",
        "small": "YILLIK TEKRARLAYAN GELİR",
        "start": 0,
        "target": 2500000,
        "format": "currency"
    }

    bg = S.BrandBG(ch, dur, seed=42)
    static = get_static_logo_overlay(ch)
    encargs = S.get_video_encoder()

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(fps),
        "-i", "pipe:0",
        *encargs,
        "-movflags", "+faststart",
        out_mp4
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, creationflags=S.NOWIN)

    hero_saved = False
    for fi in range(n_frames):
        t = fi / fps
        im = bg.frame(t)
        im = S.apply_ambient_motion_texture(im, t, ch)
        S.LAYOUT.clear()
        S.draw_card(im, t, dur, v, ch)
        im.paste(static, (0, 0), static)
        im = S.apply_cinematic_grading(im, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.22)

        if fi == mid_fi:
            im.save(out_png, "PNG")
            hero_saved = True

        proc.stdin.write(im.convert("RGB").tobytes())

    proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed with exit code {proc.returncode}")

    print(f"[OK] stat: {out_mp4} ({dur}s), hero: {out_png}")
    return out_mp4, out_png


def generate_diagram(out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30):
    os.makedirs(out_dir, exist_ok=True)
    out_mp4 = os.path.join(out_dir, "diagram.mp4")
    out_png = os.path.join(out_dir, "diagram.png")

    W, H = 1080, 1920
    n_frames = int(round(dur * fps))
    mid_fi = int(round((dur / 2.0) * fps))

    ch = get_sample_channel()
    v = {
        "type": "diagram",
        "heading": "Otonom Çoklu Ajan Akışı",
        "nodes": ["Kullanıcı İsteği", "Görsel Planlayıcı", "Güvenlik Kalkanı", "Onay Kartı", "Stüdyo Motoru"],
        "edges": [
            ["Kullanıcı İsteği", "Görsel Planlayıcı"],
            ["Görsel Planlayıcı", "Güvenlik Kalkanı"],
            ["Güvenlik Kalkanı", "Onay Kartı"],
            ["Onay Kartı", "Stüdyo Motoru"]
        ]
    }

    bg = S.BrandBG(ch, dur, seed=42)
    static = get_static_logo_overlay(ch)
    encargs = S.get_video_encoder()

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(fps),
        "-i", "pipe:0",
        *encargs,
        "-movflags", "+faststart",
        out_mp4
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, creationflags=S.NOWIN)

    hero_saved = False
    for fi in range(n_frames):
        t = fi / fps
        im = bg.frame(t)
        im = S.apply_ambient_motion_texture(im, t, ch)
        S.LAYOUT.clear()
        S.draw_card(im, t, dur, v, ch)
        im.paste(static, (0, 0), static)
        im = S.apply_cinematic_grading(im, teal_orange=True, grain_opacity=0.02, vignette_falloff=0.22)

        if fi == mid_fi:
            im.save(out_png, "PNG")
            hero_saved = True

        proc.stdin.write(im.convert("RGB").tobytes())

    proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed with exit code {proc.returncode}")

    print(f"[OK] diagram: {out_mp4} ({dur}s), hero: {out_png}")
    return out_mp4, out_png


def generate_audiogram(out_dir=WORKSPACE_SAMPLES, dur=6.0):
    os.makedirs(out_dir, exist_ok=True)
    out_mp4 = os.path.join(out_dir, "audiogram.mp4")

    src_audio = os.path.join(ROOT, "data", "voice-samples", "ses-M1-tr.wav")
    if not os.path.exists(src_audio):
        src_audio = os.path.join(ROOT, "data", "voice-samples", "ses-M1-en.wav")
    if not os.path.exists(src_audio):
        raise FileNotFoundError(f"Source audio not found: {src_audio}")

    temp_audio = os.path.join(out_dir, "temp_audiogram_6s.wav")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", src_audio, "-t", str(dur), temp_audio],
        check=True
    )

    job = {
        "type": "audiogram",
        "audio": temp_audio,
        "duration": dur,
        "title": "Mergen Gündem Podcast",
        "speaker": "Mergen Sunucu",
        "text": "Mergen ile yerel çalışma alanında notlarınız güvenle kaydedilir ve özetlenir",
        "aspect": "9:16",
        "channel": "ai"
    }

    try:
        res = S.render_audiogram(job, out_mp4)
        print(f"[OK] audiogram: {out_mp4} ({dur}s), hero: {res.get('hero')}")
    finally:
        if os.path.exists(temp_audio):
            try:
                os.remove(temp_audio)
            except Exception:
                pass
    return out_mp4, os.path.splitext(out_mp4)[0] + ".png"


def generate_screen_tutorial(out_dir=WORKSPACE_SAMPLES, dur=6.0):
    os.makedirs(out_dir, exist_ok=True)
    out_mp4 = os.path.join(out_dir, "screen_tutorial.mp4")

    job = {
        "type": "screen_tutorial",
        "mode": "desktop",
        "windowTitle": "Not Defteri",
        "title": "Not Defteri Öğreticisi",
        "duration": dur,
        "aspect": "9:16",
        "steps": [
            {"title": "Yeni Belge Aç", "say": "Not Defteri uygulamasında yeni bir metin belgesi oluşturun"},
            {"title": "Notları Yaz", "say": "Görev listesini ve toplantı notlarını belgeye ekleyin"},
            {"title": "Belgeyi Kaydet", "say": "Dosyayı yerel çalışma alanına güvenle kaydedin"}
        ]
    }

    res = S.render_screen_tutorial(job, out_mp4)
    print(f"[OK] screen_tutorial: {out_mp4} ({dur}s), hero: {res.get('hero')}")
    return out_mp4, os.path.splitext(out_mp4)[0] + ".png"


CODE_ANIM_SPECS = [
    {
        "index": 1,
        "name": "code_anim_1",
        "aspect": "9:16",
        "prompt": (
            "9:16 vertical SVG animation (viewBox='0 0 1080 1920') of a stylized 2D side-profile character walking from left to right across a glowing cyan floor line at y=1360. "
            "Use SVG SMIL <animateTransform> with explicit pivot coordinates so limbs NEVER detach or cross in front of the torso: "
            "1) Wrap the whole character in <g id='walker'><animateTransform attributeName='transform' type='translate' from='160 1360' to='920 1360' dur='6s' repeatCount='indefinite'/> ... </g> so local (0,0) is the ground beneath the character. "
            "2) Inside #walker, draw in this exact painter's order: "
            "   a) Back leg at hip pivot <g transform='translate(0, -180)'><g><animateTransform attributeName='transform' type='rotate' values='-30 0 0; 30 0 0; -30 0 0' dur='1.2s' repeatCount='indefinite'/><line x1='0' y1='0' x2='0' y2='175' stroke='#1b8fa6' stroke-width='26' stroke-linecap='round'/><rect x='-8' y='162' width='42' height='18' rx='9' fill='#1b8fa6'/></g></g>. "
            "   b) Back arm at shoulder pivot <g transform='translate(0, -360)'><g><animateTransform attributeName='transform' type='rotate' values='30 0 0; -30 0 0; 30 0 0' dur='1.2s' repeatCount='indefinite'/><line x1='0' y1='0' x2='0' y2='145' stroke='#1b8fa6' stroke-width='22' stroke-linecap='round'/></g></g>. "
            "   c) Torso (<rect x='-42' y='-380' width='84' height='210' rx='36' fill='#162238' stroke='#28d9ec' stroke-width='5'/> with a glowing #ff3056 chest emblem) and Head (<circle cx='0' cy='-445' r='52' fill='#162238' stroke='#28d9ec' stroke-width='5'/> with a bright cyan visor/eye on the right side facing right). "
            "   d) Front leg at hip pivot <g transform='translate(0, -180)'><g><animateTransform attributeName='transform' type='rotate' values='30 0 0; -30 0 0; 30 0 0' dur='1.2s' repeatCount='indefinite'/><line x1='0' y1='0' x2='0' y2='175' stroke='#28d9ec' stroke-width='26' stroke-linecap='round'/><rect x='-8' y='162' width='42' height='18' rx='9' fill='#ff3056'/></g></g>. "
            "   e) Front arm at shoulder pivot <g transform='translate(0, -360)'><g><animateTransform attributeName='transform' type='rotate' values='-30 0 0; 30 0 0; -30 0 0' dur='1.2s' repeatCount='indefinite'/><line x1='0' y1='0' x2='0' y2='145' stroke='#ff3056' stroke-width='22' stroke-linecap='round'/></g></g>. "
            "Notice how front-arm (-30 to +30) swings in phase with back-leg (-30 to +30) and in opposite phase to front-leg (+30 to -30) and back-arm (+30 to -30)."
        )
    },
    {
        "index": 2,
        "name": "code_anim_2",
        "aspect": "9:16",
        "prompt": (
            "9:16 vertical SVG animation (viewBox='0 0 1080 1920') for the Mergen brand logo on dark background (#080c14). "
            "Center a large geometric paper-plane / delta-wing emblem around (540, 820) spanning at least 460px wide: "
            "draw outer glowing concentric rings around (540, 820), sharp cyan (#28d9ec) left and right swept wings, a central fold crease, and a vibrant rose-red (#ff3056) nose tip pointing up-right. "
            "Animate the wing strokes with stroke-dasharray/stroke-dashoffset over the first 1.5s so by t=2.0s and t=3.0s the emblem is fully drawn and pulsing with a gentle scale/glow animation. "
            "Below the emblem at (540, 1280), draw a large bold title <text x='540' y='1280' text-anchor='middle' fill='#ffffff' font-size='82' font-weight='bold' letter-spacing='16'>MERGEN</text> "
            "and a subtitle <text x='540' y='1350' text-anchor='middle' fill='#28d9ec' font-size='32' letter-spacing='6'>OTONOM STÜDYO</text> that are clearly visible (opacity 1) at t=3.0s."
        )
    },
    {
        "index": 3,
        "name": "code_anim_3",
        "aspect": "16:9",
        "prompt": (
            "16:9 horizontal SVG animation (viewBox='0 0 1920 1080') showing data flowing from a local computer to the cloud ('Veri buluta gidiyor'). "
            "1) Left node centered at (380, 520): draw a sleek workstation/laptop icon inside a glowing card (x=220..540, y=360..660) and an ALWAYS-VISIBLE bold label <text x='380' y='740' text-anchor='middle' fill='#ffffff' font-size='44' font-weight='bold'>Bilgisayarın</text>. "
            "2) Right node centered at (1540, 520): draw a large glowing cloud shape with server indicators inside a card (x=1360..1720, y=360..660) and an ALWAYS-VISIBLE bold label <text x='1540' y='740' text-anchor='middle' fill='#28d9ec' font-size='44' font-weight='bold'>Bulut</text>. "
            "3) Directional connection from left to right (x=560 to x=1340, y=510): draw a glowing horizontal data conduit line with a large, unmistakable right-pointing arrowhead polygon at (1340, 510) pointing into 'Bulut', plus multiple glowing cyan (#28d9ec) and rose (#ff3056) data packets (<circle> or <rect>) animated from x=580 to x=1310 using SVG <animate attributeName='cx' from='580' to='1310' dur='2s' repeatCount='indefinite'/> (staggered with begin='0s', '0.5s', '1.0s', '1.5s'). "
            "4) Above the conduit at (960, 420), include an always-visible label <text x='960' y='420' text-anchor='middle' fill='#28d9ec' font-size='32' font-weight='bold'>Veri Buluta Gidiyor →</text>."
        )
    }
]


def _call_node_generate_code_anim(prompt, dur=6.0, aspect="9:16", style=None):
    """Calls services/video/code-anim.js generateCodeAnim() with the active LLM policy."""
    node_script = r"""
const fs = require('fs');
const path = require('path');
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}
const { generateCodeAnim } = require('./services/video/code-anim');
const LLM = require('./services/core/llm');
(async () => {
  const prompt = process.env.CA_PROMPT || '';
  const duration = parseFloat(process.env.CA_DUR || '6.0');
  const aspect = process.env.CA_ASPECT || '9:16';
  const llm = new LLM();
  const style = process.env.CA_STYLE || null;
  const res = await generateCodeAnim(prompt, { duration, aspect, llm, maxRetries: 2, style });
  const payload = {
    ok: Boolean(res && res.ok),
    model: (res && res.model) || llm.last || llm.describe(),
    provider: (res && res.provider) || (llm.policy && llm.policy.provider) || null,
    duration,
    aspect,
    prompt,
    code: (res && res.code) || null,
    error: (res && res.error) || null,
    style: (res && res.style) || null,
    styleSource: (res && res.styleSource) || null,
    quality: (res && res.quality) || null
  };
  process.stdout.write('\n__CODE_ANIM_JSON__' + JSON.stringify(payload) + '__END_CODE_ANIM__\n');
  if (!payload.ok) process.exit(1);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
"""
    env = dict(os.environ)
    env["CA_PROMPT"] = prompt
    env["CA_DUR"] = str(dur)
    env["CA_ASPECT"] = aspect
    if style:
        env["CA_STYLE"] = style
    else:
        env.pop("CA_STYLE", None)
    proc = subprocess.run(
        ["node", "-e", node_script],
        cwd=ROOT,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        creationflags=S.NOWIN
    )
    out = proc.stdout or ""
    marker_start = "__CODE_ANIM_JSON__"
    marker_end = "__END_CODE_ANIM__"
    if marker_start not in out or marker_end not in out:
        raise RuntimeError(f"generateCodeAnim node call failed (code {proc.returncode}): {proc.stderr or out}")
    raw_json = out.split(marker_start, 1)[1].split(marker_end, 1)[0]
    data = json.loads(raw_json)
    if not data.get("ok") or not data.get("code"):
        raise RuntimeError(f"generateCodeAnim returned error: {data.get('error')}")
    return data


def render_single_code_anim(spec, out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30):
    os.makedirs(out_dir, exist_ok=True)
    name = spec["name"]
    aspect = spec.get("aspect", "9:16")
    is_horiz = (aspect == "16:9")
    cw, ch_h = (1920, 1080) if is_horiz else (1080, 1920)

    out_mp4 = os.path.join(out_dir, f"{name}.mp4")
    out_png = os.path.join(out_dir, f"{name}.png")
    out_meta = os.path.join(out_dir, f"{name}.meta.json")

    gen_info = _call_node_generate_code_anim(spec["prompt"], dur=dur, aspect=aspect, style=spec.get("style"))
    if spec.get("style") and gen_info.get("style") != spec.get("style"):
        raise RuntimeError(f"{name}: istenen stil {spec.get('style')} uygulanmadi ({gen_info.get('style')})")
    svg_code = gen_info["code"]
    model_used = gen_info["model"]

    # Write metadata proof file (NO API keys or secret values)
    meta_doc = {
        "name": name,
        "type": "code_anim",
        "generator": "services/video/code-anim.js#generateCodeAnim",
        "model": model_used,
        "provider": gen_info.get("provider"),
        "aspect": aspect,
        "duration": dur,
        "prompt": spec["prompt"],
        "style": gen_info.get("style"),
        "source": gen_info.get("styleSource"),
        "quality": gen_info.get("quality"),
        "svg": svg_code
    }
    with open(out_meta, "w", encoding="utf-8") as mf:
        json.dump(meta_doc, mf, ensure_ascii=False, indent=2)

    ch = dict(S.CHANNELS["ai"])
    bg = S.CodeAnimBG(
        {"type": "code_anim", "code": svg_code, "aspect": aspect},
        dur=dur,
        ch=ch,
        seed=spec["index"],
        is_horiz=is_horiz,
        canvas_size=(cw, ch_h)
    )
    if bg.fallback:
        bg.close()
        raise RuntimeError(f"{name} fell back to title card instead of rendering SVG in Playwright")

    n_frames = int(round(dur * fps))
    mid_fi = int(round((dur / 2.0) * fps))
    encargs = S.get_video_encoder()

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{cw}x{ch_h}", "-r", str(fps),
        "-i", "pipe:0",
        *encargs,
        "-movflags", "+faststart",
        out_mp4
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, creationflags=S.NOWIN)
    try:
        for fi in range(n_frames):
            t = fi / fps
            im = bg.frame(t)
            if fi == mid_fi:
                im.save(out_png, "PNG")
            proc.stdin.write(im.convert("RGB").tobytes())
    finally:
        proc.stdin.close()
        proc.wait()
        bg.close()

    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed for {name} with exit code {proc.returncode}")

    print(f"[OK] {name} ({model_used}): {out_mp4} ({dur}s), hero: {out_png}, meta: {out_meta}")
    return out_mp4, out_png, out_meta


# Video stil kutuphanesi ornekleri (2026-11-09): ayni istem, uc farkli stil (marka renkleri stilin paletinden oncelikli).
STYLED_PROMPT = (
    "16:9 horizontal SVG animation (viewBox='0 0 1920 1080') explaining how a local AI assistant keeps data on the computer: "
    "a computer on the left, a small cloud on the right, a shield between them that stops a data packet; the label "
    "'Veri bilgisayarında kalır' stays clearly readable from t=2.0s to the end."
)
CODE_ANIM_STYLED_SPECS = [
    {"index": 11, "name": "code_anim_style_blueprint", "aspect": "16:9", "style": "lemo-blueprint", "prompt": STYLED_PROMPT},
    {"index": 12, "name": "code_anim_style_swiss", "aspect": "16:9", "style": "lemo-swiss-motion", "prompt": STYLED_PROMPT},
    {"index": 13, "name": "code_anim_style_bauhaus", "aspect": "16:9", "style": "mg-bauhaus", "prompt": STYLED_PROMPT},
]


def generate_code_anim_styles(out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30):
    return [render_single_code_anim(spec, out_dir=out_dir, dur=dur, fps=fps) for spec in CODE_ANIM_STYLED_SPECS]


def generate_code_anim(out_dir=WORKSPACE_SAMPLES, dur=6.0, fps=30, only_index=None):
    results = []
    for spec in CODE_ANIM_SPECS:
        if only_index is not None and spec["index"] != only_index:
            continue
        results.append(render_single_code_anim(spec, out_dir=out_dir, dur=dur, fps=fps))
    return results


GENERATORS = {
    "kinetic": generate_kinetic,
    "chart": generate_chart,
    "stat": generate_stat,
    "diagram": generate_diagram,
    "code_anim": generate_code_anim,
    "code_anim_1": lambda out_dir=WORKSPACE_SAMPLES, dur=6.0: generate_code_anim(out_dir=out_dir, dur=dur, only_index=1),
    "code_anim_2": lambda out_dir=WORKSPACE_SAMPLES, dur=6.0: generate_code_anim(out_dir=out_dir, dur=dur, only_index=2),
    "code_anim_3": lambda out_dir=WORKSPACE_SAMPLES, dur=6.0: generate_code_anim(out_dir=out_dir, dur=dur, only_index=3),
    "code_anim_styles": generate_code_anim_styles,
    "audiogram": generate_audiogram,
    "screen_tutorial": generate_screen_tutorial,
}


def main():
    parser = argparse.ArgumentParser(description="Mergen OS Video Turleri Ornek Medya Ureticisi")
    parser.add_argument("--types", help="Virgulle ayrilmis uretilecek turler (kinetic, chart, stat, diagram, audiogram, screen_tutorial)")
    parser.add_argument("--all", action="store_true", help="Tum standart turleri uret")
    parser.add_argument("--duration", type=float, default=6.0, help="Klip suresi saniye (varsayilan: 6.0)")
    parser.add_argument("--out", default=WORKSPACE_SAMPLES, help="Hedef cikti klasoru")
    args = parser.parse_args()

    selected = []
    if args.all:
        selected = ["kinetic", "chart", "stat", "diagram", "code_anim", "audiogram", "screen_tutorial"]
    elif args.types:
        selected = [t.strip() for t in args.types.split(",") if t.strip() in GENERATORS]
    else:
        # Varsayilan: eksik / yetersiz sureli olanlar (kinetic, chart, audiogram)
        selected = ["kinetic", "chart", "audiogram"]

    print(f"Uretilecek turler: {selected}, sure: {args.duration}s, hedef: {args.out}")
    for t_name in selected:
        gen = GENERATORS[t_name]
        try:
            if t_name in ("audiogram", "screen_tutorial"):
                gen(out_dir=args.out, dur=args.duration)
            else:
                gen(out_dir=args.out, dur=args.duration)
        except Exception as e:
            print(f"[HATA] {t_name} uretimi basarisiz: {e}", file=sys.stderr)
            sys.exit(1)

    print("Tum secili ornekler basariyla uretildi.")


if __name__ == "__main__":
    main()
