// Mergen OS - is seritleri (jobs/1): agir araclar sohbeti kilitlemeden arka planda calisir.
// Kurallar: ayni turden ikinci is SIRAYA girer; ekran kartini kullanan islerden ayni anda yalniz biri calisir.
// Bu modul hicbir araci KENDI calistirmaz ve hicbir denetimi atlamaz: onay, kalici izin, politika, butce ve kill switch
// kararini cagiran (agent.js / crew.js) verir; buraya yalniz "calistirilmasina karar verilmis" isin fonksiyonu gelir.
// Zamanlayici degildir (saat/tekrar yok), kalici kuyruk degildir: surec kapaninca bekleyen isler dusser.
const HEAVY = {
  // detach: onay karari (wait) is bitene kadar BEKLEMEZ; is seritte render sonuna kadar kalir (gorunur, /dur N ve Iptal ulasir), sonuc sohbete yazilir.
  video_studio_render: { kind: 'render', gpu: true, detach: true },
  // note: bu islerin sonu video degil senaryo; render ayri onay ister (2026-11-04 canli: Nova "video hazir olunca bildirecegim" dedi, video onay bekliyordu)
  studio_create: { kind: 'studio', note: 'Bu is yalniz senaryoyu (storyboard) hazirlar; video render icin kullanicinin onayi gerekir. Kullaniciya "video hazir olunca" deme; "senaryo hazirlaniyor, bitince render icin onayini isteyecegim" de.' },
  longform_create: { kind: 'longform', note: 'Bu is yalniz senaryoyu (storyboard) hazirlar; video render icin kullanicinin onayi gerekir. Kullaniciya "video hazir olunca" deme; "senaryo hazirlaniyor, bitince render icin onayini isteyecegim" de.' },
  image_generate: { kind: 'image', gpu: true }, image_regenerate: { kind: 'image', gpu: true }, social_visual_create: { kind: 'image', gpu: true },
  image_edit: { kind: 'image', gpu: true, when: a => /remove_object|extend|upscale|remove_background/.test(JSON.stringify(a || {})) },
  video_edit: { kind: 'edit' }, video_shorts: { kind: 'edit' },
  audiogram_make: { kind: 'render', gpu: false },
  // meeting_transcript ve video_clip_suggest BILEREK listede yok: sonuclarini model ayni turda kullanir (tutanak, klip onerisi). Arka plana alinirsa
  // model sonucu goremez ve tutanak cikmaz. Bu ikisi turu bekletir; /btw ve diger kanallar o sirada calisir.
  self_improve: { kind: 'selftest' },
  program_install: { kind: 'program' }, program_uninstall: { kind: 'program' },
  app_update_apply: { kind: 'update', detach: true },
  live_trial: { kind: 'trial', when: a => a && a.action === 'run' },   // 16 sohbet istegi, birkac dakika   // tam test paketi dakikalar surer
};
// Olculebilir isler: aracin kendi olay akisi (eventBus) ilerleme bildirir; is seridi bunu progress({done,total,text}) olarak yansitir.
// Yalniz dinler (olay yayinlamaz, arac cagirmaz). Yeni olculebilir is buraya bir satir eklenir.
const PHASE = { starting: 'basliyor', scenes: 'sahneler', montaj: 'montaj', music: 'muzik', done: 'bitti' };
const PROGRESS_FEEDS = {
  video_studio_render: { event: 'studio:progress', map: d => (d && typeof d.pct === 'number' ? { done: d.pct, total: 100, text: d.phase === 'scenes' && d.total ? 'sahne ' + d.scene + '/' + d.total : (PHASE[d.phase] || d.phase || '') } : null) },
};
function feed(tool, bus, report) {
  const f = PROGRESS_FEEDS[tool]; if (!f || !bus || typeof bus.on !== 'function' || typeof report !== 'function') return () => {};
  const cb = d => { try { const m = f.map(d); if (m) report(m.done, m.total, m.text); } catch (e) {} };
  bus.on(f.event, cb); return () => { try { if (typeof bus.off === 'function') bus.off(f.event, cb); } catch (e) {} };
}
const MAX_QUEUE = 12, KEEP_DONE = 20, DUR_KEY = 'jobs:durations', DUR_KEEP = 5, NOTIFY_SEC = 60;
const GO = /^\/[a-z0-9-]{1,30}(#[a-z0-9-]{1,40})?$/;

// Render sonucu mutlak yol verir (data/videos/<id>/final.mp4); galeri/"Ac" yalniz calisma alani goreli yolu (videos/<id>/final.mp4) tanir.
// 2026-11-12: "is bitti" karti bu yuzden render sonunda tiklanamiyordu (output bos kaliyordu).
function relOutput(v) {
  const path = require('path'); if (!path.isAbsolute(v)) return v;
  try {
    const roots = [path.join(__dirname, '..', '..', 'data'), process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace')];
    for (const r of roots) { const rel = path.relative(r, v); if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/'); }
  } catch (e) {}
  return v;
}
function heavy(name, args) { const h = HEAVY[name]; if (!h) return null; if (h.when && !h.when(args)) return null; return h; }

function isResourceGuardEnabled(deps = {}) {
  try {
    if (deps && deps.resourceGuard !== undefined) return !!deps.resourceGuard;
    const { db } = require('./db');
    const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get('jobs:resourceGuard');
    return r ? JSON.parse(r.v) !== false : true;
  } catch (e) {
    return true;
  }
}

function checkLoad(deps = {}) {
  try {
    if (!isResourceGuardEnabled(deps)) return null;
    const HM = (deps && deps.hardwareMonitor) || require('../hardware-monitor');
    const snap = typeof HM.snapshot === 'function' ? HM.snapshot() : (HM && HM.last ? HM.last : null);
    if (!snap) return null;
    const cpu = Number(snap.cpu) || 0;
    const ram = Number(snap.ram) || 0;
    if (cpu > 85 || ram > 90) {
      return { high: true, cpu, ram, note: `Sistem yükü yüksek (CPU %${cpu}, RAM %${ram}). İşi yine de çalıştır / sonra çalıştır.` };
    }
  } catch (e) {}
  return null;
}

class Jobs {
  constructor(deps = {}) { this.reset(deps); }
  reset(deps = {}) { this.seq = 0; this.list = []; this.done = []; this.later = []; this.turns = 0; this.deps = { now: () => Date.now(), killed: () => false, ...deps }; this.deliver = null; this.runLater = null; }
  // ---- sureler (tahmin icin): arac basina son 5 calismanin saniyesi, ops_state icinde
  _durations() { if (this.deps.durations) return this.deps.durations; try { const { db } = require('./db'); const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(DUR_KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } }
  _remember(tool, sec) {
    const d = this._durations(); d[tool] = (d[tool] || []).concat(Math.round(sec)).slice(-DUR_KEEP);
    if (this.deps.durations) return; try { const { db } = require('./db'); db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run(DUR_KEY, JSON.stringify(d)); } catch (e) {}
  }
  eta(tool) { const a = this._durations()[tool] || []; return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null; }

  running() { return this.list.filter(j => j.state === 'running'); }
  queued() { return this.list.filter(j => j.state === 'queued'); }
  free() { return Math.max(0, MAX_QUEUE - this.queued().length); }   // siraya daha kac is girebilir (toplu onay bunu asmaz)
  busy() { return this.list.length > 0; }
  idle() { return this.list.length === 0 && this.turns === 0; }
  _canStart(j) { const r = this.running(); return !r.some(x => x.kind === j.kind) && !(j.gpu && r.some(x => x.gpu)); }
  // role: isi hangi uzmanin yaptigi (HUD Ekip karti mor durumu); progress: aracin bildirdigi adim ({done,total,text}) ya da null (HUD sure/tahminden hesaplar)
  _role(tool) { if (this.deps.roleOf) return this.deps.roleOf(tool); try { return require('../crew').roleOfTool(tool); } catch (e) { return null; } }
  progress(id, done, total, text) { const j = this.list.find(x => x.id === Number(id)); if (!j) return false; j.progress = { done: Math.max(0, Number(done) || 0), total: Math.max(0, Number(total) || 0), text: String(text || '').slice(0, 80) }; return true; }
  view(j) { const now = this.deps.now(); return { id: j.id, tool: j.tool, kind: j.kind, state: j.state, channel: j.channel, label: j.label, role: this._role(j.tool), progress: j.progress || null, created: j.created || null, queuedSec: (j.created != null && j.state === 'queued') ? Math.round((now - j.created) / 1000) : 0, elapsedSec: j.started != null ? Math.round((now - j.started) / 1000) : 0, etaSec: this.eta(j.tool), cancelRequested: !!j.cancel, resourceWarning: j.resourceWarning || null }; }
  status() { return { running: this.running().map(j => this.view(j)), queued: this.queued().map(j => this.view(j)), later: this.later.map(l => ({ text: l.text.slice(0, 120), channel: l.channel })), recent: this.done.slice(-5).reverse() }; }

  // fn: isin kendisi (karar verilmis). Donus: { id, state, ahead, etaSec, promise }. promise isin sonucuyla cozulur ya da hatayla reddedilir.
  submit({ tool, args, channel = 'hud', label = '', silent = false, open = null }, fn) {
    const h = HEAVY[tool] || { kind: tool };
    if (this.deps.killed()) throw new Error('Kill switch aktif; is baslatilmadi.');
    if (this.queued().length >= MAX_QUEUE) throw Object.assign(new Error('Is sirasi dolu (' + MAX_QUEUE + '). Once surenlerin bitmesini bekleyen ya da /dur ile iptal edin.'), { code: 'JOBS_QUEUE_FULL' });
    const loadWarning = heavy(tool, args) ? checkLoad(this.deps) : null;
    const j = { id: ++this.seq, tool, kind: h.kind, gpu: !!h.gpu, channel, label: String(label || '').slice(0, 120), state: 'queued', fn, args, silent: !!silent, cancel: false, open: open || (args && args.open) || null, created: this.deps.now(), resourceWarning: loadWarning ? loadWarning.note : null };
    j.promise = new Promise((res, rej) => { j.res = res; j.rej = rej; }); j.promise.catch(() => {});
    j.abort = typeof AbortController === 'function' ? new AbortController() : null;
    const ahead = this.list.filter(x => x.kind === j.kind || (x.gpu && j.gpu)).length; this.list.push(j);
    this._pump();
    return { id: j.id, state: j.state, ahead: j.state === 'running' ? 0 : Math.max(1, ahead), etaSec: this.eta(tool), promise: j.promise, resourceWarning: j.resourceWarning || null, ticketText: j.resourceWarning ? `${j.label ? j.label + ' · ' : ''}${j.resourceWarning}` : null };
  }
  _pump() {
    if (this.deps.killed()) return this.killAll();
    for (const j of this.queued()) { if (j.state === 'queued' && this._canStart(j)) this._start(j); }
    if (this.idle() && this.later.length && this.runLater) { const l = this.later.shift(); try { this.runLater(l); } catch (e) {} }
  }
  _start(j) {
    j.state = 'running'; j.started = this.deps.now();
    try { require('./interrupted-work').markInFlight('job:' + j.id, { kind: 'job', jobId: j.id, jobKind: j.kind, tool: j.tool, label: j.label || j.tool, channel: j.channel }); } catch (e) {}
    Promise.resolve().then(() => j.fn({ signal: j.abort ? j.abort.signal : undefined, jobId: j.id, progress: (d, t, x) => this.progress(j.id, d, t, x) })).then(out => this._finish(j, true, out), e => this._finish(j, false, e));
  }
  _finish(j, ok, out) {
    if (j.state === 'done') return; const sec = (this.deps.now() - (j.started != null ? j.started : this.deps.now())) / 1000; j.state = 'done';
    try { require('./interrupted-work').clearInFlight('job:' + j.id); } catch (e) {}
    this.list = this.list.filter(x => x !== j);
    const status = j.cancel ? 'cancelled' : ok ? 'done' : 'failed'; if (status === 'done') this._remember(j.tool, sec);
    const text = ok ? (typeof out === 'string' ? out : JSON.stringify(out)) : 'HATA: ' + ((out && out.message) || out);
    const rec = { id: j.id, tool: j.tool, kind: j.kind, channel: j.channel, status, sec: Math.round(sec), notify: sec >= NOTIFY_SEC, error: !ok ? ((out && out.message) || String(out)) : null };
    if (ok && !j.cancel) {
      let candOut = null, candOpen = null;
      if (typeof out === 'string') {
        const s = out.trim();
        if (s.startsWith('{') && s.endsWith('}')) {
          try { const p = JSON.parse(s); if (p && typeof p === 'object') { candOut = p.output || p.rel || p.file || p.path || p.video || null; candOpen = p.open || null; } } catch (e) {}
        }
        if (!candOut) candOut = s;
      } else if (out && typeof out === 'object') {
        candOut = out.output || out.rel || out.file || out.path || out.video || null;
        candOpen = out.open || null;
      }
      if (!candOpen && j.open) candOpen = j.open;
      if (candOut && typeof candOut === 'string') {
        candOut = relOutput(candOut);
        try {
          const outputs = this.deps.outputs || require('../outputs');
          const resolved = outputs.resolve(candOut);
          if (resolved && resolved.rel) rec.output = resolved.rel;
        } catch (e) {}
      }
      if (candOpen && GO.test(String(candOpen))) rec.open = String(candOpen);
    }
    this.done.push(rec); this.done = this.done.slice(-KEEP_DONE);
    if (ok && !j.cancel) j.res(text); else j.rej(j.cancel ? new Error('Is iptal edildi.') : (out instanceof Error ? out : new Error(String(out))));
    if (this.deliver) { try { this.deliver(rec, text, j); } catch (e) {} }
    this._pump();
  }
  // Bekleyen is hemen duser. Calisan ise iptal isaretlenir ve arac destekliyorsa sinyalle durdurulur; desteklemiyorsa
  // sureci sonuna kadar gider ama sonucu "iptal edildi" olarak kapanir (sahte "durduruldu" denmez: cancelRequested gorunur).
  cancel(id) {
    const hit = this.list.filter(j => id == null || j.id === Number(id)); const out = [];
    for (const j of hit) {
      j.cancel = true; if (j.abort) { try { j.abort.abort(); } catch (e) {} }
      if (j.state === 'queued') { out.push({ id: j.id, tool: j.tool, was: 'queued' }); this._finish(j, false, new Error('Is iptal edildi.')); } else out.push({ id: j.id, tool: j.tool, was: 'running' });
    }
    if (id == null) this.later = [];
    return out;
  }
  killAll() { const n = this.list.length + this.later.length; if (n) this.cancel(null); return n; }
  after(text, channel) { if (this.later.length >= MAX_QUEUE) throw new Error('"Sonra" listesi dolu.'); this.later.push({ text: String(text), channel }); return this.later.length; }
  turnBegin() { this.turns++; } turnEnd() { this.turns = Math.max(0, this.turns - 1); if (this.turns === 0) this._pump(); }

  // Kullaniciya ve modele donen kisa metinler
  detachText(t, tool) { return `${tool === 'video_studio_render' ? 'Render' : 'İş'} arka planda ${t.state === 'running' ? 'başladı' : 'sıraya girdi'} (iş #${t.id}). Bitince sohbete yazılacak; durdurmak için /dur ${t.id}.`; }
  ticketText(t, tool) {
    const eta = (t.etaSec ? ` Tahmini sure: ${fmt(t.etaSec)} (onceki calismalara gore).` : '') + (HEAVY[tool] && HEAVY[tool].note ? ' ' + HEAVY[tool].note : '');
    const warn = (t && t.resourceWarning) ? ' ' + t.resourceWarning : '';
    return t.state === 'running'
      ? `ARKA PLANDA BASLADI (is #${t.id}, ${tool}). Sonucu BEKLEME; kullaniciya isin basladigini ve bitince bildirilecegini soyle.${eta}${warn}`
      : `SIRAYA GIRDI (is #${t.id}, ${tool}; onunde ${t.ahead} is var). Sonucu BEKLEME; kullaniciya siraya girdigini ve bitince bildirilecegini soyle.${eta}${warn}`;
  }
  queueText() {
    const s = this.status(); if (!s.running.length && !s.queued.length && !s.later.length) return 'Şu an süren ya da bekleyen iş yok.';
    const line = j => `#${j.id} ${j.tool}` + (j.state === 'running' ? ` · ${fmt(j.elapsedSec)}` + (j.etaSec ? ` / ~${fmt(j.etaSec)}` : '') + (j.cancelRequested ? ' · iptal istendi' : '') : (j.etaSec ? ` · ~${fmt(j.etaSec)}` : ''));
    return [s.running.length ? 'Çalışan:\n' + s.running.map(line).join('\n') : '', s.queued.length ? 'Sırada:\n' + s.queued.map(line).join('\n') : '', s.later.length ? 'Sonra yapılacak:\n' + s.later.map(l => '- ' + l.text).join('\n') : ''].filter(Boolean).join('\n\n');
  }
}
function fmt(sec) { sec = Math.max(0, Math.round(sec)); return sec < 60 ? sec + ' sn' : Math.floor(sec / 60) + ' dk' + (sec % 60 ? ' ' + (sec % 60) + ' sn' : ''); }

// Sohbet komutlari: /btw <soru>, /dur [no], /sira (/sıra), /sonra <istek>. Baska metin null doner.
function parseCommand(text) {
  // Canli tur 4: egik cizgisiz "dur" modele gidiyor, model hicbir sey durdurmadan "Durduruldu." diyordu.
  // Acik istek ("isi durdur", "render'i iptal et") /dur sayilir. Tek basina "dur" hicbir seyi iptal ETMEZ (yanlislikla
  // render oldurmesin): suren isleri dogru soyleyen /sira yanitina gider.
  { const t = String(text || '').trim().toLocaleLowerCase('tr').replace(/[.!]+$/, '');
    if (/^(?:mergen[,:]?\s*)?(?:işi|işleri|hepsini|her şeyi|render[' ’]?ı|renderi)\s+(?:durdur|iptal et)$/.test(t)) return { cmd: 'stop', rest: '' };
    if (/^(?:mergen[,:]?\s*)?(?:dur|durdur|dur artık|stop)$/.test(t)) return { cmd: 'queue', rest: '', bare: true }; }
  const m = /^\s*\/(btw|dur|s[ıi]ra|sonra)(?:\s+([\s\S]*))?$/i.exec(String(text || '')); if (!m) return null;
  const c = m[1].toLowerCase().replace('ı', 'i'); const rest = (m[2] || '').trim();
  return { cmd: c === 'sira' ? 'queue' : c === 'dur' ? 'stop' : c === 'sonra' ? 'later' : 'btw', rest };
}

const instance = new Jobs({ killed: () => { try { return require('./guard').killed(); } catch (e) { return false; } } });
module.exports = instance; module.exports.Jobs = Jobs; module.exports.HEAVY = HEAVY; module.exports.heavy = heavy; module.exports.checkLoad = checkLoad; module.exports.isResourceGuardEnabled = isResourceGuardEnabled; module.exports.feed = feed; module.exports.relOutput = relOutput; module.exports.PROGRESS_FEEDS = PROGRESS_FEEDS; module.exports.parseCommand = parseCommand; module.exports.fmt = fmt; module.exports.NOTIFY_SEC = NOTIFY_SEC; module.exports.MAX_QUEUE = MAX_QUEUE;
