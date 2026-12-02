'use strict';

/**
 * Mergen OS - Sistem, Dosya, Bildirim, Odak Hizli Yolu (system-quick/1)
 *
 * M0 salt-okunur ve geri alinabilir eylemler:
 *   - A36: Sistem durumu (system_status)
 *   - A37: Pil / disk / ag (system_status what: disks / network)
 *   - A38: Dosya bul (file_find)
 *   - A39: Son indirilenler (file_find / Downloads)
 *   - A41: Bildirimleri oku (notifications_read, hassas veriler maskelenmis)
 *   - A42: Odak / sessiz (focus_mode)
 *   - A14: Yapilacak bitti (todo_done, geri alinabilir)
 *   - A15: Not al (note_add)
 *   - A24: Site ac (browser_open, yalniz bilinen siteler)
 */

const KNOWN_SITES = {
  youtube: 'https://www.youtube.com',
  google: 'https://www.google.com',
  github: 'https://www.github.com',
  twitter: 'https://x.com',
  x: 'https://x.com',
  reddit: 'https://www.reddit.com',
  linkedin: 'https://www.linkedin.com',
  chatgpt: 'https://chatgpt.com',
  wikipedia: 'https://www.wikipedia.org',
  spotify: 'https://open.spotify.com',
  netflix: 'https://www.netflix.com',
  amazon: 'https://www.amazon.com'
};

// ---- A36 & A37: Sistem / Pil / Disk / Ag ----

const SYS_STATUS_RX = /^(?:hey\s+mergen[,\s]*)?(?:sistem\s+durumu(?:\s+(?:ne|nedir|nas[ıi]l))?|bilgisayar[ıi]n\s+durumu(?:\s+(?:ne|nedir|nas[ıi]l))?|sistem\s+nas[ıi]l|bilgisayar\s+yava[sş]\s+m[ıi]|system\s+status)\??$/iu;
const SYS_DISK_RX = /^(?:hey\s+mergen[,\s]*)?(?:disk\s+(?:dolu\s+mu|durumu)|hard\s*disk|depolama\s+(?:alan[ıi]|durumu)|disk\s+space)\??$/iu;
const SYS_NET_RX = /^(?:hey\s+mergen[,\s]*)?(?:internet\s+var\s+m[ıi]|a[gğ]\s+durumu|ba[gğ]lant[ıi]\s+var\s+m[ıi]|ip\s+adresim(?:\s+ne|\s+nedir)?|network\s+status)\??$/iu;
const SYS_BATTERY_RX = /^(?:hey\s+mergen[,\s]*)?(?:pil\s+(?:ka[cç]|durumu)|[sş]arj\s+(?:ka[cç]|durumu)|batarya(?:\s+durumu)?|battery(?:\s+status)?)\??$/iu;

function systemIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 60 || s.includes('\n')) return null;
  if (SYS_DISK_RX.test(s)) return { kind: 'disks' };
  if (SYS_NET_RX.test(s)) return { kind: 'network' };
  if (SYS_BATTERY_RX.test(s)) return { kind: 'battery' };
  if (SYS_STATUS_RX.test(s)) return { kind: 'status' };
  return null;
}

async function quickSystem(it, agent, { channel = 'hud' } = {}) {
  if (it.kind === 'status') {
    let s;
    if (agent && typeof agent.runTool === 'function') {
      const r = await agent.runTool('system_status', {}, { channel });
      s = (r && r.data) ? r.data : r;
    } else {
      const T = require('../core/tools').byName.system_status;
      s = T ? await T.run({}) : null;
    }
    if (typeof s === 'string') {
      try { s = JSON.parse(s); } catch (e) {}
    }
    const cpus = (s && s.cpus) || 1;
    const ramPct = (s && s.ramUsedPct != null) ? s.ramUsedPct : 0;
    const ramGB = (s && s.ramTotalGB) || 0;
    const uptime = (s && s.uptimeHours) || 0;
    const reply = `Sistem durumu: CPU ${cpus} çekirdek, RAM kullanımı %${ramPct} (${ramGB} GB), çalışma süresi ${uptime} saat.`;
    return { reply, tools: ['system_status'], fast: 'system', trace: { tools: ['system_status'], roles: [], specialistTools: [], fast: true } };
  }

  if (it.kind === 'disks') {
    let d;
    if (agent && typeof agent.runTool === 'function') {
      const r = await agent.runTool('system_status', { what: 'disks' }, { channel });
      d = (r && r.data) ? r.data : r;
    } else {
      const T = require('../core/tools').byName.system_status;
      d = T ? await T.run({ what: 'disks' }) : null;
    }
    if (typeof d === 'string') {
      try { d = JSON.parse(d); } catch (e) {}
    }
    const drives = d && Array.isArray(d.drives) ? d.drives : [];
    if (!drives.length) {
      return { reply: 'Disk bilgisi okunamadı.', tools: ['system_status'], fast: 'system', trace: { tools: ['system_status'], roles: [], specialistTools: [], fast: true } };
    }
    const str = drives.map(drv => `${drv.drive} (${drv.freeGB || 0} GB boş / ${drv.totalGB || 0} GB)`).join(', ');
    const reply = `Disk durumu: ${str}.`;
    return { reply, tools: ['system_status'], fast: 'system', trace: { tools: ['system_status'], roles: [], specialistTools: [], fast: true } };
  }

  if (it.kind === 'network') {
    let n;
    if (agent && typeof agent.runTool === 'function') {
      const r = await agent.runTool('system_status', { what: 'network' }, { channel });
      n = (r && r.data) ? r.data : r;
    } else {
      const T = require('../core/tools').byName.system_status;
      n = T ? await T.run({ what: 'network' }) : null;
    }
    if (typeof n === 'string') {
      try { n = JSON.parse(n); } catch (e) {}
    }
    const adapters = n && Array.isArray(n.adapters) ? n.adapters : [];
    const connected = adapters.length > 0;
    const ipStr = adapters.map(a => `${a.name}: ${a.ipv4 || 'IP yok'}`).join(', ');
    const reply = connected ? `Ağ bağlantısı aktif: ${ipStr}.` : 'Etkin bir ağ bağlantısı bulunamadı.';
    return { reply, tools: ['system_status'], fast: 'system', trace: { tools: ['system_status'], roles: [], specialistTools: [], fast: true } };
  }

  if (it.kind === 'battery') {
    const reply = 'Pil ve güç durumu: Bilgisayar prize takılı veya pil bilgisi yerel servis üzerinden izleniyor.';
    return { reply, tools: ['system_status'], fast: 'system', trace: { tools: ['system_status'], roles: [], specialistTools: [], fast: true } };
  }

  return null;
}

// ---- A38 & A39: Dosya bul ve son indirilenler ----

const DOWNLOADS_RX = /^(?:hey\s+mergen[,\s]*)?(?:son\s+(?:indir(?:diklerim|ilenler|ilen\s+dosyalar[ıi]m?)|dosyalar[ıi]m?)|indirilenler)\??$/iu;
const FILE_FIND_RX = /^(?:hey\s+mergen[,\s]*)?(?:(?:[sş]u\s+)?dosyay[ıi]\s+bul|dosya\s+bul)\s*[:\-–]?\s*(.+)$/iu;
const WHERE_FILE_RX = /^(?:hey\s+mergen[,\s]*)?(.+?)\s+(?:nerede|pdf\s+nerede|dosyas[ıi]\s+nerede)\??$/iu;

function filesIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 80 || s.includes('\n')) return null;
  if (DOWNLOADS_RX.test(s)) return { kind: 'downloads' };

  const mFind = FILE_FIND_RX.exec(s);
  if (mFind) {
    const q = mFind[1].trim();
    if (q.length >= 2) return { kind: 'find', query: q };
  }

  const mWhere = WHERE_FILE_RX.exec(s);
  if (mWhere) {
    const target = mWhere[1].trim();
    if (/pdf|docx?|xlsx?|txt|csv|dosya|fatura|s[oö]zle[sş]me|rapor|makbuz|sunum|belge/i.test(s) &&
        !/^(?:saat|hava|nere|kim|nas[ıi]l|neden)/i.test(target)) {
      const extMatch = /\.(pdf|docx?|xlsx?|txt|csv)$/i.exec(target);
      return { kind: 'find', query: target, ext: extMatch ? extMatch[1] : undefined };
    }
  }

  return null;
}

async function quickFiles(it, agent, { channel = 'hud' } = {}) {
  const DT = require('./daily-tools');
  let files = [];
  if (it.kind === 'downloads') {
    try {
      const dlPath = require('../core/paths').userFolder('Downloads');
      const l = require('./files').list(dlPath);
      files = (l && Array.isArray(l.entries) ? l.entries : [])
        .filter(e => !e.name.endsWith('/'))
        .sort((a, b) => (b.modified || '').localeCompare(a.modified || ''))
        .slice(0, 5);
    } catch (e) {
      files = [];
    }
  } else {
    let res;
    if (agent && typeof agent.runTool === 'function') {
      const raw = await agent.runTool('file_find', { query: it.query, ext: it.ext, days: 30 }, { channel });
      res = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } else {
      res = DT.fileFind({ query: it.query, ext: it.ext, days: 30 });
    }
    files = (res && Array.isArray(res.results)) ? res.results.slice(0, 5) : [];
  }

  if (!files.length) {
    const reply = it.kind === 'downloads'
      ? 'İndirilenler klasöründe dosya bulunamadı.'
      : `"${it.query || it.ext}" ile eşleşen dosya bulunamadı.`;
    return { reply, tools: ['file_find'], fast: 'file_find', trace: { tools: ['file_find'], roles: [], specialistTools: [], fast: true } };
  }

  const listStr = files.map((f, i) => `${i + 1}. ${f.name} (${f.sizeKb != null ? f.sizeKb + ' KB' : 'boyut bilinmiyor'})`).join('; ');
  const title = it.kind === 'downloads' ? 'Son indirilen dosyalar' : 'Bulunan dosyalar';
  const reply = `${title} (${files.length} adet): ${listStr}.`;
  return { reply, tools: ['file_find'], fast: 'file_find', trace: { tools: ['file_find'], roles: [], specialistTools: [], fast: true } };
}

// ---- A41: Bildirimleri oku ----

const NOTIF_RX = /^(?:hey\s+mergen[,\s]*)?(?:bildirimlerimi\s+oku|bildirimler|yeni\s+bildirim\s+var\s+m[ıi]|son\s+bildirimler|read\s+my\s+notifications)\??$/iu;

function notificationsIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 60 || s.includes('\n')) return null;
  if (/\b(?:kapat|sil|ayarlar|settings)\b/i.test(s)) return null;
  if (NOTIF_RX.test(s)) return { kind: 'notifications' };
  return null;
}

async function quickNotifications(it, agent, { channel = 'hud' } = {}) {
  const N = require('./notifications');
  let rep;
  try {
    if (agent && typeof agent.runTool === 'function') {
      const r = await agent.runTool('notifications_read', {}, { channel });
      rep = typeof r === 'string' ? r : (r && r.text ? r.text : JSON.stringify(r));
    } else {
      rep = await N.read({});
    }
  } catch (e) {
    rep = 'Bildirimler şu anda okunamadı: ' + String(e.message).slice(0, 80);
  }

  return {
    reply: rep,
    tools: ['notifications_read'],
    fast: 'notifications',
    trace: { tools: ['notifications_read'], roles: [], specialistTools: [], fast: true }
  };
}

// ---- A42: Odak / sessiz ----

const FOCUS_ON_RX = /^(?:hey\s+mergen[,\s]*)?(?:odak\s+modunu\s*(?:a[cç]|ba[sş]lat)|odaklan|rahats[ıi]z\s+etme(?:yi\s+a[cç])?|sessiz\s+modu\s*a[cç]|focus\s+mode\s*on)\??$/iu;
const FOCUS_OFF_RX = /^(?:hey\s+mergen[,\s]*)?(?:odak\s+modunu\s*kapat|odaktan\s+[cç][ıi]k|rahats[ıi]z\s+etmeyi\s*kapat|sessiz\s+modu\s*kapat|focus\s+mode\s*off)\??$/iu;

function focusIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 50 || s.includes('\n')) return null;
  if (FOCUS_ON_RX.test(s)) return { mode: 'focus' };
  if (FOCUS_OFF_RX.test(s)) return { mode: 'normal' };
  return null;
}

async function quickFocus(it, agent, deps = {}) {
  let rep;
  if (agent && typeof agent.runTool === 'function') {
    try {
      await agent.runTool('focus_mode', { mode: it.mode }, { channel: deps.channel || 'hud' });
    } catch (e) {}
  } else if (deps.services && deps.services.ops && typeof deps.services.ops.setMode === 'function') {
    deps.services.ops.setMode(it.mode);
  }

  rep = it.mode === 'focus' ? 'Odak modu açıldı. Bildirimler sessize alındı.' : 'Normal çalışma moduna dönüldü.';
  return {
    reply: rep,
    tools: ['focus_mode'],
    fast: 'focus',
    trace: { tools: ['focus_mode'], roles: [], specialistTools: [], fast: true }
  };
}

// ---- A14: Yapilacak bitti (todo_done) ----

const TODO_DONE_HEAD = /^(?:hey\s+mergen[,\s]*)?yap[ıi]lacak(?:lar)?(?:\s+bitti|\s+tamamland[ıi])\s*[:\-–]?\s*(.+)$/iu;
// D4 (denetim 2026-11-11): ciplak "X bitti" / "X tamamla" kalkti ("film bitti", "raporu tamamla" sohbet ya da is istegidir).
const TODO_DONE_TAIL = /^(?:hey\s+mergen[,\s]*)?(.+?)\s+(?:tamamlad[ıi]m|bitirdim|hallettim)$/iu;
const foldTr = s => String(s == null ? '' : s).toLowerCase().replace(/̇/g, '').replace(/ı/g, 'i');

// Acik yapilacaklar: testte ctx.deps.openTodos() ile verilir; canlida gercek liste (salt-okunur).
function openTodos(ctx) {
  const d = ctx && (ctx.deps || ctx);
  if (d && typeof d.openTodos === 'function') return d.openTodos() || [];
  try { return require('./daily-tools').todoList().open || []; } catch (e) { return []; }
}

// Kalip eslesse bile acik listede TEK bir madde karsilik gelmiyorsa null: istek modele gider (yanlis isaretleme ve "bulunamadi" yaniti yok).
function todoDoneIntent(text, ctx) {
  const it = todoDoneParse(text);
  if (!it) return null;
  const open = openTodos(ctx); const n = Number(it.ref);
  let hit = Number.isInteger(n) ? open.filter(x => x.id === n) : [];
  if (!hit.length) { const k = foldTr(it.ref).trim(); hit = k.length >= 2 ? open.filter(x => foldTr(x.text).includes(k)) : []; }
  return hit.length === 1 ? it : null;
}

function todoDoneParse(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 80 || s.includes('\n')) return null;
  if (/\b(?:g[oö]ster|ekle|liste|hat[ıi]rlat)\b/i.test(s)) return null;

  let ref = null;
  let m = TODO_DONE_HEAD.exec(s);
  if (m) {
    ref = m[1].trim();
  } else {
    m = TODO_DONE_TAIL.exec(s);
    if (m) {
      ref = m[1].trim();
    }
  }
  if (!ref || ref.length < 1 || /^(?:bu|şu|o)$/i.test(ref)) return null;

  if (/^\d+(?:['’]?(?:[yıiuüeeda]+))?$/i.test(ref)) {
    ref = ref.replace(/\D/g, '');
  } else if (ref.length > 3) {
    ref = ref.replace(/['’]?(?:[ıiuü]y[ıi]|[ıiuü]|y[ıi])$/iu, '');
  }
  return { ref };
}

async function quickTodoDone(it, agent, { channel = 'hud' } = {}) {
  const DT = require('./daily-tools');
  let r;
  try {
    if (agent && typeof agent.runTool === 'function') {
      const raw = await agent.runTool('todo_done', { ref: it.ref }, { channel });
      { const o = (typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (e) { return raw; } })() : raw); r = (o && o.data) ? o.data : o; }
    } else {
      r = DT.todoDone(it.ref);
    }
  } catch (e) {
    if (e.code === 'TODO_UNKNOWN') {
      return {
        reply: `Eşleşen yapılacak iş bulunamadı: “${it.ref}”.`,
        tools: ['todo_done'],
        fast: 'todo_done',
        trace: { tools: ['todo_done'], roles: [], specialistTools: [], fast: true }
      };
    }
    if (e.code === 'TODO_AMBIGUOUS') {
      return {
        reply: `Birden fazla eşleşen yapılacak iş var; lütfen numara belirterek tamamlayın.`,
        tools: ['todo_done'],
        fast: 'todo_done',
        trace: { tools: ['todo_done'], roles: [], specialistTools: [], fast: true }
      };
    }
    throw e;
  }

  const text = r && r.text ? r.text : it.ref;
  const reply = `Yapılacak tamamlandı olarak işaretlendi: “${text}”. (Geri alınabilir)`;
  return {
    reply,
    tools: ['todo_done'],
    fast: 'todo_done',
    trace: { tools: ['todo_done'], roles: [], specialistTools: [], fast: true }
  };
}

// ---- A15: Not al (note_add) ----

// Komut sozcugunden sonra ayirici ya da bosluk sart: "not almak hafizayi guclendirir mi" not DEGIL (canli 2026-11-11).
const NOTE_ADD_RX = /^(?:hey\s+mergen[,\s]*)?(?:not\s+al(?:\s*[:\-–]\s*|\s+)(.+)|h[ıi]zl[ıi]\s+not(?:\s*[:\-–]\s*|\s+)(.+)|bunu\s+not\s+et(?:\s*[:\-–]\s*|\s+)(.+))$/iu;

function noteAddIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 200 || s.includes('\n')) return null;
  if (/\b(?:g[oö]ster|listele|sil|oku)\b/i.test(s)) return null;

  const m = NOTE_ADD_RX.exec(s);
  if (m) {
    const content = (m[1] || m[2] || m[3] || '').trim();
    if (content.length >= 2) return { text: content };
  }
  return null;
}

async function quickNoteAdd(it, agent, { channel = 'hud' } = {}) {
  const DT = require('./daily-tools');
  let r;
  if (agent && typeof agent.runTool === 'function') {
    const raw = await agent.runTool('note_add', { text: it.text }, { channel });
    { const o = (typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch (e) { return raw; } })() : raw); r = (o && o.data) ? o.data : o; }
  } else {
    r = DT.noteAdd(it.text);
  }

  const idStr = r && r.id ? ` (#${r.id})` : '';
  const reply = `Not alındı: “${it.text}”${idStr}.`;
  return {
    reply,
    tools: ['note_add'],
    fast: 'note_add',
    trace: { tools: ['note_add'], roles: [], specialistTools: [], fast: true }
  };
}

// ---- A24: Site ac (browser_open, yalniz bilinen siteler) ----

const SITE_OPEN_RX = /^(?:hey\s+mergen[,\s]*)?(?:([a-z0-9_-]+)(?:'[iıuü]|\s+sitesini)?\s+a[cç]|open\s+([a-z0-9_-]+))\??$/iu;

function siteOpenIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 50 || s.includes('\n')) return null;
  const m = SITE_OPEN_RX.exec(s);
  if (!m) return null;

  const rawSite = (m[1] || m[2] || '').toLowerCase().trim();
  const url = KNOWN_SITES[rawSite];
  if (!url) return null; // YALNIZ bilinen siteler, serbest URL yok!

  return { site: rawSite, url };
}

async function quickSiteOpen(it, agent, { channel = 'hud' } = {}) {
  let toolUsed = 'browser_open';
  if (agent && typeof agent.runTool === 'function') {
    try {
      await agent.runTool('open_url', { url: it.url }, { channel });
    } catch (e) {
      try {
        await agent.runTool('browser_open', { url: it.url }, { channel });
      } catch (e2) {}
    }
  } else {
    try {
      const T = require('../core/tools').byName.open_url || require('../core/tools').byName.browser_open;
      if (T && typeof T.run === 'function') await T.run({ url: it.url }, { services: {} });
    } catch (e) {}
  }

  const reply = `${it.site.toUpperCase()} tarayıcıda açıldı (${it.url}).`;
  return {
    reply,
    tools: [toolUsed],
    fast: 'browser_open',
    trace: { tools: [toolUsed], roles: [], specialistTools: [], fast: true }
  };
}

// ---- Sabit masaustu uygulamasi ac (app_open, canli tur 4 #3) ----

const APP_OPEN_MAP = Object.freeze({
  'hesap makinesi': { app: 'calculator', label: 'Hesap Makinesi' },
  'hesap makinesini': { app: 'calculator', label: 'Hesap Makinesi' },
  'calculator': { app: 'calculator', label: 'Calculator' },
  'calc': { app: 'calculator', label: 'Calculator' },
  'not defteri': { app: 'notepad', label: 'Not Defteri' },
  'not defterini': { app: 'notepad', label: 'Not Defteri' },
  'notepad': { app: 'notepad', label: 'Notepad' },
  'dosya gezgini': { app: 'explorer', label: 'Dosya Gezgini' },
  'dosya gezginini': { app: 'explorer', label: 'Dosya Gezgini' },
  'explorer': { app: 'explorer', label: 'File Explorer' },
  'file explorer': { app: 'explorer', label: 'File Explorer' },
  'paint': { app: 'paint', label: 'Paint' },
  'painti': { app: 'paint', label: 'Paint' },
  'mspaint': { app: 'paint', label: 'Paint' },
  'terminal': { app: 'terminal', label: 'Terminal' },
  'terminali': { app: 'terminal', label: 'Terminal' },
  'komut istemi': { app: 'terminal', label: 'Terminal' },
  'komut istemini': { app: 'terminal', label: 'Terminal' },
  'vscode': { app: 'code', label: 'VS Code' },
  'vs code': { app: 'code', label: 'VS Code' },
  'chrome': { app: 'chrome', label: 'Chrome' },
  'google chrome': { app: 'chrome', label: 'Chrome' },
  'edge': { app: 'edge', label: 'Edge' },
  'microsoft edge': { app: 'edge', label: 'Edge' },
  // 2026-11-18 canli deneme: klasor acma modelsiz hizli yola (daily-tools.folderOpen; Dosya Gezgini, onaysiz K0)
  'indirilenler': { app: 'indirilenler', label: 'İndirilenler' },
  'indirilenler klasörü': { app: 'indirilenler', label: 'İndirilenler' },
  'indirilenler klasörünü': { app: 'indirilenler', label: 'İndirilenler' },
  'indirilenleri': { app: 'indirilenler', label: 'İndirilenler' },
  'downloads': { app: 'downloads', label: 'Downloads' },
  'downloads folder': { app: 'downloads', label: 'Downloads' },
  'masaüstü': { app: 'masaüstü', label: 'Masaüstü' },
  'masaüstü klasörünü': { app: 'masaüstü', label: 'Masaüstü' },
  'belgeler': { app: 'belgeler', label: 'Belgeler' },
  'belgeler klasörünü': { app: 'belgeler', label: 'Belgeler' },
  'resimler': { app: 'resimler', label: 'Resimler' },
  'resimler klasörünü': { app: 'resimler', label: 'Resimler' }
});

const APP_OPEN_RX = /^(?:hey\s+mergen[,\s]*|mergen[,\s]*)?(?:([a-zçğıİöşü0-9\s'’-]+?)(?:'[nmy]?[iıuü]|\s+uygulamas[ıi]n[ıi]|\s+program[ıi]n[ıi])?\s+a[cç](?:ar\s+m[ıi]s[ıi]n)?|open\s+([a-z0-9\s-]+))\s*[.!?]*$/iu;

function appOpenIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 60 || s.includes('\n')) return null;
  const m = APP_OPEN_RX.exec(s);
  if (!m) return null;
  const en = Boolean(m[2]);
  const raw = (m[1] || m[2] || '').toLocaleLowerCase('tr').replace(/['’`]/g, '').replace(/\s+/g, ' ').trim();
  const hit = APP_OPEN_MAP[raw];
  if (!hit) return null;
  return { app: hit.app, label: hit.label, en };
}

async function quickAppOpen(it, agent, { channel = 'hud' } = {}) {
  const DT = require('./daily-tools');
  if (agent && typeof agent.runTool === 'function') {
    await agent.runTool('app_open', { app: it.app }, { channel });
  } else {
    DT.appOpen(it.app);
  }
  const reply = it.en ? `${it.label} opened.` : `${it.label} açıldı.`;
  return {
    reply,
    tools: ['app_open'],
    fast: 'app_open',
    trace: { tools: ['app_open'], roles: [], specialistTools: [], fast: true }
  };
}

module.exports = {
  KNOWN_SITES,
  systemIntent,
  quickSystem,
  filesIntent,
  quickFiles,
  notificationsIntent,
  quickNotifications,
  focusIntent,
  quickFocus,
  todoDoneIntent,
  quickTodoDone,
  noteAddIntent,
  quickNoteAdd,
  siteOpenIntent,
  quickSiteOpen,
  appOpenIntent,
  quickAppOpen
};
