'use strict';
// Istek basina asama sureleri (urun plani H1, 2026-11-10): "Mergen neden yavas?" sorusunu olcumle yanitlamak icin.
// Yalniz olcer: davranis degistirmez, model cagirmaz, icerik saklamaz (metin yok; yalniz sure, model etiketi, tahmini boyut).
// Her tur icin bir "[HIZ]" gunluk satiri ve bellekte son 200 turluk halka; ozet: scripts/speed-report.js.

const RING = []; const MAX = 200;

function est(x) { try { return Math.ceil(String(typeof x === 'string' ? x : JSON.stringify(x || '')).length / 4); } catch (e) { return 0; } }

class TurnTiming {
  constructor(channel) { this.t0 = Date.now(); this.channel = channel || 'hud'; this.prep = null; this.calls = []; this.toolMs = 0; this.tools = []; this._modelEnd = null; this.fast = null; this.noTools = false; }
  setNoTools(v) { this.noTools = !!v; }
  // Model cagrisindan once: hazirlik suresi (ilk cagrida) ve onceki adimin arac suresi
  beforeModel() { const now = Date.now(); if (this.prep == null) this.prep = now - this.t0; if (this._modelEnd != null) { this.toolMs += now - this._modelEnd; this._modelEnd = null; } return now; }
  model(startedAt, firstAt, label, inTok) { const now = Date.now(); this.calls.push({ ms: now - startedAt, first: firstAt ? firstAt - startedAt : null, model: label || '?', inTok: inTok || 0 }); this._modelEnd = now; }
  tool(name) { if (name && this.tools.length < 12) this.tools.push(String(name).slice(0, 40)); }
  finish(result) {
    const now = Date.now(); if (this._modelEnd != null) { this._modelEnd = null; }
    const r = result && typeof result === 'object' ? result : {};
    const rec = { at: new Date(this.t0).toISOString(), channel: this.channel, total: now - this.t0, fast: r.fast || r.command || null, prep: this.prep, model: this.calls.reduce((a, c) => a + c.ms, 0), tools: this.toolMs, calls: this.calls, toolNames: this.tools, noTools: this.noTools || Boolean(r.noTools) };
    // Dogrudan uzman devrinde ana turda model cagrisi yok ama uzman modeli kullanir: 'modelsiz' sayilmaz (canli olcum 2026-11-11)
    if (!this.calls.length && !rec.fast) rec.fast = this.tools.some(n => /^delegate_/.test(n)) ? 'uzman' : 'modelsiz';
    RING.push(rec); if (RING.length > MAX) RING.shift();
    return rec;
  }
}

const s = ms => (ms == null ? '-' : (ms / 1000).toFixed(1));
function line(rec) {
  if (rec.fast && !rec.calls.length) return `[HIZ] toplam ${s(rec.total)} sn | hizli yol: ${rec.fast} | kanal ${rec.channel}`;
  const calls = rec.calls.map((c, i) => `model#${i + 1} ${s(c.ms)}${c.first != null ? ' (ilk parca ' + s(c.first) + ')' : ''} ${c.model} ~${c.inTok} tok`).join(' | ');
  const nt = rec.noTools ? ' | araçsız' : '';
  return `[HIZ] toplam ${s(rec.total)} sn | hazirlik ${s(rec.prep)} | ${calls} | arac ${s(rec.tools)}${rec.toolNames.length ? ' (' + rec.toolNames.join(',') + ')' : ''}${nt} | kanal ${rec.channel}`;
}

module.exports = { start: ch => new TurnTiming(ch), line, recent: () => RING.slice(), est, _reset: () => { RING.length = 0; } };
