# -*- coding: utf-8 -*-
"""Mergen Studio - onayli render bileti dogrulamasi (video-render-ticket/1).

Yalniz standart kutuphane; ag yok. Studio / uzun video render'inda yerel Kokoro seslendirmesi YALNIZ gecerli bir biletle acilir.
Bileti Mergen verir (services/video/render-ticket.js): onayli arac calistirmasi, kalici izin veya yerel HUD'daki acik render onayi.

Dogrulama (hepsi saglanmali; aksi halde False ve seslendirme engelli kalir):
  - is klasorunde `render-ticket.json` isaret dosyasi (baglanti/symlink olamaz),
  - ortamdaki tek seferlik gizli degerin SHA-256 ozeti isaretteki `ticketHash` ile ayni,
  - is dosyasinin (job.json) SHA-256 ozeti isaretteki `jobHash` ile ayni (onaylanan storyboard degismemis),
  - sure dolmamis.
Ortam degiskeni TEK BASINA yeterli degildir; isaret dosyasi TEK BASINA yeterli degildir.
"""
import hashlib, hmac, json, os, time

TICKET_VERSION = "video-render-ticket/1"
MARKER = "render-ticket.json"
ENV = "MERGEN_RENDER_TICKET"


def _sha_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def check(job_path, out_dir, env=None, now=None):
    """Gecerli bilet varsa True. Her hata/eksik durumda False (istisna firlatmaz)."""
    try:
        secret = (os.environ if env is None else env).get(ENV) or ""
        marker = os.path.join(out_dir, MARKER)
        if len(secret) < 32 or os.path.islink(marker) or not os.path.isfile(marker):
            return False
        with open(marker, encoding="utf-8") as f:
            m = json.load(f)
        if not isinstance(m, dict) or m.get("ticketVersion") != TICKET_VERSION:
            return False
        exp = m.get("expiresAt")
        if not isinstance(exp, (int, float)) or isinstance(exp, bool) or (time.time() if now is None else now) >= exp:
            return False
        if not hmac.compare_digest(hashlib.sha256(secret.encode("utf-8")).hexdigest(), str(m.get("ticketHash") or "")):
            return False
        return hmac.compare_digest(_sha_file(job_path), str(m.get("jobHash") or ""))
    except Exception:
        return False
