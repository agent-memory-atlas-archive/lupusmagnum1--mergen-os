// Mergen OS - Modelsiz zamanlanmis isler (Ö1 / MODELSIZ-OTOMASYON-PLANI §5 C grubu, 2026-11-11).
// Bilinen zamanlanmis istemleri ajan turu (arac listesi + model) yerine sabit adimlarla calistirir: sabah brifingi (C1), CRM takibi (C3),
// yorum turu (C4), gunluk video (C9, yalniz senaryo; render onayli), gunluk trade raporu (C7), duz hatirlatma.
// Eslesme ISTEMIN BASINA gore yapilir: kullanici istemi degistirirse eslesme duser, is eskisi gibi modele gider (davranis kaybi yok).
// Bir isleyici null donerse (or. CRM'de takip edilecek kisi var, taslak icin model gerekir) is yine modele gider.
// Guvenlik: yalniz riski calisma aninda 'read' ya da 'internal' olan araclar calisir (rutinlerle ayni kural, operator/routines.js);
// onay gerektiren hicbir arac bu yoldan cagrilmaz. Kill switch, test modu ve sessiz saat zamanlayicida zaten denetlenir.
// Gerekce (yeni dosya): zamanlayiciya tek satir baglanir; isleyiciler tek tabloda, her biri test edilir.
'use strict';

const SAFE_RISKS = new Set(['read', 'internal']);
const SILENT = Object.freeze({ silent: true });

const parse = out => { if (out && typeof out === 'object') return out; try { return JSON.parse(String(out)); } catch (e) { return null; } };
const num = (n, d = 2) => (typeof n === 'number' && isFinite(n) ? n.toLocaleString('tr-TR', { maximumFractionDigits: d }) : '?');

// ctx: { call(name, args) -> nesne/metin (risk denetimli), db, now }
const HANDLERS = [
  { id: 'morning_briefing', prefix: 'Sabah brifingi hazirla: system_status, BTCUSDT',
    async run(ctx) {
      const lines = [];
      const sys = parse(await ctx.call('system_status', {}).catch(() => null));
      if (sys && sys.ramUsedPct != null) lines.push(`💻 Sistem: RAM %${sys.ramUsedPct}, açık kalma ${num(sys.uptimeHours, 1)} saat`);
      const btc = parse(await ctx.call('crypto_price', { symbol: 'BTCUSDT' }).catch(() => null));
      if (btc && btc.price) lines.push(`₿ BTC: ${num(btc.price, 0)} $ (24 sa %${num(btc.change24hPct, 1)})`);
      const led = parse(await ctx.call('ledger_summary', { days: 7 }).catch(() => null));
      if (Array.isArray(led) && led.length) {
        const by = {}; for (const r of led) { const c = r.currency || '?'; by[c] = by[c] || { i: 0, e: 0 }; by[c].i += Number(r.income) || 0; by[c].e += Number(r.expense) || 0; }
        lines.push('💰 Son 7 gün: ' + Object.entries(by).map(([c, v]) => `${c} gelir ${num(v.i)}, gider ${num(v.e)}, net ${num(v.i - v.e)}`).join('; '));
      } else if (Array.isArray(led)) lines.push('💰 Son 7 gün: kasada hareket yok');
      try { const n = ctx.db.prepare("SELECT COUNT(*) n FROM approvals WHERE status='pending'").get().n; lines.push(n ? `✅ Bekleyen onay: ${n}` : '✅ Bekleyen onay yok'); } catch (e) {}
      try {
        const d = ctx.now; const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const rows = ctx.db.prepare("SELECT name, next_run FROM schedules WHERE enabled=1 AND substr(next_run,1,10)=? ORDER BY next_run").all(day);
        if (rows.length) lines.push('🗓 Bugünkü işler: ' + rows.slice(0, 5).map(r => `${String(r.next_run).slice(11, 16)} ${r.name}`).join(', ') + (rows.length > 5 ? ` (+${rows.length - 5})` : ''));
      } catch (e) {}
      return lines.length ? { text: lines.slice(0, 8).join('\n') } : null;
    } },
  { id: 'crm_followups', prefix: 'CRM takibi: crm_list due=true',
    async run(ctx) {
      const r = parse(await ctx.call('crm_list', { due: true }));
      if (!r || !Array.isArray(r.contacts)) return null;
      return r.contacts.length ? null : SILENT;   // takip edilecek kisi varsa taslak icin model gerekir: eski yol
    } },
  { id: 'comment_sweep', prefix: 'Yorum turu: engage_sweep',
    async run(ctx) {
      const r = parse(await ctx.call('engage_sweep', {}));
      const n = r && typeof r.processed === 'number' ? r.processed : (r && r.processed && typeof r.processed.count === 'number' ? r.processed.count : null);
      if (n == null) return r ? { text: 'Yorum turu bitti.' } : null;
      return n ? { text: `Yorum turu: ${n} yorum işlendi (onay gerekenler Onaylar'da).` } : SILENT;
    } },
  // C9: gunluk video (#6-#8). studio_create yalniz senaryoyu hazirlar (agir is seridi, bilet doner); render ve yayin yine birebir onay karti ister
  { id: 'daily_video', prefix: 'studio_create(channel="',
    async run(ctx, s) {
      const m = String(s.prompt).match(/^studio_create\(channel="([a-z0-9_-]{1,32})"\)/i); if (!m) return null;
      const out = await ctx.call('studio_create', { channel: m[1].toLowerCase() });
      const t = String(typeof out === 'string' ? out : JSON.stringify(out)).replace(/\s+/g, ' ').slice(0, 200);
      if (/^(BLOCKED|ERROR|HATA|ENGELLENDI)/i.test(t)) return null;
      return { text: `🎬 ${m[1]} kanalı için senaryo hazırlanıyor; bitince render için onayını isteyeceğim.` };
    } },
  { id: 'trade_report', prefix: "Kara'dan paper trading durumunu",
    async run(ctx) {
      const t = parse(await ctx.call('trade_status', {}));
      if (!t || typeof t !== 'object') return null;
      const st = t.strategy || {}; const pnl = t.equity != null && t.pnl == null && t.startCash != null ? t.equity - t.startCash : t.pnl;
      return { text: [`📈 Trade (${t.mode || 'paper'}${t.enabled ? '' : ', kapalı'}): ${st.name || '?'} ${st.symbol || ''}`.trim(),
        `Fiyat ${num(t.price)} · nakit ${num(t.cash)} · pozisyon ${num(t.position, 6)} · varlık ${num(t.equity)}${pnl != null ? ` · K/Z ${num(pnl)}` : ''}`].join('\n') };
    } }
];

// Duz hatirlatma: arac ya da uzman adi gecmeyen kisa "... hatirlat." istemi modele gitmeden bildirilir
const REMINDER = /hat[ıi]rlat\.?\s*$/i;
const TOOLISH = /[a-z]+_[a-z]+|delegate|\b(Kara|Nova|Atlas|Echo|Mint|Iris|Hex)\b/;
function reminderOf(prompt) { const p = String(prompt || '').trim(); return p.length <= 300 && REMINDER.test(p) && !TOOLISH.test(p) ? p : null; }

function match(s) {
  const p = String((s && s.prompt) || '').trim();
  const h = HANDLERS.find(x => p.startsWith(x.prefix)); if (h) return h.id;
  return reminderOf(p) ? 'reminder' : null;
}

// deps: { byName, runTool(name, args, ctx), risk(tool, args), db, now }
// Doner: { text } (bildir), { silent: true } (sessiz bitti) ya da null (eslesmedi / modele birak)
async function run(s, deps) {
  const id = match(s); if (!id) return null;
  if (id === 'reminder') return { text: '⏰ ' + reminderOf(s.prompt), id };
  const h = HANDLERS.find(x => x.id === id);
  const call = async (name, args) => {
    const t = deps.byName && deps.byName[name]; if (!t) throw new Error('arac yok: ' + name);
    const r = deps.risk(t, args); if (!SAFE_RISKS.has(r)) throw new Error(`modelsiz yolda calismaz (${name}: ${r})`);
    return deps.runTool(name, args, { channel: 'workflow' });
  };
  try { const out = await h.run({ call, db: deps.db, now: deps.now || new Date() }, s); return out ? { ...out, id } : null; }
  catch (e) { return null; }   // arac dustu: is eski yoldan (model) calisir, kullanici sonucsuz kalmaz
}

module.exports = { match, run, HANDLERS, reminderOf };
