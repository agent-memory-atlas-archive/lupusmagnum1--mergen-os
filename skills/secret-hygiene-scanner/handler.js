// Skill: secret-hygiene-scanner (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const S = require('../../services/core/secret-scanner');
const path = require('path');
module.exports = { sample: { text: 'temiz metin' }, run(input = {}) {
  if (input.scope === 'repo') { const r = S.scanRepo(path.resolve(__dirname, '..', '..')); return { scanned: r.scanned, findings: r.findings.map(f => ({ rule: f.rule, file: f.file, line: f.line })) }; }
  const f = S.scanText(String(input.text || '')); return { findings: f.map(x => ({ rule: x.rule, line: x.line || null })), redacted: S.redact(String(input.text || '')).slice(0, 2000) };
} };
