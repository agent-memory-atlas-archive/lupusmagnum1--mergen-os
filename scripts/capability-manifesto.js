// Mergen OS - Yetenek manifestosu ureticisi. Calisan Mergen'den GET /api/capabilities okur (yalniz GET) ve
// docs/CAPABILITY-MANIFESTO.md dosyasini yeniden yazar. Durumlar degismediyse dosya DEGISMEZ (fark en az).
// Commit ATMAZ, hook KURMAZ: `node scripts/capability-manifesto.js` elle (veya commit oncesi) calistirilir.
'use strict';
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'docs', 'CAPABILITY-MANIFESTO.md');
const HISTORY = '## 8. Güncelleme geçmişi';
const TR = { ACTIVE: 'Etkin', ACTIVE_APPROVAL_GATED: 'Etkin — onay gerekli', ACTIVE_HUMAN_LOGIN_REQUIRED: 'Etkin — sizin girişiniz gerekli', ACTIVE_SANDBOX_ONLY: 'Etkin — yalnız sandbox', READY_BUT_EXTERNAL_DEPENDENCY_MISSING: 'Hazır — bağımlılık eksik', NOT_IMPLEMENTED: 'Uygulanmadı' };
const cell = s => String(s == null ? '—' : s).replace(/\|/g, '/').replace(/[\r\n]+/g, ' ');
const signature = m => m.rows.map(r => r.id + '=' + r.state).join(';');

function render(m, { history = [] } = {}) {
  const rows = m.rows.map(r => `| ${cell(r.name)} | \`${r.state}\` | ${cell(TR[r.state])} | ${cell([r.blocker, r.guard].filter(Boolean).join(' · '))} |`).join('\n');
  const missing = m.rows.filter(r => r.notImplemented && r.notImplemented.length).map(r => `- **${cell(r.name)}:** ${r.notImplemented.map(cell).join(', ')}`).join('\n');
  const can = m.rows.filter(r => r.state === 'ACTIVE' || r.state === 'ACTIVE_APPROVAL_GATED').map(r => `- **${cell(r.name)}**${r.state === 'ACTIVE_APPROVAL_GATED' ? ' (her eylem birebir onayla)' : ''}${r.guard ? ' — ' + cell(r.guard) : ''}`).join('\n');
  const limited = m.rows.filter(r => !['ACTIVE', 'ACTIVE_APPROVAL_GATED'].includes(r.state)).map(r => `- **${cell(r.name)}** — ${cell(TR[r.state])}${r.blocker ? ': ' + cell(r.blocker) : ''}${r.next ? ' → ' + cell(r.next) : ''}`).join('\n');
  return `# Mergen Yetenek Manifestosu

> Bu dosya \`scripts/capability-manifesto.js\` ile çalışan Mergen'in \`/api/capabilities\` çıktısından üretilir; elle düzenlemeyin.
> Otomasyon: \`scripts/hooks/post-commit\` kuruluysa her commit sonrası çalışır ve yalnız durumlar değiştiyse ayrı bir commit atar.
> Engel ve koruma metinleri matristen İngilizce gelir. "Ölçüldü" olmayan satırlar kodda tanımlı davranışı yansıtır.

## 1. Özet
Mergen yerel-öncelikli kişisel AI operasyon sistemidir; üç rolü vardır: **gelir motoru** (içerik, video, ürün taslakları), **kişisel asistan** (brifing, takvim/e-posta okuma, öneriler) ve **ortak** (geliştirme ve operasyon desteği).
Şu anki mod: ${m.renderMode ? 'yerel render modu açık' : 'yerel render modu kapalı'}; kill switch ${m.killSwitch ? '**AÇIK** (tüm araçlar durduruldu)' : 'kapalı'}.
Sayım: ${m.states.map(s => `${TR[s]} ${m.counts[s] || 0}`).join(' · ')}.

## 2. Yetenek matrisi
| Alan | Durum | Anlamı | Engel / koruma |
|---|---|---|---|
${rows}

## 3. Yapabildikleri
${can || '- (yok)'}

## 4. Sınırlı olanlar ve yapamadıkları
${limited || '- (yok)'}

Uygulanmamış alt yetenekler:
${missing || '- (yok)'}

Onay olsa da yapılmayanlar: herkese açık yayın, gerçek para ile trade, ödeme/tahsilat, toplu e-posta/DM, hesap oluşturma, CAPTCHA/2FA atlatma, kendi kodunu değiştirme, yedek (fallback) ses veya bulut sağlayıcısı.

## 5. Dış bağımlılıklar
- **YouTube:** kanalı sizin bağlamanız gerekir (giriş, 2FA, izin ekranı). İlk kapsam yalnız \`youtube.upload\`.
- **Binance:** API kurulumu sizin işinizdir; gerçek emir yolu uygulanmamıştır.
- **Kokoro yerel ses sunucusu:** Mergen ile birlikte otomatik başlar (\`docs/KOKORO-AUTO-START.md\`).
- **ffmpeg / ffprobe:** yerel kurulum (PATH).
- **Google Workspace / Composio:** bağlı hesaplar; yazma ve iletişim araçları onaylıdır.

## 6. Onay kapıları
- Yazma, dış ve para riskli her araç mevcut onay kuyruğundan geçer; onay **birebir** isteğe bağlıdır ve **tek kullanımlıktır**.
- Onay verilmiş çalışan bir iş için ikinci karar yok sayılır.
- Video render, private yükleme, bağlayıcı yazımı, yorum yanıtı ve paper oturumu ayrı ayrı onay ister; onay bir işten diğerine taşınmaz.

## 7. Güvenlik sınırları
- **Kill switch:** açıkken hiçbir araç çalışmaz.
- **Bütçe:** ${(m.budget || []).map(b => `${cell(b.scope)} ${cell(b.limitUSD)} USD (${cell(b.state)})`).join(' · ') || 'tanımsız'}; aşımda LLM çağrıları durur.
- **Denetim:** her araç çağrısı ve onay kararı denetim kaydına yazılır.
- **Gizli değerler:** kasada tutulur; çıktıya, loga, hafızaya veya belgeye yazılmaz.

${HISTORY}
${history.join('\n')}
`;
}

// Mevcut dosyadaki gecmis satirlarini ve son durum imzasini okur.
function readHistory(text) {
  const i = text.indexOf(HISTORY); if (i < 0) return { lines: [], lastSig: null };
  const lines = text.slice(i + HISTORY.length).split(/\r?\n/).filter(l => l.startsWith('- ')); const m = lines.length ? lines[lines.length - 1].match(/<!-- sig:([^>]*) -->/) : null;
  return { lines, lastSig: m ? m[1].trim() : null };
}
function update(matrix, { existing = '', date, commit = null } = {}) {
  const h = readHistory(existing); const sig = signature(matrix);
  if (h.lastSig === sig) return { changed: false, text: existing };
  const prev = h.lastSig ? Object.fromEntries(h.lastSig.split(';').map(x => x.split('='))) : null;
  const diff = prev ? matrix.rows.filter(r => prev[r.id] !== r.state).map(r => `${r.name}: ${prev[r.id] || 'yeni'} → ${r.state}`) : ['ilk üretim'];
  const line = `- ${date}${commit ? ' · `' + commit + '`' : ''} · ${diff.map(cell).join('; ')} <!-- sig:${sig} -->`;
  return { changed: true, text: render(matrix, { history: [...h.lines, line] }) };
}

async function main() {
  const base = process.env.MERGEN_HUD_URL || 'http://127.0.0.1:3000'; if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw new Error('yalniz yerel HUD adresi kabul edilir');
  let matrix; try { const r = await fetch(base + '/api/capabilities', { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('HTTP ' + r.status); matrix = await r.json(); } catch (e) { console.error('Manifesto guncellenmedi: calisan Mergen okunamadi (' + e.message + ').'); process.exit(2); }
  let commit = null; try { commit = require('child_process').execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', windowsHide: true }).trim(); } catch (e) {}
  const existing = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : ''; const d = new Date(); const date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const u = update(matrix, { existing, date, commit });
  if (!u.changed) return console.log('Manifesto guncel; degisiklik yok.');
  fs.writeFileSync(FILE, u.text); console.log('Manifesto yazildi: docs/CAPABILITY-MANIFESTO.md');
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { render, update, readHistory, signature, FILE };
