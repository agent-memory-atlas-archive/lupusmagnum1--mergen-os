// Mergen OS - Gelisim gecmisi (dev_history, 2026-11-04, kullanici: "gunluk kayitlardan neler yapildigini dikkatlice tarasin ve
// hikayelestirerek uzun video uretsin"). Yerel, salt-okunur, LLM'siz: git commit gecmisi haftalara bolunur, kullanici kararlari
// docs/SESSION-HANDOFF.md §1'den, donum noktalari docs/IMPLEMENTATION-STATUS.md basliklarindan alinir. Cikti gizli deger
// suzgecinden gecer. Neden ayri arac: belgeler ~600 KB, 850+ commit; hicbir model tek file_read ile tarayamaz.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT } = require('../core/paths');

const MAX = 24000;
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const read = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } };
const weekOf = d => { const t = new Date(d + 'T00:00:00Z'); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day); return t.toISOString().slice(0, 10); };

function gitLog(root = ROOT) {
  try {
    const out = execFileSync('git', ['log', '--reverse', '--no-merges', '--date=short', '--format=%ad|%s'], { cwd: root, encoding: 'utf8', timeout: 15000, maxBuffer: 16e6, windowsHide: true });
    return out.split('\n').filter(Boolean).map(l => { const i = l.indexOf('|'); return { date: l.slice(0, i), subject: l.slice(i + 1) }; });
  } catch (e) { return []; }
}

// Haftalik ozet: once yeni ozellik (feat), sonra duzeltme; hafta basina en cok perWeek satir
function commitsByWeek(commits, perWeek = 10) {
  const weeks = new Map();
  for (const c of commits) { const w = weekOf(c.date); if (!weeks.has(w)) weeks.set(w, []); weeks.get(w).push(c); }
  const lines = [];
  for (const [w, cs] of weeks) {
    const rank = s => (/^feat/i.test(s) ? 0 : /^fix/i.test(s) ? 1 : 2);
    const pick = cs.slice().sort((a, b) => rank(a.subject) - rank(b.subject)).slice(0, perWeek);
    lines.push(`### ${w} haftasi (${cs.length} commit; ${cs.filter(c => /^feat/i.test(c.subject)).length} yeni ozellik, ${cs.filter(c => /^fix/i.test(c.subject)).length} duzeltme)`);
    for (const c of pick) lines.push(`- ${c.date}: ${clip(c.subject, 140)}`);
  }
  return lines;
}

function decisions(text = read('docs/SESSION-HANDOFF.md')) {
  const s1 = text.split(/\n## 1\./)[1] || ''; const body = s1.split(/\n## 2\./)[0];
  return body.split('\n').filter(l => /^- \*\*\(/.test(l)).map(l => '- ' + clip(l.replace(/^- /, '').replace(/\*\*/g, ''), 260));
}

function milestones(text = read('docs/IMPLEMENTATION-STATUS.md')) {
  return text.split('\n').filter(l => /^#{2,3} /.test(l) && /20\d\d-\d\d-\d\d|Faz|Phase/i.test(l)).map(l => '- ' + clip(l.replace(/^#+\s*/, ''), 160));
}

function build({ part = 'all', root = ROOT } = {}) {
  const commits = gitLog(root);
  const first = commits[0], last = commits[commits.length - 1];
  const head = [`# Mergen OS gelisim gecmisi (yerel kayitlardan, LLM'siz)`,
    commits.length ? `Ilk commit ${first.date}, son commit ${last.date}; toplam ${commits.length} commit; ${commits.filter(c => /^feat/i.test(c.subject)).length} yeni ozellik, ${commits.filter(c => /^fix/i.test(c.subject)).length} duzeltme.` : 'Git gecmisi okunamadi.'];
  const sec = [];
  if (part === 'all' || part === 'decisions') { const d = decisions(); if (d.length) sec.push('## Kullanici kararlari (en yeni once)', ...d.slice(0, 60)); }
  if (part === 'all' || part === 'milestones') { const m = milestones(); if (m.length) sec.push('## Donum noktalari (uygulama durumu basliklari)', ...m.slice(0, 50)); }
  if (part === 'all' || part === 'commits') sec.push('## Haftalik commit ozeti', ...commitsByWeek(commits, part === 'commits' ? 14 : 8));
  let text = [...head, ...sec].join('\n');
  try { text = require('../core/secret-scanner').redact(text); } catch (e) {}
  const truncated = text.length > MAX;
  return { text: truncated ? text.slice(0, MAX) + '\n…(kisaltildi; part ile parca parca iste: decisions | milestones | commits)' : text, commits: commits.length, truncated };
}

module.exports = { build, commitsByWeek, decisions, milestones, weekOf };
