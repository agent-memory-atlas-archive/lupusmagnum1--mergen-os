'use strict';
// Mergen OS - Is turune gore uc durumlu izinler (action-permissions/1; docs/AYARLAR-SADELESTIRME-PLANI.md A3).
// Onay isteyen araclar on civari anlasilir is turune toplanir; her tur icin yalniz uc durum: Izin ver / Bana sor / Engelle.
// Yeni izin sistemi DEGILDIR, mevcut ikisinin ustunde tek gorunumdur:
//   Izin ver  -> standing-approvals.grant (yalniz kalici izne acik araclar; gunluk tavanli; geri alinamaz turler acilmaz)
//   Bana sor  -> varsayilan onay kuyrugu (kalici izinler geri alinir, engel kalkar)
//   Engelle   -> guard anayasasindaki mevcut 'block_tool' kurali (araç hic calismaz; agent ve crew zaten denetler)
// Guvenlik duzlemi araclari (kill switch, anayasa, anahtar) hicbir ture girmez ve buradan degismez.
// Yalniz kullanici yerel HUD'dan degistirir; ajanin cagirabilecegi bir arac YOKTUR.

const VERSION = 'action-permissions/1';
const SOURCE = 'permissions';

// J5: Tek esleme kaynagi — katman kodlarinin (K0-K4) sade kullanici dili karsiliklari. Davranisi DEGISTIRMEZ.
const PLAIN_LABELS = Object.freeze({
  K0: Object.freeze({ tr: 'Serbest', en: 'Free' }),
  K1: Object.freeze({ tr: 'Oturum izni', en: 'Session permission' }),
  K2: Object.freeze({ tr: 'Kalıcı izin', en: 'Standing permission' }),
  K3: Object.freeze({ tr: 'Her seferinde sor', en: 'Ask every time' }),
  K4: Object.freeze({ tr: 'Asla', en: 'Never' }),
});
function plainLabel(tier, lang = 'tr') {
  const row = PLAIN_LABELS[String(tier || '').toUpperCase()];
  if (!row) return '';
  return row[lang] || row.en || row.tr;
}

// Sira onemlidir: bir arac ilk eslesen ture girer
const CATEGORIES = [
  { id: 'send', label: { tr: 'Gönderme, yanıt ve yayın', en: 'Sending, replies and publishing' }, help: { tr: 'E-posta, DM, yorum yanıtı, video yayını, ürün yayını', en: 'Email, DMs, comment replies, video and product publishing' },
    match: n => /publish|_reply|_dm|send|engage_|youtube_purpose/.test(n) },
  { id: 'delete', label: { tr: 'Silme', en: 'Deleting' }, help: { tr: 'Dosya silme (Geri Dönüşüm Kutusu), hafızadan kalıcı silme', en: 'Deleting files (Recycle Bin), purging memory' },
    match: n => /delete|purge/.test(n) },
  { id: 'files', label: { tr: 'Dosya yazma ve değiştirme', en: 'Writing and changing files' }, help: { tr: 'Yedekli dosya yazma, düzenleme, ofis belgesi oluşturma', en: 'Writing and editing files with backup, creating office documents' },
    match: n => /^file_|pcuse_apply_edit|office_create|retention_quarantine/.test(n) },
  { id: 'apps', label: { tr: 'Uygulamalarda tıklama ve yazma', en: 'Clicking and typing in apps' }, help: { tr: 'Uygulama oturumu, masaüstü ve tarayıcıda tıklama/yazma', en: 'App sessions, clicking and typing on the desktop and in the browser' },
    match: n => /^ui_|^desktop_|^browser_|pcuse_browser/.test(n) },
  { id: 'screen', label: { tr: 'Ekran görüntüsü (eski yol ve bulut)', en: 'Screenshots (legacy path and cloud)' }, help: { tr: 'Eski ekran görüntüsü aracı ve görüntüyü buluta gönderme. Yerel ekran okuma (ekranıma bak, daire çizip sor) zaten onaysızdır.', en: 'The legacy screenshot tool and sending the image to the cloud. Local screen reading (look at my screen, circle to ask) already needs no approval.' },
    match: n => /screenshot|screen_look/.test(n) },
  { id: 'media', label: { tr: 'Görsel ve video üretimi', en: 'Images and video' }, help: { tr: 'Görsel üretme/düzenleme, sosyal kart, video kurgu ve render', en: 'Generating/editing images, social cards, video editing and rendering' },
    match: n => /^image_|social_visual|^video_/.test(n) },
  { id: 'programs', label: { tr: 'Program kurma ve kaldırma', en: 'Installing and removing programs' }, help: { tr: 'winget ile kurma/kaldırma, sözleşme kabulü', en: 'Installing/removing with winget, accepting agreements' },
    match: n => /^program_/.test(n) },
  { id: 'system', label: { tr: 'Komut, kod ve sistem', en: 'Commands, code and system' }, help: { tr: 'PowerShell, kendi kodunu geliştirme, güncelleme, yedekten dönme', en: 'PowerShell, self-improvement, updates, restoring backups' },
    match: n => /powershell|^self_|mergen_code|update_apply|backup_restore|quarantine_restore|^skill_|ops_/.test(n) },
  { id: 'accounts', label: { tr: 'Hesap ve bağlantılar', en: 'Accounts and connections' }, help: { tr: 'YouTube bağlama, bağlantı kimlik bilgilerini karantinaya alma', en: 'Connecting YouTube, quarantining connection credentials' },
    match: n => /_connect$|integration_/.test(n) },
  { id: 'money', label: { tr: 'Para ve işlem', en: 'Money and trading' }, help: { tr: 'Deneme işlemleri ve ayarları (canlı işlem asla)', en: 'Paper trading and its settings (never live trading)' },
    match: n => /^trade_/.test(n) },
  { id: 'other', label: { tr: 'Diğer', en: 'Other' }, help: { tr: 'Yukarıdakilere girmeyen onaylı işler', en: 'Approved work that fits none of the above' }, match: () => true },
];
const byId = id => CATEGORIES.find(c => c.id === id) || null;
const categoryOf = name => CATEGORIES.find(c => c.match(name)).id;

const SA = () => require('./standing-approvals');
function blockedTools() {
  require('./guard'); const { db } = require('./db'); const out = new Map();   // guard anayasa tablosunu olusturur
  try { for (const r of db.prepare("SELECT id, param FROM constitution WHERE active=1 AND kind='block_tool'").all()) { let p = {}; try { p = JSON.parse(r.param || '{}'); } catch (e) {} if (p.tool) out.set(p.tool, { id: r.id, mine: p.source === SOURCE }); } } catch (e) {}
  return out;
}

// Gorunum: her tur icin durum ve sayilar. Durum: herhangi bir arac engelliyse 'block'; kalici izne acik araclarin hepsi izinliyse 'allow'; yoksa 'ask'
function list(lang = 'tr') {
  const rows = SA().list().filter(r => r.reason !== 'SAFETY_PLANE'); const blocked = blockedTools();
  return CATEGORIES.map(c => {
    const tools = rows.filter(r => categoryOf(r.tool) === c.id); if (!tools.length) return null;
    const grantable = tools.filter(r => r.grantable), granted = grantable.filter(r => r.enabled), nBlocked = tools.filter(r => blocked.has(r.tool)).length;
    const state = nBlocked > 0 ? 'block' : grantable.length > 0 && granted.length === grantable.length ? 'allow' : 'ask';
    return { id: c.id, label: c.label[lang] || c.label.en, help: c.help[lang] || c.help.en, state, canAllow: grantable.length > 0,
      total: tools.length, grantable: grantable.length, alwaysAsk: tools.length - grantable.length, blocked: nBlocked, partial: nBlocked > 0 && nBlocked < tools.length,
      tools: tools.map(r => ({ tool: r.tool, grantable: r.grantable, enabled: r.enabled, blocked: blocked.has(r.tool), irreversible: r.irreversible })) };
  }).filter(Boolean);
}

function set(id, state) {
  const c = byId(id); if (!c) throw Object.assign(new Error('UNKNOWN_CATEGORY'), { code: 'UNKNOWN_CATEGORY' });
  if (!['allow', 'ask', 'block'].includes(state)) throw Object.assign(new Error('INVALID_STATE'), { code: 'INVALID_STATE' });
  const G = require('./guard'); const { db, audit } = require('./db');
  const tools = SA().list().filter(r => r.reason !== 'SAFETY_PLANE' && categoryOf(r.tool) === id); const blocked = blockedTools();
  if (state === 'allow' && !tools.some(r => r.grantable)) throw Object.assign(new Error('NOT_ALLOWABLE'), { code: 'NOT_ALLOWABLE' });   // geri alinamaz tur: en fazla Bana sor
  // once engelleri kaldir (yalniz bu sayfanin koydugu kurallar; kullanicinin elle yazdigi anayasa kurali dokunulmaz)
  for (const r of tools) { const b = blocked.get(r.tool); if (b && b.mine && state !== 'block') G.removeRule(b.id); }
  if (state === 'block') {
    for (const r of tools) { if (r.enabled) SA().revoke(r.tool);
      if (!blocked.has(r.tool)) db.prepare("INSERT INTO constitution(rule, kind, param) VALUES (?, 'block_tool', ?)").run(`İzinler: "${c.label.tr}" engellendi (${r.tool})`, JSON.stringify({ tool: r.tool, source: SOURCE, category: id })); }
  } else if (state === 'ask') { for (const r of tools) if (r.enabled) SA().revoke(r.tool); }
  else { for (const r of tools) if (r.grantable && !r.enabled) SA().grant(r.tool, {}); }   // varsayilan gunluk tavan; geri alinamaz turler zaten grantable degil
  audit('user', 'permissions:category', `${id} -> ${state}`);
  return list().find(x => x.id === id) || { id, state };
}

module.exports = { VERSION, CATEGORIES, PLAIN_LABELS, plainLabel, categoryOf, list, set, blockedTools };
