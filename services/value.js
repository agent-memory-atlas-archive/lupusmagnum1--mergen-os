// Mergen OS - Deger sayaci: otomasyonlarin kazandirdigi is gucu (saat, TL) ve token ekonomisi.
// Tahminler muhafazakar varsayimlara dayanir; kullanici tum katsayilari HUD'den degistirebilir.
const { db } = require('./core/db');
const Edition = require('./core/edition');
db.exec(`CREATE TABLE IF NOT EXISTS value_state (k TEXT PRIMARY KEY, v TEXT)`);
const get = (k, d) => { const r = db.prepare('SELECT v FROM value_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : d; };

// Bir insanin ayni isi elle yapma suresi (dakika) — muhafazakar
const MINUTES = {
  video: { label: 'Short videos produced', min: 90, sql: "SELECT COUNT(*) n FROM content WHERE channel IS NOT NULL AND status IN ('ready','published') AND ts>=?" },
  publish: { label: 'Videos published', min: 10, sql: "SELECT COUNT(*) n FROM content WHERE status='published' AND updated>=?" },
  product: { label: 'Digital products built', min: 240, sql: "SELECT COUNT(*) n FROM products WHERE status IN ('ready','listed') AND ts>=?" },
  reply: { label: 'Comments answered', min: 2, sql: "SELECT COUNT(*) n FROM engage_log WHERE action='auto' AND ts>=?" },
  triage: { label: 'Comments triaged', min: 0.5, sql: "SELECT COUNT(*) n FROM engage_log WHERE action IN ('queued','ignored','skipped') AND ts>=?" },
  research: { label: 'Specialist tasks', min: 15, sql: "SELECT COUNT(*) n FROM audit WHERE action LIKE 'crew:%' AND ts>=?" },
  workflow: { label: 'Scheduled workflows run', min: 8, sql: "SELECT COUNT(*) n FROM messages WHERE channel='workflow' AND role='user' AND ts>=?" },
  trade: { label: 'Market checks & orders', min: 3, sql: "SELECT COUNT(*) n FROM trade_orders WHERE ts>=?" },
  backup: { label: 'Backups', min: 10, sql: "SELECT COUNT(*) n FROM audit WHERE action='backup' AND ts>=?" },
  crosspost: { label: 'Cross-post packs', min: 12, sql: "SELECT COUNT(*) n FROM audit WHERE action='crosspost' AND ts>=?" },
  approvals: { label: 'Prepared actions (you just tapped yes)', min: 4, sql: "SELECT COUNT(*) n FROM approvals WHERE status='done' AND ts>=?" },
  trend: { label: 'Trend scans', min: 6, sql: "SELECT COUNT(*) n FROM audit WHERE action LIKE 'tool:trend_scan' AND ts>=?" },
};

class Value {
  cfg() { return { rate: 250, currency: 'TL', usd: 34, cloudIn: 0.30, cloudOut: 2.50, refIn: 3.0, refOut: 15.0, monthlyCost: 0, ...get('cfg', {}) }; }
  setCfg(p) { const c = { ...this.cfg() }; for (const k of Object.keys(c)) if (p[k] != null && p[k] !== '') c[k] = k === 'currency' ? String(p[k]).slice(0, 5) : +p[k]; db.prepare('INSERT OR REPLACE INTO value_state(k,v) VALUES (?,?)').run('cfg', JSON.stringify(c)); return c; }
  since(period) { const d = new Date(); if (period === 'today') d.setHours(0, 0, 0, 0); else if (period === 'week') d.setDate(d.getDate() - 7); else if (period === 'month') d.setDate(d.getDate() - 30); else d.setFullYear(2000);
    const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:00`; }
  labor(period) {
    const s = this.since(period); const rows = [];
    for (const [k, m] of Object.entries(MINUTES)) { if (!Edition.tradeEnabled && k === 'trade') continue; let n = 0; try { n = db.prepare(m.sql).get(s).n; } catch (e) {} if (n) rows.push({ key: k, label: m.label, count: n, minutes: Math.round(n * m.min) }); }
    return rows.sort((a, b) => b.minutes - a.minutes);
  }
  tokens(period) {
    const s = this.since(period).slice(0, 10); const c = this.cfg();
    let rows = []; try { rows = db.prepare('SELECT provider, SUM(calls) calls, SUM(tin) tin, SUM(tout) tout FROM llm_usage WHERE day>=? GROUP BY provider').all(s); } catch (e) {}
    const local = rows.filter(r => r.provider === 'local'), cloud = rows.filter(r => r.provider !== 'local');
    const sum = (L, k) => L.reduce((a, r) => a + (r[k] || 0), 0);
    const lIn = sum(local, 'tin'), lOut = sum(local, 'tout'), cIn = sum(cloud, 'tin'), cOut = sum(cloud, 'tout');
    const usd = (i, o, pi, po) => (i / 1e6) * pi + (o / 1e6) * po;
    const cloudCost = usd(cIn, cOut, c.cloudIn, c.cloudOut);            // gercek bulut harcamasi (tahmini)
    const localSaved = usd(lIn, lOut, c.cloudIn, c.cloudOut);           // yerel model olmasaydi odenecek
    const premiumRef = usd(lIn + cIn, lOut + cOut, c.refIn, c.refOut);  // ayni is premium model ile
    return { providers: rows, local: { calls: sum(local, 'calls'), tokens: lIn + lOut }, cloud: { calls: sum(cloud, 'calls'), tokens: cIn + cOut },
      cloudCostUsd: +cloudCost.toFixed(4), localSavedUsd: +localSaved.toFixed(4), premiumRefUsd: +premiumRef.toFixed(4), routingSavedUsd: +Math.max(0, premiumRef - cloudCost).toFixed(4),
      localShare: lIn + lOut + cIn + cOut ? Math.round((lIn + lOut) / (lIn + lOut + cIn + cOut) * 100) : 0 };
  }
  summary(period = 'month') {
    const c = this.cfg(); const labor = this.labor(period); const minutes = labor.reduce((a, r) => a + r.minutes, 0); const t = this.tokens(period);
    const laborValue = minutes / 60 * c.rate; const aiCost = t.cloudCostUsd * c.usd; const sub = period === 'month' || period === 'all' ? c.monthlyCost : period === 'week' ? c.monthlyCost / 4.3 : c.monthlyCost / 30;
    const cost = aiCost + sub; const value = laborValue + t.routingSavedUsd * c.usd;
    return { period, cfg: c, hours: +(minutes / 60).toFixed(1), minutes, laborValue: Math.round(laborValue), labor, tokens: t, cost: +cost.toFixed(2), value: Math.round(value), roi: cost > 0 ? +(value / cost).toFixed(1) : null,
      workdays: +(minutes / 60 / 8).toFixed(1) };
  }
  all() { return { today: this.summary('today'), week: this.summary('week'), month: this.summary('month'), total: this.summary('all'), minutes: Object.fromEntries(Object.entries(MINUTES).filter(([k]) => Edition.tradeEnabled || k !== 'trade').map(([k, v]) => [k, { label: v.label, min: v.min }])) }; }
}
module.exports = new Value();
