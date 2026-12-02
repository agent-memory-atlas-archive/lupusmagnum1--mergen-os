'use strict';
// Mergen OS - Hata doktoru (error-doctor/1). Kullanici karari 2026-10-23 (3. oneri listesi D).
// Context Time Machine'in 5 dakikalik on plan penceresi ornegi (ops.sampleActivity; yeni okuma yok) basliginda hata/yanit vermiyor
// izi gorurse centige tek bir oneri balonu: "Ctrl+Alt+L ile yerelde okuyup aciklayayim". Ekran kendiliginden OKUNMAZ, model cagrilmaz;
// kullanici kisayola basarsa mevcut "bak" akisi (yerel OCR) calisir. Ayni pencere icin bir kez, en cok 30 dakikada bir; kill switch,
// sessiz saat ve gece/rahatsiz etme kipinde susar. Ozel/gizli pencere basliklari buraya hic gelmez (ops onlari '[gizli]' yazar).
// Gerekce (yeni dosya): saf algilama + hiz siniri; ops.js'e tek satir cagri.
const VERSION = 'error-doctor/1';
const LIMITS = Object.freeze({ gapMin: 30, seen: 50, title: 80 });
const HIT = /(?:^|[^\p{L}\p{N}_.-])(error|errors|hata(?:s[ıi])?|failed|failure|exception|traceback|crash(?:ed)?|fatal|ba[şs]ar[ıi]s[ıi]z|not responding|yan[ıi]t vermiyor|0x[0-9a-f]{8})(?=$|[^\p{L}\p{N}_-])(?![\w-]*\.[a-z0-9]{1,5}\b)/iu;
const SKIP_APP = /^(pythonw?|Mergen|companion|LockApp|ScreenSaver)$/i;
const mem = { last: 0, seen: [] };

// Saf: baslik bir hata izi mi? Dosya adlari (error-doctor.js, errors.md) ve gizli pencereler sayilmaz.
function detect({ app = '', title = '' } = {}) {
  const t = String(title || ''); if (!t || t === '[gizli]' || SKIP_APP.test(String(app || ''))) return null;
  const m = HIT.exec(t); return m ? { word: m[1], hung: /not responding|yan[ıi]t vermiyor/i.test(m[1]) } : null;
}

// Hiz sinirli oneri metni (ya da null). now: ms.
function check({ app = '', title = '' } = {}, { now = Date.now(), state = mem, gates = true } = {}) {
  const d = detect({ app, title }); if (!d) return null;
  if (gates) {
    try { if (require('../core/guard').killed()) return null; } catch (e) { return null; }
    try { if (require('./quiet-hours').isQuiet(new Date(now))) return null; } catch (e) {}
  }
  const key = String(app) + '|' + String(title); if (state.seen.includes(key) || now - state.last < LIMITS.gapMin * 60e3) return null;
  state.last = now; state.seen = [key, ...state.seen].slice(0, LIMITS.seen);
  const t = String(title).length > LIMITS.title ? String(title).slice(0, LIMITS.title - 1) + '…' : String(title);
  return d.hung ? `${app} yanıt vermiyor gibi ("${t}"). Ctrl+Alt+L ile ekranı yerelde okuyup ne olduğunu söyleyebilirim.`
    : `Ekranda bir hata var gibi: ${app} — "${t}". Ctrl+Alt+L'ye basarsan yerelde okuyup açıklayayım.`;
}

module.exports = { VERSION, LIMITS, detect, check };
