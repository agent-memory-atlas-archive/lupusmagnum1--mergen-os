// Mergen OS - Sessiz Toplantı Eşlikçisi (Silent Meeting Companion + B2B Live Whisper & Objection Radar)
// Bluetooth kulaklık (WASAPI Loopback + Mic) çift kanallı dinleme, hibrit anlık DB/kural + LLM fısıldama,
// Nixy Çentik dinamik kart akışı, tam metin hafıza indeksi ve toplantı sonu To-Do/Takvim/E-posta taslağı.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.join(REPO, 'data');
const VAULT_MEETINGS_DIR = path.join(REPO, 'vault', 'meetings');
const MEETINGS_FILE = path.join(DATA_DIR, 'meetings.json');
const AUDIO_SIDECAR = path.join(REPO, 'sidecars', 'meeting_audio.py');

const ACTION_PATTERNS = [
  /(?:yapalım|yapacağız|yaparım|halledeceğim|halledeceğiz|bakalım|bakarım)/i,
  /(?:hazırlayalım|hazırlayacağım|hazırlarım|oluşturalım|oluşturacağım)/i,
  /(?:gönderelim|göndereceğim|ileteceğim|iletelim|paylaşalım|paylaşacağım)/i,
  /(?:araştıralım|araştıracağım|inceleyelim|inceleyeceğim|analiz\s+edelim)/i,
  /(?:toplantı\s+ayarla|görüşme\s+ayarla|randevu\s+al|schedule\s+a\s+call|follow\s*up)/i,
  /(?:to-do|aksiyon\s+maddesi|görev|ödev|aksiyon|üstleniyorum|will\s+send|send\s+you|share\s+the\s+boq)/i,
  /(?:raporu\s+çıkart|sunumu\s+hazırla|teklif\s+hazırla|proforma|send\s+quote|send\s+catalog)/i,
  /(?:revize\s+et|revize\s+edeceğim|düzenle|güncelle|tamamla)/i
];

const DEFAULT_OBJECTION_RULES = [
  {
    key: 'obj_price',
    pattern: '(?:pahalı|expensive|too\\s+high|discount|indirim|cheaper|price\\s*list|fiyat\\s*listesi|best\\s*price|unit\\s*price)',
    title: '🛡️ İtiraz Radarı · Fiyat / İskonto',
    hint: 'Sabit fiyat listesi paylaşma. Önce BOQ veya proje adetlerini iste; yalnızca Project Price ver. Distributor fiyatı asla dışarı verilmez.',
    severity: 'warn',
    expanded: false
  },
  {
    key: 'obj_incoterm',
    pattern: '\\b(?:cif|fob|ddp|dap|cfr)\\b|(?:kargo|nakliye|shipping\\s*cost|delivery\\s*term|teslim\\s*şart|freight)',
    title: '🛡️ İtiraz Radarı · Teslimat Şartı',
    hint: 'Standart ihracat teslim şartını hatırlat. Nakliye/lojistik alıcı organizasyonu ile ilerler; proforma sonrası koli/ağırlık bilgisi verilebilir.',
    severity: 'warn',
    expanded: false
  },
  {
    key: 'obj_leadtime',
    pattern: '(?:termin|teslim\\s*süresi|lead\\s*time|how\\s*long|stock|stok|ready\\s*to\\s*ship)',
    title: '🛡️ İtiraz Radarı · Termin & Stok',
    hint: 'Kesin termin vermeden önce BOQ adetlerini al; büyük proje adetleri fabrika planlamasıyla teyit edilir.',
    severity: 'info',
    expanded: false
  },
  {
    key: 'obj_budget_deadline',
    pattern: '(?:bütçe|budget|deadline|teslim\\s*tarihi)',
    title: '💡 Bütçe & Teslim Takvimi',
    hint: 'Bütçe ve teslim takvimi netleştirilmeden önce kapsam, proje kalemleri ve öncelik sırası teyit edilmelidir.',
    severity: 'info',
    expanded: false
  }
];

function compileRuleRx(rule) {
  if (!rule) return null;
  if (rule.rx instanceof RegExp) return rule.rx;
  if (typeof rule.pattern === 'string' && rule.pattern.trim()) {
    try { return new RegExp(rule.pattern, 'i'); } catch (_) { return null; }
  }
  return null;
}

function getActiveCompanyForSession(sess) {
  const store = getBizStore();
  if (!store) return null;
  try {
    return (sess && sess.companySlug ? store.getCompany(sess.companySlug) : null) || store.getActiveCompany();
  } catch (_) {
    return null;
  }
}

function isSelfSpeaker(speaker, co) {
  const sp = String(speaker || '').trim().toLowerCase();
  if (!sp) return false;
  if (['ben', 'me', 'host', 'self'].includes(sp)) return true;
  const owner = String((co && co.profile && co.profile.owner_name) || '').trim().toLowerCase();
  if (owner) {
    const first = owner.split(/\s+/)[0];
    if (sp === owner || (first.length >= 3 && sp === first)) return true;
  }
  return false;
}

let activeSession = null;
let audioProc = null;
const recentWhisperKeys = new Map(); // key -> timestamp (60s dedupe)

function emit(event, data) {
  try {
    const safety = require('../core/safety');
    const bus = safety.eventBus();
    if (bus) bus.emit(event, data);
  } catch (_) {}
}

function getBizStore() {
  try {
    const biz = require('../business');
    return biz && biz.store ? biz.store : null;
  } catch (_) {
    return null;
  }
}

function loadAllMeetings() {
  try {
    if (fs.existsSync(MEETINGS_FILE)) {
      const raw = fs.readFileSync(MEETINGS_FILE, 'utf8');
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    }
  } catch (_) {}
  return [];
}

function saveAllMeetings(meetings) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(MEETINGS_FILE, JSON.stringify(meetings, null, 2), 'utf8');
  } catch (_) {}
}

function saveMeetingToDisk(session) {
  if (!session || !session.id) return;
  const list = loadAllMeetings();
  const idx = list.findIndex(m => m.id === session.id);
  if (idx >= 0) list[idx] = session;
  else list.unshift(session);
  saveAllMeetings(list.slice(0, 80));
}

function shouldEmitWhisper(key) {
  const now = Date.now();
  const prev = recentWhisperKeys.get(key) || 0;
  if (now - prev < 60000) return false;
  recentWhisperKeys.set(key, now);
  return true;
}

function pushWhisper(sess, { key, title, hint, context = '', speaker = 'Karşı Taraf', severity = 'info', expanded = false }) {
  if (key && !shouldEmitWhisper(key)) return null;
  const wh = {
    id: 'wh_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex'),
    title,
    hint,
    context: String(context || '').slice(0, 180),
    speaker,
    severity,
    expanded: !!expanded || String(hint || '').length > 140,
    ts: Date.now()
  };
  sess.whispers.push(wh);
  emit('meeting:whisper', { sessionId: sess.id, whisper: wh });
  return wh;
}

function startAudioSidecar(session) {
  stopAudioSidecar();
  if (!fs.existsSync(AUDIO_SIDECAR)) return { started: false, reason: 'sidecar_missing' };
  try {
    const { supervisor } = require('../core/sidecar-supervisor');
    const co = getActiveCompanyForSession(session);
    const speakerName = (co && co.profile && co.profile.owner_name)
      ? String(co.profile.owner_name).trim().split(/\s+/)[0]
      : 'Ben';
    const res = supervisor.start('meeting_audio', {
      script: AUDIO_SIDECAR,
      args: [
        '--url', process.env.MERGEN_URL || 'http://127.0.0.1:3000',
        '--session-id', session.id,
        '--lang', session.language || 'auto',
      ],
      env: { MERGEN_SPEAKER_NAME: speakerName },
      maxRestarts: 3,
      cooldownMs: 3000,
    });
    audioProc = res.started ? { pid: res.pid, managed: true } : null;
    return res;
  } catch (e) {
    return { started: false, reason: e.message };
  }
}

function stopAudioSidecar() {
  try {
    const { supervisor } = require('../core/sidecar-supervisor');
    supervisor.stop('meeting_audio');
  } catch (_) {}
  if (audioProc && !audioProc.managed) {
    try { audioProc.kill('SIGTERM'); } catch (_) {}
  }
  audioProc = null;
}

function startSession({
  title = 'Toplantı',
  language = 'auto',
  mic = 'BT WASAPI Loopback + Mikrofon',
  participants = [],
  accountId = null,
  dealId = null,
  companySlug = '',
  startAudio = false,
} = {}) {
  const id = 'meet_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');
  const now = new Date().toISOString();
  recentWhisperKeys.clear();

  activeSession = {
    id,
    title: String(title || 'Toplantı').slice(0, 100),
    language: String(language || 'auto'),
    mic: String(mic || 'BT WASAPI Loopback + Mikrofon'),
    participants: Array.isArray(participants) ? participants : [],
    accountId: accountId ? Number(accountId) : null,
    dealId: dealId ? Number(dealId) : null,
    companySlug: String(companySlug || ''),
    startedAt: now,
    endedAt: null,
    status: 'recording',
    transcripts: [],
    actions: [],
    whispers: [],
    summary: null,
    vaultPath: null,
    postMeeting: null,
  };

  let audioStatus = { started: false };
  if (startAudio) audioStatus = startAudioSidecar(activeSession);

  saveMeetingToDisk(activeSession);
  emit('meeting:status', { active: true, session: { id, title: activeSession.title, startedAt: now, audio: audioStatus } });
  try { require('../core/db').audit('user', 'meeting:start', activeSession.title, true); } catch (_) {}

  return { ok: true, session: activeSession, audio: audioStatus };
}

function analyzeTranscriptForActions(text, speaker = 'Konuşmacı') {
  const actions = [];
  const clean = String(text || '').trim();
  if (!clean) return actions;

  for (const rx of ACTION_PATTERNS) {
    if (rx.test(clean)) {
      const actId = 'act_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex');
      actions.push({
        id: actId,
        text: clean.slice(0, 220),
        assignedTo: speaker || 'Bilinmeyen',
        status: 'pending',
        applied: false,
        createdAt: new Date().toISOString()
      });
      break;
    }
  }
  return actions;
}

function analyzeTranscriptForWhispers(text, speaker = 'Karşı Taraf', sess = null) {
  const results = [];
  const clean = String(text || '').trim();
  if (!clean) return results;
  const lower = clean.toLowerCase();

  const store = getBizStore();
  const co = getActiveCompanyForSession(sess);
  const prof = (co && co.profile) || {};
  const isSelf = isSelfSpeaker(speaker, co);
  const excl = prof.exclusivity_rules || {};
  const fullExclList = Array.isArray(excl.full) ? excl.full.map(x => String(x).toUpperCase()) : [];
  const fireExclList = Array.isArray(excl.fire) ? excl.fire.map(x => String(x).toUpperCase()) : [];

  // 1. Country Exclusivity Guards (from company.profile.exclusivity_rules.keywords)
  const exclKeywords = Array.isArray(excl.keywords) ? excl.keywords : [];
  for (const rule of exclKeywords) {
    const rx = compileRuleRx(rule);
    if (rx && rx.test(clean)) {
      results.push({ key: rule.key, title: rule.title, hint: rule.hint, severity: rule.severity || 'bad', expanded: Boolean(rule.expanded) });
    }
  }

  // 2. Live Business Hub DB Lookups (Accounts, Deals, SKUs with Project Price ONLY, Certs)
  if (store && co) {
    try {
      const exportTerms = prof.export_terms || 'EXW';
      // 2a. Account / Contact lookup
      const accounts = store.listAccounts(co.id) || [];
      const deals = store.listDeals(co.id) || [];
      for (const acc of accounts) {
        const nameL = String(acc.name || '').toLowerCase();
        if (nameL.length >= 4 && lower.includes(nameL)) {
          const relDeals = deals.filter(d => d.account_id === acc.id);
          const dInfo = relDeals.length
            ? relDeals.map(d => `${d.stage}${d.next_step ? ' · ' + d.next_step : ''}`).join(' | ')
            : 'Açık fırsat yok';
          const cc = String(acc.country || '').toUpperCase();
          const exclNote = fullExclList.includes(cc) ? ' [🚫 TAM MÜNHASIR]' : (fireExclList.includes(cc) ? ' [⚠️ KISMİ MÜNHASIR]' : '');
          results.push({
            key: 'acc_' + acc.id,
            title: `💡 ${acc.name} (${acc.country || '—'})${exclNote}`,
            hint: `${dInfo}${acc.owner_note ? ' · Not: ' + acc.owner_note.slice(0, 110) : ''}`,
            severity: exclNote ? 'warn' : 'info',
            expanded: true,
          });
          if (sess && !sess.accountId) sess.accountId = acc.id;
          break;
        }
      }

      // 2b. SKU / Product lookup — STRICTLY Project Price ONLY (never Distributor!)
      const skuRxStr = prof.sku_regex || '\\b([A-Z]{1,4}-?\\d{3,6}(?:-[A-Z0-9]+)*)\\b';
      let skuMatch = null;
      try { skuMatch = clean.match(new RegExp(skuRxStr, 'i')); } catch (_) {}
      if (skuMatch) {
        const sku = skuMatch[1].toUpperCase();
        const prods = store.listProducts(co.id) || [];
        const prod = prods.find(p => String(p.sku || '').toUpperCase() === sku);
        const prices = (store.listPriceItems(co.id) || []).filter(
          p => String(p.sku || '').toUpperCase() === sku && String(p.tier || 'project') !== 'distributor'
        );
        if (prod || prices.length) {
          const projPrice = prices.sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0))[0];
          const priceStr = projPrice ? `Project Price: $${projPrice.amount} ${projPrice.currency} (${exportTerms})` : 'Fiyat için BOQ iste';
          results.push({
            key: 'sku_' + sku,
            title: `📦 ${sku}${prod && prod.name_en ? ' — ' + prod.name_en : ''}`,
            hint: `${priceStr}${prod && prod.specs && prod.specs.hs_code ? ' · HS: ' + prod.specs.hs_code : ''}`,
            severity: 'info',
            expanded: false,
          });
        }
      }

      // 2c. Certificate status lookup
      if (/\b(?:en\s*54|cpr|iso\s*9001|esl|ce\s*cert|sertifika|certificate)\b/i.test(clean)) {
        const certs = store.listCertificates(co.id) || [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const activeCount = certs.filter(c => !c.valid_to || String(c.valid_to) >= todayIso).length;
        const expiring = certs.filter(c => c.valid_to && String(c.valid_to) < todayIso).map(c => c.standard).slice(0, 3);
        const hint = certs.length
          ? `${activeCount}/${certs.length} belge güncel.${expiring.length ? ' Yenileme sürecinde: ' + expiring.join(', ') + '.' : ''}`
          : 'Kayıtlı sertifika bilgisi Business Hub üzerinden kontrol edilebilir.';
        results.push({
          key: 'cert_radar',
          title: '📜 Sertifika Durumu (Canlı)',
          hint,
          severity: 'info',
          expanded: true,
        });
      }
    } catch (_) {}
  }

  // 3. Objection Radar (only when remote party speaks)
  if (!isSelf) {
    const playbook = (Array.isArray(prof.objection_playbook) && prof.objection_playbook.length)
      ? prof.objection_playbook
      : DEFAULT_OBJECTION_RULES;
    for (const rule of playbook) {
      const rx = compileRuleRx(rule);
      if (rx && rx.test(clean)) {
        results.push({ key: rule.key, title: rule.title, hint: rule.hint, severity: rule.severity || 'info', expanded: Boolean(rule.expanded) });
      }
    }
  }

  return results;
}

// Async LLM tactical whisper for complex customer questions (1-2s, expands notch)
function maybeTriggerAsyncLlmWhisper(sess, clean, speaker) {
  const co = getActiveCompanyForSession(sess);
  if (isSelfSpeaker(speaker, co)) return;
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const looksLikeQuestion = /\?|\b(how|what|why|can you|do you|nedir|nasıl|mümkün mü|olur mu|uyumlu mu|destekliyor mu)\b/i.test(clean);
  if (!looksLikeQuestion || wordCount < 6) return;
  if (!shouldEmitWhisper('llm_' + clean.slice(0, 32).toLowerCase())) return;

  setImmediate(async () => {
    try {
      const llm = require('../core/llm');
      if (!llm || typeof llm.chat !== 'function') return;
      const prof = (co && co.profile) || {};
      const coName = (co && co.name) || 'Firma';
      const coAbout = (co && (co.about_tr || co.about_en)) || '';
      const exportTerms = prof.export_terms || 'EXW';
      const excl = prof.exclusivity_rules || {};
      const fullStr = (Array.isArray(excl.full) && excl.full.length) ? `Tam münhasır ülkeler: ${excl.full.join(', ')}.` : '';
      const fireStr = (Array.isArray(excl.fire) && excl.fire.length) ? `Kısmi münhasır ülkeler: ${excl.fire.join(', ')}.` : '';
      const sys = [
        `Sen ${coName}${coAbout ? ' (' + coAbout.slice(0, 220) + ')' : ''} satış yöneticisi için toplantı sırasında sessiz bilgi fısıldayan taktiksel asistansın.`,
        `Kurallar: Teslimat şartı ${exportTerms}. Asla Distributor fiyatı verme; BOQ olmadan fiyat listesi verme. ${fullStr} ${fireStr}`,
        'Kısa, net, 2-3 cümlelik Türkçe taktiksel yanıt önerisi ver.'
      ].join(' ');
      const r = await llm.chat({
        system: sys,
        messages: [{ role: 'user', content: `Karşı taraf toplantıda şunu sordu: "${clean}"\nAnlık taktiksel fısıldama ver:` }],
        tools: []
      });
      const reply = String((r && r.text) || '').trim();
      if (reply && activeSession && activeSession.id === sess.id) {
        pushWhisper(sess, {
          key: null,
          title: '🤖 Nixy Taktiksel Öneri',
          hint: reply.slice(0, 500),
          context: clean,
          speaker,
          severity: 'info',
          expanded: true,
        });
        saveMeetingToDisk(sess);
      }
    } catch (_) {}
  });
}

function feedTranscript(text, speaker = 'Karşı Taraf', sessionId = null) {
  const sess = (sessionId && activeSession && activeSession.id === sessionId) ? activeSession : activeSession;
  if (!sess || sess.status !== 'recording') {
    return { ok: false, error: 'Aktif bir toplantı kaydı bulunmuyor.', code: 'MEETING_NOT_RECORDING' };
  }

  const clean = String(text || '').trim();
  if (!clean) return { ok: true, count: sess.transcripts.length };

  const transcriptItem = {
    id: 'tr_' + Date.now().toString(36) + '_' + crypto.randomBytes(2).toString('hex'),
    speaker: String(speaker || 'Karşı Taraf').slice(0, 40),
    text: clean,
    ts: Date.now()
  };

  sess.transcripts.push(transcriptItem);
  emit('meeting:transcript', { sessionId: sess.id, transcript: transcriptItem });

  const newActions = analyzeTranscriptForActions(clean, speaker);
  for (const act of newActions) {
    sess.actions.push(act);
    emit('meeting:action', { sessionId: sess.id, action: act });
  }

  const rawWhispers = analyzeTranscriptForWhispers(clean, speaker, sess);
  const newWhispers = [];
  for (const rw of rawWhispers) {
    const pushed = pushWhisper(sess, { ...rw, context: clean, speaker });
    if (pushed) newWhispers.push(pushed);
  }

  // Hybrid engine: if no static rule fired on a complex customer question, ask LLM asynchronously
  if (newWhispers.length === 0) {
    maybeTriggerAsyncLlmWhisper(sess, clean, speaker);
  }

  saveMeetingToDisk(sess);

  return {
    ok: true,
    transcript: transcriptItem,
    newActions,
    newWhispers,
    totalTranscripts: sess.transcripts.length,
    totalActions: sess.actions.length
  };
}

async function feedAudio(audioFilePath, speaker = 'Karşı Taraf', sessionId = null) {
  const sess = (sessionId && activeSession && activeSession.id === sessionId) ? activeSession : activeSession;
  if (!sess || sess.status !== 'recording') {
    return { ok: false, error: 'Aktif bir toplantı kaydı bulunmuyor.', code: 'MEETING_NOT_RECORDING' };
  }

  const quickTools = require('./quick-tools');
  const res = await quickTools.transcribeMedia(audioFilePath, { language: sess.language === 'auto' ? undefined : sess.language });
  if (!res || !res.ok) {
    throw new Error('Ses transkripsiyonu başarısız: ' + ((res && res.error) || 'Bilinmeyen hata'));
  }

  return feedTranscript(res.text || '', speaker, sess.id);
}

function indexFullTranscriptToVault(sess) {
  try {
    fs.mkdirSync(VAULT_MEETINGS_DIR, { recursive: true });
    const dateStr = (sess.startedAt || new Date().toISOString()).slice(0, 10);
    const slug = String(sess.title || 'toplanti').toLowerCase().replace(/[^a-z0-9ğüşöçı]+/gi, '-').replace(/^-|-$/g, '').slice(0, 48) || sess.id;
    const filePath = path.join(VAULT_MEETINGS_DIR, `${dateStr}_${slug}_${sess.id.slice(-4)}.md`);

    const lines = [
      `# ${sess.title}`,
      `- **Tarih:** ${sess.startedAt} → ${sess.endedAt}`,
      `- **Session ID:** ${sess.id}`,
      `- **Özet:** ${sess.summary}`,
      '',
      '## Aksiyon Maddeleri',
      ...(sess.actions.length ? sess.actions.map(a => `- [${a.applied ? 'x' : ' '}] (${a.assignedTo}) ${a.text}`) : ['- (Yok)']),
      '',
      '## Fısıldama Kartları (Nixy)',
      ...(sess.whispers.length ? sess.whispers.map(w => `- **${w.title}**: ${w.hint}`) : ['- (Yok)']),
      '',
      '## Tam Toplantı Dökümü (Transcript)',
      ...(sess.transcripts.length
        ? sess.transcripts.map(t => `- \`${new Date(t.ts).toLocaleTimeString('tr-TR')}\` **${t.speaker}:** ${t.text}`)
        : ['- (Konuşma kaydı yok)']),
      '',
    ];
    fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
    return filePath;
  } catch (_) {
    return null;
  }
}

function runPostMeetingAutomation(sess) {
  const report = { todosAdded: 0, activityLogged: false, draftId: null, vaultPath: null };

  // 1. Save full transcript to searchable Vault
  report.vaultPath = indexFullTranscriptToVault(sess);
  sess.vaultPath = report.vaultPath;

  // 2. Auto-add extracted actions to Mergen To-Do list
  try {
    const dailyTools = require('./daily-tools');
    if (dailyTools && typeof dailyTools.todoAdd === 'function') {
      for (const act of sess.actions.slice(0, 10)) {
        if (!act.applied) {
          dailyTools.todoAdd(`[Toplantı: ${sess.title}] ${act.text}`);
          act.applied = true;
          act.appliedAt = new Date().toISOString();
          report.todosAdded++;
        }
      }
    }
  } catch (_) {}

  // 3. Log meeting summary to Business Hub Activities + Create Follow-up Email Draft (NEVER auto-sent!)
  const store = getBizStore();
  if (store) {
    try {
      const co = getActiveCompanyForSession(sess);
      if (co) {
        const prof = co.profile || {};
        const snippet = sess.transcripts.slice(0, 8).map(t => `${t.speaker}: ${t.text}`).join(' | ').slice(0, 600);
        store.logActivity(co.id, {
          account_id: sess.accountId || undefined,
          deal_id: sess.dealId || undefined,
          kind: 'meeting',
          channel: 'meeting',
          text: `[Live Meeting] ${sess.title} — ${sess.summary}${snippet ? ' · Özet: ' + snippet : ''}`,
        });
        report.activityLogged = true;

        // Create Business Hub Follow-Up Email Draft
        const actionBullets = sess.actions.length
          ? sess.actions.map(a => `- ${a.text}`).join('\n')
          : '- Share requested technical documentation / catalog\n- Review project BOQ / requirements for Project Price quotation';
        const exportLine = prof.export_terms
          ? `All ${co.name} export deliveries are ${prof.export_terms}. Please let us know if you need any additional datasheets or certificates.`
          : 'Please let us know if you need any additional datasheets or certificates.';
        const sigBlock = prof.signature_en || [
          co.name + (co.tagline ? ` — ${co.tagline}` : ''),
          [co.phone_public, co.email_public].filter(Boolean).join(' | '),
        ].filter(Boolean).join('\n');
        const draftBody = [
          'Hello,',
          '',
          `Thank you for our meeting today (${sess.title}). Here is a quick recap of our next steps:`,
          actionBullets,
          '',
          exportLine,
          '',
          'Best regards,',
          sigBlock,
        ].join('\n');

        const draft = store.saveDraft(co.id, {
          account_id: sess.accountId || undefined,
          deal_id: sess.dealId || undefined,
          kind: 'followup',
          channel: 'email',
          lang: sess.language === 'tr' ? 'tr' : 'en',
          subject: `Follow-up: ${sess.title} — ${co.name}`,
          body: draftBody,
          status: 'draft',
        });
        report.draftId = draft && draft.id ? draft.id : null;
      }
    } catch (_) {}
  }

  return report;
}

function stopSession(sessionId = null) {
  stopAudioSidecar();
  const sess = (sessionId && activeSession && activeSession.id === sessionId) ? activeSession : activeSession;
  if (!sess) {
    return { ok: false, error: 'Aktif bir toplantı kaydı bulunmuyor.', code: 'MEETING_NOT_RECORDING' };
  }

  sess.status = 'completed';
  sess.endedAt = new Date().toISOString();

  const actionCount = sess.actions.length;
  const transcriptCount = sess.transcripts.length;
  const whisperCount = sess.whispers.length;
  sess.summary = `Toplantı tamamlandı (${transcriptCount} konuşma parçası, ${whisperCount} fısıldama, ${actionCount} aksiyon).`;

  sess.postMeeting = runPostMeetingAutomation(sess);

  saveMeetingToDisk(sess);
  emit('meeting:status', { active: false, session: { id: sess.id, title: sess.title, endedAt: sess.endedAt, postMeeting: sess.postMeeting } });
  try { require('../core/db').audit('user', 'meeting:stop', sess.title, true); } catch (_) {}

  const finished = sess;
  if (activeSession && activeSession.id === sess.id) {
    activeSession = null;
  }

  return { ok: true, session: finished };
}

function status() {
  return {
    isRecording: !!(activeSession && activeSession.status === 'recording'),
    audioRunning: !!audioProc,
    latestWhisper: activeSession && activeSession.whispers.length ? activeSession.whispers[activeSession.whispers.length - 1] : null,
    session: activeSession ? {
      id: activeSession.id,
      title: activeSession.title,
      startedAt: activeSession.startedAt,
      accountId: activeSession.accountId,
      dealId: activeSession.dealId,
      transcriptsCount: activeSession.transcripts.length,
      actionsCount: activeSession.actions.length,
      whispersCount: activeSession.whispers.length
    } : null
  };
}

function listSessions() {
  return loadAllMeetings();
}

function getSession(id) {
  if (activeSession && activeSession.id === id) return activeSession;
  const list = loadAllMeetings();
  return list.find(m => m.id === id) || null;
}

function searchPastMeetings(query, limit = 5) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(t => t.length >= 2);
  const all = loadAllMeetings();
  const scored = [];
  for (const m of all) {
    const fullText = [
      m.title || '',
      m.summary || '',
      ...(m.transcripts || []).map(t => `${t.speaker}: ${t.text}`),
      ...(m.actions || []).map(a => a.text),
    ].join('\n').toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (fullText.includes(term)) score++;
    }
    if (score > 0) {
      const matchedLines = (m.transcripts || []).filter(t => terms.some(term => String(t.text || '').toLowerCase().includes(term))).slice(0, 4);
      scored.push({ id: m.id, title: m.title, startedAt: m.startedAt, summary: m.summary, vaultPath: m.vaultPath, score, matchedLines });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

function applyAction(sessionId, actionId) {
  const sess = getSession(sessionId);
  if (!sess) return { ok: false, error: 'Toplantı oturumu bulunamadı.' };

  const act = sess.actions.find(a => a.id === actionId);
  if (!act) return { ok: false, error: 'Aksiyon maddesi bulunamadı.' };

  act.applied = true;
  act.appliedAt = new Date().toISOString();

  let todoId = null;
  try {
    const dailyTools = require('./daily-tools');
    if (typeof dailyTools.todoAdd === 'function') {
      const res = dailyTools.todoAdd(`[Toplantı: ${sess.title}] ${act.text}`);
      todoId = res && res.id;
    }
  } catch (_) {}

  saveMeetingToDisk(sess);
  return { ok: true, action: act, todoId };
}

const TOOL = {
  name: 'meeting_companion',
  risk: 'internal',
  description: 'Sessiz Toplantı Eşlikçisi: BT WASAPI çift kanallı dinleme, canlı B2B Bilgi Fısıldama & İtiraz Radarı, geçmiş toplantı dökümü arama (action=start/stop/status/feed/list/search/action_apply).',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['start', 'stop', 'status', 'feed', 'list', 'search', 'action_apply'] },
      title: { type: 'string', description: 'Toplantı başlığı' },
      text: { type: 'string', description: 'Transkribe metin parçası (action=feed) veya arama sorgusu (action=search)' },
      speaker: { type: 'string', description: 'Konuşmacı adı' },
      sessionId: { type: 'string', description: 'Toplantı kimliği' },
      actionId: { type: 'string', description: 'Uygulanacak aksiyon kimliği (action=action_apply)' }
    }
  },
  run: (a = {}) => {
    const act = (a && a.action) || 'status';
    if (act === 'start') return startSession(a);
    if (act === 'stop') return stopSession(a.sessionId);
    if (act === 'feed') return feedTranscript(a.text, a.speaker, a.sessionId);
    if (act === 'list') return { ok: true, meetings: listSessions() };
    if (act === 'search') return { ok: true, matches: searchPastMeetings(a.text || a.query || '') };
    if (act === 'action_apply') return applyAction(a.sessionId, a.actionId);
    return status();
  }
};

module.exports = {
  startSession,
  feedTranscript,
  feedAudio,
  stopSession,
  status,
  listSessions,
  getSession,
  searchPastMeetings,
  applyAction,
  analyzeTranscriptForActions,
  analyzeTranscriptForWhispers,
  TOOL,
  TOOLS: [TOOL]
};
