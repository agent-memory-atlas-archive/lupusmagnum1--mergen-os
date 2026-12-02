'use strict';
// Ö8 (tarama 2026-11-11 §3.2-2): kritik yollardaki bos catch'ler "calismiyor ama hata yok" turu canli sorunlarin kaynagiydi.
// Davranis degismez (hata yine yutulur, akis surer); yalniz logs/mergen.log'a tek satir yazilir. Ayni yer 10 dakikada en cok bir kez
// yazar (dongu icinde gunluk sel olmaz). Ileti gizli deger taramasindan gecer. Testte sessizdir. Kendisi asla hata firlatmaz.
const last = new Map();
const WINDOW_MS = 10 * 60 * 1000;

function swallow(where, err) {
  try {
    if (process.env.MERGEN_TEST_MODE === '1' || process.env.NODE_TEST_CONTEXT) return;
    const now = Date.now(); const k = String(where);
    if (now - (last.get(k) || 0) < WINDOW_MS) return;
    last.set(k, now); if (last.size > 500) last.clear();
    let msg = String((err && err.message) || err || '').replace(/\s+/g, ' ').slice(0, 200);
    try { msg = require('./secret-scanner').redact(msg); } catch (e) { msg = '[ileti gizlendi]'; }
    console.warn(new Date().toLocaleTimeString('tr-TR'), '[YUTULAN HATA]', k + ':', msg);
  } catch (e) { /* gunluk yazilamazsa da akis bozulmaz */ }
}

module.exports = swallow;
module.exports._reset = () => last.clear();
