'use strict';
// Mergen OS - Mergen'i MCP sunucusu olarak acar (mcp-server/1). Kullanici karari 2026-10-23: "Claude Code, Codex, VS Code, Antigravity ne
// kadarini dahil edebiliyorsak edelim". Kullanicinin KENDI kodlama ajanlari (kendi abonelik/anahtarlariyla) Mergen'in hafizasini, gecmis
// aramasini, not/yapilacak listesini ve ajanini kullanir. Mergen hicbir abonelik ya da oturum tutmaz (CLAUDE.md §5 ile uyumlu); ters yon
// (Mergen'in onlari calistirmasi) YOK.
// Aktarim: Streamable HTTP (yalniz JSON yanit) -> HUD'da POST /api/mcp (yalniz bu bilgisayar); stdio isteyen istemciler icin
// scripts/mergen-mcp.js ayni ucu yerelden cagirir.
// Guvenlik: MCP cagirani bir yapay zeka ajanidir ve dis icerik okumus olabilir. Bu yuzden (1) yalniz asagidaki dar arac listesi acilir,
// (2) mergen_ask istegi 'mcp' kanalinda ve BASTAN guvenilmeyen (tainted) sayilarak calisir: bilgisayar eylemleri birebir onaya duser,
// kalici izinler yalniz TAINT_SAFE araclarda gecer, onay gerektiren her sey HUD onay kuyruguna gider (MCP'den onay VERILEMEZ),
// (3) kill switch tum araclari durdurur, (4) her cagri denetim kaydina yazilir.
// Gerekce (yeni dosya): saf JSON-RPC isleyici; HUD rotasi ve stdio koprusu bunu kullanir.
const VERSION = 'mcp-server/1';
const PROTOCOL = '2025-06-18';
const LIMITS = Object.freeze({ request: 4000, text: 200, reply: 12000 });
const S = (props, req = []) => ({ type: 'object', properties: props, required: req });
const str = d => ({ type: 'string', description: d });

const TOOLS = [
  { name: 'mergen_ask', description: 'Mergen\'e (kullanicinin kisisel AI operasyon sistemi) dogal dille bir is ya da soru gonder. Etkili isler kullanicinin HUD onay kuyruguna duser; sonuc yanitta, bekleyen onaylar "pending" listesinde.', inputSchema: S({ request: str('Istek metni') }, ['request']), annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true } },
  { name: 'mergen_recall', description: '"Bunu nerede gormustum": kullanicinin pencere gecmisi, kendi dosyalari, Mergen sohbetleri ve e-posta konularinda tek arama (salt-okunur).', inputSchema: S({ query: str('Aranacak sozcukler') }, ['query']), annotations: { readOnlyHint: true } },
  { name: 'mergen_note', description: 'Kullanicinin Mergen not defterine kisa bir not ekler.', inputSchema: S({ text: str('Not') }, ['text']), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'mergen_todo', description: 'Kullanicinin yapilacaklar listesine madde ekler (text) ya da acik maddeleri listeler (text bos).', inputSchema: S({ text: str('Eklenecek madde; bos birakilirsa liste doner') }), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'mergen_status', description: 'Mergen durumu: kill switch, kip, bekleyen onay sayisi.', inputSchema: S({}), annotations: { readOnlyHint: true } },
];

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const text = (t, isError = false) => ({ content: [{ type: 'text', text: String(t).slice(0, LIMITS.reply) }], ...(isError ? { isError: true } : {}) });
const clean = (v, n) => String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, n);

async function call(name, args = {}, deps = {}) {
  const guard = deps.guard || require('./core/guard'); const audit = deps.audit || require('./core/db').audit;
  try { audit('mcp', 'mcp:call', `${name} ${clean(JSON.stringify(args), LIMITS.text)}`); } catch (e) {}
  if (guard.killed()) return text('Kill switch aktif; Mergen su an hicbir islem yapmiyor.', true);
  if (name === 'mergen_status') {
    let pending = 0; try { pending = require('./core/db').db.prepare("SELECT COUNT(*) n FROM approvals WHERE status='pending'").get().n; } catch (e) {}
    let mode = null; try { mode = deps.services && deps.services.ops ? deps.services.ops.mode().name : null; } catch (e) {}
    return text(JSON.stringify({ version: VERSION, killSwitch: false, mode, pendingApprovals: pending }));
  }
  if (name === 'mergen_recall') { const q = clean(args.query, 120); if (q.length < 2) return text('query gerekli', true); return text(JSON.stringify(await require('./operator/recall-find').find({ query: q, ops: deps.services && deps.services.ops }, { services: deps.services || {} }))); }
  if (name === 'mergen_note') { const t = clean(args.text, 1000); if (t.length < 2) return text('text gerekli', true); return text(JSON.stringify(require('./operator/daily-tools').noteAdd(t))); }
  if (name === 'mergen_todo') { const t = clean(args.text, 300); const D = require('./operator/daily-tools'); return text(JSON.stringify(t.length >= 2 ? D.todoAdd(t) : D.todoList({}))); }
  if (name === 'mergen_ask') {
    const q = clean(args.request, LIMITS.request); if (q.length < 2) return text('request gerekli', true);
    const agent = deps.agent; if (!agent || typeof agent.handle !== 'function') return text('Mergen ajani hazir degil.', true);
    const r = await agent.handle(q, { channel: 'mcp', origin: 'mcp:' + clean(deps.client || 'client', 40), tainted: true });
    const pend = (r && r.pending) || [];
    return text((r && r.reply ? String(r.reply) : '(yanit yok)') + (pend.length ? `\n\nKullanicinin HUD onayini bekleyen ${pend.length} islem var (MCP'den onay verilemez).` : ''));
  }
  return text('Bilinmeyen arac: ' + clean(name, 60), true);
}

// Tek JSON-RPC mesaji -> yanit (bildirimlerde null)
async function handle(msg, deps = {}) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return err(msg && msg.id != null ? msg.id : null, -32600, 'Invalid Request');
  const id = msg.id; const notify = id === undefined || id === null;
  try {
    switch (msg.method) {
      case 'initialize': return ok(id, { protocolVersion: PROTOCOL, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'mergen-os', version: VERSION },
        instructions: 'Mergen kullanicinin yerel kisisel AI operasyon sistemidir. Etkili isler kullanicinin onayina duser; onaylari siz veremezsiniz.' });
      case 'ping': return ok(id, {});
      case 'tools/list': return ok(id, { tools: TOOLS });
      case 'tools/call': { const p = msg.params || {}; if (!TOOLS.some(t => t.name === p.name)) return ok(id, text('Bilinmeyen arac: ' + clean(p.name, 60), true)); return ok(id, await call(p.name, p.arguments || {}, deps)); }
      default: return notify ? null : err(id, -32601, 'Method not found: ' + clean(msg.method, 60));
    }
  } catch (e) { return notify ? null : ok(id, text('HATA: ' + clean(e.message, 300), true)); }
}

module.exports = { VERSION, PROTOCOL, TOOLS, handle, call };
