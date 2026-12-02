// Mergen OS - Business modulu: pipeline/aktivite raporu, CSV disa aktarim ve revenue/goals export beslemesi (B8 / P8)
'use strict';

const { store: defaultStore } = require('./store');
const { STAGE_PROBABILITIES, isClosedStage } = require('./pipeline');

const DAY_MS = 24 * 3600e3;
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const QUALIFIED_PLUS_STAGES = new Set([
  'qualified', 'catalog_sent', 'questionnaire_sent', 'quote_sent',
  'agreement_draft', 'negotiation', 'won', 'partner',
]);

function fmtDay(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayToMs(dayStr) {
  const m = String(dayStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function msToIsoDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function parsePeriodDays(period) {
  const m = String(period || '30d').match(/^(\d+)\s*([dwm])?$/i);
  if (!m) return 30;
  const n = Number(m[1]);
  const u = (m[2] || 'd').toLowerCase();
  if (u === 'w') return n * 7;
  if (u === 'm') return n * 30;
  return n;
}

function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function generateReport(companyId, { period = '30d', now = new Date(), store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) return { empty: true, note: 'Firma bulunamadi.' };

  const nowDate = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date(now || Date.now());
  const days = parsePeriodDays(period);
  const cutoff = new Date(nowDate.getTime() - days * DAY_MS).toISOString().slice(0, 19).replace('T', ' ');

  const deals = store.listDeals(co.id, { limit: 500 });
  const accounts = store.listAccounts(co.id, { limit: 500 });
  const contacts = store.listContacts(co.id, { limit: 500 });
  const activities = store.listActivities(co.id, { limit: 500 });

  const funnel = {};
  const byCountry = {};
  const pipelineValue = {};
  const lostReasons = {};
  let wonCount = 0;
  let lostCount = 0;
  let openDealsCount = 0;
  let sumUnweightedAll = 0;
  let sumWeightedAll = 0;
  const wonByCurrency = {};
  const qualifiedContactIds = new Set();

  for (const d of deals) {
    const st = d.stage || 'lead';
    if (!funnel[st]) funnel[st] = { count: 0, value: 0 };
    funnel[st].count++;
    funnel[st].value = r2(funnel[st].value + (Number(d.amount) || 0));

    if (d.primary_contact_id != null && QUALIFIED_PLUS_STAGES.has(st)) {
      qualifiedContactIds.add(d.primary_contact_id);
    }

    const cc = d.country || 'UNKNOWN';
    if (!byCountry[cc]) byCountry[cc] = { deals: 0, accounts: 0, value: 0 };
    byCountry[cc].deals++;
    byCountry[cc].value = r2(byCountry[cc].value + (Number(d.amount) || 0));

    const cur = d.currency || 'USD';
    const amt = Number(d.amount) || 0;
    if (!isClosedStage(st)) {
      openDealsCount++;
      if (!pipelineValue[cur]) pipelineValue[cur] = { unweighted: 0, weighted: 0 };
      const prob = d.probability != null ? Number(d.probability) : (STAGE_PROBABILITIES[st] ?? 10);
      const wAmt = amt * (prob / 100);
      pipelineValue[cur].unweighted = r2(pipelineValue[cur].unweighted + amt);
      pipelineValue[cur].weighted = r2(pipelineValue[cur].weighted + wAmt);
      sumUnweightedAll = r2(sumUnweightedAll + amt);
      sumWeightedAll = r2(sumWeightedAll + wAmt);
    } else if (st === 'won' || st === 'partner') {
      wonCount++;
      wonByCurrency[cur] = r2((wonByCurrency[cur] || 0) + amt);
    } else {
      lostCount++;
      const reason = d.lost_reason || 'belirtilmedi';
      lostReasons[reason] = (lostReasons[reason] || 0) + 1;
    }
  }

  const curKeys = Object.keys(pipelineValue);
  const totalUnweightedUSD = r2(pipelineValue.USD ? pipelineValue.USD.unweighted : 0);
  const totalWeightedUSD = r2(pipelineValue.USD ? pipelineValue.USD.weighted : 0);
  pipelineValue.totalUnweightedUSD = totalUnweightedUSD;
  pipelineValue.totalWeightedUSD = totalWeightedUSD;
  pipelineValue.unweighted = pipelineValue.USD ? totalUnweightedUSD : (curKeys.length === 1 ? r2(sumUnweightedAll) : 0);
  pipelineValue.weighted = pipelineValue.USD ? totalWeightedUSD : (curKeys.length === 1 ? r2(sumWeightedAll) : 0);

  for (const a of accounts) {
    const cc = a.country || 'UNKNOWN';
    if (!byCountry[cc]) byCountry[cc] = { deals: 0, accounts: 0, value: 0 };
    byCountry[cc].accounts++;
  }

  const recentActs = activities.filter(a => !a.ts || String(a.ts) >= cutoff);
  const actCounts = {};
  for (const a of recentActs) {
    const k = a.kind || 'note';
    actCounts[k] = (actCounts[k] || 0) + 1;
  }

  const nowDayStr = fmtDay(nowDate);
  const nowDayMs = dayToMs(nowDayStr);
  const weeklySeries = Array.from({ length: 8 }, (_, i) => {
    const offsetEnd = (7 - i) * 7;
    const startMs = nowDayMs - (offsetEnd + 6) * DAY_MS;
    const endMs = nowDayMs - offsetEnd * DAY_MS;
    return {
      label: `W${i + 1}`,
      weekStart: msToIsoDay(startMs),
      weekEnd: msToIsoDay(endMs),
      count: 0,
      byKind: { invite: 0, accept: 0, dm: 0, reply: 0, catalog: 0, quote: 0, other: 0 },
    };
  });

  let curActs = 0;
  let prevActs = 0;
  for (const a of activities) {
    const ms = dayToMs(String(a.ts || '').slice(0, 10));
    if (!Number.isFinite(ms)) continue;
    const diffDays = Math.floor((nowDayMs - ms) / DAY_MS);
    if (diffDays >= 0 && diffDays < days) curActs++;
    else if (diffDays >= days && diffDays < 2 * days) prevActs++;
    if (diffDays >= 0 && diffDays < 56) {
      const idx = 7 - Math.floor(diffDays / 7);
      const bucket = weeklySeries[idx];
      if (bucket) {
        bucket.count++;
        const k = String(a.kind || 'other').toLowerCase();
        if (k === 'invite') bucket.byKind.invite++;
        else if (k === 'accept' || k === 'connected') bucket.byKind.accept++;
        else if (k === 'dm') bucket.byKind.dm++;
        else if (k === 'reply') bucket.byKind.reply++;
        else if (k === 'catalog_sent' || k === 'datasheet_sent') bucket.byKind.catalog++;
        else if (k === 'quote_sent') bucket.byKind.quote++;
        else bucket.byKind.other++;
      }
    }
  }

  let curDeals = 0;
  let prevDeals = 0;
  let curWon = 0;
  let prevWon = 0;
  for (const d of deals) {
    const createdMs = dayToMs(String(d.created || '').slice(0, 10));
    if (Number.isFinite(createdMs)) {
      const diff = Math.floor((nowDayMs - createdMs) / DAY_MS);
      if (diff >= 0 && diff < days) curDeals++;
      else if (diff >= days && diff < 2 * days) prevDeals++;
    }
    if ((d.stage === 'won' || d.stage === 'partner') && d.won_at) {
      const wonMs = dayToMs(String(d.won_at).slice(0, 10));
      if (Number.isFinite(wonMs)) {
        const diff = Math.floor((nowDayMs - wonMs) / DAY_MS);
        if (diff >= 0 && diff < days) curWon++;
        else if (diff >= days && diff < 2 * days) prevWon++;
      }
    }
  }

  const h8 = weeklySeries[7].count;
  const h7 = weeklySeries[6].count;
  const rawDeltas = {
    activitiesDiff: prevActs > 0 ? curActs - prevActs : null,
    activitiesPct: prevActs > 0 ? r2(((curActs - prevActs) / prevActs) * 100) : null,
    weeklyActivityDiff: h7 > 0 ? h8 - h7 : null,
    weeklyActivityPct: h7 > 0 ? r2(((h8 - h7) / h7) * 100) : null,
    dealsDiff: prevDeals > 0 ? curDeals - prevDeals : null,
    wonDiff: prevWon > 0 ? curWon - prevWon : null,
  };
  const deltas = Object.values(rawDeltas).some(v => v !== null) ? rawDeltas : null;

  const isQualified = c => qualifiedContactIds.has(c.id) || c.stage === 'negotiating' || c.stage === 'won' || c.connection_state === 'qualified';
  const isReplied = c => c.connection_state === 'replied' || isQualified(c);
  const isConnected = c => c.connection_state === 'connected' || isReplied(c);
  const isInvited = c => c.connection_state === 'invited' || isConnected(c);
  const contactFunnel = {
    invited: contacts.filter(isInvited).length,
    connected: contacts.filter(isConnected).length,
    replied: contacts.filter(isReplied).length,
    qualified: contacts.filter(isQualified).length,
  };

  const invitedOrMore = contacts.filter(c => ['invited', 'connected', 'replied'].includes(c.connection_state)).length;
  const replied = contacts.filter(c => c.connection_state === 'replied').length;
  const closedTotal = wonCount + lostCount;

  return {
    company: { id: co.id, slug: co.slug, name: co.name },
    period: `${days}d`,
    generatedAt: nowDate.toISOString(),
    totals: {
      accounts: accounts.length,
      contacts: contacts.length,
      deals: deals.length,
      openDeals: openDealsCount,
      won: wonCount,
      lost: lostCount,
      wonByCurrency,
    },
    conversion: {
      winRatePct: closedTotal ? r2((wonCount / closedTotal) * 100) : null,
      replyRatePct: invitedOrMore ? r2((replied / invitedOrMore) * 100) : null,
      inviteAcceptPct: contactFunnel.invited ? r2((contactFunnel.connected / contactFunnel.invited) * 100) : null,
      acceptReplyPct: contactFunnel.connected ? r2((contactFunnel.replied / contactFunnel.connected) * 100) : null,
    },
    contactFunnel,
    weeklySeries,
    deltas,
    funnel,
    byCountry,
    pipelineValue,
    activities: actCounts,
    lostReasons,
    note: 'Para birimleri cevrilmez; her biri ayri gosterilir. Tahmin degil, kayitli yerel veridir.',
  };
}

function exportDealsCsv(companyId, { store = defaultStore } = {}) {
  const deals = store.listDeals(companyId, { limit: 500 });
  const header = ['id', 'title', 'stage', 'amount', 'currency', 'probability', 'country', 'next_step', 'next_step_date', 'won_at'].join(',');
  const lines = deals.map(d => [
    d.id, d.title, d.stage, d.amount, d.currency, d.probability, d.country, d.next_step, d.next_step_date, d.won_at || '',
  ].map(csvEscape).join(','));
  return [header, ...lines].join('\n') + '\n';
}

function exportContactsCsv(companyId, { store = defaultStore } = {}) {
  const contacts = store.listContacts(companyId, { limit: 1000 });
  const accounts = store.listAccounts(companyId, { limit: 1000 });
  const accMap = new Map(accounts.map(a => [a.id, a.name]));
  const header = ['id', 'name', 'account', 'title', 'role', 'country', 'lang', 'connection_state', 'email', 'phone', 'linkedin_url'].join(',');
  const lines = contacts.map(c => [
    c.id, c.name, accMap.get(c.account_id) || c.company || '', c.title || '', c.role || '', c.country || '', c.lang || 'en', c.connection_state || 'none', c.email || '', c.phone || '', c.linkedin_url || '',
  ].map(csvEscape).join(','));
  return [header, ...lines].join('\n') + '\n';
}

function exportAccountsCsv(companyId, { store = defaultStore } = {}) {
  const accounts = store.listAccounts(companyId, { limit: 1000 });
  const header = ['id', 'name', 'country', 'city', 'kind', 'segment', 'priority', 'status', 'website', 'owner_note'].join(',');
  const lines = accounts.map(a => [
    a.id, a.name, a.country || '', a.city || '', a.kind || '', a.segment || '', a.priority || 2, a.status || '', a.website || '', a.owner_note || '',
  ].map(csvEscape).join(','));
  return [header, ...lines].join('\n') + '\n';
}

function generateAccountBrief(companyId, accountId, { store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) throw new Error('company not found');
  const tl = store.getAccountTimeline(companyId, accountId, { limit: 25 });
  if (!tl || !tl.account) throw new Error('account not found');
  const acc = tl.account;
  const markets = store.listMarkets(companyId);
  const mkt = markets.find(m => m.country === acc.country) || null;
  const samples = typeof store.listSamples === 'function' ? store.listSamples(companyId, { accountId: acc.id }) : [];
  const quotes = store.listQuotes(companyId).filter(q => tl.deals.some(d => d.id === q.deal_id));

  const md = [
    `# Call Prep & Account Brief: ${acc.name}`,
    `- **Seller:** ${co.name} | **Country:** ${acc.country || '—'} | **Type:** ${acc.kind || '—'} / ${acc.segment || '—'} | **Priority:** P${acc.priority || 2}`,
    ...(acc.owner_note ? [`- **Owner Notes:** ${acc.owner_note}`] : []),
    '',
    `## 1. Decision Makers & Contacts (${tl.contacts.length})`,
    ...(tl.contacts.length
      ? tl.contacts.map(c => `- **${c.name}** — ${c.title || c.role || 'Contact'} (${c.lang || 'en'}, state: \`${c.connection_state}\`)${c.phone ? ` · Tel: ${c.phone}` : ''}${c.email ? ` · ${c.email}` : ''}`)
      : ['_No contacts recorded._']),
    '',
    `## 2. Open Deals & Quotes (${tl.deals.length} deals, ${quotes.length} quotes)`,
    ...(tl.deals.length
      ? tl.deals.map(d => `- **${d.title}** — Stage: \`${d.stage}\` · Value: ${d.amount} ${d.currency} (${d.probability || 0}%) · Next: ${d.next_step || '—'} (${d.next_step_date || '—'})`)
      : ['_No deals recorded._']),
    ...(quotes.length ? ['', ...quotes.map(q => `- Quote \`${q.number}\` — ${q.total} ${q.currency} (${q.incoterm}, ${q.status})`)] : []),
    '',
    `## 3. Target Market Intelligence (${acc.country || '—'})`,
    mkt ? `- **Status:** ${mkt.status} (P${mkt.priority}) — ${mkt.notes || 'No notes'}` : '_No market card recorded for this country._',
    '',
    ...(samples.length ? [`## 4. Sample Shipments (${samples.length})`, ...samples.map(s => `- [${s.status}] SKUs: ${(s.skus || []).join(', ')} · ${s.courier || 'Courier'} ${s.tracking_no || ''} (${s.shipped_date || ''})`), ''] : []),
    `## Recent Timeline (${tl.activities.length})`,
    ...(tl.activities.length
      ? tl.activities.slice(0, 10).map(a => `- \`${String(a.ts || a.created || '').slice(0, 10)}\` [${a.kind}/${a.channel || 'note'}] ${a.text}`)
      : ['_No activities logged yet._']),
    '',
  ].join('\n');

  return {
    ok: true,
    company: { id: co.id, slug: co.slug, name: co.name },
    account: acc,
    template: { id: 'account_brief', title: `Call Prep Brief: ${acc.name}` },
    lang: 'en',
    markdown: md,
  };
}

// Salt-okunur export kanali beslemesi (revenue/goals.js icin)
function wonExportRows(from, to, { store = defaultStore } = {}) {
  try {
    const rows = store.db.prepare(
      "SELECT amount, currency, won_at AS ts FROM biz_deals WHERE stage IN ('won','partner') AND amount > 0 AND won_at IS NOT NULL AND won_at >= ? AND won_at < ?"
    ).all(from, to);
    return rows.map(r => ({ amount: Number(r.amount) || 0, currency: r.currency || 'USD', source: 'export', ts: r.ts }));
  } catch (e) {
    return [];
  }
}

const REPORT_TEMPLATES = Object.freeze([
  {
    id: 'weekly_executive',
    title: 'Weekly Export & Sales Summary',
    desc: 'KPIs, contact funnel, open deals, and priority actions.',
    title_tr: 'Haftalık İhracat & Satış Özeti',
    desc_tr: 'KPI, temas hunisi, açık fırsatlar ve öncelikli aksiyonlar.',
  },
  {
    id: 'market_country',
    title: 'Country / Market Performance Report',
    desc: 'Target country accounts, decision makers, fairs, and market notes.',
    title_tr: 'Ülke / Pazar Performans Raporu',
    desc_tr: 'Hedef ülke bazlı hesaplar, karar vericiler, fuarlar ve gereksinimler.',
  },
  {
    id: 'stale_risk',
    title: 'Stale & At-Risk Deals Report',
    desc: 'Overdue next steps, 14+ day inactive deals, and follow-up suggestions.',
    title_tr: 'Durağan & Riskli Fırsatlar Raporu',
    desc_tr: 'Geciken adımlar, hareketsiz fırsatlar ve takip önerileri.',
  },
  {
    id: 'win_loss',
    title: 'Win / Loss Analysis',
    desc: 'Stage conversions, lost reasons, and pipeline distribution.',
    title_tr: 'Kazanım / Kayıp Analizi',
    desc_tr: 'Aşama dönüşümleri, kayıp nedenleri ve ürün ailesi performansı.',
  },
  {
    id: 'catalog_readiness',
    title: 'Catalog, Pricing & Certificates Audit',
    desc: 'Unverified prices, missing datasheets/images, and expiring certificates.',
    title_tr: 'Katalog, Fiyat & Sertifika Denetimi',
    desc_tr: 'Doğrulanmamış fiyatlar, eksik datasheet/görsel ve sertifika süreleri.',
  },
]);

function getReportTemplates(lang = 'en') {
  const isTr = String(lang || 'en').toLowerCase().startsWith('tr');
  return REPORT_TEMPLATES.map(t => ({
    id: t.id,
    title: isTr ? t.title_tr : t.title,
    desc: isTr ? t.desc_tr : t.desc,
  }));
}

function generateTemplateReport(companyId, templateId, { period = '30d', country = '', lang = 'en', now = new Date(), store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) throw new Error('company not found');
  const isTr = String(lang || 'en').toLowerCase().startsWith('tr');
  const rawTpl = REPORT_TEMPLATES.find(t => t.id === templateId);
  if (!rawTpl) throw new Error('unknown report template: ' + templateId);
  const tpl = { id: rawTpl.id, title: isTr ? rawTpl.title_tr : rawTpl.title, desc: isTr ? rawTpl.desc_tr : rawTpl.desc };

  const nowDate = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date(now || Date.now());
  const todayStr = fmtDay(nowDate);
  const rep = generateReport(co.id, { period, now: nowDate, store });
  const accounts = store.listAccounts(co.id, { limit: 500 });
  const contacts = store.listContacts(co.id, { limit: 500 });
  const deals = store.listDeals(co.id, { limit: 500 });
  const markets = store.listMarkets(co.id);
  const events = store.listEvents(co.id);
  const products = store.listProducts(co.id, { limit: 500 });
  const prices = store.listPriceItems(co.id);
  const certs = store.listCertificates(co.id);
  const accMap = new Map(accounts.map(a => [a.id, a]));

  const lines = [
    `# ${tpl.title}`,
    isTr
      ? `- **Firma:** ${co.name} (\`${co.slug}\`)`
      : `- **Company:** ${co.name} (\`${co.slug}\`)`,
    isTr
      ? `- **Tarih:** ${todayStr} | **Dönem:** ${period}${country ? ` | **Ülke:** ${String(country).toUpperCase()}` : ''}`
      : `- **Date:** ${todayStr} | **Period:** ${period}${country ? ` | **Country:** ${String(country).toUpperCase()}` : ''}`,
    '',
  ];

  if (templateId === 'weekly_executive') {
    const cf = rep.contactFunnel || {};
    const pv = rep.pipelineValue || {};
    const openDeals = deals.filter(d => !isClosedStage(d.stage));
    lines.push(
      isTr ? '## 1. Yönetici Özeti (KPI)' : '## 1. Executive Summary (KPIs)',
      isTr
        ? `- **Toplam Hesap:** ${rep.totals.accounts} | **Toplam Kişi:** ${rep.totals.contacts}`
        : `- **Total Accounts:** ${rep.totals.accounts} | **Total Contacts:** ${rep.totals.contacts}`,
      isTr
        ? `- **Açık Fırsat:** ${rep.totals.openDeals} | **Kazanılan:** ${rep.totals.won} | **Kaybedilen:** ${rep.totals.lost}`
        : `- **Open Deals:** ${rep.totals.openDeals} | **Won:** ${rep.totals.won} | **Lost:** ${rep.totals.lost}`,
      isTr
        ? `- **Pipeline (USD):** Ağırlıklı $${pv.totalWeightedUSD || 0} / Toplam $${pv.totalUnweightedUSD || 0}`
        : `- **Pipeline (USD):** Weighted $${pv.totalWeightedUSD || 0} / Total $${pv.totalUnweightedUSD || 0}`,
      isTr
        ? `- **Temas Hunisi:** Davet ${cf.invited || 0} → Kabul ${cf.connected || 0} (${rep.conversion.inviteAcceptPct ?? '—'}%) → Yanıt ${cf.replied || 0} (${rep.conversion.acceptReplyPct ?? '—'}%) → Nitelikli ${cf.qualified || 0}`
        : `- **Outreach Funnel:** Invited ${cf.invited || 0} → Connected ${cf.connected || 0} (${rep.conversion.inviteAcceptPct ?? '—'}%) → Replied ${cf.replied || 0} (${rep.conversion.acceptReplyPct ?? '—'}%) → Qualified ${cf.qualified || 0}`,
      '',
      isTr ? '## 2. Açık Fırsatlar ve Sonraki Adımlar' : '## 2. Open Deals & Next Steps',
    );
    if (openDeals.length) {
      lines.push(
        isTr
          ? '| Fırsat | Hesap | Ülke | Aşama | Tutar | Sonraki Adım | Tarih |'
          : '| Deal | Account | Country | Stage | Amount | Next Step | Date |',
        '|---|---|---|---|---:|---|---|',
      );
      for (const d of openDeals) {
        const an = (accMap.get(d.account_id) || {}).name || '—';
        lines.push(`| ${d.title} | ${an} | ${d.country || '—'} | ${d.stage} | ${d.amount} ${d.currency} | ${d.next_step || '—'} | ${d.next_step_date || '—'} |`);
      }
    } else {
      lines.push(isTr ? '_Açık fırsat kaydı yok._' : '_No open deals recorded._');
    }
    const unvCount = prices.filter(p => !p.verified).length;
    lines.push('', isTr ? '## 3. Öncelikli Aksiyonlar' : '## 3. Priority Actions');
    if (openDeals.some(d => d.next_step_date && d.next_step_date <= todayStr)) {
      lines.push(isTr ? '- Vadesi gelen/geciken fırsat adımlarını bugün takip edin.' : '- Follow up on due/overdue deal next steps today.');
    }
    if (unvCount > 0) {
      lines.push(isTr
        ? `- **${unvCount} fiyat kalemi** henüz doğrulanmamış; teklif verebilmek için Fiyatlar sekmesinden onaylayın.`
        : `- **${unvCount} price items** are unverified; verify them in the Prices tab before issuing quotes.`);
    }
    if (contacts.some(c => c.connection_state === 'connected')) {
      lines.push(isTr ? '- Bağlantı kabul eden kişilere ilk DM taslaklarını gönderin.' : '- Send first DM drafts to newly connected contacts.');
    }
  } else if (templateId === 'market_country') {
    const cc = String(country || '').trim().toUpperCase();
    const targetMarkets = cc ? markets.filter(m => m.country === cc) : markets;
    const targetCountries = cc ? [cc] : [...new Set([...markets.map(m => m.country), ...accounts.map(a => a.country).filter(Boolean)])].sort();
    lines.push(
      isTr ? '## Ülke Bazlı Özet' : '## Country Summary',
      isTr ? '| Ülke | Hesap | Kişi | Açık Fırsat | Fuar | Durum / Not |' : '| Country | Accounts | Contacts | Open Deals | Fairs | Status / Notes |',
      '|---|---:|---:|---:|---:|---|',
    );
    for (const c of targetCountries) {
      const aCnt = accounts.filter(a => a.country === c).length;
      const cCnt = contacts.filter(x => x.country === c).length;
      const dCnt = deals.filter(d => d.country === c && !isClosedStage(d.stage)).length;
      const eCnt = events.filter(e => e.country === c).length;
      const mObj = markets.find(m => m.country === c);
      lines.push(`| ${c} | ${aCnt} | ${cCnt} | ${dCnt} | ${eCnt} | ${mObj ? `${mObj.status} (P${mObj.priority}) ${mObj.notes || ''}`.trim() : '—'} |`);
    }
    if (cc) {
      const cAccs = accounts.filter(a => a.country === cc);
      lines.push('', isTr ? `## ${cc} Hesap Listesi (${cAccs.length})` : `## ${cc} Accounts (${cAccs.length})`);
      for (const a of cAccs) {
        lines.push(`- **${a.name}** (${a.kind}/${a.segment}, P${a.priority}) — ${a.owner_note || (isTr ? 'Not yok' : 'No notes')}`);
      }
      const cEvts = events.filter(e => e.country === cc);
      if (cEvts.length) {
        lines.push('', isTr ? `## ${cc} Fuar & Etkinlikler` : `## ${cc} Fairs & Events`);
        for (const e of cEvts) lines.push(`- **${e.name}** (${e.city || ''} · ${e.start_date || (isTr ? 'Tarih yok' : 'No date')})`);
      }
    } else if (targetMarkets.length === 0) {
      lines.push('', isTr ? '_Kayıtlı pazar kartı yok._' : '_No market cards recorded._');
    }
  } else if (templateId === 'stale_risk') {
    const openDeals = deals.filter(d => !isClosedStage(d.stage));
    const overdue = openDeals.filter(d => d.next_step_date && d.next_step_date < todayStr);
    const noNext = openDeals.filter(d => !d.next_step_date);
    const staleDeals = openDeals.filter(d => {
      const ms = dayToMs(String(d.updated || d.created || '').slice(0, 10));
      return Number.isFinite(ms) && Math.floor((dayToMs(todayStr) - ms) / DAY_MS) >= 14;
    });
    lines.push(
      isTr ? '## 1. Geciken Sonraki Adımlar' : '## 1. Overdue Next Steps',
      ...(overdue.length
        ? overdue.map(d => `- **${d.title}** (${d.stage}, ${isTr ? 'son tarih' : 'due'}: ${d.next_step_date}) — ${d.next_step || (isTr ? 'Adım belirtilmemiş' : 'No step specified')}`)
        : [isTr ? '_Geciken adım yok._' : '_No overdue steps._']),
      '',
      isTr ? '## 2. 14+ Gündür Hareketsiz Fırsatlar' : '## 2. Deals Inactive for 14+ Days',
      ...(staleDeals.length
        ? staleDeals.map(d => `- **${d.title}** (${d.stage}, ${isTr ? 'son güncelleme' : 'last updated'}: ${d.updated || d.created})`)
        : [isTr ? '_14+ gündür hareketsiz fırsat yok._' : '_No deals inactive for 14+ days._']),
      '',
      isTr ? '## 3. Sonraki Adım Tarihi Eksik Fırsatlar' : '## 3. Deals Missing Next Step Date',
      ...(noNext.length
        ? noNext.map(d => `- **${d.title}** (${d.stage}) — ${isTr ? 'Tarih atanmalı' : 'Assign a date'}`)
        : [isTr ? '_Tüm açık fırsatların sonraki adım tarihi tanımlı._' : '_All open deals have a next step date._']),
    );
  } else if (templateId === 'win_loss') {
    const closed = rep.totals.won + rep.totals.lost;
    lines.push(
      isTr ? '## 1. Genel Dönüşüm' : '## 1. Overall Conversion',
      isTr
        ? `- **Kazanılan:** ${rep.totals.won} | **Kaybedilen:** ${rep.totals.lost} | **Kazanım Oranı:** ${closed ? rep.conversion.winRatePct + '%' : 'Henüz kapanan fırsat yok'}`
        : `- **Won:** ${rep.totals.won} | **Lost:** ${rep.totals.lost} | **Win Rate:** ${closed ? rep.conversion.winRatePct + '%' : 'No closed deals yet'}`,
      '',
      isTr ? '## 2. Aşama Dağılımı' : '## 2. Stage Breakdown',
      isTr ? '| Aşama | Fırsat Adedi | Toplam Tutar |' : '| Stage | Deal Count | Total Value |',
      '|---|---:|---:|',
      ...Object.entries(rep.funnel || {}).map(([st, o]) => `| ${st} | ${o.count} | $${o.value} |`),
      '',
      isTr ? '## 3. Kayıp Nedenleri' : '## 3. Lost Reasons',
      ...(Object.keys(rep.lostReasons || {}).length
        ? Object.entries(rep.lostReasons).map(([r, c]) => `- **${r}:** ${c} ${isTr ? 'fırsat' : 'deals'}`)
        : [isTr ? '_Kaybedilen fırsat kaydı yok._' : '_No lost deals recorded._']),
    );
  } else if (templateId === 'catalog_readiness') {
    const noDs = products.filter(p => !p.datasheet_path);
    const noImg = products.filter(p => !p.image_path);
    const unvPrices = prices.filter(p => !p.verified);
    const verPrices = prices.filter(p => p.verified);
    const expCerts = certs.filter(c => {
      if (!c.valid_to) return false;
      const ms = dayToMs(String(c.valid_to).slice(0, 10));
      return Number.isFinite(ms) && Math.round((ms - dayToMs(todayStr)) / DAY_MS) <= 60;
    });
    const noNumCerts = certs.filter(c => !c.number);
    lines.push(
      isTr ? '## 1. Genel Hazırlık Özeti' : '## 1. Readiness Overview',
      isTr
        ? `- **Toplam Ürün:** ${products.length} (Datasheet eksik: ${noDs.length}, Görsel eksik: ${noImg.length})`
        : `- **Total Products:** ${products.length} (Missing datasheet: ${noDs.length}, Missing image: ${noImg.length})`,
      isTr
        ? `- **Fiyat Kalemleri:** ${prices.length} (Doğrulanmış: ${verPrices.length}, **Doğrulanmamış: ${unvPrices.length}**)`
        : `- **Price Items:** ${prices.length} (Verified: ${verPrices.length}, **Unverified: ${unvPrices.length}**)`,
      isTr
        ? `- **Sertifikalar:** ${certs.length} (60 gün içinde dolacak/dolmuş: ${expCerts.length}, Numarası eksik: ${noNumCerts.length})`
        : `- **Certificates:** ${certs.length} (Expiring/expired within 60d: ${expCerts.length}, Missing number: ${noNumCerts.length})`,
      '',
      isTr ? '## 2. Datasheet Eksik Ürünler (İlk 15)' : '## 2. Products Missing Datasheet (Top 15)',
      ...(noDs.length ? noDs.slice(0, 15).map(p => `- \`${p.sku}\` — ${p.name_en || p.sku}`) : [isTr ? '_Tüm ürünlerin datasheet dosyası tanımlı._' : '_All products have a datasheet._']),
      '',
      isTr ? '## 3. Görsel Eksik Ürünler (İlk 15)' : '## 3. Products Missing Image (Top 15)',
      ...(noImg.length ? noImg.slice(0, 15).map(p => `- \`${p.sku}\` — ${p.name_en || p.sku}`) : [isTr ? '_Tüm ürünlerin görseli tanımlı._' : '_All products have an image._']),
      '',
      isTr ? '## 4. Süresi Yaklaşan / Geçen Sertifikalar' : '## 4. Expiring / Expired Certificates',
      ...(expCerts.length ? expCerts.map(c => `- **${c.standard}** (${c.number || (isTr ? 'No yok' : 'No number')}) — ${isTr ? 'Bitiş' : 'Expires'}: ${c.valid_to}`) : [isTr ? '_60 gün içinde süresi dolacak sertifika kaydı yok._' : '_No certificates expiring within 60 days._']),
    );
  }

  return {
    ok: true,
    template: tpl,
    company: { id: co.id, slug: co.slug, name: co.name },
    period,
    country: country ? String(country).toUpperCase() : '',
    lang: isTr ? 'tr' : 'en',
    generatedAt: nowDate.toISOString(),
    markdown: lines.join('\n') + '\n',
  };
}

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMd(s) {
  return escHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^_(.+)_$/, '<em>$1</em>');
}

function renderReportPrintHtml(reportData) {
  const md = String(reportData && reportData.markdown || '');
  const title = (reportData && reportData.template && reportData.template.title) || 'Business Report';
  const lines = md.split(/\r?\n/);
  const out = [];
  let inUl = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeBlocks = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inTable) { out.push('</tbody></table>'); inTable = false; tableHeaderDone = false; }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { closeBlocks(); continue; }
    if (line.startsWith('# ')) {
      closeBlocks();
      out.push(`<h1>${inlineMd(line.slice(2))}</h1>`);
    } else if (line.startsWith('## ')) {
      closeBlocks();
      out.push(`<h2>${inlineMd(line.slice(3))}</h2>`);
    } else if (line.startsWith('|') && line.endsWith('|')) {
      if (inUl) { out.push('</ul>'); inUl = false; }
      const cells = line.slice(1, -1).split('|').map(c => c.trim());
      if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
      if (!inTable) {
        out.push('<table><thead><tr>' + cells.map(c => `<th>${inlineMd(c)}</th>`).join('') + '</tr></thead><tbody>');
        inTable = true;
        tableHeaderDone = true;
      } else {
        out.push('<tr>' + cells.map(c => `<td>${inlineMd(c)}</td>`).join('') + '</tr>');
      }
    } else if (line.startsWith('- ')) {
      if (inTable) { out.push('</tbody></table>'); inTable = false; tableHeaderDone = false; }
      if (!inUl) { out.push('<ul>'); inUl = true; }
      out.push(`<li>${inlineMd(line.slice(2))}</li>`);
    } else {
      closeBlocks();
      out.push(`<p>${inlineMd(line)}</p>`);
    }
  }
  closeBlocks();

  return `<!doctype html>
<html lang="${reportData && reportData.lang === 'tr' ? 'tr' : 'en'}">
<head>
<meta charset="utf-8">
<title>${escHtml(title)}</title>
<style>
  body{font:13px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#111827;background:#fff;margin:28px auto;max-width:900px;padding:0 20px}
  .toolbar{display:flex;justify-content:flex-end;gap:8px;margin-bottom:16px;padding-bottom:10px;border-bottom:1px solid #e5e7eb}
  .toolbar button{padding:7px 14px;border-radius:6px;border:1px solid #0891b2;background:#0891b2;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer}
  h1{font-size:20px;margin:0 0 10px;color:#0f172a;border-bottom:2px solid #0891b2;padding-bottom:6px}
  h2{font-size:15px;margin:18px 0 8px;color:#0f172a}
  ul{margin:6px 0 12px 20px;padding:0}
  li{margin:4px 0}
  code{font-family:ui-monospace,Consolas,monospace;background:#f1f5f9;padding:1px 5px;border-radius:4px;font-size:12px}
  table{width:100%;border-collapse:collapse;margin:10px 0 14px;font-size:12.5px}
  th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
  th{background:#f8fafc;font-weight:600}
  em{color:#64748b}
  @media print{.toolbar{display:none}body{margin:0;max-width:none}}
</style>
</head>
<body>
<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
${out.join('\n')}
</body>
</html>`;
}

module.exports = {
  REPORT_TEMPLATES,
  getReportTemplates,
  generateReport,
  generateTemplateReport,
  renderReportPrintHtml,
  generateAccountBrief,
  exportDealsCsv,
  exportContactsCsv,
  exportAccountsCsv,
  wonExportRows,
};
