// Mergen OS - Yarida kalan isler takibi (interrupted-work/1; J1).
// Yeniden baslatmayla yarida kalan workflow, onayli arac veya agir is "cozulmemis (interrupted)" olarak isaretlenir.
// ASLA kendiliginden tekrar calistirilmaz. Kullanici yerel HUD'dan "Bir kez calistir" (YENI onay ister) ya da "Kapat" der.
// Kayit mevcut ops_state tablosunda; yeni tablo yok; argumanlar secret-scanner ile redakte edilir.
'use strict';

const VERSION = 'interrupted-work/1';
const KEY_INFLIGHT = 'interrupted.inflight';
const KEY_ITEMS = 'interrupted.items';
const MAX_ITEMS = 100;

let customStore = null;

function dbStore() {
  const { db, audit } = require('./db');
  db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return {
    get: k => {
      try {
        const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k);
        return r && r.v ? JSON.parse(r.v) : null;
      } catch (e) { return null; }
    },
    put: (k, v) => {
      try {
        db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v));
      } catch (e) {}
    },
    audit: (actor, action, detail) => { try { audit(actor, action, detail, true); } catch (e) {} },
  };
}

function S() { return customStore || dbStore(); }
function useStore(st) { customStore = st; }

function redactSafe(val, maxLen = 400) {
  let str = typeof val === 'string' ? val : (() => { try { return JSON.stringify(val || {}); } catch (e) { return ''; } })();
  try { str = require('./secret-scanner').redact(str); } catch (e) {}
  return str.slice(0, maxLen);
}

function redactArgsObj(args) {
  if (!args || typeof args !== 'object') return {};
  try {
    const red = redactSafe(JSON.stringify(args), 2000);
    return JSON.parse(red);
  } catch (e) {
    return { summary: redactSafe(args, 300) };
  }
}

function getInFlight() {
  const m = S().get(KEY_INFLIGHT);
  return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
}

function getItems() {
  const list = S().get(KEY_ITEMS);
  return Array.isArray(list) ? list : [];
}

function saveItems(list) {
  S().put(KEY_ITEMS, list.slice(-MAX_ITEMS));
}

function markInFlight(key, info = {}, { now = new Date() } = {}) {
  const k = String(key || '').trim();
  if (!k) return null;
  const map = getInFlight();
  const rec = {
    id: k,
    kind: String(info.kind || 'approval'), // 'approval' | 'job' | 'flow'
    tool: String(info.tool || ''),
    approvalId: info.approvalId != null ? Number(info.approvalId) : null,
    jobId: info.jobId != null ? Number(info.jobId) : null,
    jobKind: info.jobKind ? String(info.jobKind) : null,
    flowName: info.flowName ? String(info.flowName) : null,
    runId: info.runId ? String(info.runId) : null,
    label: redactSafe(info.label || info.tool || k, 160),
    args: redactArgsObj(info.args),
    argsSummary: redactSafe(info.args || '', 300),
    channel: String(info.channel || 'hud'),
    startedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
  };
  map[k] = rec;
  S().put(KEY_INFLIGHT, map);
  return rec;
}

function clearInFlight(key) {
  const k = String(key || '').trim();
  if (!k) return;
  const map = getInFlight();
  if (Object.prototype.hasOwnProperty.call(map, k)) {
    delete map[k];
    S().put(KEY_INFLIGHT, map);
  }
}

// Acilista cagirilir (app.js boot): yarida kalanlari 'interrupted' isaretler.
// ASLA hicbir isi kendiliginden tekrar calistirmaz!
function reconcileOnBoot({ now = new Date(), flows = null } = {}) {
  const ts = (now instanceof Date ? now : new Date(now)).toISOString();
  const map = getInFlight();
  const items = getItems();
  const existingIds = new Set(items.map(x => x.id));
  const newlyInterrupted = [];

  for (const [k, rec] of Object.entries(map)) {
    const itemId = `int:${k}:${ts.slice(0, 19)}`;
    if (!existingIds.has(itemId)) {
      const entry = {
        ...rec,
        id: itemId,
        sourceKey: k,
        status: 'interrupted',
        interruptedAt: ts,
        closedAt: null,
        requeuedApprovalId: null,
      };
      items.push(entry);
      newlyInterrupted.push(entry);
    }
  }
  if (Object.keys(map).length > 0) S().put(KEY_INFLIGHT, {});

  // Workflow calismalarini da denetle (status:'running' -> 'interrupted')
  const F = flows || (() => { try { return require('../operator/flows'); } catch (e) { return null; } })();
  if (F && typeof F.recoverInterrupted === 'function') {
    const recoveredFlows = F.recoverInterrupted({ now }) || [];
    for (const r of recoveredFlows) {
      const fid = `flow:${r.id}`;
      if (!items.some(x => x.sourceKey === fid && x.status === 'interrupted')) {
        const entry = {
          id: fid,
          sourceKey: fid,
          kind: 'flow',
          tool: 'flow_resume',
          flowName: r.flow,
          runId: r.id,
          label: `Workflow "${r.flow}" (#${r.id})`,
          lastStep: r.lastStep || null,
          log: Array.isArray(r.log) ? r.log.slice(-10) : [],
          startedAt: r.startedAt || ts,
          status: 'interrupted',
          interruptedAt: r.interruptedAt || ts,
          closedAt: null,
          requeuedApprovalId: null,
        };
        items.push(entry);
        newlyInterrupted.push(entry);
      }
    }
  }

  if (newlyInterrupted.length > 0) {
    saveItems(items);
    S().audit('system', 'interrupted:reconcile', `${newlyInterrupted.length} yarida kalan is isaretlendi (otomatik tekrar YOK).`);
  }
  return { count: newlyInterrupted.length, items: newlyInterrupted };
}

function list({ includeClosed = false } = {}) {
  const items = getItems();
  const out = includeClosed ? items : items.filter(x => x.status === 'interrupted');
  return out.slice().reverse();
}

function dismiss(id, { now = new Date() } = {}) {
  const items = getItems();
  const item = items.find(x => x.id === String(id || ''));
  if (!item) throw Object.assign(new Error('INTERRUPTED_NOT_FOUND'), { code: 'INTERRUPTED_NOT_FOUND' });
  item.status = 'closed';
  item.closedAt = (now instanceof Date ? now : new Date(now)).toISOString();
  saveItems(items);
  S().audit('user', 'interrupted:dismiss', `${item.id} (${item.label})`);
  return item;
}

// "Bir kez calistir": YALNIZ yerel HUD'dan. Eski onay gecersizdir; HER ZAMAN yeni onay ister (asla dogrudan calistirmaz).
// Render isleri icin ikinci yol acmaz, mevcut render-backlog'a (/backlog) yonlendirir.
function runOnce(id, { requestApproval = null, channel = 'hud', now = new Date() } = {}) {
  const items = getItems();
  const item = items.find(x => x.id === String(id || '') && x.status === 'interrupted');
  if (!item) throw Object.assign(new Error('INTERRUPTED_NOT_FOUND'), { code: 'INTERRUPTED_NOT_FOUND' });

  // Render isleri: mevcut render-backlog yoluna yonlendir (ikinci yol yok)
  if (item.jobKind === 'render' || item.tool === 'video_studio_render') {
    return {
      ok: true,
      redirect: '/backlog',
      item,
      note: 'Yarıda kalan render işleri Bekleyen Fikirler (/backlog) sayfasından yeniden onaya sunulur.',
    };
  }

  if (typeof requestApproval !== 'function') {
    throw Object.assign(new Error('APPROVAL_QUEUE_UNAVAILABLE'), { code: 'APPROVAL_QUEUE_UNAVAILABLE' });
  }

  const tool = item.tool || 'unknown';
  const args = item.kind === 'flow'
    ? { runId: item.runId, flow: item.flowName, reason: `Yarıda kalan workflow (${item.flowName}) bir kez çalıştırma isteği (yeni onay)` }
    : { ...(item.args && typeof item.args === 'object' ? item.args : {}), reason: `Yarıda kalan iş (${item.label}) için yeniden onay isteği` };

  const ap = requestApproval(tool, args, channel);
  item.status = 'requeued';
  item.requeuedApprovalId = ap && ap.id ? ap.id : null;
  item.closedAt = (now instanceof Date ? now : new Date(now)).toISOString();
  saveItems(items);
  S().audit('user', 'interrupted:run_once', `${item.id} -> yeni onay #${item.requeuedApprovalId}`);
  return {
    ok: true,
    queued: item.requeuedApprovalId,
    item,
    note: `Eski onay geçersiz; yeni onay isteği oluşturuldu (#${item.requeuedApprovalId}). Onaylar sayfasından onaylayabilirsiniz.`,
  };
}

module.exports = {
  VERSION,
  KEY_INFLIGHT,
  KEY_ITEMS,
  useStore,
  markInFlight,
  clearInFlight,
  reconcileOnBoot,
  list,
  dismiss,
  runOnce,
};
