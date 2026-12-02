// Contextual Mind - redaksiyon. Secret/token/parola/cerez/ozel anahtar hafizaya YAZILMAZ:
// deger tespit edilirse yazma engellenir, guvenlik bulgusu olusturulur (deger saklanmadan).
const S = require('../secret-scanner');
const EXTRA = [
  { id: 'cookie', rx: /\b(cookie|set-cookie|session[_-]?id|sid)\s*[:=]\s*[^\s;]{12,}/i },
  // Turkce harfler (ş, ç...) JS \b ile calismadigi icin Unicode-farkinda sinir; ekler (sifrem, parolam) kabul edilir
  { id: 'password-phrase', rx: /(?<![\p{L}\d])(parola\p{L}*|sifre\p{L}*|şifre\p{L}*|password|passcode|pin)\s*(?::|=|\sis\s|\sdir\s|\sdır\s|\sşu\s)\s*\S{4,}/iu },
  { id: 'iban', rx: /\bTR\d{2}\s?(\d{4}\s?){5}\d{2}\b/i },
];

function inspect(text) {
  const s = String(text || '');
  const findings = S.scanText(s, { allowTestValues: false }).map(f => ({ rule: f.rule, fingerprint: f.fingerprint }));
  for (const e of EXTRA) if (e.rx.test(s)) findings.push({ rule: e.id, fingerprint: '' });
  const redacted = EXTRA.reduce((t, e) => t.replace(new RegExp(e.rx.source, e.rx.flags.includes('g') ? e.rx.flags : e.rx.flags + 'g'), `[REDACTED:${e.id}]`), S.redact(s));
  return { blocked: findings.length > 0, findings, redacted };
}
module.exports = { inspect };
