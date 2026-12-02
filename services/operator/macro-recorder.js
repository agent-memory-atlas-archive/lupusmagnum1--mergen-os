// Mergen OS - "Beni Izle ve Ogren" Hayalet Makro Kaydedici (macro-recorder/1)
// AutoCAD, Photoshop, VS Code veya Windows uygulamalarinda kullanicinin eylemlerini
// (pencere gecisleri, kisayollar, UIA buton tiklamalari, komutlar) dinleyip
// flows.js uyumlu, guvenli ve tekrar calistirilabilir K0/K1 akislarina derler.
'use strict';
const crypto = require('crypto');
const flows = require('./flows');
const { ROUTINE_APPS = [] } = require('./routines');

const SENSITIVE_PATTERN = /password|parola|sifre|şifre|secret|token|bank|kredi|kart|cvv|pin|otp|seed/i;
const AUTOCAD_COMMANDS = new Set(['LINE', 'TRIM', 'PLOT', 'CIRCLE', 'DIM', 'EXTEND', 'SAVE', 'ZOOM', 'MOVE', 'COPY', 'OFFSET', 'MIRROR']);
const PHOTOSHOP_SHORTCUTS = new Set(['Ctrl+J', 'Ctrl+T', 'Ctrl+Shift+S', 'Ctrl+M', 'Ctrl+L', 'Ctrl+Z', 'Ctrl+Shift+Alt+E', 'Ctrl+Alt+Z']);
const VSCODE_SHORTCUTS = new Set(['Ctrl+Shift+P', 'Ctrl+P', 'Ctrl+S', 'Ctrl+`', 'Ctrl+B', 'Ctrl+Shift+F', 'Ctrl+/']);

let currentSession = null;

function slugify(text) {
  return String(text || 'macro')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'macro-' + Date.now().toString(36);
}

function start({ name = 'Makro', app = null, tags = [] } = {}) {
  const id = 'macro_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');
  currentSession = {
    id,
    name: String(name || 'Makro').slice(0, 60),
    targetApp: app ? String(app).slice(0, 40) : null,
    tags: Array.isArray(tags) ? tags.slice(0, 5) : [],
    startedAt: new Date().toISOString(),
    events: [],
    active: true
  };
  try { require('../core/db').audit('user', 'macro:record_start', `${name} (${app || 'genel'})`, true); } catch (e) {}
  return {
    ok: true,
    recording: true,
    session: { id: currentSession.id, name: currentSession.name, startedAt: currentSession.startedAt }
  };
}

function recordEvent(ev = {}) {
  if (!currentSession || !currentSession.active) {
    return { ok: false, recorded: false, error: 'MACRO_NOT_RECORDING' };
  }
  const app = String(ev.app || '').trim();
  const title = String(ev.title || '').trim();
  const text = String(ev.text || ev.command || ev.name || ev.keys || '').trim();

  // Guvenlik filtresi: hassas anahtar kelimeleri iceren eylemler kaydedilmez
  if (SENSITIVE_PATTERN.test(app + ' ' + title + ' ' + text)) {
    return { ok: true, recorded: false, skipped: 'SENSITIVE_INPUT_IGNORED' };
  }

  if (currentSession.events.length >= 80) {
    return { ok: true, recorded: false, warning: 'MAX_EVENTS_REACHED' };
  }

  const rawEvent = {
    type: String(ev.type || 'action'),
    app: app || currentSession.targetApp || 'Windows',
    title: title.slice(0, 100),
    key: ev.key ? String(ev.key).slice(0, 40) : null,
    keys: ev.keys ? String(ev.keys).slice(0, 40) : null,
    command: ev.command ? String(ev.command).toUpperCase().slice(0, 40) : null,
    name: ev.name ? String(ev.name).slice(0, 80) : null,
    role: ev.role ? String(ev.role).slice(0, 30) : null,
    url: ev.url ? String(ev.url).slice(0, 300) : null,
    ts: Date.now()
  };

  currentSession.events.push(rawEvent);
  return { ok: true, recorded: true, count: currentSession.events.length };
}

function distill(events = [], { name = 'kayitli-makro', title = 'Kaydedilen Makro' } = {}) {
  const steps = [];
  let stepIndex = 1;
  const seenApps = new Set();
  const seenUrls = new Set();

  for (let i = 0; i < events.length; i++) {
    if (steps.length >= 8) break;
    const ev = events[i];
    if (!ev || typeof ev !== 'object') continue;

    // 1. Pencere / Uygulama Gecisi
    if (ev.type === 'window' || ev.app) {
      const appName = ev.app.toLowerCase();
      // Bilinen masaustu uygulamasi
      let canon = ev.app;
      if (/acad|autocad/i.test(ev.app)) canon = 'AutoCAD';
      else if (/photoshop/i.test(ev.app)) canon = 'Photoshop';
      else if (/code|vscode/i.test(ev.app)) canon = 'VS Code';
      else if (/chrome/i.test(ev.app)) canon = 'Chrome';
      else if (/notepad/i.test(ev.app)) canon = 'Notepad';

      if (!seenApps.has(canon.toLowerCase())) {
        seenApps.add(canon.toLowerCase());
        steps.push({
          id: 'step_' + (stepIndex++),
          tool: 'app_open',
          args: { app: canon },
          why: canon + ' uygulamasını aç'
        });
        if (steps.length >= 8) break;
      }
    }

    // 2. URL Baglantisi
    if (ev.url && /^https?:\/\//i.test(ev.url)) {
      if (!seenUrls.has(ev.url.toLowerCase())) {
        seenUrls.add(ev.url.toLowerCase());
        steps.push({
          id: 'step_' + (stepIndex++),
          tool: 'open_url',
          args: { url: ev.url },
          why: ev.url.slice(0, 40) + ' adresini aç'
        });
        if (steps.length >= 8) break;
      }
    }

    // 3. AutoCAD Ozel Komutu
    if (ev.command && AUTOCAD_COMMANDS.has(ev.command)) {
      const cmdName = `Command: ${ev.command}`;
      steps.push({
        id: 'step_' + (stepIndex++),
        tool: 'ui_click',
        args: { target: cmdName, name: cmdName, role: 'Command' },
        why: `AutoCAD ${ev.command} komutu`
      });
      if (steps.length >= 8) break;
    }

    // 4. Photoshop & VS Code Kisayolu
    const shortcut = ev.key || ev.keys;
    if (shortcut && (PHOTOSHOP_SHORTCUTS.has(shortcut) || VSCODE_SHORTCUTS.has(shortcut))) {
      steps.push({
        id: 'step_' + (stepIndex++),
        tool: 'ui_click',
        args: { target: shortcut, name: shortcut, role: 'Shortcut' },
        why: `${shortcut} kısayolu`
      });
      if (steps.length >= 8) break;
    }

    // 5. UIA Buton Tiklamasi
    if (ev.type === 'uia_click' || (ev.name && (ev.role === 'Button' || ev.role === 'MenuItem'))) {
      steps.push({
        id: 'step_' + (stepIndex++),
        tool: 'ui_click',
        args: { target: ev.name, name: ev.name, role: ev.role || 'Button' },
        why: `"${ev.name}" öğesine tıkla`
      });
      if (steps.length >= 8) break;
    }
  }

  // Eger hic adim cikmadiysa temel bir gozlem adimi ekle
  if (!steps.length) {
    steps.push({
      id: 'step_1',
      tool: 'app_open',
      args: { app: 'Notepad' },
      why: 'Varsayılan başlatma'
    });
  }

  const validName = slugify(name);
  const flowDef = {
    name: validName,
    title: String(title || 'Makro Akışı').slice(0, 80),
    description: `${steps.length} adımlı otomatik hayalet makro akışı`,
    trigger: { type: 'manual' },
    steps
  };

  return flowDef;
}

function stop({ saveAsFlow = false, flowName = null, title = null } = {}, ctx = {}) {
  const sess = currentSession;
  currentSession = null;
  if (!sess) {
    return { ok: false, error: 'Aktif bir makro kayıt oturumu bulunmuyor.', code: 'MACRO_NOT_RECORDING' };
  }

  sess.active = false;
  const name = flowName || sess.name;
  const flowTitle = title || sess.name;
  const flow = distill(sess.events, { name, title: flowTitle });

  let saved = false;
  let saveError = null;

  if (saveAsFlow) {
    try {
      const validated = flows.validate(flow);
      flows.saveDef(validated);
      saved = true;
      try { require('../core/db').audit('user', 'macro:flow_saved', flow.name, true); } catch (e) {}
    } catch (e) {
      saveError = e.message;
    }
  }

  return {
    ok: true,
    sessionId: sess.id,
    eventCount: sess.events.length,
    stepCount: flow.steps.length,
    flow,
    saved,
    saveError,
    note: saved ? `Makro "${flow.name}" akış olarak kaydedildi ve onay kuyruğunda etkinleştirilebilir.` : 'Makro akışı hazırlandı (onaylamadan çalışmaz).'
  };
}

function status() {
  return {
    isRecording: !!(currentSession && currentSession.active),
    session: currentSession ? {
      id: currentSession.id,
      name: currentSession.name,
      targetApp: currentSession.targetApp,
      startedAt: currentSession.startedAt,
      eventsCount: currentSession.events.length
    } : null
  };
}

const TOOL = {
  name: 'macro_record',
  risk: 'internal',
  description: 'Beni Izle ve Ogren hayalet makro kaydini yonetir (action=start: AutoCAD, Photoshop, VS Code aksiyonlarini dinler; action=stop: flows.js akisina derler; action=status: kayit durumunu gosterir).',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['start', 'stop', 'status'] },
      name: { type: 'string', description: 'Makro adı' },
      app: { type: 'string', description: 'Hedef uygulama (AutoCAD, Photoshop, VS Code)' },
      saveAsFlow: { type: 'boolean', description: 'Akışı kaydet' },
      flowName: { type: 'string', description: 'Akış adı' }
    }
  },
  run: (a = {}, c = {}) => {
    const act = (a && a.action) || 'status';
    if (act === 'start') return start(a);
    if (act === 'stop') return stop(a, c);
    return status();
  }
};

const TOOLS = [TOOL];

module.exports = {
  start,
  recordEvent,
  stop,
  distill,
  status,
  TOOL,
  TOOLS,
  AUTOCAD_COMMANDS,
  PHOTOSHOP_SHORTCUTS,
  VSCODE_SHORTCUTS
};
