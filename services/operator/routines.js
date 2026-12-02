// Mergen OS - rutinler (kullanici karari 2026-10-19; Hitodama'dan alinan fikir): "her sabah 9'da Spotify'i ve Unity'yi ac".
// Rutin, model CAGRILMADAN calisan kucuk bir adim listesidir; mevcut zamanlayicinin schedules tablosunda durur (sema degismez):
// prompt alani "[RUTIN] {json}" bicimindedir. Zamanlayici bu oneki gorunce adimlari dogrudan calistirir.
// Guvenlik: yalniz K0 adimlari (uygulama acma, adres/arama acma, medya kumandasi); her adimin riski calisma aninda yeniden
// hesaplanir ve 'read'/'internal' degilse adim CALISMAZ (rutin onay istemez, onay gereken is rutine giremez). Kill switch,
// test modu ve sessiz saat zamanlayicida zaten denetlenir; runTool ayrica kill switch ve test modu kapisindan gecer.
// Gerekce (yeni dosya): rutin kurali tek yerde; zamanlayici ve arac buradan okur.
'use strict';
const { db, audit } = require('../core/db');
const { computeNextRun } = require('../core/schedule-utils');

const PREFIX = '[RUTIN] ';
const STEP_TOOLS = Object.freeze(['app_open', 'open_url', 'media_control']);
const LIMITS = Object.freeze({ steps: 6, name: 80 });
const SAFE_RISKS = new Set(['read', 'internal']);
const KNOWN_APPS = ['Visual Studio Code', 'VS Code', 'Spotify', 'Unity', 'Discord', 'Slack', 'Notion', 'Notepad', 'Chrome', 'Brave', 'Firefox', 'Edge', 'Obsidian', 'Cursor', 'Terminal', 'Figma', 'Steam', 'Calculator', 'Excel', 'Word', 'PowerPoint', 'Telegram', 'WhatsApp'];

const isRoutine = s => typeof (s && s.prompt) === 'string' && s.prompt.startsWith(PREFIX);
function parse(prompt) { try { const j = JSON.parse(String(prompt).slice(PREFIX.length)); return Array.isArray(j.steps) ? j.steps : []; } catch (e) { return []; } }

// Dogal dildeki tek cumleden ("Her sabah 09:30'da Spotify ve VS Code'u ac, https://github.com adresini ac")
// saat + K0 adim dizisi uretir (E4). Yalniz izinli K0 adimlari cikarilir.
function fromSentence(sentence, opts = {}) {
  const raw = String(sentence || '').trim(); if (!raw) throw new Error('Cumle gerekli');
  let daily_at = opts.daily_at || null;
  if (!daily_at) {
    const hm = raw.match(/\b(\d{1,2})[:.](\d{2})\b/);
    if (hm) daily_at = String(Math.min(23, Math.max(0, Number(hm[1])))).padStart(2, '0') + ':' + hm[2];
    else {
      const hOnly = raw.match(/(?:saat\s+|sabah\s+|akşam\s+|aksam\s+|gece\s+|her\s+gün\s+|her\s+sabah\s+|her\s+akşam\s+)(\d{1,2})(?:['’]?[a-zçğıöşü]+|\s*da|\s*de|\s*ta|\s*te)?\b/i);
      if (hOnly) {
        let h = Math.min(23, Math.max(0, Number(hOnly[1])));
        if (/(akşam|aksam|gece)/i.test(hOnly[0]) && h > 0 && h < 12) h += 12;
        daily_at = String(h).padStart(2, '0') + ':00';
      }
    }
  }
  if (!daily_at) daily_at = '09:00';
  const steps = [];
  const appHits = [];
  for (const app of KNOWN_APPS) {
    const rx = new RegExp('(?:^|[^\\p{L}\\p{N}])(' + app.replace(/\s+/g, '\\s+') + ")(?:['’][a-zçğıöşü]+)?(?=$|[^\\p{L}\\p{N}])", 'iu');
    const m = rx.exec(raw);
    if (m) appHits.push({ idx: m.index, canon: app === 'Visual Studio Code' ? 'VS Code' : app });
  }
  appHits.sort((a, b) => a.idx - b.idx);
  const seenApp = new Set();
  for (const h of appHits) {
    if (!seenApp.has(h.canon.toLowerCase())) { seenApp.add(h.canon.toLowerCase()); steps.push({ tool: 'app_open', args: { app: h.canon } }); }
  }
  const urls = raw.match(/https?:\/\/[^\s,;'")]+/gi) || [];
  for (const u of urls) steps.push({ tool: 'open_url', args: { url: u } });
  const ytMatch = raw.match(/(?:youtube['’]da|google['’]da)\s+([^,.;]+?)\s+(?:aç|ac|ara|çal|cal)(?=$|[^\p{L}\p{N}])/iu);
  if (ytMatch && ytMatch[1]) steps.push({ tool: 'open_url', args: { query: ytMatch[1].trim() } });
  if (/(müziği|muzigi|şarkıyı|sarkiyi|medyayı)\s*(başlat|baslat|oynat|çal|cal|durdur|duraklat)/i.test(raw)) steps.push({ tool: 'media_control', args: { action: 'play_pause' } });
  else if (/sonraki\s+(şarkı|sarki|parça|parca)/i.test(raw)) steps.push({ tool: 'media_control', args: { action: 'next' } });
  const labels = steps.map(s => s.args.app || s.args.query || s.args.url || s.args.action).filter(Boolean).slice(0, 3);
  const name = (opts.name && String(opts.name).trim()) || (`Rutin ${daily_at}` + (labels.length ? ` (${labels.join(', ')})` : '')).slice(0, LIMITS.name);
  return { name, daily_at, steps: steps.slice(0, LIMITS.steps) };
}

// X3: "Izle ve Ogren" (Watch-Me-Once -> Otomatik K0 Rutin Makrosu). Dil modeline gitmeden gozlenen uygulama/adres/medya gecislerini K0 adimlarina derler.
const PROC_APP_MAP = Object.freeze({
  code: 'VS Code', cursor: 'Cursor', spotify: 'Spotify', unity: 'Unity', discord: 'Discord',
  slack: 'Slack', notion: 'Notion', notepad: 'Notepad', chrome: 'Chrome', brave: 'Brave',
  firefox: 'Firefox', msedge: 'Edge', obsidian: 'Obsidian', windowsterminal: 'Terminal',
  figma: 'Figma', steam: 'Steam', calc: 'Calculator', calculatorapp: 'Calculator',
  excel: 'Excel', winword: 'Word', powerpnt: 'PowerPoint', telegram: 'Telegram', whatsapp: 'WhatsApp',
});
let watchSession = null;

function compileWatchEvents(events = [], opts = {}) {
  const steps = [];
  const seenApp = new Set();
  const seenUrl = new Set();
  for (const ev of (Array.isArray(events) ? events : [])) {
    if (!ev || typeof ev !== 'object') continue;
    if (steps.length >= LIMITS.steps) break;
    if (ev.mediaAction && ['play_pause', 'next', 'previous'].includes(String(ev.mediaAction))) {
      steps.push({ tool: 'media_control', args: { action: String(ev.mediaAction) } });
      continue;
    }
    const rawUrl = String(ev.url || '').trim() || ((String(ev.title || '').match(/https?:\/\/[^\s,;'")]+/i) || [])[0] || '');
    if (rawUrl && /^https?:\/\//i.test(rawUrl) && !seenUrl.has(rawUrl.toLowerCase())) {
      seenUrl.add(rawUrl.toLowerCase());
      steps.push({ tool: 'open_url', args: { url: rawUrl.slice(0, 300) } });
      if (steps.length >= LIMITS.steps) break;
    }
    const rawApp = String(ev.app || '').replace(/\.exe$/i, '').trim().toLowerCase();
    const title = String(ev.title || '').trim();
    if (/password|şifre|sifre|bank|login|sign in|2fa|otp/i.test(rawApp + ' ' + title)) continue;
    let canon = PROC_APP_MAP[rawApp] || null;
    if (!canon) {
      for (const ka of KNOWN_APPS) {
        if (rawApp === ka.toLowerCase() || title.toLowerCase().includes(ka.toLowerCase())) {
          canon = ka === 'Visual Studio Code' ? 'VS Code' : ka;
          break;
        }
      }
    }
    if (canon && !seenApp.has(canon.toLowerCase())) {
      seenApp.add(canon.toLowerCase());
      steps.push({ tool: 'app_open', args: { app: canon } });
    }
  }
  const daily_at = opts.daily_at && /^\d{1,2}:\d{2}$/.test(String(opts.daily_at)) ? String(opts.daily_at) : '09:00';
  const labels = steps.map(s => s.args.app || s.args.url || s.args.action).filter(Boolean).slice(0, 3);
  const name = (opts.name && String(opts.name).trim()) || (`İzlenen Rutin ${daily_at}` + (labels.length ? ` (${labels.join(', ')})` : '')).slice(0, LIMITS.name);
  return { name, daily_at, steps: steps.slice(0, LIMITS.steps) };
}

function startWatch({ durationSec = 30, name = null, daily_at = '09:00' } = {}) {
  const sec = Math.min(120, Math.max(5, Number(durationSec) || 30));
  watchSession = {
    active: true,
    startedAt: new Date().toISOString(),
    until: Date.now() + sec * 1000,
    name: name ? String(name).slice(0, LIMITS.name) : null,
    daily_at: /^\d{1,2}:\d{2}$/.test(String(daily_at || '')) ? String(daily_at) : '09:00',
    events: [],
  };
  return { active: true, durationSec: sec, until: watchSession.until };
}

function recordWatchEvent(ev = {}) {
  if (!watchSession || !watchSession.active) return { recorded: false, reason: 'WATCH_NOT_ACTIVE' };
  if (Date.now() > watchSession.until) { watchSession.active = false; return { recorded: false, reason: 'WATCH_EXPIRED' }; }
  if (watchSession.events.length < 40) watchSession.events.push({ ...ev, ts: new Date().toISOString() });
  return { recorded: true, count: watchSession.events.length };
}

function stopWatch({ save = false, name = null, daily_at = null } = {}, c = {}) {
  const sess = watchSession;
  watchSession = null;
  if (!sess) return { ok: false, error: 'Aktif izleme oturumu yok', code: 'WATCH_NOT_ACTIVE' };
  const compiled = compileWatchEvents(sess.events, { name: name || sess.name, daily_at: daily_at || sess.daily_at });
  if (!compiled.steps.length) return { ok: true, saved: false, steps: [], note: 'İzleme sırasında kaydedilebilir K0 adımı (uygulama/adres/medya) algılanmadı.' };
  let createdMsg = null;
  if (save) createdMsg = create(compiled, c);
  return { ok: true, saved: Boolean(save), ...compiled, message: createdMsg };
}

// Adimlari dogrular; hata -> throw (arac kullaniciya neyin yanlis oldugunu soyler)
function validate(steps) {
  if (!Array.isArray(steps) || !steps.length) throw new Error('En az bir adim gerekli');
  if (steps.length > LIMITS.steps) throw new Error('En fazla ' + LIMITS.steps + ' adim');
  return steps.map((s, i) => {
    const tool = String((s && s.tool) || ''); if (!STEP_TOOLS.includes(tool)) throw new Error(`Adim ${i + 1}: rutinde yalniz ${STEP_TOOLS.join(', ')} kullanilir (${tool || 'bos'})`);
    const args = s.args && typeof s.args === 'object' && !Array.isArray(s.args) ? s.args : {};
    return { tool, args: JSON.parse(JSON.stringify(args).slice(0, 600)) };
  });
}

function create(input = {}, c = {}) {
  if (c.channel === 'workflow') throw new Error('Zamanlanmis is icinden rutin olusturulamaz.');
  const resolved = input && Array.isArray(input.watchEvents) && input.watchEvents.length && (!Array.isArray(input.steps) || !input.steps.length)
    ? compileWatchEvents(input.watchEvents, input)
    : input && input.sentence && (!Array.isArray(input.steps) || !input.steps.length)
      ? fromSentence(input.sentence, input)
      : input;
  const { name, daily_at, steps } = resolved || {};
  const n = String(name || '').trim().slice(0, LIMITS.name); if (!n) throw new Error('Ad gerekli');
  if (!/^\d{1,2}:\d{2}$/.test(String(daily_at || ''))) throw new Error('daily_at SS:DD biciminde olmali');
  const list = validate(steps);
  const dup = db.prepare('SELECT id FROM schedules WHERE enabled=1 AND lower(trim(name))=lower(trim(?)) LIMIT 1').get(n);
  if (dup) return `Ayni adla etkin bir is zaten var (#${dup.id}); yenisi olusturulmadi.`;
  const next = computeNextRun({ daily_at });
  const r = db.prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run) VALUES (?,?,?,?,?)').run(n, PREFIX + JSON.stringify({ steps: list }), daily_at, null, next);
  return `Rutin #${r.lastInsertRowid} "${n}" kuruldu: her gun ${daily_at}, ${list.length} adim (model cagrilmaz). Ilk calisma: ${next}`;
}

// Zamanlayicidan: adimlari sirayla calistirir. deps: { runTool(name,args,ctx), byName, risk(tool,args) }. Donus: ozet satirlari.
async function run(s, deps) {
  const lines = [];
  for (const st of parse(s.prompt)) {
    const t = deps.byName[st.tool];
    if (!t || !STEP_TOOLS.includes(st.tool)) { lines.push(`✗ ${st.tool}: rutinde izinli degil`); continue; }
    const risk = typeof t.risk === 'function' ? deps.risk(t, st.args) : t.risk;
    if (!SAFE_RISKS.has(risk)) { lines.push(`✗ ${st.tool}: onay gerektiriyor, rutinde calismaz`); continue; }
    try { const r = await deps.runTool(st.tool, st.args, { channel: 'workflow' }); lines.push(`✓ ${st.tool}: ${String(typeof r === 'string' ? r : JSON.stringify(r)).slice(0, 120)}`); }
    catch (e) { lines.push(`✗ ${st.tool}: ${String(e.message || e).slice(0, 120)}`); }
  }
  try { audit('scheduler', 'routine', `#${s.id} ${s.name}: ${lines.length} adim`, !lines.some(l => l.startsWith('✗'))); } catch (e) {}
  return lines;
}

const TOOLS = [
  { name: 'routine_create', risk: 'internal', description: 'Her gun belirli saatte MODEL CAGRILMADAN calisan rutin kurar ("her sabah 9da Spotify ve Unity\'yi ac" veya tek sentence ile). Adimlar yalniz app_open {app}, open_url {url|query}, media_control.',
    parameters: { type: 'object', properties: { name: { type: 'string' }, daily_at: { type: 'string', description: 'SS:DD' }, sentence: { type: 'string' },
      steps: { type: 'array', items: { type: 'object', required: ['tool'], properties: { tool: { type: 'string', enum: [...STEP_TOOLS] }, args: { type: 'object' } } } } } },
    run: (a, c) => create(a || {}, c || {}) },
];

module.exports = { PREFIX, STEP_TOOLS, LIMITS, isRoutine, parse, fromSentence, compileWatchEvents, startWatch, recordWatchEvent, stopWatch, validate, create, run, TOOLS };
