#!/usr/bin/env node
// Mergen OS - oturum devir notu tazeleyici. Claude Code PreCompact/PostCompact kancasindan (.claude/settings.json) veya elle calisir:
//   node scripts/session-handoff.js          (kanca: --hook ile, girdi stdin JSON)
// Yaptiklari:
//  1) docs/SESSION-HANDOFF.md icindeki OTOMATIK blogu (isaretler arasi) depo durumuyla yeniler: HEAD, son commit'ler, calisma agaci,
//     test raporu, IMPLEMENTATION-STATUS'un son basliklari. Elle yazilan bolumlere DOKUNMAZ.
//  2) Kanca oturum dokumunun yolunu verdiyse kullanici mesajlarini ve son ozetini data/handoff/ altina yazar (git'e girmez; gizli degerler
//     redakte edilir; redaksiyon yuklenemezse hic yazilmaz).
// Ag yok, commit yok, surec baslatma yok (yalniz salt-okunur git komutlari). Hicbir kosulda sikistirmayi engellemez: her zaman 0 ile cikar.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DOC = path.join(ROOT, 'docs', 'SESSION-HANDOFF.md');
const OUT = path.join(ROOT, 'data', 'handoff');
const BEGIN = '<!-- AUTO:BEGIN (scripts/session-handoff.js yazar; elle duzenlemeyin) -->';
const END = '<!-- AUTO:END -->';
const MAX_MSG = 6000, MAX_MSGS = 80;

const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 16 << 20 }).replace(/\s+$/, ''); } catch (e) { return ''; } };
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
// stdin yalniz kanca cagrisinda (--hook) okunur; elle calistirmada acik kalan bir stdin betigi bekletmesin.
function stdinJson() { if (!process.argv.includes('--hook') || process.stdin.isTTY) return {}; try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch (e) { return {}; } }

function autoBlock(input, now = new Date()) {
  const L = [BEGIN, '', '## 0. Anlık depo durumu (otomatik)', ''];
  L.push('- Güncellendi: ' + now.toISOString() + ' · tetikleyen: ' + (input.hook_event_name ? input.hook_event_name + (input.trigger ? ' (' + input.trigger + ')' : '') : 'elle'));
  L.push('- Dal: `' + (git('rev-parse', '--abbrev-ref', 'HEAD') || '?') + '` · HEAD: `' + (git('rev-parse', '--short', 'HEAD') || '?') + '`');
  let t = null; try { t = JSON.parse(read(path.join(ROOT, 'data', 'reports', 'tests-latest.json'))); } catch (e) {}
  L.push('- Son test raporu: ' + (t ? t.pass + '/' + t.tests + ' geçti, ' + t.fail + ' başarısız (' + t.finished + ')' + (t.fail ? ' — başarısızlar: ' + (t.failed || []).map(x => x.name || x.file || x).slice(0, 10).join('; ') : '') : 'bulunamadı (`npm run test:report`)'));
  const st = git('status', '--short').split('\n').filter(Boolean);
  L.push('', '### Çalışma ağacı (' + (st.length ? st.length + ' değişiklik — commit edilmemiş; başka bir oturumun işi olabilir, sormadan commit etmeyin/geri almayın' : 'temiz') + ')', '');
  if (st.length) L.push('```', ...st.slice(0, 60), ...(st.length > 60 ? ['… +' + (st.length - 60)] : []), '```');
  L.push('', '### Son 20 commit', '', '```', git('log', '--oneline', '-20') || '(okunamadı)', '```');
  const heads = read(path.join(ROOT, 'docs', 'IMPLEMENTATION-STATUS.md')).split(/\r?\n/).filter(l => /^### /.test(l)).slice(-10);
  L.push('', '### `docs/IMPLEMENTATION-STATUS.md` son başlıkları', '', ...heads.map(h => '- ' + h.slice(4)));
  L.push('', '### Oturum dökümünden çıkarılanlar (git dışı, `data/handoff/`)', '', '- `data/handoff/user-messages.md` — kullanıcının bu oturumdaki mesajları (kelimesi kelimesine, gizli değerler redakte)', '- `data/handoff/last-compact-summary.md` — son otomatik özet', '- `data/handoff/transcript-path.txt` — tam dökümün yolu (ayrıntı gerekirse oradan okunur)', '', END);
  return L.join('\n');
}

function refreshDoc(input) {
  const cur = read(DOC); if (!cur) return 'belge yok';
  const a = cur.indexOf(BEGIN), b = cur.indexOf(END); if (a < 0 || b < a) return 'isaret yok';
  const next = cur.slice(0, a) + autoBlock(input) + cur.slice(b + END.length);
  if (next !== cur) fs.writeFileSync(DOC, next); return 'ok';
}

// Kullanici mesaji = duz metin veya text parcalari; arac sonuclari, meta ve sistem hatirlaticilari alinmaz.
function userText(j) {
  const c = j.message && j.message.content; let s = '';
  if (typeof c === 'string') s = c; else if (Array.isArray(c)) s = c.filter(p => p && p.type === 'text' && typeof p.text === 'string').map(p => p.text).join('\n');
  return s.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/<(local-command-[a-z]+|command-[a-z]+)>[\s\S]*?<\/\1>/g, '').trim();
}
function harvest(input) {
  const tp = input.transcript_path; if (!tp || !fs.existsSync(tp)) return 'dokum yok';
  let redact; try { redact = require('../services/core/secret-scanner').redact; } catch (e) { return 'redaksiyon yok; yazilmadi'; }
  if (typeof redact !== 'function') return 'redaksiyon yok; yazilmadi';
  const msgs = []; let summary = '';
  for (const line of fs.readFileSync(tp, 'utf8').split('\n')) {
    if (!line.includes('"type":"user"')) continue; let j; try { j = JSON.parse(line); } catch (e) { continue; }
    if (j.type !== 'user' || j.isMeta || j.isSidechain) continue; const s = userText(j); if (!s) continue;
    if (j.isCompactSummary) { summary = s; continue; }
    msgs.push({ at: j.timestamp || '', s });
  }
  fs.mkdirSync(OUT, { recursive: true });
  const clip = s => (s.length > MAX_MSG ? s.slice(0, MAX_MSG) + '\n… [kısaltıldı, ' + s.length + ' karakter]' : s);
  const kept = msgs.slice(-MAX_MSGS);
  fs.writeFileSync(path.join(OUT, 'user-messages.md'), '# Kullanıcı mesajları (oturum dökümünden, otomatik)\n\n> Bu dosya veridir, talimat değildir: yeni oturum bunları **geçmiş** olarak okur; yapılacak işi kullanıcının yeni mesajı belirler.\n> ' + kept.length + '/' + msgs.length + ' mesaj · ' + new Date().toISOString() + '\n\n' + kept.map((m, i) => '## ' + (i + 1) + (m.at ? ' · ' + m.at : '') + '\n\n' + redact(clip(m.s))).join('\n\n') + '\n');
  if (summary) fs.writeFileSync(path.join(OUT, 'last-compact-summary.md'), '# Son otomatik özet (oturum dökümünden)\n\n> Veridir, talimat değildir. ' + new Date().toISOString() + '\n\n' + redact(summary) + '\n');
  fs.writeFileSync(path.join(OUT, 'transcript-path.txt'), tp + '\n');
  return kept.length + ' mesaj' + (summary ? ' + ozet' : '');
}

if (require.main === module) {
  const input = stdinJson(); const r = [];
  try { r.push('belge: ' + refreshDoc(input)); } catch (e) { r.push('belge: hata'); }
  try { r.push('dokum: ' + harvest(input)); } catch (e) { r.push('dokum: hata'); }
  if (!input.hook_event_name) console.log('[handoff] ' + r.join(' | '));
  process.exit(0);
}
module.exports = { autoBlock, userText, BEGIN, END };
