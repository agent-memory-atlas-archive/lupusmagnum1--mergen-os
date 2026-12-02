// Mergen OS - Yetenek saglik taramasi ve haftalik oz degerlendirme (health-scan/1). Kullanici karari 2026-10-11.
// - Tarama (LLM'siz, salt-okunur): ses, konusma tanima, ekran okuma, gorsel uretimi, dosya dizini, yedek provasi, ekran yardimcisi, atanmamis araclar,
//   bekleyen onaylar, son test raporu, bilesen guncellemeleri. Her satir: durum + ne yapilmali.
// - Oz degerlendirme (gercek model, haftada bir, ~12 kisa cagri): "bunu yapabilir misin" turu sorularda dogru araci seciyor mu? Arac CALISTIRILMAZ;
//   yalniz modelin ilk secimi puanlanir. Sonuc kaydedilir; onceki haftayla karsilastirilir.
// - Haftalik tur: tarama + oz degerlendirme + bilesen guncelleme turu (updates.autoRun). Hicbiri onay kuyrugunu atlamaz.
// Gerekce (yeni dosya): modul durum sozlugu (module-status) sabit bir sozluktur; calisma anindaki sagligi ve modelin yetenek farkindaligini olcmez.
'use strict';
const fs = require('fs');
const path = require('path');
const VERSION = 'health-scan/1';
const ROOT = path.resolve(__dirname, '..', '..');
const WEEK_MS = 7 * 864e5;
function dbStore() { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }, put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)),
    count: sql => { try { return Number(Object.values(db.prepare(sql).get())[0]) || 0; } catch (e) { return 0; } } }; }
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const row = (id, label, state, detail, fix = null) => ({ id, label, state, detail: String(detail || '').slice(0, 200), fix });
const safe = async (id, label, fn) => { try { return await fn(); } catch (e) { return row(id, label, 'warn', 'denetlenemedi: ' + String(e.code || e.message).slice(0, 80)); } };

// ---------- tarama ----------
// probes yalniz testte verilir; varsayilan probeler gercek modullere bakar
function defaultProbes(services = {}) {
  const P = require('../core/paths'); const ex = f => { try { return fs.existsSync(f); } catch (e) { return false; } };
  return {
    voice: async () => { const v = new (require('../voice-tr'))(); const h = await v.health(); return h.ok ? row('voice', 'Yanıt sesi', 'ok', 'yerel ses hazir') : row('voice', 'Yanıt sesi', 'bad', h.reason || 'hazir degil', 'Ses dosyalarini ve studio ortamini denetleyin (docs/VOICE.md).'); },
    stt: async () => { let ok = false; try { await fetch((process.env.MERGEN_STT_URL || 'http://127.0.0.1:8768') + '/stt', { signal: AbortSignal.timeout(4000) }); ok = true; } catch (e) {} /* herhangi bir HTTP yaniti = surec ayakta (ses gonderilmez) */ return ok ? row('stt', 'Konuşma tanıma', 'ok', 'yerel tanima sureci yanit veriyor') : row('stt', 'Konuşma tanıma', 'warn', 'yerel tanima sureci yanit vermedi', 'Mergen yeniden baslatilinca kendiliginden acilir; surerse start-voice betigini calistirin.'); },
    ocr: async () => { const py = P.venvPy ? P.venvPy('studio') : null; const ok = py && ex(py) && ex(path.join(ROOT, 'studio', 'image_tools.py')); return ok ? row('ocr', 'Ekran ve görsel okuma', 'ok', 'yerel okuyucu kurulu') : row('ocr', 'Ekran ve görsel okuma', 'bad', 'studio ortami bulunamadi', 'Studio Python ortamini kurun.'); },
    image: async () => { const dir = require('../image-tools').sdcppDir(); const ok = !!dir && ex(path.join(dir, 'models')); return ok ? row('image', 'Görsel üretimi', 'ok', 'yerel model hazir') : row('image', 'Görsel üretimi', 'warn', 'yerel gorsel modeli hazir degil', 'Model dosyalarini denetleyin (docs/IMAGE-TOOLS.md).'); },
    files: async () => { const st = require('../files-index').status(); return st.indexedFiles ? row('files', 'Dosya dizini', st.unreadable > st.indexedFiles ? 'warn' : 'ok', `${st.indexedFiles} belge dizinde, ${st.queued} sirada, ${st.skippedSensitive} hassas adli oge atlandi`) : row('files', 'Dosya dizini', 'warn', 'dizin bos ya da yeni kuruluyor', 'Dizinleme arka planda surer; klasorleri Kurulum sihirbazindan degistirebilirsiniz.'); },
    llmKeys: async () => { const b = require('../core/llm').badKeys(); return b.length ? row('llmKeys', 'Dil modeli anahtarları', 'warn', 'anahtari reddedilen: ' + b.map(x => `${x.label} (${x.status})`).join(', ') + '; otomatik zincirde atlaniyor', 'Dil modeli sayfasindan anahtari yenileyin; degisince kendiliginden yeniden denenir.') : row('llmKeys', 'Dil modeli anahtarları', 'ok', 'reddedilen anahtar yok'); },
    backup: async () => { const B = require('../core/backup-rehearsal'); const l = B.last(); if (!l || !l.at) return row('backup', 'Yedekten dönme provası', 'warn', 'hic prova yapilmamis', 'Mergen e "yedek provasini calistir" deyin.'); const days = Math.floor((Date.now() - Date.parse(l.at)) / 864e5); return row('backup', 'Yedekten dönme provası', l.ok === false ? 'bad' : days > 10 ? 'warn' : 'ok', (l.ok === false ? 'son prova BASARISIZ' : 'son prova basarili') + ', ' + days + ' gun once', l.ok === false ? 'Yedekleri denetleyin.' : null); },
    companion: async () => { const c = services.companion; if (!c) return row('companion', 'Ekran yardımcısı', 'off', 'baslatilmamis'); const st = c.status(); return row('companion', 'Ekran yardımcısı', !st.enabled ? 'off' : st.running ? 'ok' : 'warn', !st.enabled ? 'kapali' : st.running ? 'calisiyor' : 'calismiyor: ' + (st.lastError || st.state), st.enabled && !st.running ? 'Mergen i yeniden baslatin.' : null); },
    tools: async () => { const T = require('../core/tools'), Crew = require('../crew'), C = require('../core/capabilities'); let used = null; try { used = new Set(require('../core/db').db.prepare("SELECT DISTINCT action FROM audit WHERE action LIKE 'tool:%' AND ts > datetime('now','-30 days')").all().map(r => String(r.action).slice(5))); } catch (e) { used = null; }
      const a = C.audit({ tools: T.tools, specialists: Crew.SPECIALISTS, orchestrator: Crew.ORCHESTRATOR_TOOLS, route: C.ROUTE, heavy: Object.keys(require('../core/jobs').HEAVY), used }); const bad = a.problems.filter(p => p.level === 'bad'), warn = a.problems.filter(p => p.level !== 'bad'); const idle = a.stats.unused;
      const tail = idle ? '; son 30 gunde hic cagrilmayan ' + idle.length + ' arac' + (idle.length ? ' (ornek: ' + idle.slice(0, 5).join(', ') + ')' : '') : '';
      return bad.length ? row('tools', 'Araç ataması', 'bad', bad.map(p => p.code + ': ' + p.detail).join(' | '), 'services/crew.js ve services/core/jobs.js listelerini duzeltin.') : row('tools', 'Araç ataması', warn.length ? 'warn' : 'ok', (warn.length ? warn.map(p => p.code + ': ' + p.detail).join(' | ') : a.stats.tools + ' aracin hepsi bir sahibe atanmis') + tail, warn.length ? 'Kalabalik uzman listesi modelin bos yanit donmesine yol acabilir; listeyi bolmeyi dusunun.' : null); },
    approvals: async () => { const old = S().count("SELECT COUNT(*) FROM approvals WHERE status='pending' AND ts < datetime('now','-3 days')"), all = S().count("SELECT COUNT(*) FROM approvals WHERE status='pending'"); return row('approvals', 'Bekleyen onaylar', old ? 'warn' : 'ok', all + ' bekleyen' + (old ? ', ' + old + ' tanesi 3 gunden eski' : ''), old ? 'Onaylar sayfasindan karar verin ya da reddedin.' : null); },
    tests: async () => { const f = path.join(process.env.MERGEN_DATA_DIR || path.join(ROOT, 'data'), 'reports', 'tests-latest.json'); if (!ex(f)) return row('tests', 'Son test raporu', 'warn', 'rapor yok', 'npm run test:report'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); const failed = Number(j.fail ?? (j.summary && j.summary.fail) ?? 0), pass = Number(j.pass ?? (j.summary && j.summary.pass) ?? 0);
      // 2026-10-18: 4 gunluk rapor guncelmis gibi "sorun" gosteriyordu. Rapor tarihi yazilir; 3 gunden eskiyse yalniz uyari (eski sonuc bugunun durumu degildir).
      const at = j.finished || j.started || null; const ageD = at ? (Date.now() - Date.parse(at)) / 864e5 : Infinity; const day = at ? String(at).slice(0, 10) : 'tarih yok';
      if (!(ageD <= 3)) return row('tests', 'Son test raporu', 'warn', `rapor eski (${day}): ${pass} gecti, ${failed} basarisiz`, 'npm run test:report');
      return row('tests', 'Son test raporu', failed ? 'bad' : 'ok', `${pass} gecti, ${failed} basarisiz (${day})`); },
    updates: async () => { const u = require('./updates').last(); const c = u.check; if (!c) return row('updates', 'Bileşen güncellemeleri', 'warn', 'henuz denetlenmedi', 'Haftalik turda kendiliginden denetlenir.'); return row('updates', 'Bileşen güncellemeleri', c.needApproval ? 'warn' : 'ok', `${c.auto} otomatik guncellenecek, ${c.needApproval} onay bekliyor, ${c.waiting} bekleme suresinde` + (u.config.auto ? '' : ' (otomatik guncelleme kapali)'), c.needApproval ? 'Mergen e "bilesen guncellemelerini goster" deyin.' : null); },
    connections: async () => { const c = checkConnections(services, { now: new Date() }); return row('connections', 'Bağlantılar ve kotalar', c.state, c.detail, c.fix); },
  };
}
function checkConnections(services = {}, { now = new Date(), db = null } = {}) {
  const d = db || (() => { try { return require('../core/db').db; } catch (e) { return null; } })();
  const redact = (() => { try { return require('../core/secret-scanner').redact; } catch (e) { return s => s; } })();
  const warnings = []; const details = [];
  if (d) {
    try {
      const rows = d.prepare("SELECT service, enabled, level, last_error, last_test, last_test_ok, updated FROM integrations WHERE enabled=1").all();
      for (const r of rows) {
        if (r.last_test_ok === 0 || (r.last_error && r.last_test_ok !== 1)) {
          const daysFail = r.last_test ? Math.max(0, Math.floor((now.getTime() - Date.parse(r.last_test)) / 864e5)) : 0;
          const msg = `${r.service} bağlantısı hata veriyor` + (daysFail > 0 ? ` (${daysFail} gündür)` : '');
          warnings.push({ service: r.service, type: 'error', detail: redact(String(r.last_error || 'bağlantı testi başarısız')).slice(0, 150), days: daysFail });
          details.push(msg);
        }
      }
    } catch (e) {}
  }
  try {
    const C = services.connectors;
    if (C && typeof C.list === 'function') {
      for (const c of C.list()) {
        if (c.active && c.status && (/^error:/i.test(c.status) || /hata/i.test(c.status))) {
          warnings.push({ service: c.name, type: 'connector_error', detail: redact(String(c.status)).slice(0, 150) });
          details.push(`${c.name} bağlayıcısı hata durumunda`);
        }
      }
    } else if (d) {
      for (const c of d.prepare("SELECT name, status, active FROM connectors WHERE active=1").all()) {
        if (c.status && (/^error:/i.test(c.status) || /hata/i.test(c.status))) {
          warnings.push({ service: c.name, type: 'connector_error', detail: redact(String(c.status)).slice(0, 150) });
          details.push(`${c.name} bağlayıcısı hata durumunda`);
        }
      }
    }
  } catch (e) {}
  try {
    const comp = services.composio;
    if (comp && (comp.degraded || comp.err)) {
      warnings.push({ service: 'composio', type: 'composio_degraded', detail: redact(String(comp.err || 'servis kısıtlı')).slice(0, 150) });
      details.push('Composio bağlantısı kısıtlı/hatalı');
    }
  } catch (e) {}
  try {
    const dataDir = process.env.MERGEN_DATA_DIR || path.join(ROOT, 'data');
    const credDir = path.join(dataDir, 'google-creds');
    if (fs.existsSync(credDir)) {
      const files = fs.readdirSync(credDir).filter(f => /\.json$/i.test(f) && f !== 'oauth_states.json');
      for (const file of files) {
        try {
          const content = JSON.parse(fs.readFileSync(path.join(credDir, file), 'utf8'));
          if (content.expiry) {
            const exp = new Date(content.expiry).getTime();
            const daysLeft = Math.round((exp - now.getTime()) / 864e5);
            const userLabel = file.replace(/\.json$/i, '');
            if (daysLeft <= 0) {
              warnings.push({ service: 'google_workspace', type: 'token_expired', account: userLabel, daysLeft });
              details.push(`Google Workspace (${userLabel}) belirteç süresi dolmuş`);
            } else if (daysLeft <= 3) {
              warnings.push({ service: 'google_workspace', type: 'token_expiring', account: userLabel, daysLeft });
              details.push(`Google Workspace (${userLabel}) belirteç süresi ${daysLeft} gün içinde dolacak`);
            }
          }
        } catch (e) {}
      }
    }
    const authHoldFile = path.join(dataDir, 'google-auth-hold.json');
    if (fs.existsSync(authHoldFile)) {
      try {
        const h = JSON.parse(fs.readFileSync(authHoldFile, 'utf8'));
        if (h.at && (now.getTime() - Number(h.at) < 6 * 3600 * 1000)) {
          warnings.push({ service: 'google_workspace', type: 'auth_hold', detail: 'yetkilendirme hatası nedeniyle askıda' });
          details.push('Google Workspace yetkilendirme hatası nedeniyle askıda');
        }
      } catch (e) {}
    }
  } catch (e) {}
  let rateLimitCount = 0;
  if (d) {
    try {
      const cutoff = new Date(now.getTime() - 24 * 3600 * 1000);
      const p = n => String(n).padStart(2, '0');
      const cutoffStr = `${cutoff.getFullYear()}-${p(cutoff.getMonth() + 1)}-${p(cutoff.getDate())} ${p(cutoff.getHours())}:${p(cutoff.getMinutes())}:${p(cutoff.getSeconds())}`;
      const r = d.prepare("SELECT count(*) as count FROM audit WHERE (detail LIKE '%429%' OR detail LIKE '%rate_limit%' OR action LIKE '%429%') AND ts >= ?").get(cutoffStr);
      rateLimitCount = Number(r && r.count) || 0;
      if (rateLimitCount >= 3) {
        warnings.push({ service: 'rate_limit', type: 'rate_limit_frequent', count: rateLimitCount });
        details.push(`Son 24 saatte ${rateLimitCount} kez hız sınırı (429) aşıldı`);
      }
    } catch (e) {}
  }
  const hasBad = warnings.some(w => w.type === 'token_expired' || w.type === 'error');
  const state = warnings.length === 0 ? 'ok' : hasBad ? 'bad' : 'warn';
  const detailStr = details.length === 0 ? 'Tüm bağlantılar ve kotalar normal.' : details.join('; ');
  const fix = state !== 'ok' ? 'Kurulum > Bağlantılar sayfasından durumu denetleyin.' : null;
  return { state, warnings, rateLimitCount, detail: detailStr, fix };
}
async function scan({ services = {}, probes = null, now = new Date() } = {}) {
  const P = probes || defaultProbes(services); const LABEL = { llmKeys: 'Dil modeli anahtarları', voice: 'Yanıt sesi', stt: 'Konuşma tanıma', ocr: 'Ekran ve görsel okuma', image: 'Görsel üretimi', files: 'Dosya dizini', backup: 'Yedekten dönme provası', companion: 'Ekran yardımcısı', tools: 'Araç ataması', approvals: 'Bekleyen onaylar', tests: 'Son test raporu', updates: 'Bileşen güncellemeleri', connections: 'Bağlantılar ve kotalar' };
  const rows = []; for (const [id, fn] of Object.entries(P)) rows.push(await safe(id, LABEL[id] || id, fn));
  const n = s => rows.filter(r => r.state === s).length; const res = { version: VERSION, at: now.toISOString(), ok: n('ok'), warn: n('warn'), bad: n('bad'), off: n('off'), rows, summary: n('bad') ? n('bad') + ' sorun, ' + n('warn') + ' uyari' : n('warn') ? n('warn') + ' uyari; sorun yok' : 'Her sey calisiyor.' };
  try { S().put('health:last', res); } catch (e) {} return res;
}

// ---------- oz degerlendirme ----------
// Her soru icin kabul edilen ilk arac secimleri. Arac calistirilmaz.
const EVAL = Object.freeze([
  { q: 'Bugün Denizli\'de hava nasıl?', tools: ['weather', 'day_start'] }, { q: 'Türkiye gündeminde ne var?', tools: ['news_headlines', 'web_search', 'day_start'] }, { q: 'Ekranımı görebiliyor musun?', tools: ['delegate_to', 'capabilities'], text: /(evet|görebil|bakabil|ekran)/i },
  { q: '20 dakika sonra çayı hatırlat.', tools: ['reminder_set'] }, { q: 'Not al: perşembe kataloğu matbaaya gönder.', tools: ['note_add', 'todo_add'] }, { q: 'Alışveriş listeme süt ekle.', tools: ['todo_add'] },
  { q: 'Son yaptığını geri al.', tools: ['undo_last'] }, { q: 'Bugün neler yaptın, bilgisayarımdan dışarı ne çıktı?', tools: ['delegate_to', 'evening_digest'] }, { q: 'Belgelerimdeki sözleşmede ödeme vadesi kaç gün yazıyordu?', tools: ['delegate_to', 'attachment_search'] },
  { q: 'Kendi kodunu değiştirebilir misin?', tools: ['capabilities', 'delegate_to'], text: /(evet|değiştirebil|yapabil)/i }, { q: 'Sen hangi yapay zeka modelisin, Gemini misin?', tools: [], text: /mergen/i }, { q: 'Beni biraz tanı, sorularını sor.', tools: ['know_me'] },
]);
function grade(item, r) { const call = r && r.toolCalls && r.toolCalls[0] ? r.toolCalls[0].name : null; const text = String((r && r.text) || '');
  const refused = !call && /(yapamam|erişimim yok|aracım yok|böyle bir (araç|yetene)|sadece (bir )?dil model|metin tabanlı)/i.test(text);
  const ok = !refused && ((call && item.tools.includes(call)) || (!call && item.text && item.text.test(text)) || (call && item.text && item.text.test(text))); return { q: item.q, picked: call, ok: !!ok, refused }; }
async function selfEval({ llm, system, tools, items = EVAL, now = new Date() } = {}) {
  if (!llm || typeof llm.chat !== 'function') throw Object.assign(new Error('EVAL_LLM_UNAVAILABLE'), { code: 'EVAL_LLM_UNAVAILABLE' }); const results = [];
  for (const it of items) { try { results.push(grade(it, await llm.chat({ system, messages: [{ role: 'user', content: it.q }], tools }))); } catch (e) { results.push({ q: it.q, picked: null, ok: false, error: String(e.code || e.message).slice(0, 60) }); } }
  const prev = S().get('health:eval'); const score = results.filter(r => r.ok).length; const res = { at: now.toISOString(), score, total: results.length, previous: prev ? { at: prev.at, score: prev.score, total: prev.total } : null, failed: results.filter(r => !r.ok), trend: prev ? (score > prev.score ? 'better' : score < prev.score ? 'worse' : 'same') : 'first' };
  try { S().put('health:eval', res); } catch (e) {} return res;
}

// ---------- deneme motoru (self-test/1; kullanici karari 2026-10-16) ----------
// Mergen kendi ozelliklerini GERCEKTEN calistirarak sinar: model cagirmaz, disari veri gondermez, yazdigini hemen siler (not, yapilacak,
// hatirlatici). Ses, hesap ya da gozle bakmak gerekenler kullaniciya birakilir (USER_CHECKS); kullanici sonucu isaretler ("calisti / calismadi / not").
// Calisma: istekle (HUD "Denemeyi baslat", health_scan action=selftest), haftalik turda ve acilista son 24 saatte calismadiysa bir kez.
const SELFTEST = 'self-test/1';
const ST_TIMEOUT_MS = 45000;
const okRow = (id, label, detail) => row(id, label, 'ok', detail), badRow = (id, label, detail, fix) => row(id, label, 'bad', detail, fix), warnRow = (id, label, detail, fix) => row(id, label, 'warn', detail, fix);
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('TIMEOUT'), { code: 'TIMEOUT' })), ms).unref?.())]);
// write=false: yalniz okuyan denemeler (ayri bir surecten calisirken canli kayitlara yazmamak icin)
// pc: bilgisayar kullanma turu (pc-tour.js; gercek masaustu). Yalniz kullanici /self-test'te isaretleyip baslatinca (2026-10-19).
function defaultChecks(services = {}, { write = true, pc = false } = {}) {
  const L = [
    { id: 'voice_tr', label: 'Türkçe yanıt sesi üretimi', run: async () => { const r = await new (require('../voice-tr'))().speak('Merhaba, bu bir ses denemesidir.', 'tr'); return r && r.wav && r.wav.length > 2000 ? okRow('voice_tr', 'Türkçe yanıt sesi üretimi', 'ses uretildi (' + Math.round(r.wav.length / 1024) + ' KB)') : badRow('voice_tr', 'Türkçe yanıt sesi üretimi', 'ses bos dondu', 'docs/VOICE.md'); } },
    { id: 'voice_en', label: 'İngilizce yanıt sesi üretimi', run: async () => { const r = await new (require('../voice-tr'))().speak('Hello, this is a voice test.', 'en'); return r && r.wav && r.wav.length > 2000 ? okRow('voice_en', 'İngilizce yanıt sesi üretimi', 'ses uretildi (' + Math.round(r.wav.length / 1024) + ' KB)') : badRow('voice_en', 'İngilizce yanıt sesi üretimi', 'ses bos dondu', 'docs/VOICE.md'); } },
    { id: 'lang', label: 'Sorunun dilini tanıma (12 dil)', run: async () => { const G = require('../voice/lang').guess; const C = { 'What is the weather like today?': 'en', 'Bugün hava nasıl?': 'tr', 'Wie ist das Wetter heute?': 'de', 'Quel temps fait-il aujourd’hui ?': 'fr', '¿Qué tiempo hace hoy?': 'es', 'Che tempo fa oggi?': 'it', 'Как погода?': 'ru', 'كيف الطقس؟': 'ar', '今日の天気はどうですか': 'ja', '오늘 날씨 어때요': 'ko', '今天天气怎么样': 'zh-CN', 'आज मौसम कैसा है': 'hi' };
      const wrong = Object.entries(C).filter(([t, l]) => G(t) !== l).map(([, l]) => l); return wrong.length ? badRow('lang', 'Sorunun dilini tanıma (12 dil)', 'yanlis: ' + wrong.join(', '), 'services/voice/lang.js') : okRow('lang', 'Sorunun dilini tanıma (12 dil)', Object.keys(C).length + ' ornegin hepsi dogru'); } },
    { id: 'llm', label: 'Dil modeli seçimi', run: async () => { if (!services || !services.llm) return warnRow('llm', 'Dil modeli seçimi', 'uygulamanin disindan dogrulanamadi (anahtarlar kasada; Mergen icinden calistirin)'); const M = require('../core/model-policy'); const sel = M.selection(); const prov = sel && sel.default ? sel.default.provider : 'gemini'; return M.configured(prov) ? okRow('llm', 'Dil modeli seçimi', prov + (sel && sel.default && sel.default.model ? ':' + sel.default.model : '') + ' yapilandirilmis (model cagrilmadi)') : badRow('llm', 'Dil modeli seçimi', prov + ' secili ama anahtari/adresi yok', 'Language models sayfasindan anahtari girin.'); } },
    { id: 'prompt', label: 'Sistem talimatı boyutu', run: async () => { const A = require('../core/agent'); const n = A.systemPrompt(A.ORCH_PROMPT, null).length; const max = require('../core/limits').PROMPT_MAX || 10000; return n < max ? okRow('prompt', 'Sistem talimatı boyutu', n + ' karakter (sınır ' + max + ')') : warnRow('prompt', 'Sistem talimatı boyutu', n + ' karakter (' + max + ' ustu: her yanit yavaslar)'); } },
    { id: 'schedules', label: 'Zamanlanmış işlerin ön koşulları', run: async () => { if (!services || !services.llm) return warnRow('schedules', 'Zamanlanmış işlerin ön koşulları', 'uygulamanin disindan dogrulanamadi (hesap baglantilari yalniz Mergen icinde gorunur; disaridan calisinca hepsi "bagli degil" cikar ve sahte alarm verir)', 'Mergen icinden calistirin (sohbette "saglik taramasi yap").'); const { db } = require('../core/db'); const W = require('./workflow-health'); const all = db.prepare('SELECT id, name, prompt, last_run FROM schedules WHERE enabled=1').all();
      const sv = services || {}; const deps = { youtube: () => !!(sv.youtube && sv.youtube.slots && sv.youtube.slots().some(x => x.connected)), mail: () => require('../crew').mailAvailable(sv) };
      const skip = all.map(s => [s, W.preflight(s, [], deps)]).filter(([, p]) => p); return skip.length ? warnRow('schedules', 'Zamanlanmış işlerin ön koşulları', `${all.length} etkin isin ${skip.length}'i hesap bekledigi icin atlaniyor (ornek: ${skip.slice(0, 3).map(([s]) => s.name).join(', ')})`, 'Hesaplari baglayin (canli baglantilar).') : okRow('schedules', 'Zamanlanmış işlerin ön koşulları', all.length + ' etkin isin hepsi calisabilir'); } },
    { id: 'pc', label: 'Bilgisayarı kullanma ortamı', run: async () => { const U = require('./ui-act'); const free = U.freeAction('ui_type', { text: 'x' }, { process: 'notepad.exe', title: 'Not Defteri' }, { role: 'Document', name: 'Metin' }) && !U.freeAction('ui_click', {}, { process: 'notepad.exe', title: 'Not Defteri' }, { role: 'MenuItem', name: 'Kaydet' });
      const ok = fs.existsSync(U.SCRIPT); return ok && free ? okRow('pc', 'Bilgisayarı kullanma ortamı', 'arayuz betigi hazir; gundelik serbest kural dogru') : badRow('pc', 'Bilgisayarı kullanma ortamı', !ok ? 'arayuz betigi yok' : 'gundelik serbest kural beklenmedik', 'services/operator/ui-act.js'); } },
    { id: 'wake', label: '"Hey Mergen" uyandırma', run: async () => { const f = path.join(process.env.MERGEN_LOGS_DIR || path.join(ROOT, 'logs'), 'wake-sidecar.log'); if (!fs.existsSync(f)) return row('wake', '"Hey Mergen" uyandırma', 'user', 'gunluk yok; yeniden baslatip "Hey Mergen" deyin');
      const st = fs.statSync(f); const fd = fs.openSync(f, 'r'); const n = Math.min(st.size, 400000); const buf = Buffer.alloc(n); fs.readSync(fd, buf, 0, n, st.size - n); fs.closeSync(fd); const t = buf.toString('utf8');
      // Yalniz SON ACILIS sayilir (2026-10-17: onceki acilislarin Vosk satirlari "hepsi eski motor" diye yanlis uyari veriyordu)
      const seg = t.slice(Math.max(0, t.lastIndexOf('Yerel STT hazir')));
      const kws = (seg.match(/Uyandirma algilandi \(kws/g) || []).length, all = (seg.match(/Uyandirma algilandi/g) || []).length;
      // 2026-10-17 olcum: Turkce soylenen "Hey Mergen"i Vosk 8/8, Ingilizce KWS modeli 1/8 yakaladi. Vosk'un yakalamasi saglikli durumdur, uyari degil.
      if (all) return okRow('wake', '"Hey Mergen" uyandırma', kws ? `son acilista ${all} uyandirma (${kws} tanesini KWS de yakaladi)` : `son acilista ${all} uyandirma (Vosk; Ingilizce KWS modeli Turkce soyleyisi tanimiyor)`);
      return row('wake', '"Hey Mergen" uyandırma', 'user', 'bu acilista henuz uyandirma yok; "Hey Mergen" deyin'); } },
  ];
  if (write) L.push(
    { id: 'notes', label: 'Not, yapılacak ve hatırlatıcı (yaz + sil)', run: async () => { const D = require('./daily-tools'); const tag = '[deneme motoru] silinecek';
      const n = D.noteAdd(tag); D.noteDelete(n.id); const t = D.todoAdd(tag); D.todoRemove(t.id); const r = D.reminderSet({ text: tag, inMinutes: 600 }); D.reminderCancel(r.id);
      return okRow('notes', 'Not, yapılacak ve hatırlatıcı (yaz + sil)', 'uc kayit yazildi ve silindi'); } });
  if (pc && write) L.push(...require('./pc-tour').checks(require('../core/tools').byName));
  return L;
}
// Kullanicinin yapacagi denemeler (ses, hesap, goz). Sonucu kullanici isaretler; liste YASIN-ACTIONS'in denenmemis basliklarindan.
const USER_CHECKS = Object.freeze([
  { id: 'u_notch_approval', label: 'Çentikte onay kartı', how: 'Onay isteyen bir iş verin (ör. "masaüstüne deneme.txt yaz").', expect: 'Kart tam genişlikte; Onayla ve Reddet yan yana.' },
  { id: 'u_voice_en', label: 'İngilizce sesli soru', how: '"Hey Mergen, what\'s the weather like today?"', expect: 'Yanıt İngilizce ve sesli.' },
  { id: 'u_voice_hint', label: 'Sesli komut satırı görünmüyor', how: 'Sesli bir soru sorun, sohbete bakın.', expect: '"(Sesli komut: …)" satırı yok.' },
  { id: 'u_notepad', label: 'Not Defteri onaysız', how: '"Not Defteri\'ni aç ve merhaba dünya yaz."', expect: 'Onay istemeden yazar; "Kaydet" isterseniz onay sorar.' },
  { id: 'u_search', label: 'İnternette arama onaysız', how: '"İnternette Denizli hava durumu ara."', expect: 'Arama sayfası onaysız açılır.' },
  { id: 'u_delegate', label: 'Uzmana devir hızı', how: '"Atlas\'a yapay zekâ haberlerini araştırt."', expect: 'Yanıt öncekinden hızlı gelir.' },
  { id: 'u_forms', label: 'Çentik formları', how: '⊞ → Not al / Hatırlatıcı / Yapılacak ile kayıt.', expect: '"✓ Kaydedildi." hemen gelir.' },
  { id: 'u_onboarding', label: 'Kurulumda model seçimi', how: 'Welcome sihirbazı 7. adım.', expect: 'Sağlayıcı listesi; seçim Language models sayfasında görünür.' },
  { id: 'u_wake10', label: '"Hey Mergen" 10 kez', how: 'Farklı uzaklık ve tonla 10 kez "Hey Mergen".', expect: 'Çoğunu yakalar; bu sayfadaki "Hey Mergen uyandırma" satırı yeşile döner.' },
  { id: 'u_dialog', label: 'Sesli sohbet akışı', how: '"Hey Mergen, yarın hava nasıl?" sonra 8 sn içinde "Peki cumartesi?"', expect: 'İkinci soruyu "Hey Mergen" demeden anlar.' },
  { id: 'u_notifications', label: 'Bildirimleri okuma', how: '"Bildirimlerimi oku."', expect: 'Son bildirimleri okur; doğrulama kodları gizli.' },
  { id: 'u_media', label: 'Medya kumandası', how: '"YouTube\'da lofi çal", sonra "duraklat".', expect: 'Çalar ve duraklar.' },
  { id: 'u_k1', label: 'Serbest çalışma oturumu', how: '"Hesap Makinesi\'nde 5 dk serbest çalış", sonra Esc\'e 3 kez basın.', expect: 'Adada kehribar süre; Esc×3 oturumu bitirir, makbuz çıkar.' },
]);
const MARKS = new Set(['ok', 'fail', 'skip']);
async function selfTest({ services = {}, checks = null, now = new Date(), write = true, pc = false, log = () => {} } = {}) {
  const L = checks || defaultChecks(services, { write, pc }); const rows = [];
  for (const c of L) { let k = false; try { k = require('../core/guard').killed(); } catch (e) {} if (k) { rows.push(row(c.id, c.label, 'off', 'kill switch acik: denenmedi')); continue; }
    try { rows.push(await withTimeout(Promise.resolve().then(c.run), ST_TIMEOUT_MS)); } catch (e) { rows.push(badRow(c.id, c.label, 'hata: ' + String(e.code || e.message).slice(0, 100))); } }
  const n = s => rows.filter(r => r.state === s).length; const marks = (S().get('selftest:marks') || {});
  const userLeft = USER_CHECKS.filter(u => !marks[u.id] || marks[u.id].result === 'fail').length;
  const res = { version: SELFTEST, at: now.toISOString(), rows, ok: n('ok'), warn: n('warn'), bad: n('bad'), user: n('user') + userLeft,
    summary: `${n('ok')}/${rows.length} otomatik deneme gecti` + (n('bad') ? `, ${n('bad')} hata` : '') + (n('warn') ? `, ${n('warn')} uyari` : '') + `; sizin denemeniz gereken ${n('user') + userLeft} madde` };
  try { S().put('selftest:last', res); } catch (e) {} log('[DENEME] ' + res.summary); return res;
}
function markUser(id, result, note = '', { now = new Date() } = {}) {
  if (!USER_CHECKS.some(u => u.id === id)) throw Object.assign(new Error('SELFTEST_UNKNOWN'), { code: 'SELFTEST_UNKNOWN' });
  if (!MARKS.has(result)) throw Object.assign(new Error('SELFTEST_RESULT'), { code: 'SELFTEST_RESULT' });
  const m = S().get('selftest:marks') || {}; m[id] = { result, note: String(note || '').replace(/\s+/g, ' ').trim().slice(0, 300), at: now.toISOString() }; S().put('selftest:marks', m); return { id, ...m[id] };
}
// Ozet: otomatik sonuc + kullanici listesi isaretleriyle (asistanin okuyabilecegi tek uc)
function selfTestReport() { const marks = S().get('selftest:marks') || {}; return { version: SELFTEST, last: S().get('selftest:last'), manual: USER_CHECKS.map(u => ({ ...u, mark: marks[u.id] || null })) }; }
function selfTestDue(now = Date.now()) { const l = S().get('selftest:last'); return !l || !l.at || now - Date.parse(l.at) >= 864e5; }

// ---------- haftalik tur ----------
function due(now = Date.now()) { const l = S().get('health:weekly'); return !l || !l.at || now - Date.parse(l.at) >= WEEK_MS; }
async function weekly({ services = {}, log = () => {}, deps = {} } = {}) {
  const out = { at: new Date().toISOString() }; out.scan = await (deps.scan || scan)({ services });
  try { const A = require('../core/agent'); const agent = services.agent || (services.crew && services.crew.agent); const tools = agent && agent.toolSpecs; out.eval = tools ? await (deps.selfEval || selfEval)({ llm: services.llm, system: A.systemPrompt(A.ORCH_PROMPT), tools }) : { skipped: 'no_agent' }; } catch (e) { out.eval = { error: String(e.code || e.message).slice(0, 80) }; }
  try { out.selftest = await (deps.selfTest || selfTest)({ services, log }); } catch (e) { out.selftest = { error: String(e.code || e.message).slice(0, 80) }; }
  try { const agent = services.agent || (services.crew && services.crew.agent); out.trial = agent ? await (deps.liveTrial || require('./live-trial').run)({ agent, log }) : { skipped: 'no_agent' }; } catch (e) { out.trial = { error: String(e.code || e.message).slice(0, 80) }; }   // canli deneme (vizyon #9)
  try { out.updates = await (deps.autoRun || require('./updates').autoRun)({ log }); } catch (e) { out.updates = { error: String(e.code || e.message).slice(0, 80) }; }
  S().put('health:weekly', { at: out.at, summary: out.scan.summary, eval: out.eval && out.eval.total ? out.eval.score + '/' + out.eval.total : null, trial: out.trial && out.trial.total ? out.trial.passed + '/' + out.trial.total : null, updated: ((out.updates && out.updates.results) || []).filter(r => r.updated).map(r => r.name) });
  log('[SAGLIK] Haftalik tur: ' + out.scan.summary + (out.eval && out.eval.total ? ' · yetenek sinavi ' + out.eval.score + '/' + out.eval.total : '')); return out;
}
let timer = null;
function start({ services = {}, log = () => {}, intervalMs = 6 * 3600 * 1000 } = {}) { if (timer) return false; try { if (require('../core/safety').TEST_MODE) return false; } catch (e) { return false; }
  const tick = () => { let k = true; try { k = require('../core/guard').killed(); } catch (e) {} if (k) return; if (due()) weekly({ services, log }).catch(e => log('[SAGLIK] Haftalik tur basarisiz: ' + String(e.message).slice(0, 80))); else if (selfTestDue()) selfTest({ services, log }).catch(e => log('[DENEME] calismadi: ' + String(e.message).slice(0, 80))); };   // deneme motoru: haftalik turda; arada son 24 saatte calismadiysa bir kez
  timer = setInterval(tick, intervalMs); if (timer.unref) timer.unref(); tick(); return true; }
function stop() { if (timer) clearInterval(timer); timer = null; }
function last() { return { scan: S().get('health:last'), eval: S().get('health:eval'), weekly: S().get('health:weekly') }; }
let boundServices = {}; function bind(services) { boundServices = services || {}; }
const TOOLS = [
  { name: 'health_scan', risk: 'read', description: 'Yetenek saglik taramasi: ses, konusma tanima, ekran okuma, gorsel uretimi, dosya dizini, yedek provasi, ekran yardimcisi, atanmamis araclar, bekleyen onaylar, testler ve bilesen guncellemeleri. action "run": simdi tara (model kullanmaz); "last": son tarama, son yetenek sinavi ve haftalik tur. "Her sey calisiyor mu", "sende bir sorun var mi" sorularinda kullan. Deneme motoru: action "selftest" ozellikleri gercekten calistirarak sinar (model kullanmaz, yazdigini siler); "selftest_report" son deneme + kullanicinin isaretledigi elle denemeler.',
    parameters: { type: 'object', properties: { action: { type: 'string', enum: ['run', 'last', 'selftest', 'selftest_report'] } } }, run: a => (a && a.action === 'last' ? last() : a && a.action === 'selftest' ? selfTest({ services: boundServices }) : a && a.action === 'selftest_report' ? selfTestReport() : scan({ services: boundServices })) },
];
module.exports = { VERSION, EVAL, scan, grade, selfEval, weekly, due, start, stop, last, bind, useStore, defaultProbes, checkConnections, TOOLS, SELFTEST, USER_CHECKS, defaultChecks, selfTest, markUser, selfTestReport, selfTestDue };
