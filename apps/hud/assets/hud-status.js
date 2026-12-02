// Mergen HUD - durum metinleri (yalnizca gosterim). Kill switch acikken planli isler "beklemede" gosterilir;
// yayin baglantisi + yayin onayi DOGRULANMADAN hicbir yerde "published", "ready to publish" veya "live" iddiasi gosterilmez.
// Saf fonksiyonlar: tarayicida window.MergenStatus, Node testlerinde module.exports. Is mantigina (scheduler, DB, onay) dokunmaz.
(function (root) {
  var BLOCKED_TITLE = 'BLOCKED BY KILL SWITCH';
  var NORMAL_TITLE = 'UP NEXT';
  var HELD = 'held / not run'; // Turkce: 'beklemede / çalıştırılmadı' (hud-i18n.js)

  // Yalnizca acik true kill switch'i engel sayar (bilinmeyen durumda "engellendi" iddiasi da yok)
  function killed(k) { return k === true; }
  function fmtIn(d) { d = Math.max(0, Math.round(Number(d) || 0)); return (d >= 60 ? Math.floor(d / 60) + 'h ' : '') + (d % 60) + 'm'; }

  function upNextTitle(killSwitch) { return killed(killSwitch) ? BLOCKED_TITLE : NORMAL_TITLE; }
  // Planli bir is icin durum: kill switch acikken sure yerine "beklemede / calistirilmadi"
  function jobStatus(killSwitch, minutesUntil) { return killed(killSwitch) ? { text: HELD, blocked: true } : { text: 'in ' + fmtIn(minutesUntil), blocked: false }; }
  // Gun cubugu: saat tabanlidir; islerin calistigini dogrulamaz. Bu yuzden "DONE" degil "PASSED" (gecen zaman dilimi).
  // Kill switch acikken hicbiri gecmis/bitmis sayilmaz.
  function dayProgress(killSwitch, done, total) { return killed(killSwitch) ? 'KILL SWITCH · ' + (Number(total) || 0) + ' HELD' : (Number(done) || 0) + '/' + (Number(total) || 0) + ' SLOTS PASSED'; }
  // Brifing: siradaki is satiri
  function nextJobLine(killSwitch, name, hhmm) { return killed(killSwitch) ? BLOCKED_TITLE + ' · ' + name + ' · ' + hhmm + ' — ' + HELD : name + ' · ' + hhmm; }

  // Yayin iddiasi icin hem hesap baglantisi hem yayin onayi dogrulanmis olmali (acik boolean true)
  function publishVerified(o) { return !!(o && o.accountVerified === true && o.publishApproved === true); }

  function readinessText(p) {
    p = p || {}; var ready = Number(p.ready) || 0, ideas = Number(p.ideas) || 0;
    if (p.pexels === false) return 'Video engine: waiting for Pexels key';
    if (ready > 0) return publishVerified(p.publish) ? ready + ' videos ready to publish' : ready + ' videos ready for review';
    return ideas + ' ideas in queue';
  }
  // Onay kuyrugu ayri bir kavramdir: inceleme bekleyen icerik onay kuyrugunda sayilmaz
  function approvalsText(n) { n = Number(n) || 0; return n ? n + ' actions awaiting approval' : 'No pending approvals'; }

  var LABELS_UNVERIFIED = { idea: 'IDEA', rendering: 'RENDERING', ready: 'READY FOR REVIEW', published: 'UPLOAD RECORD · UNVERIFIED', failed: 'ERROR', archived: 'ARCHIVED' };
  var LABELS_VERIFIED = { idea: 'IDEA', rendering: 'RENDERING', ready: 'READY TO PUBLISH', published: 'PUBLISHED', failed: 'ERROR', archived: 'ARCHIVED' };
  function contentStatusLabel(status, publish) { var L = publishVerified(publish) ? LABELS_VERIFIED : LABELS_UNVERIFIED; return L[status] || String(status || '').toUpperCase(); }

  function youtubeLabel(tokenSaved, publish) {
    if (publishVerified(publish)) return { text: 'connected', cls: 'g' };
    return tokenSaved ? { text: 'token saved · not verified', cls: 'r' } : { text: 'not connected', cls: 'r' };
  }
  function publishedText(n, publish) { n = Number(n) || 0; if (!n) return ''; return publishVerified(publish) ? n + ' live' : n + ' upload records (unverified)'; }

  // Test/denetim: dogrulanmamis durumda yasak yayin iddiasi var mi?
  var CLAIM = /\b(published|ready to publish|live)\b|yayında|yayinda/i;
  function hasPublishClaim(text) { return CLAIM.test(String(text || '').replace(/\(unverified\)|UNVERIFIED/g, '')); }

  // ---- Ortak durum dili (vNext). Renk tek basina anlam tasimaz: her durum metin + ikon + ton ailesiyle gelir.
  var STATUS = {
    RUNNING: { tone: 'teal', icon: '●', label: 'RUNNING' },
    READY: { tone: 'teal', icon: '✓', label: 'READY' },
    WAITING: { tone: 'neutral', icon: '◷', label: 'WAITING' },
    REVIEW: { tone: 'amber', icon: '◎', label: 'REVIEW' },
    BLOCKED: { tone: 'crimson', icon: '■', label: 'BLOCKED' },
    ERROR: { tone: 'crimson', icon: '!', label: 'ERROR' },
    OFFLINE: { tone: 'neutral', icon: '○', label: 'OFFLINE' },
    UNVERIFIED: { tone: 'amber', icon: '?', label: 'UNVERIFIED' },
    PAUSED: { tone: 'neutral', icon: '❚❚', label: 'PAUSED' },
  };
  function status(key) { return STATUS[key] ? { key: key, tone: STATUS[key].tone, icon: STATUS[key].icon, label: STATUS[key].label } : { key: 'OFFLINE', tone: 'neutral', icon: '○', label: 'OFFLINE' }; }
  // Icerik kaydi -> ortak durum (yayin dogrulanmadikca READY/LIVE degil REVIEW/UNVERIFIED)
  function contentStatus(s, publish) {
    var v = publishVerified(publish);
    return status({ idea: 'WAITING', rendering: 'RUNNING', ready: v ? 'READY' : 'REVIEW', published: v ? 'READY' : 'UNVERIFIED', failed: 'ERROR', qc_review: 'REVIEW', archived: 'PAUSED' }[s] || 'WAITING');
  }
  function studioStatus(s) { s = s || {}; return status(s.inQc ? 'REVIEW' : s.busy ? 'RUNNING' : s.queue ? 'WAITING' : 'READY'); }
  // Entegrasyon durumu (module-status) -> ortak durum
  function integrationStatus(state) {
    return status({ disabled: 'PAUSED', unconfigured: 'OFFLINE', available: 'UNVERIFIED', degraded: 'ERROR', 'connected-readonly': 'READY', 'draft-only': 'READY', 'approval-required': 'READY', active: 'RUNNING' }[state] || 'OFFLINE');
  }
  function traderStatus(t) {
    if (!t) return Object.assign(status('OFFLINE'), { text: 'Trader unavailable' });
    if (!t.enabled) return Object.assign(status('PAUSED'), { text: 'Paper engine paused — no orders can be created' });
    return Object.assign(status(t.mode === 'paper' ? 'RUNNING' : 'UNVERIFIED'), { text: t.mode === 'paper' ? 'Paper engine running — simulated orders only' : 'Mode not verified' });
  }

  // Orb saglik halkasi: yalnizca dogrulanabilir girdiler; skor/guven puani uretilmez.
  function systemHealth(p) {
    p = p || {};
    if (killed(p.killSwitch)) return { key: 'guard', tone: 'crimson', label: 'GUARD ACTIVE', detail: 'Kill switch is on — agents, workflows and trading are blocked' };
    if (p.workflowFailed === true) return { key: 'critical', tone: 'crimson', label: 'CRITICAL / BLOCKED', detail: 'A workflow failed — check the event feed' };
    if ((Number(p.pendingApprovals) || 0) > 0) return { key: 'action', tone: 'amber', label: 'ACTION REQUIRED', detail: (Number(p.pendingApprovals)) + ' approval(s) waiting' };
    if (p.telemetryOk !== true) return { key: 'unknown', tone: 'neutral', label: 'TELEMETRY UNAVAILABLE', detail: 'No recent hardware telemetry from Mergen' };
    return { key: 'stable', tone: 'teal', label: 'SYSTEM STABLE', detail: 'Guard off, no pending approvals, telemetry current' };
  }

  // NOW / NEXT / NEEDS YOU dock: gercek guard, schedule next_run ve onay sayisindan
  function dock(p) {
    p = p || {}; var h = systemHealth(p);
    var now = { label: 'NOW', text: h.label === 'SYSTEM STABLE' ? 'System stable' : h.label === 'GUARD ACTIVE' ? 'Guard active' : h.label === 'ACTION REQUIRED' ? 'Action required' : h.label === 'TELEMETRY UNAVAILABLE' ? 'Telemetry unavailable' : 'Critical', tone: h.tone };
    var next;
    if (!p.next || !p.next.name) next = { label: 'NEXT', text: 'No scheduled jobs', tone: 'neutral' };
    else if (killed(p.killSwitch)) next = { label: 'NEXT', text: p.next.name + ' · ' + HELD, tone: 'crimson' };
    else next = { label: 'NEXT', text: p.next.name + ' in ' + fmtIn(p.next.minutes), tone: 'neutral' };
    var n = Number(p.pendingApprovals) || 0;
    var needs = { label: 'NEEDS YOU', text: n ? n + (n === 1 ? ' approval' : ' approvals') : 'No action needed', tone: n ? 'amber' : 'neutral' };
    return [now, next, needs];
  }
  // Bir sonraki planli is: enabled + next_run en yakin (gecmisteki next_run "simdi" sayilmaz, gercek saat gosterilir)
  function nextScheduled(rows, nowMs) {
    nowMs = nowMs || Date.now(); var best = null;
    (rows || []).forEach(function (r) {
      if (!r || r.enabled === 0 || !r.next_run) return;
      var t = Date.parse(String(r.next_run).replace(' ', 'T')); if (isNaN(t)) return;
      if (!best || t < best.t) best = { t: t, name: r.name };
    });
    return best ? { name: best.name, at: best.t, minutes: Math.max(0, Math.round((best.t - nowMs) / 60000)), overdue: best.t < nowMs } : null;
  }

  // Neural Link sinyal durumu: yalnizca gercek olay akisindan. "SYNCED" gibi senkron iddiasi yok.
  // unavailable: canli olay akisi yok (donanim olayi 2 sn'de bir gelir; 20 sn sessizlik = akis yok)
  // active: son 2 dk icinde gercek ajan/arac sinyali; idle: akis var, sinyal yok
  var SIGNAL_STREAM_MS = 20000, SIGNAL_ACTIVE_MS = 120000;
  var SIGNAL = {
    active: { key: 'active', label: 'SIGNAL ACTIVE', tone: 'teal', icon: '◉' },
    idle: { key: 'idle', label: 'SIGNAL IDLE', tone: 'neutral', icon: '○' },
    unavailable: { key: 'unavailable', label: 'SIGNAL UNAVAILABLE', tone: 'amber', icon: '⚠' },
  };
  function signalState(s, nowMs) {
    s = s || {}; nowMs = nowMs || Date.now();
    if (!s.lastEventAt || nowMs - s.lastEventAt > SIGNAL_STREAM_MS) return SIGNAL.unavailable;
    return s.lastSignalAt && nowMs - s.lastSignalAt <= SIGNAL_ACTIVE_MS ? SIGNAL.active : SIGNAL.idle;
  }
  // HUD gorunum oturumu suresi (sayfa acildigindan beri) — hh:mm; gecersiz giris -> '—'
  function fmtSession(ms) { ms = Number(ms); if (!isFinite(ms) || ms < 0) return '—'; var m = Math.floor(ms / 60000); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  // Sinyal ozeti satirlari: veri yoksa '—' / 'Unavailable'; uydurma deger yok
  function signalSummary(s, nowMs) {
    s = s || {}; nowMs = nowMs || Date.now(); var num = function (v) { return typeof v === 'number' && isFinite(v) ? String(v) : '—'; };
    return [
      { k: 'Tools', v: num(s.tools) },
      { k: 'LLM', v: num(s.llm) },
      { k: 'Session', v: s.sessionStart ? fmtSession(nowMs - s.sessionStart) : '—' },
      { k: 'Approvals', v: num(s.pending), tone: s.pending > 0 ? 'amber' : '' },
      { k: 'Hardware', v: s.hardwareOk === true ? 'Available' : 'Unavailable', tone: s.hardwareOk === true ? 'teal' : 'neutral' },
    ];
  }

  var api = { SIGNAL: SIGNAL, signalState: signalState, signalSummary: signalSummary, fmtSession: fmtSession, BLOCKED_TITLE: BLOCKED_TITLE, NORMAL_TITLE: NORMAL_TITLE, HELD: HELD, upNextTitle: upNextTitle, jobStatus: jobStatus, dayProgress: dayProgress, nextJobLine: nextJobLine,
    publishVerified: publishVerified, readinessText: readinessText, approvalsText: approvalsText, contentStatusLabel: contentStatusLabel, youtubeLabel: youtubeLabel, publishedText: publishedText, hasPublishClaim: hasPublishClaim, fmtIn: fmtIn,
    STATUS: STATUS, status: status, contentStatus: contentStatus, studioStatus: studioStatus, integrationStatus: integrationStatus, traderStatus: traderStatus, systemHealth: systemHealth, dock: dock, nextScheduled: nextScheduled };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MergenStatus = api;
})(typeof window !== 'undefined' ? window : null);
