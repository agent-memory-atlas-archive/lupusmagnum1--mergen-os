// Mergen OS - Business modulu: takip motoru ve is gunu brifingi (B4; saf, LLM'siz, saat enjekte edilebilir)
'use strict';

const { store: defaultStore } = require('./store');
const { isClosedStage } = require('./pipeline');

const DAY_MS = 24 * 3600e3;
const DEFAULT_WORKDAYS = Object.freeze([1, 2, 3, 4, 5]); // Pazartesi..Cuma (0=Pazar..6=Cumartesi)
const STATE_KEY = 'business.followupState';
const KEY_RX = /^[a-z0-9_:-]{1,160}$/i;

function followupKey(item = {}) {
  const rule = String(item.rule || 'item').trim().replace(/[^a-z0-9_-]+/gi, '_');
  if (item.quoteId != null) return `${rule}:quote:${item.quoteId}`;
  if (item.dealId != null) return `${rule}:deal:${item.dealId}`;
  if (item.contactId != null) return `${rule}:contact:${item.contactId}`;
  return `${rule}:all`;
}

function readAllFollowupState(db) {
  try {
    const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(STATE_KEY);
    if (r && r.v) {
      const parsed = JSON.parse(r.v);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return {};
}

function readFollowupState(db, companyId) {
  if (companyId == null) return {};
  const all = readAllFollowupState(db);
  const coMap = all[String(companyId)];
  return coMap && typeof coMap === 'object' && !Array.isArray(coMap) ? coMap : {};
}

function writeFollowupState(db, companyId, map) {
  db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  const all = readAllFollowupState(db);
  all[String(companyId)] = map;
  db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v')
    .run(STATE_KEY, JSON.stringify(all));
}

function parseDate(s) {
  if (!s) return null;
  if (s instanceof Date) return Number.isFinite(s.getTime()) ? s : null;
  const raw = String(s).trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw + 'T00:00:00' : raw.replace(' ', 'T');
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d : null;
}

function fmtDay(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function normalizeWorkdays(input) {
  if (Array.isArray(input)) {
    const clean = [...new Set(input.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))];
    return clean.length ? clean.sort((a, b) => a - b) : [...DEFAULT_WORKDAYS];
  }
  if (typeof input === 'string' && input.trim()) {
    const map = { sun: 0, paz: 0, mon: 1, pzt: 1, tue: 2, sal: 2, wed: 3, car: 3, thu: 4, per: 4, fri: 5, cum: 5, sat: 6, cmt: 6 };
    const nums = input.split(/[\s,;]+/).map(tok => {
      const low = tok.toLowerCase().replace(/ç/g, 'c').replace(/ş/g, 's').slice(0, 3);
      return /^\d$/.test(tok) ? Number(tok) : map[low];
    }).filter(n => Number.isInteger(n) && n >= 0 && n <= 6);
    if (nums.length) return [...new Set(nums)].sort((a, b) => a - b);
  }
  return [...DEFAULT_WORKDAYS];
}

function readWorkdaysSetting(db) {
  try {
    const r = db.prepare("SELECT v FROM ops_state WHERE k='business.workdays'").get();
    if (r && r.v) return normalizeWorkdays(JSON.parse(r.v));
  } catch (e) {}
  return [...DEFAULT_WORKDAYS];
}

// Bir sonraki is gunune yuvarlar (ayni gun is gunuyse ayni gun doner)
function nextWorkday(dateInput, workdays = DEFAULT_WORKDAYS) {
  const wd = normalizeWorkdays(workdays);
  const d = new Date(parseDate(dateInput) || new Date());
  for (let i = 0; i < 8; i++) {
    if (wd.includes(d.getDay())) return fmtDay(d);
    d.setDate(d.getDate() + 1);
  }
  return fmtDay(d);
}

// Iki tarih arasindaki is gunu sayisi (exclusive of start, inclusive of end)
function businessDaysBetween(fromDate, toDate, workdays = DEFAULT_WORKDAYS) {
  const wd = normalizeWorkdays(workdays);
  const a = parseDate(fromDate);
  const b = parseDate(toDate);
  if (!a || !b || b <= a) return 0;
  const cur = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  let count = 0;
  while (cur < end && count < 400) {
    cur.setDate(cur.getDate() + 1);
    if (wd.includes(cur.getDay())) count++;
  }
  return count;
}

function addWorkdays(dateInput, days = 1, workdays = DEFAULT_WORKDAYS) {
  const wd = normalizeWorkdays(workdays);
  const n = Math.max(1, Math.min(90, Math.floor(Number(days) || 1)));
  const base = parseDate(dateInput) || new Date();
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  let rem = n;
  for (let i = 0; i < 400 && rem > 0; i++) {
    d.setDate(d.getDate() + 1);
    if (wd.includes(d.getDay())) rem--;
  }
  return fmtDay(d);
}

function resolveSnoozeUntil({ until, days } = {}, { now = new Date(), workdays = DEFAULT_WORKDAYS } = {}) {
  const wd = normalizeWorkdays(workdays);
  const nowD = parseDate(now) || new Date();
  const todayStr = fmtDay(nowD);

  if (days != null && days !== '') {
    const n = Number(days);
    if (!Number.isFinite(n) || n < 1) throw new Error('invalid snooze days');
    return addWorkdays(nowD, n, wd);
  }

  if (until != null && String(until).trim() !== '') {
    const raw = String(until).trim();
    const ascii = raw
      .replace(/[İIı]/g, 'i')
      .replace(/[Şş]/g, 's')
      .replace(/[Üü]/g, 'u')
      .replace(/[Ğğ]/g, 'g')
      .replace(/[Öö]/g, 'o')
      .replace(/[Çç]/g, 'c')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '');
    const rel = ascii.match(/^\+?\s*(\d{1,3})\s*(?:is\s*gunu|workdays?|days?|d|g)?$/i);
    if (rel) {
      const n = Number(rel[1]);
      if (!Number.isFinite(n) || n < 1) throw new Error('invalid snooze days');
      return addWorkdays(nowD, n, wd);
    }
    const parsed = parseDate(raw);
    if (!parsed) throw new Error('invalid snooze date');
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw) && fmtDay(parsed) !== raw) {
      throw new Error('invalid snooze date');
    }
    const snapped = nextWorkday(parsed, wd);
    if (snapped < todayStr) throw new Error('snooze date cannot be in the past');
    return snapped;
  }

  return addWorkdays(nowD, 1, wd);
}

// Pure follow-up rules (Plan B4 + v3 cooling P1 & sample feedback)
function evaluate({ deals = [], contacts = [], activities = [], quotes = [], priceItems = [], accounts = [], samples = [], now = new Date(), workdays = DEFAULT_WORKDAYS } = {}) {
  const nowD = parseDate(now) || new Date();
  const todayStr = fmtDay(nowD);
  const wd = normalizeWorkdays(workdays);
  const items = [];

  const actsByDeal = new Map();
  const actsByContact = new Map();
  for (const a of activities) {
    if (a.deal_id != null) {
      if (!actsByDeal.has(a.deal_id)) actsByDeal.set(a.deal_id, []);
      actsByDeal.get(a.deal_id).push(a);
    }
    if (a.contact_id != null) {
      if (!actsByContact.has(a.contact_id)) actsByContact.set(a.contact_id, []);
      actsByContact.get(a.contact_id).push(a);
    }
  }

  const latestTs = (list, fallback) => {
    let best = parseDate(fallback);
    for (const x of list || []) {
      const d = parseDate(x.ts || x.created || x.updated);
      if (d && (!best || d > best)) best = d;
    }
    return best;
  };

  for (const deal of deals) {
    if (isClosedStage(deal.stage)) continue;
    const dActs = actsByDeal.get(deal.id) || [];
    const lastD = latestTs(dActs, deal.updated || deal.created);
    const idleDays = lastD ? Math.floor((nowD.getTime() - lastD.getTime()) / DAY_MS) : 0;

    // 1. next_step_date today/past -> due today
    if (deal.next_step_date && deal.next_step_date <= todayStr) {
      items.push({
        kind: 'biz_followup',
        rule: 'next_step_due',
        priority: 1,
        dealId: deal.id,
        accountId: deal.account_id,
        dueDate: nextWorkday(deal.next_step_date, wd),
        title: `Due today: ${deal.title}`,
        detail: deal.next_step ? `Next step (${deal.next_step_date}): ${deal.next_step}` : `Next step date (${deal.next_step_date}) is due.`,
        href: `/business?tab=followups&deal=${deal.id}`,
      });
    }

    // 2. catalog_sent + 3 workdays no reply -> catalog follow-up
    if (deal.stage === 'catalog_sent') {
      const hasInboundAfter = dActs.some(a => a.direction === 'in' && parseDate(a.ts) >= lastD);
      const bDays = lastD ? businessDaysBetween(lastD, nowD, wd) : 0;
      if (!hasInboundAfter && bDays >= 3) {
        items.push({
          kind: 'biz_followup',
          rule: 'catalog_followup',
          priority: 2,
          dealId: deal.id,
          accountId: deal.account_id,
          dueDate: nextWorkday(nowD, wd),
          title: `Catalog follow-up: ${deal.title}`,
          detail: `${bDays} workdays since catalog was sent with no reply yet.`,
          href: `/business?tab=followups&deal=${deal.id}`,
        });
      }
    }

    // 3. quote_sent + 7 days -> quote follow-up
    if (deal.stage === 'quote_sent' && idleDays >= 7) {
      items.push({
        kind: 'biz_followup',
        rule: 'quote_followup',
        priority: 2,
        dealId: deal.id,
        accountId: deal.account_id,
        dueDate: nextWorkday(nowD, wd),
        title: `Quote follow-up: ${deal.title}`,
        detail: `${idleDays} days since quote was sent — time to follow up.`,
        href: `/business?tab=followups&deal=${deal.id}`,
      });
    }

    // 4. Deal idle 21+ days -> biz_stale_deal
    if (idleDays >= 21) {
      items.push({
        kind: 'biz_stale_deal',
        rule: 'stale_deal',
        priority: 2,
        dealId: deal.id,
        accountId: deal.account_id,
        dueDate: nextWorkday(nowD, wd),
        title: `Stale deal (${idleDays}d): ${deal.title}`,
        detail: `Stage: ${deal.stage}. No new activity logged for ${idleDays} days.`,
        href: `/business?tab=deals&deal=${deal.id}`,
      });
    }
  }

  // 5. Quote validity expiring soon (<=5 days)
  for (const q of quotes) {
    if (!['draft', 'approved', 'sent_manual'].includes(q.status)) continue;
    const baseD = parseDate(q.updated || q.created);
    if (!baseD) continue;
    const validDays = Number(q.validity_days) || 30;
    const exp = new Date(baseD.getTime() + validDays * DAY_MS);
    const left = Math.ceil((exp.getTime() - nowD.getTime()) / DAY_MS);
    if (left <= 5) {
      items.push({
        kind: 'biz_followup',
        rule: 'quote_expiring',
        priority: 1,
        quoteId: q.id,
        dealId: q.deal_id,
        dueDate: nextWorkday(nowD, wd),
        title: left <= 0 ? `Quote expired: ${q.number}` : `Quote expiring soon (${left}d): ${q.number}`,
        detail: `Renewal or follow-up recommended for ${q.number} (${q.total} ${q.currency}).`,
        href: `/business?tab=quotes&quote=${q.id}`,
      });
    }
  }

  // 6. Contact rules: connected + no DM + 2d; invited + 14d no accept
  for (const ct of contacts) {
    const cActs = actsByContact.get(ct.id) || [];
    const lastC = latestTs(cActs, ct.updated || ct.ts);
    const ageDays = lastC ? Math.floor((nowD.getTime() - lastC.getTime()) / DAY_MS) : 0;

    if (ct.connection_state === 'connected') {
      const hasDm = cActs.some(a => a.kind === 'dm' || a.kind === 'reply');
      if (!hasDm && ageDays >= 2) {
        items.push({
          kind: 'biz_followup',
          rule: 'first_dm',
          priority: 2,
          contactId: ct.id,
          accountId: ct.account_id,
          dueDate: nextWorkday(nowD, wd),
          title: `First DM suggested: ${ct.name}`,
          detail: `${ct.company || ''} connected ${ageDays} days ago; no first DM draft sent yet.`,
          href: `/business?tab=drafts&contact=${ct.id}`,
        });
      }
    } else if (ct.connection_state === 'invited' && ageDays >= 14) {
      items.push({
        kind: 'biz_followup',
        rule: 'invite_stale',
        priority: 3,
        contactId: ct.id,
        accountId: ct.account_id,
        dueDate: nextWorkday(nowD, wd),
        title: `Invite pending (${ageDays}d): ${ct.name}`,
        detail: `${ct.company || ''} LinkedIn invite exceeded 14 days; consider withdrawing or trying an alternate contact.`,
        href: `/business?tab=accounts`,
      });
    }
  }

  // 7. Unverified price items -> biz_unverified_price
  const unverified = priceItems.filter(p => !p.verified);
  if (unverified.length > 0) {
    items.push({
      kind: 'biz_unverified_price',
      rule: 'unverified_price',
      priority: 2,
      count: unverified.length,
      dueDate: nextWorkday(nowD, wd),
      title: `${unverified.length} price items awaiting verification`,
      detail: 'Unverified prices are excluded from quotes. Review and verify them in the Prices tab.',
      href: '/business?tab=prices',
    });
  }

  // 8. Cooling P1 accounts (10+ days without any activity)
  const actsByAcc = new Map();
  for (const a of activities) {
    if (a.account_id != null) {
      if (!actsByAcc.has(a.account_id)) actsByAcc.set(a.account_id, []);
      actsByAcc.get(a.account_id).push(a);
    }
  }
  for (const acc of accounts || []) {
    if (Number(acc.priority) !== 1 || acc.status === 'inactive') continue;
    const aActs = actsByAcc.get(acc.id) || [];
    const lastA = latestTs(aActs, acc.updated || acc.created);
    const idle = lastA ? Math.floor((nowD.getTime() - lastA.getTime()) / DAY_MS) : 0;
    if (idle >= 10) {
      items.push({
        kind: 'biz_cooling_account',
        rule: 'cooling_p1',
        priority: 2,
        accountId: acc.id,
        dueDate: nextWorkday(nowD, wd),
        title: `Cooling P1 account (${idle}d idle): ${acc.name}`,
        detail: `No touchpoint logged for ${idle} days. Send a quick follow-up or WhatsApp check-in.`,
        href: `/business?tab=accounts`,
      });
    }
  }

  // 9. Sample shipment feedback follow-up (shipped 5+ days ago)
  for (const smp of samples || []) {
    if (smp.status !== 'shipped') continue;
    const sD = parseDate(smp.shipped_date || smp.created);
    const age = sD ? Math.floor((nowD.getTime() - sD.getTime()) / DAY_MS) : 0;
    if (age >= 5) {
      items.push({
        kind: 'biz_sample_followup',
        rule: 'sample_feedback',
        priority: 1,
        accountId: smp.account_id,
        dealId: smp.deal_id,
        key: `sample:${smp.id}`,
        dueDate: nextWorkday(nowD, wd),
        title: `Sample feedback due (${age}d): ${(smp.skus || []).join(', ') || 'Demo kit'}`,
        detail: `Shipped via ${smp.courier || 'courier'} ${smp.tracking_no || ''} on ${smp.shipped_date || ''}. Follow up with buyer on sample testing.`,
        href: `/business?tab=accounts`,
      });
    }
  }

  for (const it of items) {
    if (!it.key) it.key = followupKey(it);
  }
  items.sort((a, b) => a.priority - b.priority);
  return items;
}

function markDone(companyId, key, { note = '', now = new Date(), store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) throw new Error('company not found');
  const k = String(key || '').trim();
  if (!KEY_RX.test(k)) throw new Error('invalid followup key');
  const nowD = parseDate(now) || new Date();
  const map = readFollowupState(store.db, co.id);
  map[k] = {
    state: 'done',
    at: nowD.toISOString(),
    day: fmtDay(nowD),
    note: String(note || '').trim().slice(0, 300),
  };
  writeFollowupState(store.db, co.id, map);
  try { require('../core/db').audit('business', 'followup:done', `company=${co.slug} key=${k}`); } catch (e) {}
  return { ok: true, company: co.slug, key: k, state: 'done', at: map[k].at };
}

function snoozeFollowup(companyId, key, { until, days, note = '', now = new Date(), workdays = null, store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) throw new Error('company not found');
  const k = String(key || '').trim();
  if (!KEY_RX.test(k)) throw new Error('invalid followup key');
  const wd = workdays ? normalizeWorkdays(workdays) : readWorkdaysSetting(store.db);
  const snappedUntil = resolveSnoozeUntil({ until, days }, { now, workdays: wd });
  const nowD = parseDate(now) || new Date();
  const map = readFollowupState(store.db, co.id);
  map[k] = {
    state: 'snoozed',
    until: snappedUntil,
    at: nowD.toISOString(),
    note: String(note || '').trim().slice(0, 300),
  };
  writeFollowupState(store.db, co.id, map);
  try { require('../core/db').audit('business', 'followup:snooze', `company=${co.slug} key=${k} until=${snappedUntil}`); } catch (e) {}
  return { ok: true, company: co.slug, key: k, state: 'snoozed', until: snappedUntil, workdays: wd };
}

function evaluateCompany(companyId, { now = new Date(), workdays = null, store = defaultStore, includeHidden = false } = {}) {
  const co = store.getCompany(companyId);
  if (!co) return { company: null, items: [] };
  const wd = workdays ? normalizeWorkdays(workdays) : readWorkdaysSetting(store.db);
  const allItems = evaluate({
    deals: store.listDeals(co.id, { limit: 500 }),
    contacts: store.listContacts(co.id, { limit: 500 }),
    activities: store.listActivities(co.id, { limit: 500 }),
    quotes: store.listQuotes(co.id),
    priceItems: store.listPriceItems(co.id),
    accounts: store.listAccounts(co.id, { limit: 500 }),
    samples: typeof store.listSamples === 'function' ? store.listSamples(co.id) : [],
    now,
    workdays: wd,
  });
  const todayStr = fmtDay(parseDate(now) || new Date());
  const stateMap = readFollowupState(store.db, co.id);
  const items = includeHidden ? allItems : allItems.filter(it => {
    const st = stateMap[it.key];
    if (!st) return true;
    if (st.state === 'done') return false;
    if (st.state === 'snoozed' && st.until && todayStr < st.until) return false;
    return true;
  });
  return {
    company: co.slug,
    workdays: wd,
    nextWorkday: nextWorkday(now, wd),
    items,
    hiddenCount: allItems.length - items.length,
  };
}

function buildBrief(companyId, { now = new Date(), workdays = null, store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) return { ok: true, empty: true, note: 'Aktif firma profili yok.' };
  const ev = evaluateCompany(co.id, { now, workdays, store });
  const warmReplies = store.listContacts(co.id, { connectionState: 'replied', limit: 50 });
  const readyDrafts = store.listDrafts(co.id, { status: 'draft', limit: 50 });
  return {
    company: { id: co.id, slug: co.slug, name: co.name },
    date: fmtDay(parseDate(now) || new Date()),
    workdays: ev.workdays,
    nextWorkday: ev.nextWorkday,
    dueFollowups: ev.items.filter(i => i.kind === 'biz_followup'),
    staleDeals: ev.items.filter(i => i.kind === 'biz_stale_deal'),
    unverifiedPrices: ev.items.filter(i => i.kind === 'biz_unverified_price'),
    warmReplies: warmReplies.map(c => ({ id: c.id, name: c.name, company: c.company, title: c.title })),
    readyDrafts: readyDrafts.map(d => ({ id: d.id, kind: d.kind, lang: d.lang, subject: d.subject })),
  };
}

// suggestions.js icin kart verisi (eylem YALNIZ open('/business?...'), gonderme YOK)
function suggestionItems({ now = new Date(), store = defaultStore } = {}) {
  const co = store.getActiveCompany();
  if (!co) return [];
  return evaluateCompany(co.id, { now, store }).items.slice(0, 6);
}

module.exports = {
  DEFAULT_WORKDAYS,
  followupKey,
  normalizeWorkdays,
  readWorkdaysSetting,
  readFollowupState,
  nextWorkday,
  addWorkdays,
  resolveSnoozeUntil,
  businessDaysBetween,
  markDone,
  snoozeFollowup,
  evaluate,
  evaluateCompany,
  buildBrief,
  suggestionItems,
};
