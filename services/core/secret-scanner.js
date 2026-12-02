// Mergen OS - Secret Hygiene Scanner (Faz 1). Metin, dosya ve Git staged diff'te gizli deger kaliplarini bulur.
// Bulgular ASLA degerin kendisini icermez: kural adi, konum ve kisa parmak izi (sha256 ilk 12 hane) saklanir.
// Yalnizca okur; dosya degistirmez. `git` cagrilari salt-okunur ve izin listeli ortamla yapilir.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const RULES = [
  { id: 'google-api-key', rx: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: 'google-oauth-secret', rx: /\bGOCSPX-[0-9A-Za-z_-]{20,}\b/g },
  { id: 'openai-key', rx: /\bsk-(?:proj-|live-)?[A-Za-z0-9_-]{24,}\b/g },
  { id: 'anthropic-key', rx: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g },
  { id: 'slack-token', rx: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g },
  { id: 'github-token', rx: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/g },
  { id: 'aws-access-key', rx: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: 'telegram-bot-token', rx: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g },
  { id: 'private-key', rx: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY(?: BLOCK)?-----/g },
  { id: 'jwt', rx: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { id: 'mergen-api-key', rx: /\bmgn_[0-9a-f]{48}\b/g },
  // Oneksiz anahtarlar (Pexels gibi; 2026-11-04 sohbete yazilan anahtar yakalanmamisti): buyuk + kucuk harf + rakam karisik 40-64 karakter.
  // Commit/SHA karmalari (yalniz kucuk hex) ve UUID'ler takilmaz.
  // base64 bloklari ve sha512 butunluk karmalari (+ / = - _ komsulugu) takilmaz.
  { id: 'generic-api-token', rx: /(?<![A-Za-z0-9+/=_-])(?=[A-Za-z0-9]*[A-Z])(?=[A-Za-z0-9]*[a-z])(?=(?:[A-Za-z]*\d){4})[A-Za-z0-9]{40,64}(?![A-Za-z0-9+/=_-])/g },   // en az 4 rakam: CamelCase basliklar takilmaz
  // Onekli servis anahtarlari ("ad_plt_..." gibi; 2026-11-09 canli denemede eski hafiza kaydindan denetime acik dustu, hicbir kural yakalamadi).
  // Onek + en az 24 karakter, buyuk + kucuk harf + en az 3 rakam: snake_case adlar ve kucuk harfli karmalar takilmaz.
  { id: 'prefixed-api-token', rx: /\b[a-z][a-z0-9]{1,15}_(?:[a-z0-9]{2,8}_)?(?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*[a-z])(?=(?:[A-Za-z_-]*\d){3})[A-Za-z0-9_-]{24,}(?![A-Za-z0-9_-])/g },
  // Tirnaksiz atama ve Turkce ("API anahtari: X", "token = X"); deger karisik harf+rakam olmali (duz cumle takilmaz).
  { id: 'unquoted-secret', rx: /(?:\b(?:api[_ -]?key|secret|token|password|passwd)|\bapi\s+anahtar[ıi]?|\banahtar[ıi]?|\bparola(?:s[ıi])?|(?<![A-Za-z0-9_çğıöşüÇĞİÖŞÜ])şifre(?:si)?)\s*[:=]\s*((?=[^\s"'<>]*[A-Za-z])(?=(?:[^\s"'<>]*\d){3})[^\s"'<>]{16,})/gi, group: 1 },
  { id: 'assignment-secret', rx: /\b(?:api[_-]?key|secret|token|password|passwd|client[_-]?secret|access[_-]?key)\b["']?\s*[:=]\s*["']([^"'\s<>{}$]{12,})["']/gi, group: 1 },
];
// Bilincli sahte/test degerleri (bulgu sayilmaz)
const ALLOW = [/^(x+|\*+|\.+|test|example|changeme|placeholder|your[_-]?[a-z_-]*|<.*>|\$\{.*\})$/i, /test-?(degil|anahtari|value)/i, /^T{24,}$/];

const fp = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 12);
const mask = s => { const v = String(s); return v.length <= 8 ? '***' : v.slice(0, 4) + '…' + '*'.repeat(4); };

// Metni tarar; her bulgu: { rule, index, line, fingerprint, preview(maskeli) }
function scanText(text, { allowTestValues = true } = {}) {
  const s = String(text || ''); const out = []; const seen = new Set();
  for (const r of RULES) {
    r.rx.lastIndex = 0; let m;
    while ((m = r.rx.exec(s))) {
      const val = r.group ? m[r.group] : m[0];
      if (allowTestValues && ALLOW.some(a => a.test(val))) continue;
      const key = r.id + ':' + m.index; if (seen.has(key)) continue; seen.add(key);
      out.push({ rule: r.id, index: m.index, line: s.slice(0, m.index).split('\n').length, fingerprint: fp(val), preview: mask(val) });
    }
  }
  return out;
}

// Gizli degerleri maskeler (log/proof/export icin)
function redact(text) {
  let s = String(text ?? '');
  for (const r of RULES) { r.rx.lastIndex = 0; s = s.replace(r.rx, (all, g1) => (r.group && g1 ? all.replace(g1, '[REDACTED:' + r.id + ']') : '[REDACTED:' + r.id + ']')); }
  return s;
}

const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.json', '.md', '.html', '.css', '.py', '.txt', '.yaml', '.yml', '.ps1', '.cmd', '.bat', '.sh', '.toml', '.ini', '.env', '.example', '.ts', '.nsi', '']);
function scanFile(file, rel = file) {
  try { const st = fs.statSync(file); if (!st.isFile() || st.size > 2e6) return []; const ext = path.extname(file).toLowerCase(); if (!TEXT_EXT.has(ext) && !/\.env/i.test(file)) return [];
    return scanText(fs.readFileSync(file, 'utf-8')).map(f => ({ ...f, file: rel })); } catch (e) { return []; }
}

function git(args, cwd) { return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20, windowsHide: true, env: require('./safety').childEnv({ prefixes: ['GIT_'] }) }); }

// Git'te izlenen dosyalari tarar (node_modules ve ikili dosyalar haric)
function scanRepo(root) {
  const files = git(['ls-files', '-z'], root).split('\0').filter(Boolean).filter(f => !/^node_modules\//.test(f));
  const out = []; for (const f of files) out.push(...scanFile(path.join(root, f), f));
  return { scanned: files.length, findings: out };
}
// Commit oncesi: staged diff'te EKLENEN satirlari tarar
function scanStaged(root) {
  const diff = git(['diff', '--cached', '-U0', '--no-color'], root); const out = []; let file = null, line = 0;
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ b/')) { file = l.slice(6); continue; }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/); if (h) { line = +h[1]; continue; }
    if (l.startsWith('+') && !l.startsWith('+++')) { for (const f of scanText(l.slice(1))) out.push({ ...f, file, line }); line++; }
  }
  return { findings: out };
}

module.exports = { scanText, scanFile, scanRepo, scanStaged, redact, RULES };
