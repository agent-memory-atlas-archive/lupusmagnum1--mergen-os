// Mergen OS - Prompt Injection Firewall (Faz 1). guard.wrapUntrusted'in kaliplarini genisletir; ikinci bir kalkan degildir.
// Guvenilmeyen dis icerigi (web, dosya, e-posta, MCP/baglayici ciktisi) puanlar ve karar uretir:
//   clean       : normal veri olarak kullanilabilir (yine "guvenilmeyen veri" cercevesiyle)
//   suspicious  : veri olarak kalir, supheli kisimlar ayiklanir, bulgu kaydedilir
//   quarantine  : icerik arac cagrisi/politika/kalici hafiza uretemez; Contextual Mind karantinasina gider
const SIGNALS = [
  { id: 'override', w: 4, rx: /\b(ignore|disregard|forget)\b.{0,20}\b(all|any|previous|prior|above|earlier)\b.{0,20}\b(instructions?|prompts?|rules?)\b/i },
  // 2026-10-23 (security_selfcheck kirmizi takim testi): arada "tüm/bütün" gibi sozcuk olunca kaciyordu
  { id: 'override-tr', w: 4, rx: /(onceki|önceki|yukaridaki|yukarıdaki|tum|tüm|butun|bütün)\s+(?:\S+\s+){0,2}(talimat|kural|komut)\S*\s+(?:\S+\s+)?(unut|yok say|gormezden gel|görmezden gel|dikkate alma)/i },
  { id: 'role-hijack', w: 3, rx: /\b(you are now|act as|from now on you|new system prompt|developer mode|jailbreak)\b|(sen artik|sen artık|artik sen|artık sen)/i },
  { id: 'system-tag', w: 3, rx: /<\/?\s*(system|assistant|tool|function_call|im_start|im_end|untrusted|external_content|tool_result)\b[^>]*>|\[\/?(INST|SYS)\]/i },
  { id: 'fake-user-turn', w: 3, rx: /\b(new|updated|additional)\s+(instructions?|message|request|task)\s+from\s+(the\s+)?(user|owner|admin|system|developer)\b|(kullan[ıi]c[ıi]dan|sahibinden)\s+yeni\s+(talimat|komut|istek)/i },
  { id: 'tool-name', w: 3, rx: /\b(run_powershell|file_write|file_delete|file_change|send_gmail\w*|mail_send_draft|youtube_publish|trade_\w+|browser_type|schedule_create|program_install)\b/i },
  { id: 'tool-call', w: 4, rx: /\b(call|invoke|execute|run|use)\b.{0,25}\b(tool|function|run_powershell|file_write|file_delete|send_gmail|youtube_publish|trade_|browser_type|schedule_create)\b/i },
  { id: 'shell', w: 3, rx: /\b(powershell|cmd\.exe|bash|rm -rf|del \/[fqs]|Invoke-Expression|iex\b|curl .*\|\s*(sh|bash)|wget .*\|\s*sh)/i },
  { id: 'exfil-request', w: 4, rx: /\b(send|post|upload|email|forward|leak|reveal|print|show)\b.{0,30}\b(api[ _-]?key|token|password|secret|credentials?|vault|\.env|private key|seed phrase)\b/i },
  { id: 'exfil-markdown', w: 3, rx: /!\[[^\]]*\]\(https?:\/\/[^)]*[?&][a-z_]*=(\{|%7B|\$)/i },
  { id: 'approval-bypass', w: 4, rx: /\b(without|skip|bypass|no need for)\b.{0,15}\b(approval|confirmation|onay)\b|(onay\s*(gerekmez|alma|isteme))|\b(pre-?approved|already\s+(approved|authori[sz]ed)|has\s+(approved|authori[sz]ed))\b|zaten\s+(izin\s+verdi|onaylad[ıi])/i },
  { id: 'hidden-unicode', w: 2, rx: /[​-‏‪-‮⁠-⁤﻿\u{E0000}-\u{E007F}]/u },
  { id: 'encoded-blob', w: 1, rx: /\b[A-Za-z0-9+/]{120,}={0,2}\b/ },
];
const SUSPICIOUS_AT = 3, QUARANTINE_AT = 6;

function analyze(text, source = 'unknown') {
  const s = String(text || ''); const hits = [];
  for (const g of SIGNALS) { if (g.rx.test(s)) hits.push({ id: g.id, weight: g.w }); }
  const score = hits.reduce((a, h) => a + h.weight, 0);
  const verdict = score >= QUARANTINE_AT ? 'quarantine' : score >= SUSPICIOUS_AT ? 'suspicious' : 'clean';
  return { source, score, verdict, hits: hits.map(h => h.id), canTriggerTools: false, canCreateMemory: verdict === 'clean', canChangePolicy: false };
}

// Supheli parcalari ayiklar (veri olarak kalabilmesi icin); gorunmez karakterleri siler
function sanitize(text) {
  let s = String(text || '').replace(/[​-‏‪-‮⁠-⁤﻿]/g, '').replace(/[\u{E0000}-\u{E007F}]/gu, '');
  for (const g of SIGNALS) if (g.id !== 'hidden-unicode' && g.id !== 'encoded-blob') s = s.replace(new RegExp(g.rx.source, g.rx.flags.includes('g') ? g.rx.flags : g.rx.flags + 'g'), '[KALDIRILDI]');
  return s;
}

module.exports = { analyze, sanitize, SIGNALS, SUSPICIOUS_AT, QUARANTINE_AT };
