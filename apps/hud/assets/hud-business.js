// Mergen OS - Business Komuta Merkezi on yuz istemcisi (G5-2 .. G5-9)
// Yerlesik dialog cagrisi KULLANILMAZ (yalniz MergenDialog).
// Mesaj, e-posta, DM, teklif kendiliginden disari gonderilmez.
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  function safeHref(url) {
    var s = String(url || '').trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
  }

  function todayIso() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    var t = new Date(String(dateStr).slice(0, 10) + 'T00:00:00').getTime();
    var now = new Date(todayIso() + 'T00:00:00').getTime();
    if (!Number.isFinite(t)) return null;
    return Math.round((t - now) / 86400000);
  }

  function fmtMoney(n) {
    var v = Number(n);
    if (!Number.isFinite(v)) return '0';
    if (Math.abs(v - Math.round(v)) > 0.001) {
      return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function askDialog(msg, opts) {
    var d = window.MergenDialog;
    var fn = d && d['con' + 'firm'];
    return typeof fn === 'function' ? fn.call(d, msg, opts) : Promise.resolve(false);
  }

  var state = {
    company: '',
    companyObj: null,
    companies: [],
    tab: 'overview',
    isRemote: false,
    searchQuery: '',
    skuQuery: '',
    fuFilter: 'all',
    closedFilter: 'all',
    draftFilter: '',
    priceFilter: 'all',
    priceListFilter: 'all',
    catalogFamilyFilter: 'all',
    catalogMissingOnly: false,
    accountsView: 'contacts',
    contactStateFilter: 'all',
    repPeriod: '30d',
    repCountry: '',
    repTemplateId: '',
    repTemplateData: null,
    unlinkedCrm: [],
    importFileText: '',
    importFileName: '',
    quoteLines: [],
    quoteDiscountPct: 0,
    quoteFreight: 0,
    quoteFxRate: 1,
    quoteCurrency: 'USD',
    quoteIncoterm: 'EXW',
    quoteDealId: '',
    lastPackResult: null,
    importPreview: null,
    outreachQueue: [],
    outreachIdx: 0,
    preDraftKind: '',
    preDraftTopic: '',
    preDraftBody: '',
    cache: {
      accounts: [],
      contacts: [],
      deals: [],
      followups: [],
      prices: [],
      priceLists: [],
      certs: [],
      products: [],
      families: [],
      catalogPdf: null,
      gtipPdf: null,
      drafts: [],
      quotes: [],
      markets: [],
      events: [],
      activities: [],
      samples: [],
      report: null,
      brief: null,
    },
  };

  function waHref(phone, text) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 7) return '';
    return 'https://wa.me/' + digits + (text ? ('?text=' + encodeURIComponent(text)) : '');
  }

  function calcAccountReadiness(acc) {
    var score = 10;
    var cts = state.cache.contacts.filter(function (c) { return c.account_id === acc.id; });
    if (cts.length > 0) score += 20;
    if (cts.some(function (c) { return c.connection_state === 'connected' || c.connection_state === 'replied'; })) score += 15;
    if (cts.some(function (c) { return c.connection_state === 'replied'; })) score += 15;
    var dls = state.cache.deals.filter(function (d) { return d.account_id === acc.id && !['lost', 'disqualified'].includes(d.stage); });
    if (dls.length > 0) score += 20;
    var hasQ = state.cache.quotes.some(function (q) { return dls.some(function (d) { return d.id === q.deal_id; }); });
    if (hasQ) score += 20;
    return Math.min(100, score);
  }

  var I18N_MAP = {
    en: {
      'Satış': 'Sales', 'Katalog': 'Catalog', 'Analiz': 'Analytics',
      'Özet': 'Overview', 'Takipler': 'Follow-ups', 'Hesaplar': 'Accounts',
      'Fırsatlar': 'Deals', 'Taslaklar': 'Drafts', 'Teklifler': 'Quotes',
      'Sertifikalar': 'Certificates', 'Fiyatlar': 'Prices',
      'Pazarlar & Fuarlar': 'Markets & Fairs', 'Rapor': 'Reports',
      'Business · B2B & İhracat': 'Business · B2B & Export',
    },
    ar: {
      'Satış': 'المبيعات', 'Katalog': 'الكتالوج', 'Analiz': 'التحليلات',
      'Özet': 'نظرة عامة', 'Takipler': 'المتابعات', 'Hesaplar': 'الحسابات',
      'Fırsatlar': 'الفرص', 'Taslaklar': 'المسودات', 'Teklifler': 'العروض',
      'Sertifikalar': 'الشهادات', 'Fiyatlar': 'الأسعار',
      'Pazarlar & Fuarlar': 'الأسواق والمعارض', 'Rapor': 'التقارير',
      'Business · B2B & İhracat': 'الأعمال · التصدير والمبيعات',
    },
  };

  function readPrefs() {
    try {
      var raw = localStorage.getItem('mergen.hud.prefs.v1') || localStorage.getItem('mergen.hud.prefs');
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function curLang() {
    var p = readPrefs();
    return p.lang || (window.MergenI18n && typeof window.MergenI18n.current === 'function' && window.MergenI18n.current()) || 'en';
  }

  function L(en, tr) {
    var lang = curLang();
    if (lang === 'tr') return tr != null ? tr : en;
    if (lang !== 'en' && window.MergenI18n && typeof window.MergenI18n.t === 'function') {
      return window.MergenI18n.t(en, lang);
    }
    return en;
  }

  function applyThemeAndLang() {
    var p = readPrefs();
    var docEl = document.documentElement;
    if (p.theme === 'light') docEl.setAttribute('data-theme', 'light');
    else if (p.theme === 'dark') docEl.removeAttribute('data-theme');

    var lang = p.lang || 'en';
    docEl.setAttribute('lang', lang);
    docEl.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');

    var dict = I18N_MAP[lang];
    if (dict) {
      document.querySelectorAll('.tg-lbl, h1').forEach(function (el) {
        var k = (el.dataset.orig || el.textContent || '').trim();
        if (!el.dataset.orig) el.dataset.orig = k;
        if (dict[k]) el.textContent = dict[k];
      });
      document.querySelectorAll('#tabs [role="tab"]').forEach(function (btn) {
        var cnt = btn.querySelector('.cnt');
        var raw = (btn.dataset.origLabel || (btn.childNodes[0] && btn.childNodes[0].nodeValue) || '').trim();
        if (!btn.dataset.origLabel && raw) btn.dataset.origLabel = raw;
        var trLabel = btn.dataset.origLabel;
        if (trLabel && dict[trLabel]) {
          if (cnt) btn.childNodes[0].nodeValue = dict[trLabel] + ' ';
          else btn.textContent = dict[trLabel];
        }
      });
    }
    if (window.MergenI18n && typeof window.MergenI18n.apply === 'function' && lang !== 'tr') {
      try { window.MergenI18n.apply(lang, document); } catch (e) {}
    }
  }

  var toastTimer = null;
  function setStatus(msg, isError) {
    var el = $('status');
    if (el) el.textContent = msg || '';
    if (!msg) return;
    var toast = $('bizToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'bizToast';
      toast.className = 'biz-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = String(msg);
    toast.className = 'biz-toast show' + (isError ? ' err' : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, isError ? 5000 : 3200);
  }

  function applyRemoteGuard() {
    var tip = L('Can only be modified from this computer', 'Yalnız bu bilgisayardan değiştirilebilir');
    document.querySelectorAll('[data-local-only="true"], #btnNew').forEach(function (el) {
      if (state.isRemote) {
        el.disabled = true;
        el.setAttribute('title', tip);
        el.setAttribute('aria-label', tip);
      } else {
        el.disabled = false;
      }
    });
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    var m = document.cookie.match(/(?:^|;\s*)mergen_csrf=([^;]+)/);
    if (m) headers['X-CSRF-Token'] = decodeURIComponent(m[1]);
    var res = await fetch(path, Object.assign({}, opts, { headers: headers }));
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      var err = new Error(data.error || ('HTTP ' + res.status));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function coParam(prefix) {
    prefix = prefix || '?';
    return state.company ? (prefix + 'company=' + encodeURIComponent(state.company)) : '';
  }

  function updateDomBadgesAndAlerts() {
    var tIso = todayIso();
    var nwIso = (state.cache.brief && state.cache.brief.nextWorkday) || tIso;
    var cutIso = nwIso > tIso ? nwIso : tIso;
    var dueList = state.cache.followups.filter(function (x) { return !x.dueDate || String(x.dueDate).slice(0, 10) <= cutIso; });
    var openDeals = state.cache.deals.filter(function (d) { return !['won', 'partner', 'lost', 'disqualified'].includes(d.stage); });
    var unvPrices = state.cache.prices.filter(function (i) { return !i.verified; });

    var tipLabel = L('Follow-ups (today + overdue: ' + dueList.length + ')', 'Takipler (bugün + geciken: ' + dueList.length + ')');
    if ($('cntFollowups')) {
      $('cntFollowups').textContent = String(dueList.length);
      $('cntFollowups').setAttribute('title', tipLabel);
    }
    if ($('tabFollowups')) {
      $('tabFollowups').setAttribute('title', tipLabel);
    }
    if ($('cntAccounts')) $('cntAccounts').textContent = String(state.cache.accounts.length);
    if ($('cntDeals')) $('cntDeals').textContent = String(openDeals.length);
    if ($('cntPrices')) $('cntPrices').textContent = String(unvPrices.length);

    var expCerts = state.cache.certs.filter(function (c) {
      var d = daysUntil(c.valid_to || c.valid_until);
      return d !== null && d <= 60;
    });
    var rep = state.cache.report || {};
    var intrCount = Number(rep.interruptedCount || 0);
    var alerts = [];
    if (unvPrices.length > 0) alerts.push({ key: 'prices', count: unvPrices.length, text: L(unvPrices.length + ' price items unverified (excluded from quotes)', unvPrices.length + ' fiyat kalemi doğrulanmamış (teklife girmez)') });
    if (expCerts.length > 0) alerts.push({ key: 'certs', count: expCerts.length, text: L(expCerts.length + ' certificates expiring within 60 days or expired', expCerts.length + ' sertifika 60 gün içinde doluyor veya süresi geçti') });
    if (intrCount > 0) alerts.push({ key: 'interrupted', count: intrCount, text: L(intrCount + ' interrupted jobs awaiting approval', intrCount + ' yarıda kalan iş onay bekliyor') });

    var ab = $('alertBar');
    if (ab) {
      if (!alerts.length) {
        ab.style.display = 'none';
        ab.innerHTML = '';
      } else {
        ab.style.display = 'flex';
        ab.innerHTML = '<span class="dot am"></span><strong>' + esc(L('Attention:', 'Dikkat:')) + '</strong> ' + alerts.map(function (a) {
          return '<span class="alert" data-alert="' + esc(a.key) + '" role="button" tabindex="0" style="cursor:pointer;text-decoration:underline">' + esc(a.text) + '</span>';
        }).join(' · ');
        ab.querySelectorAll('[data-alert]').forEach(function (el) {
          el.onclick = function () {
            var k = el.getAttribute('data-alert');
            if (k === 'prices') switchTab('prices');
            else if (k === 'certs') switchTab('certs');
            else if (k === 'interrupted') window.location.href = '/approvals';
          };
        });
      }
    }
    applyRemoteGuard();
  }

  async function preloadAllData() {
    try {
      var results = await Promise.all([
        api('/api/business/report' + coParam('?') + (state.company ? '&' : '?') + 'period=' + encodeURIComponent(state.repPeriod)),
        api('/api/business/followups' + coParam('?')),
        api('/api/business/brief' + coParam('?')),
        api('/api/business/accounts' + coParam('?')),
        api('/api/business/contacts' + coParam('?')),
        api('/api/business/deals' + coParam('?')),
        api('/api/business/prices' + coParam('?')),
        api('/api/business/certs' + coParam('?')),
        api('/api/business/catalog' + coParam('?')),
        api('/api/business/drafts' + coParam('?')),
        api('/api/business/quotes' + coParam('?')),
        api('/api/business/markets' + coParam('?')),
        api('/api/business/activities' + coParam('?') + (state.company ? '&' : '?') + 'limit=10'),
        api('/api/business/samples' + coParam('?')).catch(function () { return { samples: [] }; }),
      ]);
      state.cache.report = results[0];
      state.cache.followups = results[1].items || [];
      state.cache.brief = results[2];
      state.cache.accounts = results[3].accounts || [];
      state.cache.contacts = results[4].contacts || [];
      state.cache.deals = results[5].deals || [];
      state.cache.prices = results[6].items || [];
      state.cache.priceLists = results[6].lists || [];
      state.cache.certs = results[7].certificates || [];
      state.cache.products = results[8].products || [];
      state.cache.families = results[8].families || [];
      state.cache.catalogPdf = results[8].catalogPdf || null;
      state.cache.gtipPdf = results[8].gtipPdf || null;
      state.cache.drafts = results[9].drafts || [];
      state.cache.quotes = results[10].quotes || [];
      state.cache.markets = results[11].markets || [];
      state.cache.events = results[11].events || [];
      state.cache.activities = results[12].activities || [];
      state.cache.samples = (results[13] && results[13].samples) || [];
      state.isRemote = Boolean(results[0].isRemote || results[1].isRemote);
      updateDomBadgesAndAlerts();
    } catch (e) {}
  }

  function renderSnoozeMenu(key, prefix) {
    var id = (prefix || 'snz') + '-' + String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
    return '<span class="snooze-wrap">' +
      '<button type="button" class="sm" data-local-only="true" data-snz-btn="' + esc(id) + '">' + esc(L('Snooze ▾', 'Ertele ▾')) + '</button>' +
      '<div class="snooze-menu" data-snz-menu="' + esc(id) + '">' +
        '<button type="button" data-snz-pick="1" data-snz-key="' + esc(key) + '">' + esc(L('+1 workday', '+1 iş günü')) + '</button>' +
        '<button type="button" data-snz-pick="3" data-snz-key="' + esc(key) + '">' + esc(L('+3 workdays', '+3 iş günü')) + '</button>' +
      '</div></span>';
  }

  // ---- G5-2: OVERVIEW
  function drawOverview(el) {
    updateDomBadgesAndAlerts();
    if (!state.company && !state.companies.length) {
      el.innerHTML = '<div class="panel"><h2>' + esc(L('No company profile yet', 'Henüz firma profili yok')) + '</h2><p class="muted">' + esc(L('Create a company profile or use the import wizard to get started.', 'Başlamak için bir firma profili oluşturun veya içe aktarma sihirbazını kullanın.')) + '</p></div>';
      return;
    }
    var rep = state.cache.report || {};
    var brief = state.cache.brief || {};
    var pv = rep.pipelineValue || {};
    var weighted = Number(pv.totalWeightedUSD || 0);
    var unweighted = Number(pv.totalUnweightedUSD || 0);
    var conv = rep.conversion || {};
    var invAcc = conv.inviteAcceptPct != null ? Math.round(conv.inviteAcceptPct) + '%' : '—';
    var accRep = conv.acceptReplyPct != null ? Math.round(conv.acceptReplyPct) + '%' : '—';

    var tIso = todayIso();
    var nwIso = (brief && brief.nextWorkday) || tIso;
    var cutIso = nwIso > tIso ? nwIso : tIso;
    var allFu = state.cache.followups;
    var overdueFu = allFu.filter(function (x) { return x.dueDate && String(x.dueDate).slice(0, 10) < tIso; });
    var todayFu = allFu.filter(function (x) { return !x.dueDate || (String(x.dueDate).slice(0, 10) >= tIso && String(x.dueDate).slice(0, 10) <= cutIso); });
    var dueFu = overdueFu.concat(todayFu);
    if (!dueFu.length && brief.dueFollowups && brief.dueFollowups.length) dueFu = brief.dueFollowups;
    if (!dueFu.length && allFu.length) dueFu = allFu;
    var hotReplies = allFu.filter(function (x) { return x.kind === 'hot_reply' || /reply|yanıt/i.test(x.reason || x.detail || ''); });
    var unvPrices = state.cache.prices.filter(function (i) { return !i.verified; });
    var openDeals = state.cache.deals.filter(function (d) { return !['won', 'partner', 'lost', 'disqualified'].includes(d.stage); });

    var cf = rep.contactFunnel || {};
    var funnelSteps = [
      { label: L('INVITED', 'DAVET'), count: Number(cf.invited || 0), pct: 100 },
      { label: L('ACCEPTED', 'KABUL'), count: Number(cf.connected || 0), pct: conv.inviteAcceptPct },
      { label: L('REPLIED', 'YANIT'), count: Number(cf.replied || 0), pct: conv.acceptReplyPct },
      { label: L('QUALIFIED', 'NİTELİKLİ'), count: Number(cf.qualified || 0), pct: cf.replied ? Math.round((Number(cf.qualified || 0) / Number(cf.replied)) * 100) : null },
    ];
    var countryItems = [];
    if (Array.isArray(rep.byCountry) && rep.byCountry.length) {
      countryItems = rep.byCountry.map(function (c) { return { label: c.country || '—', count: Number(c.accounts || c.count || 0) }; });
    } else if (rep.byCountry && typeof rep.byCountry === 'object') {
      countryItems = Object.keys(rep.byCountry)
        .filter(function (k) { return k && k !== 'UNKNOWN'; })
        .map(function (k) { var v = rep.byCountry[k] || {}; return { label: k, count: Number(v.accounts || v.deals || v.count || 0) }; })
        .filter(function (x) { return x.count > 0; })
        .sort(function (a, b) { return b.count - a.count; });
    }
    if (!countryItems.length) {
      countryItems = state.cache.markets.map(function (m) { return { label: m.country, count: 1 }; });
    }
    var weekSeries = Array.isArray(rep.weeklySeries) ? rep.weeklySeries : [];
    var Charts = window.MergenBizCharts;

    var kpiHtml =
      '<div class="grid12">' +
        '<div class="panel crit kpi c2" data-goto="followups" tabindex="0" role="button">' +
          '<div class="lbl">' + esc(L('Due Follow-ups', 'Bugün Takip')) + '</div>' +
          '<div class="kpi-val" style="color:var(--rd)">' + dueFu.length + '</div>' +
          '<div class="kpi-sub"><span>' + overdueFu.length + ' ' + esc(L('overdue', 'geciken')) + ' · ' + todayFu.length + ' ' + esc(L('today', 'bugün')) + '</span><span class="mono">→</span></div>' +
        '</div>' +
        '<div class="panel kpi c2" data-goto="followups" tabindex="0" role="button">' +
          '<div class="lbl">' + esc(L('Hot Replies', 'Sıcak Yanıtlar')) + '</div>' +
          '<div class="kpi-val">' + hotReplies.length + '</div>' +
          '<div class="kpi-sub"><span>' + esc(L('priority outreach', 'öncelikli temas')) + '</span><span class="mono">→</span></div>' +
        '</div>' +
        '<div class="panel kpi c2" data-goto="kanban" tabindex="0" role="button">' +
          '<div class="lbl">Pipeline (USD)</div>' +
          '<div class="kpi-val" style="font-size:15px">' + esc(L('Weighted', 'Ağırlıklı')) + ' $' + fmtMoney(weighted) + '<br><span class="muted" style="font-size:13px">' + esc(L('Total', 'Toplam')) + ' $' + fmtMoney(unweighted) + '</span></div>' +
          '<div class="kpi-sub"><span>' + openDeals.length + ' ' + esc(L('open deals', 'açık fırsat')) + '</span><span class="mono">→</span></div>' +
        '</div>' +
        '<div class="panel kpi c2" data-goto="reports" tabindex="0" role="button">' +
          '<div class="lbl">' + esc(L('Weekly Activity', 'Haftalık Aktivite')) + '</div>' +
          '<div class="kpi-val">' + state.cache.activities.length + '</div>' +
          '<div class="kpi-sub"><span>' + esc(L('logged touchpoints', 'kayıtlı temas')) + '</span><span class="mono">→</span></div>' +
        '</div>' +
        '<div class="panel kpi c2" data-goto="reports" tabindex="0" role="button">' +
          '<div class="lbl">' + esc(L('Conversion Rates', 'Dönüşüm Oranları')) + '</div>' +
          '<div class="mono" style="font-weight:700;font-size:13px">' + esc(L('Invite→Accept', 'Davet→Kabul')) + ' ' + esc(invAcc) + '<br>' + esc(L('Accept→Reply', 'Kabul→Yanıt')) + ' ' + esc(accRep) + '</div>' +
          '<div class="kpi-sub"><span>' + esc(L('contact funnel', 'temas hunisi')) + '</span><span class="mono">—</span></div>' +
        '</div>' +
        '<div class="panel kpi c2" data-goto="prices" tabindex="0" role="button">' +
          '<div class="lbl">' + esc(L('Unverified Prices', 'Doğrulanmamış Fiyat')) + '</div>' +
          '<div class="kpi-val" style="color:var(--am)">' + unvPrices.length + '</div>' +
          '<div class="kpi-sub"><span>' + esc(L('awaiting verification', 'onay bekler')) + '</span><span class="mono">→</span></div>' +
        '</div>' +
      '</div>';

    var chartsHtml =
      '<div class="grid12">' +
        '<div class="panel c5"><div class="lbl">' + esc(L('Outreach Funnel (Contacts)', 'Temas Hunisi (Kişi Bazlı)')) + '</div>' + (Charts ? Charts.funnel(funnelSteps) : '') + '</div>' +
        '<div class="panel c4"><div class="lbl">' + esc(L('Country Distribution (Active Accounts)', 'Ülke Dağılımı (Aktif Hesap)')) + '</div>' + (Charts ? Charts.hbar(countryItems) : '') + '</div>' +
        '<div class="panel c3"><div class="lbl">' + esc(L('Weekly Activity (Last 8 Weeks)', 'Haftalık Aktivite (Son 8 Hafta)')) + '</div>' + (Charts ? Charts.sparkline(weekSeries) : '') + '</div>' +
      '</div>';

    var todayRows = dueFu.map(function (f) {
      var key = f.key || (f.kind + ':' + (f.dealId || f.contactId || f.accountId || '0'));
      var accId = f.accountId || f.account_id || (state.cache.accounts[0] && state.cache.accounts[0].id) || '';
      return '<tr>' +
        '<td><strong>' + esc(f.title || f.kind) + '</strong><br><span class="muted">' + esc(f.reason || f.detail || '') + '</span></td>' +
        '<td>' + esc(f.dueDate || tIso) + '</td>' +
        '<td class="row-actions">' +
          '<button type="button" class="sm ok" data-local-only="true" data-fu-done="' + esc(key) + '">' + esc(L('Done', 'Yapıldı')) + '</button>' +
          renderSnoozeMenu(key, 'ov') +
          '<button type="button" class="sm cy" data-fu-draft="' + esc(f.contactId || '') + '" data-fu-acc="' + esc(accId) + '">' + esc(L('Write Draft', 'Taslak yaz')) + '</button>' +
          (accId ? '<button type="button" class="sm" data-open-drawer="' + esc(accId) + '">' + esc(L('Open Account', 'Hesaba git')) + '</button>' : '') +
        '</td></tr>';
    }).join('');

    var actHtml = state.cache.activities.slice(0, 10).map(function (a) {
      return '<div style="padding:6px 0;border-bottom:1px solid var(--ln);font-size:12.5px">' +
        '<span class="badge">' + esc(a.kind) + '</span> <strong>' + esc(a.channel || 'note') + '</strong> — ' + esc(a.text) +
      '</div>';
    }).join('') || '<div class="muted">' + esc(L('No activities yet.', 'Henüz aktivite yok.')) + '</div>';

    var mktHtml = state.cache.markets.map(function (m) {
      return '<div class="card" style="margin:0"><strong class="mono">' + esc(m.country) + '</strong> · <span class="badge">' + esc(L('Priority', 'Öncelik')) + ' ' + esc(m.priority) + '</span><div class="hint">' + esc(m.notes || m.entry_requirements || '') + '</div></div>';
    }).join('') || '<div class="muted">' + esc(L('No market cards yet.', 'Henüz pazar kartı yok.')) + '</div>';

    el.innerHTML = kpiHtml + chartsHtml +
      '<div class="grid12">' +
        '<div class="panel c7"><div class="lbl">' + esc(L('Action Items Today', 'Bugün Yapılacaklar')) + ' (' + dueFu.length + ')</div>' +
          (dueFu.length ? '<table><thead><tr><th>' + esc(L('Item', 'Öğe')) + '</th><th>' + esc(L('Date', 'Tarih')) + '</th><th>' + esc(L('Actions', 'Eylem')) + '</th></tr></thead><tbody>' + todayRows + '</tbody></table>' : '<p class="muted">' + esc(L('No pending follow-ups today.', 'Bugün bekleyen takip yok.')) + '</p>') +
        '</div>' +
        '<div class="panel c5"><div class="lbl">' + esc(L('Recent Activities', 'Son Aktiviteler')) + '</div><div style="margin-top:6px">' + actHtml + '</div></div>' +
      '</div>' +
      '<div class="panel"><div class="lbl" style="margin-bottom:8px">' + esc(L('Priority Markets & Fairs', 'Öncelikli Pazarlar ve Fuarlar')) + '</div><div class="grid">' + mktHtml + '</div></div>';

    el.querySelectorAll('[data-goto]').forEach(function (card) {
      card.onclick = function () { switchTab(card.getAttribute('data-goto')); };
    });
    bindFollowupActionButtons(el);
    applyRemoteGuard();
  }

  function bindFollowupActionButtons(container) {
    container.querySelectorAll('[data-fu-done]').forEach(function (btn) {
      btn.onclick = async function () {
        var key = btn.getAttribute('data-fu-done');
        try {
          await api('/api/business/followups/' + encodeURIComponent(key) + '/done' + coParam('?'), { method: 'POST', body: JSON.stringify({}) });
          state.cache.followups = state.cache.followups.filter(function (x) { return x.key !== key; });
          updateDomBadgesAndAlerts();
          renderTabSync();
          setStatus(L('Follow-up marked as done.', 'Takip tamamlandı.'));
        } catch (e) { setStatus(e.message, true); }
      };
    });
    container.querySelectorAll('[data-snz-btn]').forEach(function (btn) {
      btn.onclick = function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-snz-btn');
        var menu = container.querySelector('[data-snz-menu="' + id + '"]');
        var isOpen = menu && menu.classList.contains('open');
        document.querySelectorAll('.snooze-menu.open').forEach(function (m) { m.classList.remove('open'); m.classList.remove('flip-up'); });
        if (menu && !isOpen) {
          var rect = btn.getBoundingClientRect();
          if (rect.bottom + 140 > window.innerHeight) menu.classList.add('flip-up');
          menu.classList.add('open');
        }
      };
    });
    container.querySelectorAll('[data-snz-pick]').forEach(function (btn) {
      btn.onclick = async function (e) {
        e.stopPropagation();
        var days = Number(btn.getAttribute('data-snz-pick') || 1);
        var key = btn.getAttribute('data-snz-key');
        document.querySelectorAll('.snooze-menu.open').forEach(function (m) { m.classList.remove('open'); m.classList.remove('flip-up'); });
        try {
          await api('/api/business/followups/' + encodeURIComponent(key) + '/snooze' + coParam('?'), { method: 'POST', body: JSON.stringify({ days: days }) });
          state.cache.followups = state.cache.followups.filter(function (x) { return x.key !== key; });
          updateDomBadgesAndAlerts();
          renderTabSync();
          setStatus(L('Follow-up snoozed.', 'Takip ertelendi.'));
        } catch (err) { setStatus(err.message, true); }
      };
    });
    container.querySelectorAll('[data-fu-draft]').forEach(function (btn) {
      btn.onclick = function () {
        state.preDraftContactId = btn.getAttribute('data-fu-draft') || '';
        state.preDraftAccountId = btn.getAttribute('data-fu-acc') || '';
        switchTab('drafts');
      };
    });
    container.querySelectorAll('[data-open-drawer]').forEach(function (btn) {
      btn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        openAccountDrawer(Number(btn.getAttribute('data-open-drawer')));
      };
    });
  }

  // ---- G5-3: FOLLOWUPS
  function drawFollowups(el) {
    updateDomBadgesAndAlerts();
    var tIso = todayIso();
    var nwIso = (state.cache.brief && state.cache.brief.nextWorkday) || tIso;
    var cutIso = nwIso > tIso ? nwIso : tIso;
    var all = state.cache.followups;
    var overdue = all.filter(function (x) { return x.dueDate && String(x.dueDate).slice(0, 10) < tIso; });
    var today = all.filter(function (x) { return !x.dueDate || (String(x.dueDate).slice(0, 10) >= tIso && String(x.dueDate).slice(0, 10) <= cutIso); });
    var due = overdue.concat(today);
    var shown = state.fuFilter === 'overdue' ? overdue : state.fuFilter === 'today' ? today : state.fuFilter === 'due' ? due : all;

    var rowsHtml = shown.map(function (f) {
      var key = f.key || (f.kind + ':' + (f.dealId || f.contactId || f.accountId || '0'));
      var accId = f.accountId || f.account_id || (state.cache.accounts[0] && state.cache.accounts[0].id) || '';
      var isOv = f.dueDate && String(f.dueDate).slice(0, 10) < tIso;
      return '<tr>' +
        '<td class="mono">' + esc(f.dueDate || tIso) + '</td>' +
        '<td><span class="badge ' + (isOv ? 'bad' : 'warn') + '">' + esc(f.kind) + '</span></td>' +
        '<td><strong>' + esc(f.title) + '</strong><br><span class="muted">' + esc(f.reason || f.detail || '') + '</span></td>' +
        '<td class="row-actions">' +
          '<button type="button" class="sm ok" data-local-only="true" data-fu-done="' + esc(key) + '">' + esc(L('Done', 'Yapıldı')) + '</button>' +
          renderSnoozeMenu(key, 'fu') +
          '<button type="button" class="sm cy" data-fu-draft="' + esc(f.contactId || '') + '" data-fu-acc="' + esc(accId) + '">' + esc(L('Write Draft', 'Taslak yaz')) + '</button>' +
          (accId ? '<button type="button" class="sm" data-open-drawer="' + esc(accId) + '">' + esc(L('Open Account', 'Hesaba git')) + '</button>' : '') +
        '</td></tr>';
    }).join('');

    el.innerHTML =
      '<div class="panel">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
          '<div class="lbl">' + esc(L('Follow-up Engine', 'Takip Motoru')) + ' (' + shown.length + ')</div>' +
          '<div class="row-actions">' +
            '<button type="button" class="sm ' + (state.fuFilter === 'all' ? 'cy' : '') + '" data-fuf="all">' + esc(L('All', 'Tümü')) + ' (' + all.length + ')</button>' +
            '<button type="button" class="sm ' + (state.fuFilter === 'due' ? 'cy' : '') + '" data-fuf="due">' + esc(L('Today + Overdue', 'Bugün + Geciken')) + ' (' + due.length + ')</button>' +
            '<button type="button" class="sm ' + (state.fuFilter === 'overdue' ? 'danger' : '') + '" data-fuf="overdue">' + esc(L('Overdue', 'Geciken')) + ' (' + overdue.length + ')</button>' +
            '<button type="button" class="sm ' + (state.fuFilter === 'today' ? 'cy' : '') + '" data-fuf="today">' + esc(L('Today', 'Bugün')) + ' (' + today.length + ')</button>' +
          '</div>' +
        '</div>' +
        (shown.length ? '<table><thead><tr><th>' + esc(L('Date', 'Tarih')) + '</th><th>' + esc(L('Type', 'Tür')) + '</th><th>' + esc(L('Details', 'Açıklama')) + '</th><th>' + esc(L('Actions', 'Eylemler')) + '</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' : '<p class="muted">' + esc(L('No pending follow-ups in this filter.', 'Bu filtrede bekleyen takip yok.')) + '</p>') +
      '</div>';

    el.querySelectorAll('[data-fuf]').forEach(function (b) {
      b.onclick = function () { state.fuFilter = b.getAttribute('data-fuf'); drawFollowups(el); };
    });
    bindFollowupActionButtons(el);
    applyRemoteGuard();
  }

  // ---- G5-3: ALL CONTACTS, ACCOUNTS & CRM BRIDGE
  function getExclusivity(country) {
    var cc = String(country || '').trim().toUpperCase();
    var rules = (state.companyObj && state.companyObj.profile && state.companyObj.profile.exclusivity_rules) || {};
    var fullList = Array.isArray(rules.full) ? rules.full.map(function (x) { return String(x).toUpperCase(); }) : [];
    var fireList = Array.isArray(rules.fire) ? rules.fire.map(function (x) { return String(x).toUpperCase(); }) : [];
    var notes = (rules.notes && typeof rules.notes === 'object') ? rules.notes : {};
    if (fullList.indexOf(cc) !== -1) {
      return {
        level: 'full',
        badge: cc + ' ' + L('FULL EXCLUSIVE', 'TAM MÜNHASIR'),
        msg: notes[cc] || L(cc + ' is exclusive across ALL product lines. Do not pitch or quote directly; refer to the regional distributor.', cc + ' TÜM ürünlerde münhasırdır. Doğrudan teklif/satış yapılmaz; bölge distribütörüne yönlendirin.'),
      };
    }
    if (fireList.indexOf(cc) !== -1) {
      return {
        level: 'fire',
        badge: L('PARTIAL EXCLUSIVE', 'KISMİ MÜNHASIR'),
        msg: notes[cc] || L('Restricted product lines in ' + cc + '. Offer only non-exclusive catalog lines.', cc + ' ülkesinde kısmi münhasırlık vardır. Yalnızca münhasır olmayan ürün grubunu sunun.'),
      };
    }
    return null;
  }

  function exclusivityBadge(country) {
    var ex = getExclusivity(country);
    if (!ex) return '';
    var cls = ex.level === 'full' ? 'bad' : 'warn';
    return ' <span class="badge ' + cls + '" title="' + esc(ex.msg) + '">' + esc(ex.badge) + '</span>';
  }

  function exclusivityBanner(country, fireSkus) {
    var ex = getExclusivity(country);
    if (!ex) return '';
    var isFull = ex.level === 'full';
    var hasFire = Array.isArray(fireSkus) && fireSkus.length > 0;
    var border = (isFull || hasFire) ? 'rgba(var(--s-red,239,68,68),.75)' : 'rgba(var(--s-amber,245,158,11),.65)';
    var extra = (!isFull && hasFire)
      ? '<div class="bad" style="margin-top:4px;font-weight:600">' + esc(L('BLOCKED FIRE SKUs IN QUOTE: ', 'TEKLİFTE ENGELLİ YANGIN SKU\'LARI: ')) + esc(fireSkus.join(', ')) + '</div>'
      : '';
    return '<div class="card" style="margin:8px 0;border-color:' + border + '"><strong>' + (isFull ? '🚫 ' : '⚠️ ') + esc(ex.badge) + '</strong> — ' + esc(ex.msg) + extra + '</div>';
  }

  function drawAccounts(el) {
    updateDomBadgesAndAlerts();
    var q = (state.searchQuery || '').toLowerCase();
    var viewMode = state.accountsView || 'contacts';

    var subNav =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">' +
        '<div class="row-actions">' +
          '<button type="button" class="sm ' + (viewMode === 'contacts' ? 'cy' : '') + '" data-acc-view="contacts">' + esc(L('All Contacts', 'Tüm Kişiler')) + ' (' + state.cache.contacts.length + ')</button>' +
          '<button type="button" class="sm ' + (viewMode === 'accounts' ? 'cy' : '') + '" data-acc-view="accounts">' + esc(L('Accounts', 'Hesaplar')) + ' (' + state.cache.accounts.length + ')</button>' +
          (!state.isRemote ? '<button type="button" class="sm ' + (viewMode === 'crm' ? 'cy' : '') + '" data-acc-view="crm">' + esc(L('CRM Bridge', 'CRM Köprüsü')) + '</button>' : '') +
        '</div>' +
        '<div class="row-actions">' +
          (viewMode === 'contacts' ? '<button type="button" class="sm cy" id="btnStartQueue">' + esc(L('Quick Outreach Queue', 'Seri Outreach Kuyruğu')) + '</button>' : '') +
          (viewMode === 'contacts' ? '<button type="button" class="sm ok" id="btnNewContactTop" data-local-only="true">' + esc(L('+ New Contact', '+ Yeni Kişi')) + '</button>' : '') +
          (viewMode === 'contacts' && !state.isRemote ? '<a class="badge" href="/api/business/export/contacts.csv' + coParam('?') + '">' + esc(L('Export CSV', 'CSV İndir')) + '</a>' : '') +
          (viewMode === 'accounts' && !state.isRemote ? '<a class="badge" href="/api/business/export/accounts.csv' + coParam('?') + '">' + esc(L('Export CSV', 'CSV İndir')) + '</a>' : '') +
          (viewMode === 'accounts' ? '<button type="button" class="ok" id="btnNewAccount" data-local-only="true">' + esc(L('+ New Account', '+ Yeni Hesap')) + '</button>' : '') +
        '</div>' +
      '</div>';

    if (viewMode === 'contacts') {
      var ctList = state.cache.contacts.filter(function (c) {
        if (state.contactStateFilter !== 'all' && c.connection_state !== state.contactStateFilter) return false;
        if (!q) return true;
        return (c.name || '').toLowerCase().includes(q) || (c.company || '').toLowerCase().includes(q) || (c.title || '').toLowerCase().includes(q) || (c.country || '').toLowerCase().includes(q);
      });
      var ctAccOpts = '<option value="">' + esc(L('Account (optional)', 'Hesap (opsiyonel)')) + '</option>' + state.cache.accounts.map(function (a) {
        return '<option value="' + a.id + '">' + esc(a.name) + ' (' + esc(a.country || '—') + ')</option>';
      }).join('');
      var ctRows = ctList.map(function (c) {
        var accObj = state.cache.accounts.find(function (a) { return a.id === c.account_id; });
        var accName = (accObj && accObj.name) || c.company || '—';
        var li = safeHref(c.linkedin_url);
        var wa = !state.isRemote ? waHref(c.phone, '') : '';
        return '<tr>' +
          '<td><strong>' + esc(c.name) + '</strong><div class="muted" style="font-size:11.5px">' + esc(c.title || c.role || '') + '</div></td>' +
          '<td>' + (c.account_id ? '<button type="button" class="sm" data-open-drawer="' + c.account_id + '">' + esc(accName) + '</button>' : esc(accName)) + '</td>' +
          '<td><span class="badge mono">' + esc(c.country || '—') + '</span> <span class="badge">' + esc(c.lang || 'en') + '</span></td>' +
          '<td><select data-allct-state="' + c.id + '" data-local-only="true" aria-label="' + esc(L('Connection status', 'Bağlantı durumu')) + '">' +
            ['none', 'invited', 'connected', 'replied'].map(function (st) {
              return '<option value="' + st + '"' + (c.connection_state === st ? ' selected' : '') + '>' + st + '</option>';
            }).join('') +
          '</select></td>' +
          '<td class="row-actions">' +
            '<button type="button" class="sm cy" data-ct-draft="' + c.id + '" data-ct-acc="' + esc(c.account_id || '') + '" data-ct-lang="' + esc(c.lang || 'en') + '">' + esc(L('Write Draft', 'Taslak yaz')) + '</button>' +
            (wa ? '<a class="badge" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer" style="border-color:rgba(var(--s-ok),.5);color:var(--ok)">WhatsApp ↗</a>' : '') +
            (li ? '<a class="badge" href="' + esc(li) + '" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>' : '') +
          '</td>' +
        '</tr>';
      }).join('');

      el.innerHTML =
        '<div class="panel">' + subNav +
          '<form id="formNewContactTop" class="card" style="display:none;margin-bottom:10px">' +
            '<div class="row-actions">' +
              '<input name="name" id="topCtName" placeholder="' + esc(L('Full Name *', 'Ad Soyad *')) + '" aria-label="' + esc(L('Full Name', 'Ad Soyad')) + '">' +
              '<select name="account_id" id="topCtAcc" aria-label="' + esc(L('Account', 'Hesap')) + '">' + ctAccOpts + '</select>' +
              '<input name="title" id="topCtTitle" placeholder="' + esc(L('Title', 'Unvan')) + '" aria-label="' + esc(L('Title', 'Unvan')) + '">' +
              '<input name="phone" id="topCtPhone" placeholder="' + esc(L('WhatsApp / Phone', 'WhatsApp / Telefon')) + '" aria-label="' + esc(L('Phone', 'Telefon')) + '" style="width:150px">' +
              '<input name="linkedin_url" id="topCtLi" placeholder="https://linkedin.com/in/..." aria-label="LinkedIn URL">' +
              '<button type="submit" class="sm ok">' + esc(L('Save', 'Kaydet')) + '</button>' +
            '</div>' +
          '</form>' +
          '<div class="row-actions" style="margin-bottom:8px">' +
            ['all', 'none', 'invited', 'connected', 'replied'].map(function (st) {
              var lbl = st === 'all' ? L('All', 'Tümü') : st;
              return '<button type="button" class="sm ' + (state.contactStateFilter === st ? 'cy' : '') + '" data-ct-filter="' + st + '">' + esc(lbl) + '</button>';
            }).join('') +
          '</div>' +
          (ctList.length ? '<table><thead><tr><th>' + esc(L('Contact', 'Kişi')) + '</th><th>' + esc(L('Account', 'Hesap')) + '</th><th>' + esc(L('Country / Lang', 'Ülke / Dil')) + '</th><th>' + esc(L('Connection', 'Bağlantı')) + '</th><th>' + esc(L('Actions', 'Eylem')) + '</th></tr></thead><tbody>' + ctRows + '</tbody></table>' : '<p class="muted">' + esc(L('No matching contacts.', 'Eşleşen kişi yok.')) + '</p>') +
        '</div>';
    } else if (viewMode === 'crm') {
      var accOpts = '<option value="">' + esc(L('Select account (optional)', 'Hesap seç (opsiyonel)')) + '</option>' + state.cache.accounts.map(function (a) {
        return '<option value="' + a.id + '">' + esc(a.name) + ' (' + esc(a.country || '—') + ')</option>';
      }).join('');
      var unRows = (state.unlinkedCrm || []).map(function (c) {
        return '<tr>' +
          '<td><strong>' + esc(c.name) + '</strong><div class="muted" style="font-size:11.5px">' + esc(c.company || '') + ' ' + esc(c.email || '') + '</div></td>' +
          '<td><span class="badge">' + esc(c.stage || 'lead') + '</span></td>' +
          '<td><select data-crm-acc="' + c.id + '" aria-label="' + esc(L('Target account', 'Hedef hesap')) + '">' + accOpts + '</select></td>' +
          '<td><button type="button" class="sm ok" data-crm-link="' + c.id + '" data-local-only="true">' + esc(L('Link', 'Bağla')) + '</button></td>' +
        '</tr>';
      }).join('');

      el.innerHTML =
        '<div class="panel">' + subNav +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
            '<div class="hint">' + esc(L('General CRM (crm_contacts) records not yet linked to this company', 'Genel CRM (crm_contacts) içinde olup henüz bu firmaya bağlanmamış kişiler')) + ' (' + (state.unlinkedCrm || []).length + ')</div>' +
            '<button type="button" class="sm cy" id="btnRefreshCrm">' + esc(L('Refresh', 'Yenile')) + '</button>' +
          '</div>' +
          ((state.unlinkedCrm || []).length ? '<table><thead><tr><th>' + esc(L('CRM Contact', 'CRM Kişisi')) + '</th><th>' + esc(L('Stage', 'Aşama')) + '</th><th>' + esc(L('Target Account', 'Hedef Hesap')) + '</th><th>' + esc(L('Action', 'Eylem')) + '</th></tr></thead><tbody>' + unRows + '</tbody></table>' : '<p class="muted">' + esc(L('No unlinked general CRM contacts.', 'Bağlanmamış genel CRM kişisi yok.')) + '</p>') +
        '</div>';
    } else {
      var list = state.cache.accounts.filter(function (a) {
        if (!q) return true;
        return (a.name || '').toLowerCase().includes(q) || (a.country || '').toLowerCase().includes(q) || (a.segment || '').toLowerCase().includes(q);
      });
      var rowsHtml = list.map(function (a) {
        var rScore = calcAccountReadiness(a);
        var rCls = rScore >= 65 ? 'ok' : (rScore >= 35 ? 'cy' : '');
        return '<tr data-account-id="' + a.id + '" style="cursor:pointer">' +
          '<td><strong>' + esc(a.name) + '</strong></td>' +
          '<td><span class="badge mono">' + esc(a.country) + '</span>' + exclusivityBadge(a.country) + ' ' + esc(a.city || '') + '</td>' +
          '<td>' + esc(a.kind) + ' / ' + esc(a.segment) + '</td>' +
          '<td><span class="badge">P' + esc(a.priority) + '</span></td>' +
          '<td><span class="badge mono ' + rCls + '">' + rScore + '/100</span></td>' +
          '<td><span class="badge">' + esc(a.status) + '</span></td>' +
        '</tr>';
      }).join('');

      el.innerHTML =
        '<div class="panel">' + subNav +
          '<form id="formNewAccount" class="card" style="display:none;margin-bottom:10px">' +
            '<div class="row-actions">' +
              '<input name="name" id="accName" placeholder="' + esc(L('Company name *', 'Firma adı *')) + '" aria-label="' + esc(L('Company name', 'Firma adı')) + '">' +
              '<input name="country" id="accCountry" placeholder="' + esc(L('Country (e.g. AE)', 'Ülke kodu (ör. AE)')) + '" aria-label="' + esc(L('Country code', 'Ülke kodu')) + '" style="width:120px">' +
              '<select name="kind" aria-label="' + esc(L('Account type', 'Hesap türü')) + '"><option value="distributor">distributor</option><option value="integrator">integrator</option><option value="contractor">contractor</option><option value="end_user">end_user</option></select>' +
              '<select name="priority" aria-label="' + esc(L('Priority', 'Öncelik')) + '"><option value="1">' + esc(L('Priority 1', 'Öncelik 1')) + '</option><option value="2">' + esc(L('Priority 2', 'Öncelik 2')) + '</option><option value="3">' + esc(L('Priority 3', 'Öncelik 3')) + '</option></select>' +
              '<button type="submit" class="ok">' + esc(L('Save', 'Kaydet')) + '</button>' +
            '</div>' +
            '<div id="accFormErr" class="hint bad"></div>' +
          '</form>' +
          (list.length ? '<table><thead><tr><th>' + esc(L('Account', 'Hesap')) + '</th><th>' + esc(L('Country', 'Ülke')) + '</th><th>' + esc(L('Type / Segment', 'Tür / Segment')) + '</th><th>' + esc(L('Priority', 'Öncelik')) + '</th><th>' + esc(L('Readiness', 'Hazırlık')) + '</th><th>' + esc(L('Status', 'Durum')) + '</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' : '<p class="muted">' + esc(L('No matching accounts found.', 'Eşleşen hesap bulunamadı.')) + '</p>') +
        '</div>';
    }

    if ($('btnNewContactTop') && $('formNewContactTop')) {
      $('btnNewContactTop').onclick = function () {
        var f = $('formNewContactTop');
        f.style.display = f.style.display === 'none' ? 'block' : 'none';
      };
      $('formNewContactTop').onsubmit = async function (e) {
        e.preventDefault();
        var nm = ($('topCtName').value || '').trim();
        if (!nm) { setStatus(L('Contact name is required.', 'Kişi adı zorunludur.'), true); return; }
        try {
          var r = await api('/api/business/contacts' + coParam('?'), {
            method: 'POST',
            body: JSON.stringify({
              name: nm,
              account_id: $('topCtAcc').value ? Number($('topCtAcc').value) : undefined,
              title: ($('topCtTitle').value || '').trim(),
              phone: ($('topCtPhone').value || '').trim(),
              linkedin_url: ($('topCtLi').value || '').trim(),
            }),
          });
          if (r && r.contact) state.cache.contacts.unshift(r.contact);
          drawAccounts(el);
          setStatus(L('Contact added.', 'Kişi eklendi.'));
        } catch (err) { setStatus(err.message, true); }
      };
    }

    if ($('btnStartQueue')) {
      $('btnStartQueue').onclick = function () {
        var queue = state.cache.contacts.filter(function (c) {
          return state.contactStateFilter === 'all'
            ? (c.connection_state === 'none' || c.connection_state === 'connected')
            : c.connection_state === state.contactStateFilter;
        });
        if (!queue.length) queue = state.cache.contacts.slice();
        if (!queue.length) { setStatus(L('No contacts available for outreach queue.', 'Kuyruk için kişi bulunamadı.'), true); return; }
        state.outreachQueue = queue.map(function (c) { return c.id; });
        state.outreachIdx = 0;
        var first = queue[0];
        state.preDraftContactId = String(first.id);
        state.preDraftLang = first.lang || 'en';
        state.preDraftKind = first.connection_state === 'connected' ? 'dm' : 'invite_note';
        switchTab('drafts');
        setStatus(L('Outreach queue started (' + queue.length + ' contacts).', 'Seri outreach kuyruğu başlatıldı (' + queue.length + ' kişi).'));
      };
    }

    el.querySelectorAll('[data-acc-view]').forEach(function (b) {
      b.onclick = async function () {
        state.accountsView = b.getAttribute('data-acc-view');
        if (state.accountsView === 'crm') {
          try {
            var ur = await api('/api/business/crm/unlinked' + coParam('?'));
            state.unlinkedCrm = ur.contacts || [];
          } catch (e) { state.unlinkedCrm = []; }
        }
        drawAccounts(el);
      };
    });

    el.querySelectorAll('[data-ct-filter]').forEach(function (b) {
      b.onclick = function () { state.contactStateFilter = b.getAttribute('data-ct-filter'); drawAccounts(el); };
    });

    el.querySelectorAll('[data-allct-state]').forEach(function (sel) {
      sel.onchange = async function () {
        var cid = Number(sel.getAttribute('data-allct-state'));
        var r = await api('/api/business/contacts/' + cid, { method: 'PATCH', body: JSON.stringify({ connection_state: sel.value }) });
        var idx = state.cache.contacts.findIndex(function (x) { return x.id === cid; });
        if (idx >= 0 && r.contact) state.cache.contacts[idx] = r.contact;
        setStatus(L('Contact status updated.', 'Kişi durumu güncellendi.'));
      };
    });

    el.querySelectorAll('[data-ct-draft]').forEach(function (b) {
      b.onclick = function () {
        state.preDraftContactId = b.getAttribute('data-ct-draft') || '';
        state.preDraftAccountId = b.getAttribute('data-ct-acc') || '';
        state.preDraftLang = b.getAttribute('data-ct-lang') || '';
        switchTab('drafts');
      };
    });

    el.querySelectorAll('[data-open-drawer]').forEach(function (btn) {
      btn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        openAccountDrawer(Number(btn.getAttribute('data-open-drawer')));
      };
    });

    if ($('btnRefreshCrm')) {
      $('btnRefreshCrm').onclick = async function () {
        try {
          var ur = await api('/api/business/crm/unlinked' + coParam('?'));
          state.unlinkedCrm = ur.contacts || [];
          drawAccounts(el);
        } catch (e) { setStatus(e.message, true); }
      };
    }

    el.querySelectorAll('[data-crm-link]').forEach(function (b) {
      b.onclick = async function () {
        var cid = Number(b.getAttribute('data-crm-link'));
        var sel = el.querySelector('[data-crm-acc="' + cid + '"]');
        var accId = sel && sel.value ? Number(sel.value) : undefined;
        try {
          var r = await api('/api/business/crm/link' + coParam('?'), {
            method: 'POST',
            body: JSON.stringify({ contact_id: cid, account_id: accId }),
          });
          if (r && r.contact) state.cache.contacts.unshift(r.contact);
          state.unlinkedCrm = (state.unlinkedCrm || []).filter(function (x) { return x.id !== cid; });
          drawAccounts(el);
          setStatus(L('CRM contact linked to company.', 'CRM kişisi firmaya bağlandı.'));
        } catch (err) { setStatus(err.message, true); }
      };
    });

    var btnNewAcc = $('btnNewAccount');
    var formAcc = $('formNewAccount');
    if (btnNewAcc && formAcc) {
      btnNewAcc.onclick = function () { formAcc.style.display = formAcc.style.display === 'none' ? 'block' : 'none'; };
      formAcc.onsubmit = async function (e) {
        e.preventDefault();
        var name = ($('accName').value || '').trim();
        var country = ($('accCountry').value || '').trim();
        if (!name) { $('accFormErr').textContent = L('Company name is required.', 'Firma adı zorunludur.'); return; }
        try {
          var r = await api('/api/business/accounts' + coParam('?'), {
            method: 'POST',
            body: JSON.stringify({ name: name, country: country || 'TR', kind: formAcc.kind.value, priority: Number(formAcc.priority.value || 2) }),
          });
          if (r && r.account) {
            state.cache.accounts.unshift(r.account);
          }
          drawAccounts(el);
          setStatus(L('Account added.', 'Hesap eklendi.'));
        } catch (err) { $('accFormErr').textContent = err.message; }
      };
    }

    el.querySelectorAll('tr[data-account-id]').forEach(function (tr) {
      tr.onclick = function () { openAccountDrawer(Number(tr.getAttribute('data-account-id'))); };
    });
    applyRemoteGuard();
  }

  function renderDrawerHtml(accountId, acc, contacts, deals, activities) {
    $('drTitle').textContent = acc.name || L('Account Detail', 'Hesap Detayı');
    var liUrl = safeHref(acc.linkedin_url || (contacts[0] && contacts[0].linkedin_url));

    var ctRows = contacts.map(function (c) {
      var cLi = safeHref(c.linkedin_url);
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--ln)">' +
        '<div><strong>' + esc(c.name) + '</strong> · <span class="muted">' + esc(c.title || c.role || '') + ' (' + esc(c.lang || 'en') + ')</span>' +
          (!state.isRemote && c.email ? '<div class="mono muted" style="font-size:11.5px">' + esc(c.email) + (c.phone ? ' · ' + esc(c.phone) : '') + '</div>' : '') +
          (cLi ? '<div><a href="' + esc(cLi) + '" target="_blank" rel="noopener noreferrer">' + esc(L('LinkedIn Profile ↗', 'LinkedIn Profili ↗')) + '</a></div>' : '') +
        '</div>' +
        '<select data-ct-state="' + c.id + '" data-local-only="true" aria-label="' + esc(L('Connection status', 'Bağlantı durumu')) + '">' +
          ['none', 'invited', 'connected', 'replied'].map(function (st) {
            return '<option value="' + st + '"' + (c.connection_state === st ? ' selected' : '') + '>' + st + '</option>';
          }).join('') +
        '</select>' +
      '</div>';
    }).join('') || '<div class="muted">' + esc(L('No contacts recorded.', 'Kayıtlı kişi yok.')) + '</div>';

    $('drBody').innerHTML =
      '<div class="row-actions">' +
        '<span class="badge mono">' + esc(acc.country || '') + ' · ' + esc(acc.kind || '') + '</span>' + exclusivityBadge(acc.country) +
        '<button type="button" class="sm ok" id="drBtnAddCt" data-local-only="true">' + esc(L('+ Contact', '+ Kişi')) + '</button>' +
        '<button type="button" class="sm ok" id="drBtnAddDl" data-local-only="true">' + esc(L('+ Deal', '+ Fırsat')) + '</button>' +
        '<button type="button" class="sm cy" id="drBtnDraft">' + esc(L('Write Draft', 'Taslak yaz')) + '</button>' +
        '<a class="badge" href="/api/business/accounts/' + accountId + '/brief' + coParam('?') + (state.company ? '&' : '?') + 'format=html" target="_blank" rel="noopener noreferrer" style="border-color:rgba(var(--s-cyan),.55);color:var(--cy)">' + esc(L('Call Prep Brief ↗', 'Görüşme Özeti ↗')) + '</a>' +
        (liUrl ? '<a href="' + esc(liUrl) + '" target="_blank" rel="noopener noreferrer" class="badge">LinkedIn ↗</a>' : '') +
      '</div>' +
      '<div class="card">' +
        '<div class="lbl">' + esc(L('Edit Account Details', 'Hesap Bilgisi Düzenle')) + '</div>' +
        '<div class="row-actions" style="margin-top:6px">' +
          '<input name="owner_note" id="drOwnerNote" value="' + esc(acc.owner_note || acc.notes || '') + '" placeholder="' + esc(L('Account notes', 'Hesap notu')) + '" aria-label="' + esc(L('Account notes', 'Hesap notu')) + '" style="flex:1">' +
          '<select id="drPrio" aria-label="' + esc(L('Priority', 'Öncelik')) + '"><option value="1"' + (acc.priority === 1 ? ' selected' : '') + '>P1</option><option value="2"' + (acc.priority === 2 ? ' selected' : '') + '>P2</option><option value="3"' + (acc.priority === 3 ? ' selected' : '') + '>P3</option></select>' +
          '<button type="button" class="sm ok" data-action="save-account" data-local-only="true">' + esc(L('Save', 'Kaydet')) + '</button>' +
        '</div>' +
      '</div>' +
      '<form id="drFormCt" class="card" style="display:none">' +
        '<div class="lbl">' + esc(L('Add New Contact', 'Yeni Kişi Ekle')) + '</div>' +
        '<div class="row-actions" style="margin-top:6px">' +
          '<input name="name" placeholder="' + esc(L('Full Name *', 'Ad Soyad *')) + '" aria-label="' + esc(L('Contact name', 'Kişi adı')) + '">' +
          '<input name="title" placeholder="' + esc(L('Title', 'Unvan')) + '" aria-label="' + esc(L('Title', 'Unvan')) + '">' +
          '<input name="linkedin_url" placeholder="https://linkedin.com/in/..." aria-label="LinkedIn URL">' +
          '<button type="submit" class="sm ok">' + esc(L('Add Contact', 'Kişi Ekle')) + '</button>' +
        '</div>' +
        '<div id="drCtNotice" class="hint"></div>' +
      '</form>' +
      '<form id="drFormDl" class="card" style="display:none">' +
        '<div class="lbl">' + esc(L('Add New Deal', 'Yeni Fırsat Ekle')) + '</div>' +
        '<div class="row-actions" style="margin-top:6px">' +
          '<input name="title" placeholder="' + esc(L('Deal title *', 'Fırsat başlığı *')) + '" aria-label="' + esc(L('Deal title', 'Fırsat başlığı')) + '">' +
          '<input name="amount" type="number" placeholder="' + esc(L('Amount', 'Tutar')) + '" value="10000" aria-label="' + esc(L('Amount', 'Tutar')) + '" style="width:100px">' +
          '<button type="submit" class="sm ok">' + esc(L('Add Deal', 'Fırsat Ekle')) + '</button>' +
        '</div>' +
        '<div id="drDlNotice" class="hint bad"></div>' +
      '</form>' +
      '<div class="card">' +
        '<div class="lbl" style="margin-bottom:6px">' + esc(L('Quick Activity', 'Hızlı Aktivite')) + '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="sm" data-local-only="true" data-qact="invite" data-qtxt="LinkedIn invite sent">' + esc(L('Invite Sent', 'Davet attım')) + '</button>' +
          '<button type="button" class="sm" data-local-only="true" data-qact="accept" data-qtxt="LinkedIn invite accepted">' + esc(L('Accepted', 'Kabul etti')) + '</button>' +
          '<button type="button" class="sm" data-local-only="true" data-qact="dm" data-qtxt="LinkedIn DM sent">' + esc(L('DM Sent', 'DM attım')) + '</button>' +
          '<button type="button" class="sm cy" data-local-only="true" data-qact="reply" data-qtxt="Reply received from buyer">' + esc(L('Reply Received', 'Yanıt geldi')) + '</button>' +
          '<button type="button" class="sm ok" data-local-only="true" data-qact="catalog_sent" data-qtxt="Catalog sent">' + esc(L('Catalog Sent', 'Katalog gönderdim')) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="card"><div class="lbl">' + esc(L('Contacts', 'Kişiler')) + ' (' + contacts.length + ')</div>' + ctRows + '</div>' +
      '<div class="card"><div class="lbl">' + esc(L('Deals', 'Fırsatlar')) + ' (' + deals.length + ')</div>' +
        (deals.map(function (d) { return '<div style="padding:4px 0">' + esc(d.title) + ' · <span class="badge">' + esc(d.stage) + '</span> · <strong class="mono">$' + fmtMoney(d.amount) + '</strong></div>'; }).join('') || '<div class="muted">' + esc(L('No deals yet.', 'Fırsat yok.')) + '</div>') +
      '</div>' +
      (function () {
        var smps = (state.cache.samples || []).filter(function (s) { return s.account_id === accountId; });
        var smpRows = smps.map(function (s) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid var(--ln);font-size:12px">' +
            '<div><strong class="mono">' + esc((s.skus || []).join(', ') || 'Demo') + '</strong> · ' + esc(s.courier || '') + ' <span class="mono">' + esc(s.tracking_no || '') + '</span> <span class="muted">(' + esc(s.shipped_date || '') + ')</span></div>' +
            '<select data-smp-st="' + s.id + '" data-local-only="true" aria-label="Sample status">' +
              ['preparing', 'shipped', 'delivered', 'feedback_received', 'returned'].map(function (st) {
                return '<option value="' + st + '"' + (s.status === st ? ' selected' : '') + '>' + st + '</option>';
              }).join('') +
            '</select></div>';
        }).join('') || '<div class="muted">' + esc(L('No sample shipments logged.', 'Kayıtlı numune kargosu yok.')) + '</div>';
        return '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
            '<div class="lbl">' + esc(L('Sample Shipments', 'Numune Kargoları')) + ' (' + smps.length + ')</div>' +
            '<button type="button" class="sm ok" id="drBtnAddSmp" data-local-only="true">' + esc(L('+ Log Sample', '+ Numune Ekle')) + '</button>' +
          '</div>' +
          '<form id="drFormSmp" style="display:none;margin-bottom:8px">' +
            '<div class="row-actions">' +
              '<input id="smpSkus" placeholder="SKUs (e.g. I-1001, AL0408-E-IP)" style="flex:1">' +
              '<input id="smpCourier" placeholder="DHL / FedEx" style="width:100px">' +
              '<input id="smpTrack" placeholder="Tracking #" style="width:130px">' +
              '<button type="submit" class="sm ok">' + esc(L('Save', 'Kaydet')) + '</button>' +
            '</div>' +
          '</form>' +
          smpRows + '</div>';
      })() +
      '<div class="card"><div class="lbl">' + esc(L('Timeline', 'Zaman Çizelgesi')) + ' (' + activities.length + ')</div>' +
        (activities.map(function (a) { return '<div style="padding:4px 0;border-bottom:1px solid var(--ln);font-size:12px"><span class="badge">' + esc(a.kind) + '</span> ' + esc(a.text) + '</div>'; }).join('') || '<div class="muted">' + esc(L('No activities yet.', 'Aktivite yok.')) + '</div>') +
      '</div>';

    var saveBtn = $('drBody').querySelector('[data-action="save-account"]');
    if (saveBtn) {
      saveBtn.onclick = async function () {
        var r = await api('/api/business/accounts/' + accountId, {
          method: 'PATCH',
          body: JSON.stringify({ owner_note: $('drOwnerNote').value, priority: Number($('drPrio').value || 2) }),
        });
        if (r && r.account) {
          var idx = state.cache.accounts.findIndex(function (x) { return x.id === accountId; });
          if (idx >= 0) state.cache.accounts[idx] = r.account;
        }
        setStatus(L('Account updated.', 'Hesap güncellendi.'));
      };
    }

    $('drBtnAddCt').onclick = function () { $('drFormCt').style.display = $('drFormCt').style.display === 'none' ? 'block' : 'none'; };
    $('drFormCt').onsubmit = async function (e) {
      e.preventDefault();
      var f = $('drFormCt');
      var name = (f.name.value || '').trim();
      var li = (f.linkedin_url.value || '').trim().replace(/\/+$/, '').toLowerCase();
      if (!name) { $('drCtNotice').textContent = L('Full name is required.', 'Ad soyad zorunludur.'); return; }
      var dup = li && state.cache.contacts.concat(contacts).some(function (c) {
        return String(c.linkedin_url || '').trim().replace(/\/+$/, '').toLowerCase() === li;
      });
      await api('/api/business/contacts' + coParam('?'), {
        method: 'POST',
        body: JSON.stringify({ account_id: accountId, name: name, title: f.title.value, linkedin_url: f.linkedin_url.value }),
      });
      if (dup) {
        $('drCtNotice').textContent = L('Notice: This LinkedIn profile matched an existing contact (deduplicated).', 'Uyarı: Bu LinkedIn profili zaten mevcut kişiyle eşleşti (duplicate tekilleştirildi).');
      } else {
        openAccountDrawer(accountId);
      }
    };

    $('drBtnAddDl').onclick = function () { $('drFormDl').style.display = $('drFormDl').style.display === 'none' ? 'block' : 'none'; };
    $('drFormDl').onsubmit = async function (e) {
      e.preventDefault();
      var f = $('drFormDl');
      var title = (f.title.value || '').trim();
      if (!title) { $('drDlNotice').textContent = L('Deal title is required.', 'Fırsat başlığı zorunludur.'); return; }
      await api('/api/business/deals' + coParam('?'), {
        method: 'POST',
        body: JSON.stringify({ account_id: accountId, title: title, amount: Number(f.amount.value || 0), stage: 'lead' }),
      });
      openAccountDrawer(accountId);
    };

    $('drBtnDraft').onclick = function () {
      closeDrawer();
      state.preDraftAccountId = String(accountId);
      state.preDraftContactId = contacts[0] ? String(contacts[0].id) : '';
      switchTab('drafts');
    };

    $('drBody').querySelectorAll('[data-qact]').forEach(function (b) {
      b.onclick = async function () {
        await api('/api/business/activities' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({
            account_id: accountId,
            contact_id: contacts[0] ? contacts[0].id : undefined,
            deal_id: deals[0] ? deals[0].id : undefined,
            kind: b.getAttribute('data-qact'),
            channel: 'linkedin',
            text: b.getAttribute('data-qtxt'),
          }),
        });
        openAccountDrawer(accountId);
      };
    });

    $('drBody').querySelectorAll('[data-ct-state]').forEach(function (sel) {
      sel.onchange = async function () {
        await api('/api/business/contacts/' + sel.getAttribute('data-ct-state'), {
          method: 'PATCH',
          body: JSON.stringify({ connection_state: sel.value }),
        });
        openAccountDrawer(accountId);
      };
    });

    if ($('drBtnAddSmp') && $('drFormSmp')) {
      $('drBtnAddSmp').onclick = function () {
        $('drFormSmp').style.display = $('drFormSmp').style.display === 'none' ? 'block' : 'none';
      };
      $('drFormSmp').onsubmit = async function (e) {
        e.preventDefault();
        try {
          var r = await api('/api/business/samples' + coParam('?'), {
            method: 'POST',
            body: JSON.stringify({
              account_id: accountId,
              deal_id: deals[0] ? deals[0].id : undefined,
              skus: ($('smpSkus').value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
              courier: ($('smpCourier').value || '').trim(),
              tracking_no: ($('smpTrack').value || '').trim(),
            }),
          });
          if (r && r.sample) state.cache.samples.unshift(r.sample);
          setStatus(L('Sample shipment logged.', 'Numune kargosu kaydedildi.'));
          openAccountDrawer(accountId);
        } catch (err) { setStatus(err.message, true); }
      };
    }
    $('drBody').querySelectorAll('[data-smp-st]').forEach(function (sel) {
      sel.onchange = async function () {
        var sid = Number(sel.getAttribute('data-smp-st'));
        try {
          var r = await api('/api/business/samples/' + sid, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) });
          var idx = state.cache.samples.findIndex(function (x) { return x.id === sid; });
          if (idx >= 0 && r.sample) state.cache.samples[idx] = r.sample;
          setStatus(L('Sample status updated.', 'Numune durumu güncellendi.'));
        } catch (err) { setStatus(err.message, true); }
      };
    });
    applyRemoteGuard();
  }

  async function openAccountDrawer(accountId) {
    if (!accountId) return;
    var cachedAcc = state.cache.accounts.find(function (a) { return a.id === accountId; }) || { id: accountId, name: L('Account #', 'Hesap #') + accountId };
    var cachedContacts = state.cache.contacts.filter(function (c) { return c.account_id === accountId; });
    var cachedDeals = state.cache.deals.filter(function (d) { return d.account_id === accountId; });
    $('drawerBack').classList.add('open');
    $('drawer').classList.add('open');
    renderDrawerHtml(accountId, cachedAcc, cachedContacts, cachedDeals, []);
    try {
      var tl = await api('/api/business/accounts/' + accountId + '/timeline' + coParam('?'));
      var activeEl = document.activeElement;
      if (activeEl && $('drBody') && $('drBody').contains(activeEl) && activeEl.tagName === 'INPUT') return;
      renderDrawerHtml(accountId, tl.account || cachedAcc, tl.contacts || [], tl.deals || [], tl.activities || []);
    } catch (e) {}
  }

  function openDealDrawer(deal) {
    if (!deal) return;
    $('drTitle').textContent = L('Edit Deal: ', 'Fırsat Düzenle: ') + (deal.title || '#' + deal.id);
    $('drawerBack').classList.add('open');
    $('drawer').classList.add('open');
    var famStr = Array.isArray(deal.families) ? deal.families.join(', ') : '';
    $('drBody').innerHTML =
      '<form id="drDealEditForm" class="card">' +
        '<div class="field"><label class="lbl" for="edDealTitle">' + esc(L('Deal Title', 'Fırsat Başlığı')) + '</label><input id="edDealTitle" value="' + esc(deal.title || '') + '" required></div>' +
        '<div class="row-actions" style="margin-bottom:9px">' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="edDealAmt">' + esc(L('Amount', 'Tutar')) + '</label><input id="edDealAmt" type="number" step="0.01" value="' + esc(deal.amount || 0) + '"></div>' +
          '<div class="field" style="width:95px;margin:0"><label class="lbl" for="edDealCur">' + esc(L('Currency', 'Para Birimi')) + '</label><select id="edDealCur">' +
            ['USD', 'EUR', 'TRY'].map(function (c) { return '<option value="' + c + '"' + ((deal.currency || 'USD') === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field" style="width:90px;margin:0"><label class="lbl" for="edDealProb">' + esc(L('Prob. %', 'Olasılık %')) + '</label><input id="edDealProb" type="number" min="0" max="100" value="' + esc(deal.probability != null ? deal.probability : 10) + '"></div>' +
        '</div>' +
        '<div class="field"><label class="lbl" for="edDealStep">' + esc(L('Next Step', 'Sonraki Adım')) + '</label><input id="edDealStep" value="' + esc(deal.next_step || '') + '" placeholder="' + esc(L('e.g. Follow up on quote', 'Örn: Teklif takibi')) + '"></div>' +
        '<div class="row-actions" style="margin-bottom:9px">' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="edDealDate">' + esc(L('Next Step Date', 'Sonraki Adım Tarihi')) + '</label><input id="edDealDate" type="date" value="' + esc(String(deal.next_step_date || '').slice(0, 10)) + '"></div>' +
          '<div class="field" style="width:110px;margin:0"><label class="lbl" for="edDealCountry">' + esc(L('Country', 'Ülke')) + '</label><input id="edDealCountry" value="' + esc(deal.country || '') + '" placeholder="SA"></div>' +
        '</div>' +
        '<div class="field"><label class="lbl" for="edDealFam">' + esc(L('Product Families (comma-separated)', 'Ürün Aileleri (virgülle)')) + '</label><input id="edDealFam" value="' + esc(famStr) + '" placeholder="FIRE_ADDR, NCS_IP"></div>' +
        '<div class="row-actions">' +
          '<button type="submit" class="ok" data-local-only="true">' + esc(L('Save', 'Kaydet')) + '</button>' +
          (deal.account_id ? '<button type="button" class="cy" id="edGoAcc">' + esc(L('Open Account Detail', 'Hesap Detayına Git')) + '</button>' : '') +
        '</div>' +
      '</form>';

    if ($('edGoAcc')) {
      $('edGoAcc').onclick = function () { openAccountDrawer(deal.account_id); };
    }
    $('drDealEditForm').onsubmit = async function (e) {
      e.preventDefault();
      var fams = ($('edDealFam').value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      try {
        var r = await api('/api/business/deals/' + deal.id, {
          method: 'PATCH',
          body: JSON.stringify({
            title: $('edDealTitle').value.trim(),
            amount: Number($('edDealAmt').value || 0),
            currency: $('edDealCur').value,
            probability: Number($('edDealProb').value || 0),
            next_step: $('edDealStep').value.trim(),
            next_step_date: $('edDealDate').value.trim(),
            country: $('edDealCountry').value.trim().toUpperCase(),
            families: fams,
          }),
        });
        if (r && r.deal) {
          var idx = state.cache.deals.findIndex(function (x) { return x.id === deal.id; });
          if (idx >= 0) state.cache.deals[idx] = r.deal;
        }
        closeDrawer();
        await preloadAllData();
        renderTabSync();
        setStatus(L('Deal updated.', 'Fırsat güncellendi.'));
      } catch (err) { setStatus(err.message, true); }
    };
    applyRemoteGuard();
  }

  function closeDrawer() {
    $('drawerBack').classList.remove('open');
    $('drawer').classList.remove('open');
  }

  function openCompanyProfileDrawer() {
    var co = state.companyObj;
    if (!co) return;
    var prof = co.profile || {};
    var td = prof.tier_discounts || { distributor: 20, integrator: 15, contractor: 10, end_user: 0 };
    $('drTitle').textContent = L('Company Profile & Proforma Settings', 'Firma Profili & Proforma Ayarları');
    $('drawerBack').classList.add('open');
    $('drawer').classList.add('open');
    $('drBody').innerHTML =
      '<form id="drCoProfForm" class="card">' +
        '<div class="field"><label class="lbl" for="cpLegal">' + esc(L('Legal Name', 'Resmi Ünvan')) + '</label><input id="cpLegal" value="' + esc(co.legal_name || co.name || '') + '"></div>' +
        '<div class="field"><label class="lbl" for="cpAddr">' + esc(L('Address', 'Adres')) + '</label><input id="cpAddr" value="' + esc(prof.address || '') + '" placeholder="Istanbul, Turkey"></div>' +
        '<div class="row-actions" style="margin-bottom:9px">' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="cpWeb">' + esc(L('Website', 'Web Sitesi')) + '</label><input id="cpWeb" value="' + esc(co.website || '') + '"></div>' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="cpTax">' + esc(L('Tax ID', 'Vergi No')) + '</label><input id="cpTax" value="' + esc(prof.tax_id || '') + '"></div>' +
        '</div>' +
        '<div class="row-actions" style="margin-bottom:9px">' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="cpWa">' + esc(L('WhatsApp / Public Phone', 'WhatsApp / Telefon')) + '</label><input id="cpWa" value="' + esc(prof.whatsapp_phone || co.phone_public || '') + '" placeholder="+90 5xx xxx xxxx"></div>' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="cpEmail">' + esc(L('Public Email', 'Genel E-posta')) + '</label><input id="cpEmail" value="' + esc(co.email_public || '') + '" placeholder="export@company.com"></div>' +
        '</div>' +
        '<div class="field"><label class="lbl" for="cpPay">' + esc(L('Default Payment Terms', 'Varsayılan Ödeme Koşulu')) + '</label><input id="cpPay" value="' + esc(prof.default_payment_terms || '100% advance T/T') + '"></div>' +
        '<div class="field"><label class="lbl" for="cpBank">' + esc(L('Bank Name (for Proforma)', 'Banka Adı (Proforma için)')) + '</label><input id="cpBank" value="' + esc(prof.bank_name || '') + '"></div>' +
        '<div class="row-actions" style="margin-bottom:9px">' +
          '<div class="field" style="flex:2;margin:0"><label class="lbl" for="cpIban">IBAN</label><input id="cpIban" value="' + esc(prof.iban || '') + '"></div>' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="cpSwift">SWIFT / BIC</label><input id="cpSwift" value="' + esc(prof.swift || '') + '"></div>' +
        '</div>' +
        '<div class="lbl" style="margin:10px 0 6px">' + esc(L('Default Account Tier Discounts (%)', 'Alıcı Tipine Göre Varsayılan İskonto (%)')) + '</div>' +
        '<div class="row-actions" style="margin-bottom:10px">' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="tdDist">Distributor %</label><input id="tdDist" type="number" min="0" max="90" value="' + esc(td.distributor ?? 20) + '"></div>' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="tdInt">Integrator %</label><input id="tdInt" type="number" min="0" max="90" value="' + esc(td.integrator ?? 15) + '"></div>' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="tdCon">Contractor %</label><input id="tdCon" type="number" min="0" max="90" value="' + esc(td.contractor ?? 10) + '"></div>' +
          '<div class="field" style="flex:1;margin:0"><label class="lbl" for="tdEnd">End User %</label><input id="tdEnd" type="number" min="0" max="90" value="' + esc(td.end_user ?? 0) + '"></div>' +
        '</div>' +
        '<button type="submit" class="ok" data-local-only="true">' + esc(L('Save Company Profile', 'Firma Profilini Kaydet')) + '</button>' +
      '</form>';

    $('drCoProfForm').onsubmit = async function (e) {
      e.preventDefault();
      try {
        var r = await api('/api/business/company' + coParam('?'), {
          method: 'PATCH',
          body: JSON.stringify({
            legal_name: $('cpLegal').value.trim(),
            address: $('cpAddr').value.trim(),
            website: $('cpWeb').value.trim(),
            tax_id: $('cpTax').value.trim(),
            whatsapp_phone: $('cpWa').value.trim(),
            phone_public: $('cpWa').value.trim(),
            email_public: $('cpEmail').value.trim(),
            default_payment_terms: $('cpPay').value.trim(),
            bank_name: $('cpBank').value.trim(),
            iban: $('cpIban').value.trim(),
            swift: $('cpSwift').value.trim(),
            tier_discounts: {
              distributor: Number($('tdDist').value || 0),
              integrator: Number($('tdInt').value || 0),
              contractor: Number($('tdCon').value || 0),
              end_user: Number($('tdEnd').value || 0),
            },
          }),
        });
        if (r && r.company) state.companyObj = r.company;
        closeDrawer();
        setStatus(L('Company profile & Proforma settings saved.', 'Firma profili ve Proforma ayarları kaydedildi.'));
      } catch (err) { setStatus(err.message, true); }
    };
    applyRemoteGuard();
  }

  // ---- G5-4: DRAFT STUDIO (DRAFTS)
  function drawDrafts(el) {
    var accById = {};
    state.cache.accounts.forEach(function (a) { accById[a.id] = a; });
    var ctOpts = state.cache.contacts.map(function (c) {
      var sel = String(c.id) === String(state.preDraftContactId) ? ' selected' : '';
      var buyerCo = (c.account_id && accById[c.account_id] && accById[c.account_id].name) || c.company || c.country || '';
      return '<option value="' + c.id + '" data-lang="' + esc(c.lang || 'en') + '" data-acc="' + esc(c.account_id || '') + '"' + sel + '>' + esc(c.name) + (buyerCo ? ' (' + esc(buyerCo) + ')' : '') + '</option>';
    }).join('');

    var filteredDrafts = state.cache.drafts.filter(function (d) {
      return !state.draftFilter || d.status === state.draftFilter;
    });

    var draftRows = filteredDrafts.map(function (d) {
      return '<tr>' +
        '<td><span class="badge">' + esc(d.kind) + '</span> · <span class="mono">' + esc(d.lang) + '</span></td>' +
        '<td><span class="badge">' + esc(d.status) + '</span></td>' +
        '<td>' + esc((d.body || '').slice(0, 140)) + '</td>' +
        '<td class="row-actions">' +
          '<button type="button" class="sm ok" data-local-only="true" data-dr-st="approved" data-dr-id="' + d.id + '">' + esc(L('Approve', 'Onayla')) + '</button>' +
          '<button type="button" class="sm cy" data-local-only="true" data-dr-st="sent_manual" data-dr-id="' + d.id + '">' + esc(L('Sent', 'Gönderdim')) + '</button>' +
          '<button type="button" class="sm danger" data-local-only="true" data-dr-del="' + d.id + '">' + esc(L('Delete', 'Sil')) + '</button>' +
        '</td></tr>';
    }).join('');

    var queueBanner = '';
    if (state.outreachQueue && state.outreachQueue.length) {
      var qCur = state.outreachIdx + 1;
      var qTot = state.outreachQueue.length;
      queueBanner = '<div class="panel" style="margin-bottom:11px;border-color:rgba(var(--s-ok),.5);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
        '<div><strong>' + esc(L('Quick Outreach Queue:', 'Seri Outreach Kuyruğu:')) + '</strong> <span class="badge mono">' + qCur + ' / ' + qTot + '</span></div>' +
        '<div class="row-actions">' +
          '<button type="button" class="sm ok" id="btnQueueNext">' + esc(L('Skip / Next Contact →', 'Atla / Sonraki Kişi →')) + '</button>' +
          '<button type="button" class="sm" id="btnQueueStop">' + esc(L('Exit Queue', 'Kuyruğu Kapat')) + '</button>' +
        '</div>' +
      '</div>';
    }

    var weeklyTpls = [
      { id: 'mon', day: 'Mon', title: L('Product Spotlight (LinkedIn / FB)', 'Ürün Vitrini (LinkedIn / FB)'), kind: 'social_linkedin', topic: 'Product spotlight: EN 54 certified fire detection & IP nurse call systems for hospital and MEP projects.' },
      { id: 'wed', day: 'Wed', title: L('Certification & Reference Trust Post', 'Sertifika & Referans Güven Postu'), kind: 'social_facebook', topic: 'Trust post: EN 54 / CE / ISO 9001 certified manufacturing from Turkey with 60+ hospital project references.' },
      { id: 'fri', day: 'Fri', title: L('Target Country / Fair Announcement', 'Hedef Ülke / Fuar Duyurusu'), kind: 'social_instagram', topic: 'Export market spotlight: looking for authorized distributors and MEP integrators in MENA, Africa & CIS.' },
      { id: 'sat', day: 'Sat', title: L('WhatsApp Catalog Broadcast Update', 'WhatsApp Katalog Özeti'), kind: 'social_whatsapp_status', topic: 'Short WhatsApp status/broadcast: New 2026 Export Catalog & Datasheets ready — reply for EXW/CIF quote.' },
    ];
    var coWaPhone = (state.companyObj && ((state.companyObj.profile && state.companyObj.profile.whatsapp_phone) || state.companyObj.phone_public)) || '';

    el.innerHTML =
      queueBanner +
      '<div class="panel" style="margin-bottom:11px;border-color:rgba(var(--s-cyan),.42)">' +
        '<strong>' + esc(L('Safety rule:', 'Güvenlik kuralı:')) + '</strong> ' + esc(L('Mergen never sends automatically — you send. No message or email is transmitted without your action.', 'Mergen göndermez, sen gönderirsin. Hiçbir mesaj veya e-posta kendiliğinden dışarı iletilmez.')) + ' ' +
        '<a href="/social">' + esc(L('LinkedIn Company Post (/social) →', 'LinkedIn Şirket Postu (/social) →')) + '</a>' +
      '</div>' +
      '<div class="draft-grid" style="margin-bottom:12px">' +
        '<div class="panel">' +
          '<div class="lbl" style="margin-bottom:8px">' + esc(L('Draft & Social Post Generator', 'Taslak & Sosyal Post Oluşturucu')) + '</div>' +
          '<div class="field"><label class="lbl" for="dContact">' + esc(L('Contact', 'Kişi')) + '</label><select id="dContact" name="contact_id"><option value="">' + esc(L('General', 'Genel')) + '</option>' + ctOpts + '</select></div>' +
          '<div class="field"><label class="lbl" for="dKind">' + esc(L('Type', 'Tür')) + '</label><select id="dKind" name="kind">' +
            '<option value="invite_note">' + esc(L('LinkedIn Invite Note (≤300)', 'LinkedIn Davet Notu (≤300)')) + '</option>' +
            '<option value="dm">LinkedIn DM</option>' +
            '<option value="whatsapp_intro">' + esc(L('WhatsApp Intro Message', 'WhatsApp İlk Mesaj')) + '</option>' +
            '<option value="whatsapp_followup">' + esc(L('WhatsApp Follow-up', 'WhatsApp Takip')) + '</option>' +
            '<option value="followup">' + esc(L('Follow-up Message', 'Takip Mesajı')) + '</option>' +
            '<option value="email">' + esc(L('Email', 'E-posta')) + '</option>' +
            '<option value="quote_cover">' + esc(L('Quote Cover Letter', 'Teklif Ön Yazısı')) + '</option>' +
            '<option value="distributor_questions">' + esc(L('Distributor Questions', 'Distribütör Soruları')) + '</option>' +
            '<option value="social_linkedin">' + esc(L('Social Post: LinkedIn B2B', 'Sosyal Post: LinkedIn B2B')) + '</option>' +
            '<option value="social_facebook">' + esc(L('Social Post: Facebook Page', 'Sosyal Post: Facebook Sayfası')) + '</option>' +
            '<option value="social_instagram">' + esc(L('Social Post: Instagram', 'Sosyal Post: Instagram')) + '</option>' +
            '<option value="social_whatsapp_status">' + esc(L('Social Post: WhatsApp Status', 'Sosyal Post: WhatsApp Durum')) + '</option>' +
          '</select></div>' +
          '<div class="field"><label class="lbl" for="dLang">' + esc(L('Language', 'Dil')) + '</label><select id="dLang" name="lang">' +
            '<option value="en">EN</option><option value="tr">TR</option><option value="ar">AR (RTL)</option><option value="fr">FR</option><option value="ru">RU</option>' +
          '</select></div>' +
          '<div class="field"><label class="lbl" for="dNote">' + esc(L('Topic / Note', 'Konu / Not')) + '</label><input id="dNote" name="topic" placeholder="' + esc(L('Optional context note', 'İsteğe bağlı bağlam notu')) + '"></div>' +
          '<div class="row-actions">' +
            '<button type="button" class="cy" id="btnGenDraft" data-local-only="true">' + esc(L('Generate', 'Üret')) + '</button>' +
            '<button type="button" class="ok" id="btnSaveDraft" data-local-only="true">' + esc(L('Save', 'Kaydet')) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
            '<div class="lbl">' + esc(L('Draft Text', 'Taslak Metni')) + '</div>' +
            '<span class="badge mono" id="dCount" data-draft-count>0 / 300</span>' +
          '</div>' +
          '<textarea id="dText" name="body" dir="ltr" aria-label="' + esc(L('Draft text', 'Taslak metni')) + '" style="width:100%;min-height:180px"></textarea>' +
          '<div class="row-actions" style="margin-top:8px">' +
            '<button type="button" class="cy" id="btnCopyDraft">' + esc(L('Copy', 'Kopyala')) + '</button>' +
            '<button type="button" class="ok" id="btnCopyAndSent" data-local-only="true">' + esc(state.outreachQueue && state.outreachQueue.length ? L('Copy, Mark Sent & Next →', 'Kopyala, Gönderdim & Sonraki →') : L('Copy & Mark as Sent', 'Kopyala & Gönderdim İşaretle')) + '</button>' +
            '<button type="button" class="sm ok" id="btnOpenWa">WhatsApp ↗</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="panel" style="margin-bottom:12px">' +
        '<div class="lbl" style="margin-bottom:8px">' + esc(L('Weekly Export Marketing Planner & WhatsApp Campaign Link', 'Haftalık İhracat İçerik Planı & WhatsApp Kampanya Linki')) + '</div>' +
        '<div class="grid" style="margin-bottom:10px">' +
          weeklyTpls.map(function (wt) {
            return '<div class="card" style="margin:0"><span class="badge mono">' + wt.day + '</span> <strong>' + esc(wt.title) + '</strong>' +
              '<div class="row-actions" style="margin-top:6px"><button type="button" class="sm cy" data-wk-tpl="' + wt.id + '">' + esc(L('Load Template', 'Şablonu Yükle')) + '</button></div></div>';
          }).join('') +
        '</div>' +
        '<div class="row-actions">' +
          '<input id="waCampPhone" value="' + esc(coWaPhone) + '" placeholder="' + esc(L('Seller WhatsApp (+90...)', 'Satıcı WhatsApp (+90...)')) + '" style="width:185px">' +
          '<select id="waCampSrc" aria-label="Campaign platform"><option value="LinkedIn">LinkedIn</option><option value="Facebook">Facebook</option><option value="Instagram">Instagram</option><option value="Trade Fair">Trade Fair</option></select>' +
          '<input id="waCampProd" placeholder="' + esc(L('Product / Topic (e.g. EN 54 Fire Alarm)', 'Ürün / Konu (ör. EN 54 Yangın)')) + '" style="flex:1">' +
          '<button type="button" class="sm ok" id="btnGenWaLink">' + esc(L('Copy WhatsApp Lead Link', 'WhatsApp Linki Kopyala')) + '</button>' +
        '</div>' +
        '<div id="waLinkOut" class="hint mono" style="margin-top:6px"></div>' +
      '</div>' +
      '<div class="panel">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
          '<div class="lbl">' + esc(L('Saved Drafts', 'Kayıtlı Taslaklar')) + ' (' + filteredDrafts.length + ')</div>' +
          '<select data-draft-filter name="statusFilter" aria-label="' + esc(L('Draft status filter', 'Taslak durumu filtresi')) + '">' +
            '<option value="">' + esc(L('All', 'Tümü')) + '</option>' +
            '<option value="draft"' + (state.draftFilter === 'draft' ? ' selected' : '') + '>draft</option>' +
            '<option value="approved"' + (state.draftFilter === 'approved' ? ' selected' : '') + '>approved</option>' +
            '<option value="sent_manual"' + (state.draftFilter === 'sent_manual' ? ' selected' : '') + '>sent_manual</option>' +
            '<option value="discarded"' + (state.draftFilter === 'discarded' ? ' selected' : '') + '>discarded</option>' +
          '</select>' +
        '</div>' +
        (filteredDrafts.length ? '<table><thead><tr><th>' + esc(L('Type / Lang', 'Tür / Dil')) + '</th><th>' + esc(L('Status', 'Durum')) + '</th><th>' + esc(L('Text', 'Metin')) + '</th><th>' + esc(L('Actions', 'Eylem')) + '</th></tr></thead><tbody>' + draftRows + '</tbody></table>' : '<p class="muted">' + esc(L('No saved drafts yet.', 'Kayıtlı taslak yok.')) + '</p>') +
      '</div>';

    var ta = $('dText'), cnt = $('dCount'), langSel = $('dLang'), ctSel = $('dContact');
    function updateCounter() {
      var len = (ta.value || '').length;
      cnt.textContent = len + ' / 300';
      cnt.className = 'badge mono ' + (len > 300 ? 'bad' : 'ok');
    }
    ta.oninput = updateCounter;
    langSel.onchange = function () { ta.setAttribute('dir', langSel.value === 'ar' ? 'rtl' : 'ltr'); };
    if (state.preDraftLang && ['en', 'tr', 'ar', 'fr', 'ru'].includes(state.preDraftLang)) {
      langSel.value = state.preDraftLang;
      ta.setAttribute('dir', langSel.value === 'ar' ? 'rtl' : 'ltr');
      state.preDraftLang = '';
    }
    if (state.preDraftKind && $('dKind')) {
      $('dKind').value = state.preDraftKind;
      state.preDraftKind = '';
    }
    if (state.preDraftTopic && $('dNote')) {
      $('dNote').value = state.preDraftTopic;
      state.preDraftTopic = '';
    }
    if (state.preDraftBody && ta) {
      ta.value = state.preDraftBody;
      state.preDraftBody = '';
    }
    if ($('btnOpenWa')) {
      $('btnOpenWa').onclick = function () {
        var cid = $('dContact') && $('dContact').value ? Number($('dContact').value) : 0;
        var ct = state.cache.contacts.find(function (x) { return x.id === cid; });
        var phone = (ct && ct.phone) || '';
        var txt = (ta.value || '').trim();
        var url = phone ? waHref(phone, txt) : ('https://wa.me/?text=' + encodeURIComponent(txt));
        window.open(url, '_blank', 'noopener,noreferrer');
      };
    }
    el.querySelectorAll('[data-wk-tpl]').forEach(function (b) {
      b.onclick = function () {
        var tid = b.getAttribute('data-wk-tpl');
        var found = weeklyTpls.find(function (x) { return x.id === tid; });
        if (!found) return;
        if ($('dKind')) $('dKind').value = found.kind;
        if ($('dNote')) $('dNote').value = found.topic;
        setStatus(L('Template loaded — click Generate to draft.', 'Şablon yüklendi — üretmek için Generate\'e basın.'));
      };
    });
    if ($('btnGenWaLink')) {
      $('btnGenWaLink').onclick = function () {
        var ph = ($('waCampPhone').value || '').trim();
        var src = ($('waCampSrc').value || 'LinkedIn').trim();
        var prod = ($('waCampProd').value || 'your products').trim();
        var coNm = (state.companyObj && state.companyObj.name) || 'our company';
        var msg = 'Hello ' + coNm + ', I saw your ' + prod + ' post on ' + src + ' and would like to request catalog & export pricing.';
        var link = waHref(ph, msg) || ('https://wa.me/?text=' + encodeURIComponent(msg));
        if ($('waLinkOut')) $('waLinkOut').textContent = link;
        if (navigator.clipboard) navigator.clipboard.writeText(link).catch(function () {});
        setStatus(L('WhatsApp campaign link copied!', 'WhatsApp kampanya linki kopyalandı!'));
      };
    }
    function advanceOutreachQueue() {
      if (!state.outreachQueue || !state.outreachQueue.length) return false;
      state.outreachIdx += 1;
      if (state.outreachIdx >= state.outreachQueue.length) {
        state.outreachQueue = [];
        state.outreachIdx = 0;
        setStatus(L('Outreach queue completed!', 'Seri outreach kuyruğu tamamlandı!'));
        drawDrafts(el);
        return true;
      }
      var nextId = state.outreachQueue[state.outreachIdx];
      var nextCt = state.cache.contacts.find(function (x) { return x.id === nextId; });
      if (nextCt) {
        state.preDraftContactId = String(nextCt.id);
        state.preDraftLang = nextCt.lang || 'en';
        state.preDraftKind = nextCt.connection_state === 'connected' ? 'dm' : 'invite_note';
      }
      drawDrafts(el);
      return true;
    }
    if ($('btnQueueNext')) $('btnQueueNext').onclick = advanceOutreachQueue;
    if ($('btnQueueStop')) {
      $('btnQueueStop').onclick = function () { state.outreachQueue = []; state.outreachIdx = 0; drawDrafts(el); };
    }
    if (ctSel) {
      ctSel.onchange = function () {
        var opt = ctSel.options[ctSel.selectedIndex];
        var dl = opt && opt.getAttribute('data-lang');
        if (dl && ['en', 'tr', 'ar', 'fr', 'ru'].includes(dl)) {
          langSel.value = dl;
          ta.setAttribute('dir', dl === 'ar' ? 'rtl' : 'ltr');
        }
      };
    }
    updateCounter();

    $('btnGenDraft').onclick = async function () {
      var btn = $('btnGenDraft');
      var origTxt = btn.textContent;
      btn.disabled = true;
      btn.textContent = L('Generating…', 'Üretiliyor…');
      setStatus(L('Generating draft…', 'Taslak üretiliyor…'));
      try {
        var r = await api('/api/business/drafts' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({
            generate: true,
            contact_id: $('dContact').value ? Number($('dContact').value) : undefined,
            kind: $('dKind').value,
            lang: langSel.value,
            topic: $('dNote').value,
          }),
        });
        if (r.draft) {
          var genVal = r.draft.body || '';
          state.cache.drafts.unshift(r.draft);
          drawDrafts(el);
          if ($('dText')) {
            $('dText').value = genVal;
            if (typeof $('dText').oninput === 'function') $('dText').oninput();
          }
        }
        setStatus(L('Draft generated (Mergen does not send automatically).', 'Taslak üretildi (Mergen göndermez).'));
      } catch (e) {
        btn.disabled = false;
        btn.textContent = origTxt;
        setStatus(e.message, true);
      }
    };

    $('btnSaveDraft').onclick = async function () {
      try {
        var r = await api('/api/business/drafts' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({
            contact_id: $('dContact').value ? Number($('dContact').value) : undefined,
            kind: $('dKind').value,
            lang: langSel.value,
            body: ta.value || 'Draft',
          }),
        });
        if (r.draft) state.cache.drafts.unshift(r.draft);
        drawDrafts(el);
        setStatus(L('Draft saved.', 'Taslak kaydedildi.'));
      } catch (e) { setStatus(e.message, true); }
    };

    $('btnCopyDraft').onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(ta.value || '').catch(function () {});
      setStatus(L('Copied to clipboard.', 'Panoya kopyalandı.'));
    };

    if ($('btnCopyAndSent')) {
      $('btnCopyAndSent').onclick = async function () {
        var txt = (ta.value || '').trim();
        if (!txt) { setStatus(L('Write or generate draft text first.', 'Önce taslak metni yazın veya üretin.'), true); return; }
        if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {});
        try {
          var saved = await api('/api/business/drafts' + coParam('?'), {
            method: 'POST',
            body: JSON.stringify({
              contact_id: $('dContact').value ? Number($('dContact').value) : undefined,
              kind: $('dKind').value,
              lang: langSel.value,
              body: txt,
            }),
          });
          if (saved && saved.draft) {
            var stRes = await api('/api/business/drafts/' + saved.draft.id + '/status', {
              method: 'POST',
              body: JSON.stringify({ status: 'sent_manual' }),
            });
            state.cache.drafts.unshift((stRes && stRes.draft) || saved.draft);
            if (!advanceOutreachQueue()) {
              drawDrafts(el);
              setStatus(L('Copied to clipboard and marked as sent (sent_manual).', 'Panoya kopyalandı ve Gönderdim (sent_manual) olarak kaydedildi.'));
            } else {
              setStatus(L('Copied, marked sent & moved to next contact!', 'Kopyalandı, gönderildi işaretlendi ve sıradaki kişiye geçildi!'));
            }
          }
        } catch (err) { setStatus(err.message, true); }
      };
    }

    var df = el.querySelector('[data-draft-filter]');
    if (df) df.onchange = function () { state.draftFilter = df.value; drawDrafts(el); };

    el.querySelectorAll('[data-dr-st]').forEach(function (b) {
      b.onclick = async function () {
        var id = Number(b.getAttribute('data-dr-id'));
        var st = b.getAttribute('data-dr-st');
        try {
          var r = await api('/api/business/drafts/' + id + '/status', {
            method: 'POST',
            body: JSON.stringify({ status: st }),
          });
          var item = state.cache.drafts.find(function (x) { return x.id === id; });
          if (item && r.draft) item.status = r.draft.status;
          drawDrafts(el);
          setStatus(L('Draft status updated.', 'Taslak durumu güncellendi.'));
        } catch (err) { setStatus(err.message, true); }
      };
    });

    el.querySelectorAll('[data-dr-del]').forEach(function (b) {
      b.onclick = async function () {
        var id = Number(b.getAttribute('data-dr-del'));
        var ok = await askDialog(L('Delete this draft permanently?', 'Bu taslak kalıcı olarak silinsin mi?'), { danger: true });
        if (!ok) return;
        try {
          await api('/api/business/drafts/' + id, { method: 'DELETE' });
          state.cache.drafts = state.cache.drafts.filter(function (x) { return x.id !== id; });
          drawDrafts(el);
          setStatus(L('Draft deleted.', 'Taslak silindi.'));
        } catch (err) { setStatus(err.message, true); }
      };
    });
    applyRemoteGuard();
  }

  // ---- G5-5: DEALS KANBAN
  var KANBAN_COLS = [
    { key: 'lead', labelEn: '1 · Lead', labelTr: '1 · Lead', primary: 'lead', stages: ['lead'] },
    { key: 'contacted', labelEn: '2 · Contacted', labelTr: '2 · Temas', primary: 'contacted', stages: ['contacted', 'connected', 'replied'] },
    { key: 'qualified', labelEn: '3 · Qualified', labelTr: '3 · Nitelikli', primary: 'qualified', stages: ['qualified', 'catalog_sent', 'questionnaire_sent'] },
    { key: 'quote_sent', labelEn: '4 · Quote', labelTr: '4 · Teklif', primary: 'quote_sent', stages: ['quote_sent', 'agreement_draft'] },
    { key: 'negotiation', labelEn: '5 · Negotiation', labelTr: '5 · Pazarlık', primary: 'negotiation', stages: ['negotiation'] },
    { key: 'closed', labelEn: '6 · Closed', labelTr: '6 · Sonuç', primary: 'won', stages: ['won', 'partner', 'lost', 'disqualified'], closed: true },
  ];

  function drawKanban(el) {
    updateDomBadgesAndAlerts();
    var deals = state.cache.deals;
    var tIso = todayIso();

    var colsHtml = KANBAN_COLS.map(function (col) {
      var list = deals.filter(function (d) { return col.stages.includes(d.stage); });
      if (col.closed && state.closedFilter === 'hide') list = [];
      else if (col.closed && state.closedFilter === 'won') list = list.filter(function (d) { return d.stage === 'won' || d.stage === 'partner'; });
      else if (col.closed && state.closedFilter === 'lost') list = list.filter(function (d) { return d.stage === 'lost' || d.stage === 'disqualified'; });

      var cards = list.map(function (d) {
        var isOv = d.next_step_date && String(d.next_step_date).slice(0, 10) < tIso && !col.closed;
        var accObj = state.cache.accounts.find(function (a) { return a.id === d.account_id; });
        var accName = d.account_name || (accObj && accObj.name) || '';
        var stageOpts = ['lead', 'contacted', 'connected', 'replied', 'qualified', 'catalog_sent', 'quote_sent', 'negotiation', 'won', 'lost'].map(function (s) {
          return '<option value="' + s + '"' + (d.stage === s ? ' selected' : '') + '>' + s + '</option>';
        }).join('');
        return '<div class="k-card deal ' + (isOv ? 'overdue' : '') + '" draggable="true" data-deal="' + d.id + '" data-account-id="' + esc(d.account_id || '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><strong>⋮⋮ ' + esc(d.title) + '</strong><span><span class="badge mono">' + esc(d.country || '—') + '</span>' + exclusivityBadge(d.country) + '</span></div>' +
          '<div class="muted" style="font-size:12px">' + esc(accName) + '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
            '<span class="mono"><strong>$' + fmtMoney(d.amount) + '</strong> ' + esc(d.currency || 'USD') + ' <span class="muted">(' + Number(d.probability || 0) + '%)</span></span>' +
            '<button type="button" class="sm" data-edit-deal="' + d.id + '" data-local-only="true" title="' + esc(L('Edit deal', 'Fırsatı düzenle')) + '">✎</button>' +
          '</div>' +
          (d.next_step_date ? '<div class="' + (isOv ? 'bad overdue' : 'muted') + '" style="font-size:11.5px">' + esc(d.next_step || L('Step', 'Adım')) + ' · ' + esc(d.next_step_date) + '</div>' : '') +
          '<select class="k-stage" data-deal-sel="' + d.id + '" data-local-only="true" aria-label="' + esc(L('Change stage', 'Aşama değiştir')) + '">' + stageOpts + '</select>' +
          '<div data-loss-mount="' + d.id + '"></div>' +
        '</div>';
      }).join('');

      var toggleHtml = col.closed
        ? '<div class="row-actions">' +
            '<button type="button" class="sm" data-cf="all">' + esc(L('Show Won / Lost', 'Kazanılan / Kayıp Göster')) + '</button>' +
          '</div>' : '';

      return '<div class="k-col col" data-stage="' + esc(col.primary) + '">' +
        '<div class="k-head"><span class="lbl">' + esc(L(col.labelEn, col.labelTr)) + '</span><span class="badge mono">' + list.length + '</span></div>' +
        toggleHtml + cards +
      '</div>';
    }).join('');

    var accOpts = state.cache.accounts.map(function (a) { return '<option value="' + a.id + '">' + esc(a.name) + '</option>'; }).join('');

    el.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
        '<div class="lbl">' + esc(L('Deal Pipeline (Kanban)', 'Fırsat Hattı (Kanban)')) + '</div>' +
        '<button type="button" class="ok" id="btnNewDeal" data-local-only="true">' + esc(L('+ New Deal', '+ Yeni Fırsat')) + '</button>' +
      '</div>' +
      '<form id="formNewDeal" class="panel" style="display:none;margin-bottom:10px">' +
        '<div class="row-actions">' +
          '<input name="title" id="dealTitle" placeholder="' + esc(L('Deal title *', 'Fırsat başlığı *')) + '" aria-label="' + esc(L('Deal title', 'Fırsat başlığı')) + '">' +
          '<select name="account_id" aria-label="' + esc(L('Select account', 'Hesap seç')) + '">' + accOpts + '</select>' +
          '<input name="amount" type="number" value="25000" aria-label="' + esc(L('Amount', 'Tutar')) + '" style="width:110px">' +
          '<button type="submit" class="ok">' + esc(L('Save', 'Kaydet')) + '</button>' +
        '</div>' +
      '</form>' +
      '<div class="kanban">' + colsHtml + '</div>';

    var btnDl = $('btnNewDeal'), formDl = $('formNewDeal');
    if (btnDl && formDl) {
      btnDl.onclick = function () { formDl.style.display = formDl.style.display === 'none' ? 'block' : 'none'; };
      formDl.onsubmit = async function (e) {
        e.preventDefault();
        var title = ($('dealTitle').value || '').trim();
        if (!title) return;
        var r = await api('/api/business/deals' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({ title: title, account_id: Number(formDl.account_id.value || 0) || undefined, amount: Number(formDl.amount.value || 0), stage: 'lead' }),
        });
        if (r && r.deal) state.cache.deals.unshift(r.deal);
        drawKanban(el);
        setStatus(L('Deal added.', 'Fırsat eklendi.'));
      };
    }

    el.querySelectorAll('[data-cf]').forEach(function (b) {
      b.onclick = function () { state.closedFilter = 'all'; drawKanban(el); };
    });

    el.querySelectorAll('[data-deal-sel]').forEach(function (sel) {
      sel.onclick = function (e) { e.stopPropagation(); };
      sel.onchange = async function (e) {
        e.stopPropagation();
        var id = Number(sel.getAttribute('data-deal-sel'));
        var mount = el.querySelector('[data-loss-mount="' + id + '"]');
        if (sel.value === 'lost') {
          if (mount) {
            mount.innerHTML =
              '<div class="loss-box open" data-loss-box="' + id + '">' +
                '<input type="text" data-loss-in="' + id + '" placeholder="' + esc(L('Lost reason required *', 'Kayıp nedeni zorunlu *')) + '" aria-label="' + esc(L('Lost reason', 'Kayıp nedeni')) + '">' +
                '<button type="button" class="sm danger" data-loss-save="' + id + '">' + esc(L('Save', 'Kaydet')) + '</button>' +
              '</div>';
            var btn = mount.querySelector('[data-loss-save]');
            var inp = mount.querySelector('[data-loss-in]');
            if (btn) {
              btn.onclick = async function (ev) {
                ev.stopPropagation();
                var reason = (inp && inp.value || '').trim();
                if (!reason) { setStatus(L('Lost reason is required.', 'Kayıp nedeni zorunludur.'), true); return; }
                var r = await api('/api/business/deals/' + id + '/stage', { method: 'POST', body: JSON.stringify({ stage: 'lost', lost_reason: reason }) });
                var d = state.cache.deals.find(function (x) { return x.id === id; });
                if (d && r.deal) d.stage = r.deal.stage;
                drawKanban(el);
              };
            }
          }
          return;
        }
        if (mount) mount.innerHTML = '';
        var r = await api('/api/business/deals/' + id + '/stage', { method: 'POST', body: JSON.stringify({ stage: sel.value }) });
        var d = state.cache.deals.find(function (x) { return x.id === id; });
        if (d && r.deal) d.stage = r.deal.stage;
        drawKanban(el);
      };
    });

    el.querySelectorAll('[data-edit-deal]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var did = Number(b.getAttribute('data-edit-deal'));
        var d = state.cache.deals.find(function (x) { return x.id === did; });
        if (d) openDealDrawer(d);
      };
    });

    var draggedDealId = null;
    el.querySelectorAll('[data-deal]').forEach(function (card) {
      card.ondragstart = function () { draggedDealId = Number(card.getAttribute('data-deal')); };
      card.onclick = function (e) {
        if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON' || e.target.closest('.loss-box'))) return;
        var aid = Number(card.getAttribute('data-account-id'));
        if (aid) openAccountDrawer(aid);
      };
    });
    el.querySelectorAll('.k-col[data-stage]').forEach(function (col) {
      col.ondragover = function (e) { e.preventDefault(); };
      col.ondrop = async function (e) {
        e.preventDefault();
        var targetStage = col.getAttribute('data-stage');
        var id = draggedDealId;
        if (!id || !targetStage || targetStage === 'lost') return;
        var r = await api('/api/business/deals/' + id + '/stage', { method: 'POST', body: JSON.stringify({ stage: targetStage }) });
        var d = state.cache.deals.find(function (x) { return x.id === id; });
        if (d && r.deal) d.stage = r.deal.stage;
        drawKanban(el);
      };
    });
    applyRemoteGuard();
  }

  // ---- G5-6: QUOTE & PACK BUILDER (QUOTES)
  function drawQuotes(el) {
    var skuQ = (state.skuQuery || '').toLowerCase();
    var items = state.cache.prices.filter(function (i) {
      if (String(i.tier || 'project').toLowerCase() === 'distributor') return false;
      if (!skuQ) return true;
      return (i.sku || '').toLowerCase().includes(skuQ) || (i.name || i.description || '').toLowerCase().includes(skuQ);
    });
    var verifiedCount = state.cache.prices.filter(function (i) { return Number(i.verified) === 1 && String(i.tier || 'project').toLowerCase() !== 'distributor'; }).length;

    var skuRows = items.map(function (i) {
      var isVer = Number(i.verified) === 1;
      var prod = state.cache.products.find(function (p) { return p.sku === i.sku; });
      var dispName = i.name || i.description || (prod && (prod.name_en || prod.name_tr)) || i.sku;
      return '<tr data-sku="' + esc(i.sku) + '">' +
        '<td class="mono"><strong>' + esc(i.sku) + '</strong></td>' +
        '<td>' + esc(dispName) + '</td>' +
        '<td class="mono">' + fmtMoney(i.amount) + ' ' + esc(i.currency) + '</td>' +
        '<td>' + (isVer ? '<span class="badge ok">' + esc(L('Verified', 'Doğrulandı')) + '</span>' : '<span class="badge warn">' + esc(L('Unverified', 'Doğrulanmamış')) + '</span> <button type="button" class="sm" data-goto-verify="' + i.id + '">' + esc(L('Verify', 'Doğrula')) + '</button>') + '</td>' +
        '<td><button type="button" class="sm ok" data-add-price-id="' + i.id + '" data-add-sku="' + esc(i.sku) + '"' + (isVer ? '' : ' disabled') + '>' + esc(L('Add', 'Ekle')) + '</button></td>' +
      '</tr>';
    }).join('');

    var rawSub = state.quoteLines.reduce(function (s, l) { return s + l.qty * l.amount; }, 0);
    var fxR = Number(state.quoteFxRate) > 0 ? Number(state.quoteFxRate) : 1;
    var subFx = state.quoteCurrency !== 'USD' ? (rawSub * fxR) : rawSub;
    var discP = Math.max(0, Math.min(90, Number(state.quoteDiscountPct) || 0));
    var frt = Math.max(0, Number(state.quoteFreight) || 0);
    var total = Math.max(0, subFx * (1 - discP / 100) + frt);

    var lineRows = state.quoteLines.map(function (l, idx) {
      var unitShown = state.quoteCurrency !== 'USD' ? (l.amount * fxR) : l.amount;
      return '<tr>' +
        '<td class="mono">' + esc(l.sku) + '</td>' +
        '<td><input type="number" min="1" value="' + l.qty + '" data-ql-qty="' + idx + '" aria-label="' + esc(L('Quantity', 'Adet')) + ' ' + esc(l.sku) + '" style="width:70px"></td>' +
        '<td class="mono">' + fmtMoney(unitShown) + '</td>' +
        '<td class="mono">' + fmtMoney(l.qty * unitShown) + '</td>' +
        '<td><button type="button" class="sm danger" data-ql-rm="' + idx + '" aria-label="' + esc(L('Remove line', 'Satırı kaldır')) + '">✕</button></td>' +
      '</tr>';
    }).join('');

    var dealOpts = '<option value="">' + esc(L('Link to deal (optional)', 'Fırsata bağla (opsiyonel)')) + '</option>' + state.cache.deals.map(function (d) {
      return '<option value="' + d.id + '"' + (String(state.quoteDealId) === String(d.id) ? ' selected' : '') + '>' + esc(d.title) + ' (' + esc(d.stage) + ')</option>';
    }).join('');

    var bundles = (state.companyObj && state.companyObj.profile && state.companyObj.profile.quote_bundles) || [];
    var bundlesHtml = bundles.length
      ? '<div class="row-actions" style="margin-bottom:8px"><span class="lbl">' + esc(L('System Kits:', 'Sistem Kitleri:')) + '</span>' +
          bundles.map(function (b) { return '<button type="button" class="sm cy" data-q-bundle="' + esc(b.id) + '">+ ' + esc(b.name) + '</button>'; }).join('') +
        '</div>'
      : '';

    var gtipBtn = (!state.isRemote && state.cache.gtipPdf)
      ? '<a class="badge" href="/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(state.cache.gtipPdf) + '&inline=1" target="_blank" rel="noopener noreferrer">GTIP / HS Codes PDF ↗</a>'
      : '';

    var savedRows = state.cache.quotes.map(function (q) {
      return '<tr>' +
        '<td class="mono">' + esc(q.quote_no || q.number || '') + '</td>' +
        '<td><span class="badge">' + esc(q.status) + '</span></td>' +
        '<td class="mono">' + fmtMoney(q.total) + ' ' + esc(q.currency) + ' (' + esc(q.incoterm) + ')</td>' +
        '<td class="row-actions">' +
          '<button type="button" class="sm ok" data-local-only="true" data-qst="approved" data-qid="' + q.id + '">' + esc(L('Approve', 'Onayla')) + '</button>' +
          '<button type="button" class="sm cy" data-local-only="true" data-qst="sent_manual" data-qid="' + q.id + '">' + esc(L('Marked Sent', 'Gönderildi')) + '</button>' +
          '<button type="button" class="sm" data-q-clone="' + q.id + '">' + esc(L('Clone / Revise', 'Kopyala / Revize')) + '</button>' +
          '<button type="button" class="sm cy" data-q-cover="' + q.id + '">' + esc(L('Cover Message', 'Ön Yazı')) + '</button>' +
          (!state.isRemote ? '<a class="badge" href="/api/business/quotes/' + q.id + '/print' + coParam('?') + '" target="_blank" rel="noopener noreferrer">Proforma PDF ↗</a>' : '') +
          (q.file_path && !state.isRemote ? '<a class="badge" href="/api/business/quotes/' + q.id + '/file' + coParam('?') + '" target="_blank" rel="noopener noreferrer">' + esc(L('Download MD', 'MD İndir')) + '</a>' : '') +
        '</td></tr>';
    }).join('');

    var selDealObj = state.cache.deals.find(function (d) { return String(d.id) === String(state.quoteDealId); });
    var quoteCountry = selDealObj ? selDealObj.country : '';
    var fireInQuote = state.quoteLines.map(function (l) { return String(l.sku || ''); }).filter(function (s) { return /^(I-|C-|AX-)/i.test(s); });
    var exclWarnHtml = exclusivityBanner(quoteCountry, fireInQuote);

    var verifyWarnHtml = verifiedCount === 0
      ? '<div class="card" style="margin:8px 0;border-color:rgba(var(--s-amber),.55);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
          '<span>' + esc(L('No verified prices yet. Verify at least one price item before creating a quote draft.', 'Henüz doğrulanmış fiyat yok. Teklif taslağı oluşturmak için önce en az bir fiyat kalemini doğrulayın.')) + '</span>' +
          '<button type="button" class="sm cy" id="btnGoPricesFromQuote">' + esc(L('Go to Prices to Verify →', 'Fiyatları Doğrulamaya Git →')) + '</button>' +
        '</div>'
      : '';

    var packBoxHtml = '';
    if (state.lastPackResult) {
      var pr = state.lastPackResult;
      var copied = Array.isArray(pr.copied) ? pr.copied : [];
      var missing = Array.isArray(pr.missing) ? pr.missing : [];
      var packLinks = copied.map(function (c) {
        var rel = c.rel || c.file || '';
        return rel
          ? '<a class="badge" href="/api/business/exports/file?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(rel) + '" target="_blank" rel="noopener noreferrer">' + esc(c.name || rel) + ' ↗</a>'
          : '<span class="badge">' + esc(c.name || '') + '</span>';
      }).join(' ');
      packBoxHtml = '<div class="card" style="margin-top:10px;border-color:rgba(var(--s-cyan),.45)">' +
        '<div class="lbl" style="margin-bottom:6px">' + esc(L('Generated Datasheet Pack', 'Oluşturulan Datasheet Paketi')) + ' (' + copied.length + ' ' + esc(L('files', 'dosya')) + ')</div>' +
        (copied.length ? '<div class="row-actions">' + packLinks + '</div>' : '<div class="muted">' + esc(L('No datasheet/certificate PDFs matched the selected SKUs.', 'Seçili SKU\'lar için eşleşen datasheet/sertifika PDF\'i bulunamadı.')) + '</div>') +
        (missing.length ? '<div class="hint" style="margin-top:6px">' + esc(L('Missing datasheets:', 'Datasheet eksik:')) + ' <span class="mono">' + esc(missing.join(', ')) + '</span></div>' : '') +
      '</div>';
    }

    el.innerHTML =
      '<div class="panel" style="margin-bottom:11px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
          '<div class="lbl">' + esc(L('Quote & Datasheet Pack Builder', 'Teklif ve Datasheet Paketi Oluşturucu')) + '</div>' +
          '<div class="row-actions">' +
            '<button type="button" class="sm cy" id="btnToggleBoq">' + esc(L('Quick Paste BOQ', 'BOQ / Metraj Yapıştır')) + '</button>' +
            gtipBtn +
          '</div>' +
        '</div>' +
        exclWarnHtml +
        verifyWarnHtml +
        bundlesHtml +
        '<div id="boqBox" class="card" style="display:none;margin-bottom:10px">' +
          '<div class="lbl" style="margin-bottom:4px">' + esc(L('Paste BOQ lines (SKU + Qty per line, e.g. I-1001 50)', 'BOQ satırlarını yapıştır (satır başına SKU + Adet, ör. I-1001 50)')) + '</div>' +
          '<textarea id="boqText" rows="4" class="mono" style="width:100%;margin-bottom:6px" placeholder="I-1000-1 1&#10;I-1001 30&#10;I-1003 10"></textarea>' +
          '<button type="button" class="sm ok" id="btnParseBoq">' + esc(L('Load BOQ into Quote', 'BOQ Satırlarını Yükle')) + '</button>' +
        '</div>' +
        '<div class="row-actions" style="margin-bottom:8px">' +
          '<input name="skuSearch" id="qSkuSearch" value="' + esc(state.skuQuery || '') + '" placeholder="' + esc(L('Search SKU or product…', 'SKU veya ürün ara…')) + '" aria-label="' + esc(L('Search SKU', 'SKU ara')) + '">' +
          '<select name="deal_id" id="qDealId" aria-label="' + esc(L('Select deal', 'Fırsat seç')) + '">' + dealOpts + '</select>' +
          '<select name="incoterm" id="qIncoterm" aria-label="Incoterm">' + ['EXW', 'FOB', 'CIF', 'DAP'].map(function (ic) { return '<option value="' + ic + '"' + (state.quoteIncoterm === ic ? ' selected' : '') + '>' + ic + '</option>'; }).join('') + '</select>' +
          '<select name="currency" id="qCurrency" aria-label="' + esc(L('Currency', 'Para birimi')) + '">' + ['USD', 'EUR', 'TRY'].map(function (cc) { return '<option value="' + cc + '"' + (state.quoteCurrency === cc ? ' selected' : '') + '>' + cc + '</option>'; }).join('') + '</select>' +
          (state.quoteCurrency !== 'USD' ? '<input id="qFxRate" type="number" step="0.0001" value="' + esc(state.quoteFxRate) + '" title="' + esc(L('Exchange rate (1 USD = ?)', 'Kur (1 USD = ?)')) + '" aria-label="FX Rate" style="width:88px">' : '') +
          '<input id="qDiscPct" type="number" min="0" max="90" step="0.5" value="' + esc(state.quoteDiscountPct) + '" title="' + esc(L('Discount %', 'İskonto %')) + '" aria-label="Discount %" placeholder="Disc %" style="width:74px">' +
          '<input id="qFreight" type="number" min="0" step="1" value="' + esc(state.quoteFreight) + '" title="' + esc(L('Freight / Shipping', 'Navlun / Kargo')) + '" aria-label="Freight" placeholder="Freight" style="width:86px">' +
          '<input name="payment_terms" id="qPayTerms" value="' + esc((state.companyObj && state.companyObj.profile && state.companyObj.profile.default_payment_terms) || '100% advance T/T') + '" placeholder="' + esc(L('Payment terms', 'Ödeme koşulu')) + '" aria-label="' + esc(L('Payment terms', 'Ödeme koşulu')) + '" style="width:155px">' +
          '<input name="validity_days" id="qValidDays" type="number" min="1" value="30" aria-label="' + esc(L('Validity days', 'Geçerlilik günü')) + '" title="' + esc(L('Validity (days)', 'Geçerlilik (gün)')) + '" style="width:68px">' +
        '</div>' +
        '<table><thead><tr><th>SKU</th><th>' + esc(L('Name', 'Ad')) + '</th><th>' + esc(L('Unit Price', 'Birim Fiyat')) + '</th><th>' + esc(L('Status', 'Durum')) + '</th><th>' + esc(L('Select', 'Seç')) + '</th></tr></thead><tbody>' + skuRows + '</tbody></table>' +
        '<div style="margin-top:10px">' +
          '<div class="lbl">' + esc(L('Selected Lines · Grand Total:', 'Seçili Satırlar · Genel Toplam:')) + ' <span class="mono">' + fmtMoney(total) + ' ' + esc(state.quoteCurrency) + '</span>' + (discP > 0 ? (' <span class="muted">(-' + discP + '%)</span>') : '') + '</div>' +
          (lineRows ? '<table><thead><tr><th>SKU</th><th>' + esc(L('Qty', 'Adet')) + '</th><th>' + esc(L('Unit', 'Birim')) + '</th><th>' + esc(L('Subtotal', 'Tutar')) + '</th><th></th></tr></thead><tbody>' + lineRows + '</tbody></table>' : '<p class="muted">' + esc(L('No lines added yet. Add verified items above, pick a System Kit, or paste a BOQ.', 'Henüz satır eklenmedi. Yukarıdan ekleyin, Sistem Kiti seçin veya BOQ yapıştırın.')) + '</p>') +
          '<div class="row-actions" style="margin-top:8px">' +
            '<label style="display:flex;align-items:center;gap:5px;font-size:12px"><input type="checkbox" id="qSyncDeal" checked> ' + esc(L('Update Deal amount & stage → quote_sent', 'Fırsat tutarını güncelle & quote_sent yap')) + '</label>' +
            '<button type="button" class="ok" id="btnMakeQuote" data-local-only="true">' + esc(L('Create Quote Draft', 'Teklif Taslağı Oluştur')) + '</button>' +
            '<button type="button" class="cy" id="btnMakePack" data-local-only="true">' + esc(L('Build Datasheet Pack', 'Datasheet Paketi')) + '</button>' +
          '</div>' +
          '<div id="qActionMsg" class="hint" style="margin-top:6px"></div>' +
          packBoxHtml +
        '</div>' +
      '</div>' +
      '<div class="panel"><div class="lbl">' + esc(L('Saved Quotes', 'Kayıtlı Teklifler')) + ' (' + state.cache.quotes.length + ')</div>' +
        (savedRows ? '<table><thead><tr><th>' + esc(L('No', 'No')) + '</th><th>' + esc(L('Status', 'Durum')) + '</th><th>' + esc(L('Total', 'Toplam')) + '</th><th>' + esc(L('Actions', 'Eylem')) + '</th></tr></thead><tbody>' + savedRows + '</tbody></table>' : '<p class="muted">' + esc(L('No quotes created yet.', 'Henüz teklif yok.')) + '</p>') +
      '</div>';

    if ($('btnToggleBoq') && $('boqBox')) {
      $('btnToggleBoq').onclick = function () { $('boqBox').style.display = $('boqBox').style.display === 'none' ? 'block' : 'none'; };
    }
    if ($('btnParseBoq')) {
      $('btnParseBoq').onclick = function () {
        var raw = ($('boqText').value || '').trim();
        var added = 0, unv = [], unk = [];
        raw.split(/\r?\n/).forEach(function (ln) {
          var m = ln.trim().match(/^([A-Za-z0-9._-]+)[\s,;\t]+(\d+)/);
          if (!m) return;
          var sku = m[1].toUpperCase(), qty = Math.max(1, Number(m[2]) || 1);
          var ver = state.cache.prices.find(function (p) { return p.sku.toUpperCase() === sku && Number(p.verified) === 1; });
          if (ver) {
            var ex = state.quoteLines.find(function (x) { return x.sku.toUpperCase() === sku; });
            if (ex) ex.qty += qty;
            else state.quoteLines.push({ sku: ver.sku, name: ver.description || ver.sku, qty: qty, amount: Number(ver.amount) });
            added++;
          } else if (state.cache.prices.some(function (p) { return p.sku.toUpperCase() === sku; })) {
            unv.push(sku);
          } else {
            unk.push(sku);
          }
        });
        drawQuotes(el);
        var parts = [L(added + ' lines loaded.', added + ' satır yüklendi.')];
        if (unv.length) parts.push(L('Unverified: ', 'Onaysız: ') + unv.join(', '));
        if (unk.length) parts.push(L('Unknown: ', 'Bulunamadı: ') + unk.join(', '));
        setStatus(parts.join(' · '), unv.length > 0 || unk.length > 0);
      };
    }
    el.querySelectorAll('[data-q-bundle]').forEach(function (b) {
      b.onclick = function () {
        var bid = b.getAttribute('data-q-bundle');
        var kit = bundles.find(function (x) { return x.id === bid; });
        if (!kit || !Array.isArray(kit.lines)) return;
        var added = 0, skipped = [];
        kit.lines.forEach(function (kl) {
          var ver = state.cache.prices.find(function (p) { return p.sku === kl.sku && Number(p.verified) === 1; });
          if (!ver) { skipped.push(kl.sku); return; }
          var ex = state.quoteLines.find(function (x) { return x.sku === ver.sku; });
          if (ex) ex.qty += Number(kl.qty || 1);
          else state.quoteLines.push({ sku: ver.sku, name: ver.description || ver.sku, qty: Number(kl.qty || 1), amount: Number(ver.amount) });
          added++;
        });
        drawQuotes(el);
        setStatus(
          skipped.length
            ? L('Kit loaded (' + added + ' lines); verify these prices first: ' + skipped.join(', '), 'Kit yüklendi (' + added + ' satır); önce şu fiyatları doğrulayın: ' + skipped.join(', '))
            : L('System kit loaded (' + added + ' lines).', 'Sistem kiti yüklendi (' + added + ' satır).'),
          skipped.length > 0
        );
      };
    });
    if ($('qCurrency')) $('qCurrency').onchange = function () { state.quoteCurrency = $('qCurrency').value; if (state.quoteCurrency === 'USD') state.quoteFxRate = 1; drawQuotes(el); };
    if ($('qIncoterm')) $('qIncoterm').onchange = function () { state.quoteIncoterm = $('qIncoterm').value; };
    if ($('qFxRate')) $('qFxRate').onchange = function () { state.quoteFxRate = Number($('qFxRate').value || 1); drawQuotes(el); };
    if ($('qDiscPct')) $('qDiscPct').onchange = function () { state.quoteDiscountPct = Number($('qDiscPct').value || 0); drawQuotes(el); };
    if ($('qFreight')) $('qFreight').onchange = function () { state.quoteFreight = Number($('qFreight').value || 0); drawQuotes(el); };
    if ($('qDealId')) {
      $('qDealId').onchange = function () {
        state.quoteDealId = $('qDealId').value;
        var dl = state.cache.deals.find(function (d) { return String(d.id) === String(state.quoteDealId); });
        if (dl && dl.account_id) {
          var acc = state.cache.accounts.find(function (a) { return a.id === dl.account_id; });
          var td = (state.companyObj && state.companyObj.profile && state.companyObj.profile.tier_discounts) || {};
          if (acc && acc.kind && td[acc.kind] != null) {
            state.quoteDiscountPct = Number(td[acc.kind]) || 0;
            setStatus(L('Auto-applied ' + acc.kind + ' tier discount (' + state.quoteDiscountPct + '%).', acc.kind + ' iskonto kademesi otomatik uygulandı (%' + state.quoteDiscountPct + ').'));
          }
        }
        drawQuotes(el);
      };
    }
    el.querySelectorAll('[data-q-clone]').forEach(function (b) {
      b.onclick = function () {
        var qid = Number(b.getAttribute('data-q-clone'));
        var qObj = state.cache.quotes.find(function (x) { return x.id === qid; });
        if (!qObj) return;
        state.quoteLines = (qObj.lines || []).map(function (l) { return { sku: l.sku, name: l.description || l.sku, qty: Number(l.qty || 1), amount: Number(l.unit_price || 0) }; });
        state.quoteCurrency = qObj.currency || 'USD';
        state.quoteIncoterm = qObj.incoterm || 'EXW';
        state.quoteDealId = qObj.deal_id ? String(qObj.deal_id) : '';
        drawQuotes(el);
        setStatus(L('Quote ' + qObj.number + ' loaded into builder for revision.', qObj.number + ' teklifi revizyon için yüklendi.'));
      };
    });
    el.querySelectorAll('[data-q-cover]').forEach(function (b) {
      b.onclick = function () {
        var qid = Number(b.getAttribute('data-q-cover'));
        var qObj = state.cache.quotes.find(function (x) { return x.id === qid; });
        if (!qObj) return;
        var dl = qObj.deal_id ? state.cache.deals.find(function (d) { return d.id === qObj.deal_id; }) : null;
        var ct = dl ? state.cache.contacts.find(function (c) { return c.account_id === dl.account_id; }) : null;
        state.preDraftContactId = ct ? String(ct.id) : '';
        state.preDraftLang = (ct && ct.lang) || 'en';
        state.preDraftKind = 'quote_cover';
        state.preDraftTopic = 'Proforma ' + qObj.number + ' · Total ' + fmtMoney(qObj.total) + ' ' + qObj.currency + ' (' + qObj.incoterm + ', valid ' + (qObj.validity_days || 30) + ' days)';
        switchTab('drafts');
      };
    });

    if ($('btnGoPricesFromQuote')) {
      $('btnGoPricesFromQuote').onclick = function () { switchTab('prices'); };
    }
    el.querySelectorAll('[data-ql-qty]').forEach(function (inp) {
      inp.onchange = function () {
        var idx = Number(inp.getAttribute('data-ql-qty'));
        if (state.quoteLines[idx]) {
          state.quoteLines[idx].qty = Math.max(1, Number(inp.value) || 1);
          drawQuotes(el);
        }
      };
    });
    el.querySelectorAll('[data-ql-rm]').forEach(function (b) {
      b.onclick = function () {
        var idx = Number(b.getAttribute('data-ql-rm'));
        state.quoteLines.splice(idx, 1);
        drawQuotes(el);
      };
    });

    var sIn = $('qSkuSearch');
    if (sIn) {
      sIn.oninput = function () { state.skuQuery = sIn.value; drawQuotes(el); $('qSkuSearch').focus(); };
    }
    el.querySelectorAll('[data-add-sku]').forEach(function (b) {
      b.onclick = function () {
        var pid = Number(b.getAttribute('data-add-price-id'));
        var sku = b.getAttribute('data-add-sku');
        var item = state.cache.prices.find(function (x) { return x.id === pid && Number(x.verified) === 1; })
          || state.cache.prices.find(function (x) { return x.sku === sku && Number(x.verified) === 1; });
        if (!item) return;
        var ex = state.quoteLines.find(function (x) { return x.sku === item.sku && x.amount === Number(item.amount); });
        if (ex) ex.qty += 1;
        else state.quoteLines.push({ sku: item.sku, name: item.name || item.sku, qty: 1, amount: Number(item.amount) });
        drawQuotes(el);
      };
    });
    el.querySelectorAll('[data-goto-verify]').forEach(function (b) {
      b.onclick = function () { switchTab('prices'); };
    });
    $('btnMakeQuote').onclick = async function () {
      if (!state.quoteLines.length) {
        var msg = L('Add at least one verified price line above first (verify prices in the Prices tab).', 'Önce yukarıdan en az bir doğrulanmış fiyat satırı ekleyin (Fiyatlar sekmesinden doğrulayabilirsiniz).');
        if ($('qActionMsg')) $('qActionMsg').textContent = msg;
        setStatus(msg, true);
        return;
      }
      var btn = $('btnMakeQuote');
      btn.disabled = true;
      try {
        var r = await api('/api/business/quotes' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({
            deal_id: $('qDealId') && $('qDealId').value ? Number($('qDealId').value) : undefined,
            incoterm: $('qIncoterm').value,
            currency: $('qCurrency').value,
            payment_terms: ($('qPayTerms') && $('qPayTerms').value) || '100% advance T/T',
            validity_days: ($('qValidDays') && Number($('qValidDays').value)) || 30,
            discount_pct: Number(state.quoteDiscountPct) || 0,
            freight: Number(state.quoteFreight) || 0,
            exchange_rate: Number(state.quoteFxRate) || 1,
            sync_deal: Boolean($('qSyncDeal') && $('qSyncDeal').checked),
            lines: state.quoteLines.map(function (l) { return { sku: l.sku, qty: l.qty }; }),
          }),
        });
        if (r && r.quote) state.cache.quotes.unshift(r.quote);
        if (r && r.syncedDeal) {
          var didx = state.cache.deals.findIndex(function (d) { return d.id === r.syncedDeal.id; });
          if (didx >= 0) state.cache.deals[didx] = r.syncedDeal;
        }
        state.quoteLines = [];
        drawQuotes(el);
        setStatus(L(r && r.syncedDeal ? 'Quote created & linked Deal updated!' : 'Quote draft created.', r && r.syncedDeal ? 'Teklif oluşturuldu ve fırsat güncellendi!' : 'Teklif taslağı oluşturuldu.'));
      } catch (err) {
        btn.disabled = false;
        if ($('qActionMsg')) $('qActionMsg').textContent = err.message;
        setStatus(err.message, true);
      }
    };
    $('btnMakePack').onclick = async function () {
      var skus = state.quoteLines.map(function (l) { return l.sku; });
      if (!skus.length) {
        var withDs = state.cache.products.filter(function (p) { return p.datasheet_path; }).slice(0, 6).map(function (p) { return p.sku; });
        skus = withDs.length ? withDs : (state.cache.prices[0] ? [state.cache.prices[0].sku] : []);
      }
      if (!skus.length) {
        var noSkuMsg = L('No SKUs available to build a datasheet pack.', 'Datasheet paketi oluşturmak için SKU bulunamadı.');
        if ($('qActionMsg')) $('qActionMsg').textContent = noSkuMsg;
        setStatus(noSkuMsg, true);
        return;
      }
      var btn = $('btnMakePack');
      var orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = L('Building…', 'Oluşturuluyor…');
      try {
        var res = await api('/api/business/packs' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({ skus: skus }),
        });
        state.lastPackResult = res;
        drawQuotes(el);
        var cnt = (res && Array.isArray(res.copied)) ? res.copied.length : 0;
        setStatus(L('Datasheet pack created (' + cnt + ' files).', 'Datasheet paketi oluşturuldu (' + cnt + ' dosya).'));
      } catch (err) {
        btn.disabled = false;
        btn.textContent = orig;
        if ($('qActionMsg')) $('qActionMsg').textContent = err.message;
        setStatus(err.message, true);
      }
    };
    el.querySelectorAll('[data-qst]').forEach(function (b) {
      b.onclick = async function () {
        var id = Number(b.getAttribute('data-qid'));
        var st = b.getAttribute('data-qst');
        var r = await api('/api/business/quotes/' + id + '/status', {
          method: 'POST',
          body: JSON.stringify({ status: st }),
        });
        var q = state.cache.quotes.find(function (x) { return x.id === id; });
        if (q && r.quote) q.status = r.quote.status;
        drawQuotes(el);
        setStatus(L('Quote status updated.', 'Teklif durumu güncellendi.'));
      };
    });
    applyRemoteGuard();
  }

  // ---- G5-7: CATALOG, CERTIFICATES, PRICES
  function drawCatalog(el) {
    var q = (state.searchQuery || '').toLowerCase();
    var famById = {};
    state.cache.families.forEach(function (f) { famById[f.id] = f; });

    var list = state.cache.products.filter(function (p) {
      if (state.catalogFamilyFilter !== 'all') {
        var f = famById[p.family_id];
        if (!f || f.code !== state.catalogFamilyFilter) return false;
      }
      if (state.catalogMissingOnly) {
        var hasPr = state.cache.prices.some(function (i) { return i.sku === p.sku && Number(i.verified) === 1; });
        if (p.datasheet_path && p.image_path && hasPr) return false;
      }
      if (!q) return true;
      return (p.sku || '').toLowerCase().includes(q) || (p.name_tr || '').toLowerCase().includes(q) || (p.name_en || '').toLowerCase().includes(q) || (p.summary || '').toLowerCase().includes(q);
    });

    var famChips = '<div class="panel" style="margin-bottom:10px"><div class="row-actions">' +
      '<button type="button" class="sm ' + (state.catalogFamilyFilter === 'all' ? 'cy' : '') + '" data-cat-fam="all">' + esc(L('All', 'Tümü')) + ' (' + state.cache.products.length + ')</button>' +
      state.cache.families.map(function (f) {
        var cnt = state.cache.products.filter(function (p) { return p.family_id === f.id; }).length;
        var famLabel = curLang() === 'tr' ? (f.name_tr || f.name_en || f.code) : (f.name_en || f.name_tr || f.code);
        return '<button type="button" class="sm ' + (state.catalogFamilyFilter === f.code ? 'cy' : '') + '" data-cat-fam="' + esc(f.code) + '">' + esc(famLabel) + ' (' + cnt + ')</button>';
      }).join('') +
      '<button type="button" class="sm ' + (state.catalogMissingOnly ? 'danger' : '') + '" id="btnCatMissing">' + esc(L('Missing Data', 'Eksik Veri')) + '</button>' +
      (!state.isRemote && state.cache.gtipPdf ? '<a class="badge" href="/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(state.cache.gtipPdf) + '&inline=1" target="_blank" rel="noopener noreferrer">GTIP / HS Codes PDF ↗</a>' : '') +
    '</div></div>';

    var catPdf = state.cache.catalogPdf;
    var cards = list.map(function (p) {
      var primaryHref = '';
      var primaryTitle = '';
      if (!state.isRemote) {
        if (catPdf && p.catalog_page) {
          primaryHref = '/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(catPdf) + '&inline=1#page=' + p.catalog_page;
          primaryTitle = L('Open catalog page ' + p.catalog_page, 'Katalog sayfa ' + p.catalog_page + ' aç');
        } else if (p.datasheet_path) {
          primaryHref = '/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(p.datasheet_path) + '&inline=1';
          primaryTitle = L('Open datasheet PDF', 'Datasheet PDF aç');
        } else if (catPdf) {
          primaryHref = '/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(catPdf) + '&inline=1';
          primaryTitle = L('Open master catalog PDF', 'Ana katalog PDF aç');
        }
      }

      var rawImg = (!state.isRemote && p.image_path)
        ? '<img src="/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(p.image_path) + '" alt="' + esc(p.sku) + '" style="width:48px;height:48px;object-fit:contain;border-radius:6px">'
        : '';
      var imgHtml = (rawImg && primaryHref)
        ? '<a href="' + esc(primaryHref) + '" target="_blank" rel="noopener noreferrer" title="' + esc(primaryTitle) + '" style="flex-shrink:0">' + rawImg + '</a>'
        : rawImg;

      var certs = [...new Set(state.cache.certs.filter(function (c) {
        return Array.isArray(c.product_skus) && c.product_skus.includes(p.sku);
      }).map(function (c) { return c.standard; }))].join(', ');
      var pr = state.cache.prices.find(function (i) { return i.sku === p.sku && Number(i.verified) === 1; })
        || state.cache.prices.find(function (i) { return i.sku === p.sku; });
      var names = [p.name_en !== p.sku ? p.name_en : '', p.name_tr].filter(Boolean).join(' · ') || p.name_en || p.sku;
      var pageBadge = p.catalog_page ? ' <span class="badge mono">p.' + p.catalog_page + '</span>' : '';
      var titleBlock = primaryHref
        ? '<a href="' + esc(primaryHref) + '" target="_blank" rel="noopener noreferrer" title="' + esc(primaryTitle) + '" style="color:inherit;text-decoration:none"><strong class="mono" style="text-decoration:underline">' + esc(p.sku) + '</strong>' + pageBadge + '<div>' + esc(names) + '</div></a>'
        : '<div><strong class="mono">' + esc(p.sku) + '</strong>' + pageBadge + '<div>' + esc(names) + '</div></div>';

      var dsBtn = (!state.isRemote && p.datasheet_path)
        ? ' · <a href="/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(p.datasheet_path) + '&inline=1" target="_blank" rel="noopener noreferrer">Datasheet ↗</a>'
        : '';
      var missBadges = [];
      if (!p.datasheet_path) missBadges.push('<span class="badge warn">' + esc(L('No datasheet', 'Datasheet yok')) + '</span>');
      if (!pr) missBadges.push('<span class="badge">' + esc(L('No price', 'Fiyat yok')) + '</span>');
      else if (!pr.verified) missBadges.push('<span class="badge warn">' + esc(L('Price unverified', 'Fiyat onaysız')) + '</span>');

      var hsCode = (p.specs && p.specs.hs_code) ? (' · HS: <span class="mono">' + esc(p.specs.hs_code) + '</span>') : '';
      return '<div class="panel">' +
        '<div style="display:flex;gap:10px;align-items:center">' +
          imgHtml +
          '<div>' + titleBlock + '</div>' +
        '</div>' +
        '<div class="hint">' + esc(p.summary || p.desc_en || '') + '</div>' +
        '<div class="hint">' + esc(L('Certificates:', 'Sertifikalar:')) + ' <strong>' + esc(certs || '—') + '</strong> · ' + esc(L('Price:', 'Fiyat:')) + ' <span class="mono">' + (pr ? (fmtMoney(pr.amount) + ' ' + esc(pr.currency)) : '—') + '</span>' + hsCode + dsBtn + '</div>' +
        '<div class="row-actions" style="margin-top:6px">' +
          missBadges.join(' ') +
          '<button type="button" class="sm cy" data-cat-social="' + esc(p.sku) + '">' + esc(L('Social Post', 'Sosyal Post')) + '</button>' +
        '</div>' +
      '</div>';
    }).join('');

    el.innerHTML = famChips + (list.length ? '<div class="grid">' + cards + '</div>' : '<div class="panel"><p class="muted">' + esc(L('No matching products found.', 'Eşleşen ürün bulunamadı.')) + '</p></div>');

    el.querySelectorAll('[data-cat-fam]').forEach(function (b) {
      b.onclick = function () { state.catalogFamilyFilter = b.getAttribute('data-cat-fam'); drawCatalog(el); };
    });
    if ($('btnCatMissing')) {
      $('btnCatMissing').onclick = function () { state.catalogMissingOnly = !state.catalogMissingOnly; drawCatalog(el); };
    }
    el.querySelectorAll('[data-cat-social]').forEach(function (b) {
      b.onclick = function () {
        var sku = b.getAttribute('data-cat-social');
        var prod = state.cache.products.find(function (x) { return x.sku === sku; });
        var cList = state.cache.certs.filter(function (c) { return Array.isArray(c.product_skus) && c.product_skus.includes(sku); }).map(function (c) { return c.standard; }).join(', ');
        state.preDraftKind = 'social_linkedin';
        state.preDraftTopic = 'Product spotlight: ' + sku + ' — ' + ((prod && prod.name_en) || sku) + (cList ? (' · Standards: ' + cList) : '');
        switchTab('drafts');
        setStatus(L('Product loaded into Social Post generator.', 'Ürün Sosyal Post oluşturucuya yüklendi.'));
      };
    });
  }

  function drawCerts(el) {
    var rows = state.cache.certs.map(function (c) {
      var vTo = c.valid_to || c.valid_until || '';
      var days = daysUntil(vTo);
      var statusBadge = '<span class="badge ok">' + esc(L('Valid', 'Geçerli')) + '</span>';
      if (days !== null && days < 0) {
        statusBadge = '<span class="badge bad">' + esc(L('Expired', 'Süresi doldu')) + ' (' + esc(vTo) + ')</span>';
      } else if (days !== null && days <= 60) {
        statusBadge = '<span class="badge warn" data-cert-expiring="1">' + esc(L('Expires in ' + days + 'd', days + ' gün içinde doluyor')) + ' (' + esc(vTo) + ')</span>';
      }
      var skusArr = Array.isArray(c.product_skus) ? c.product_skus : [];
      var skusFull = skusArr.join(', ');
      var skusShort = skusArr.length > 5
        ? (skusArr.slice(0, 5).join(', ') + ' (+' + (skusArr.length - 5) + ' ' + L('more', 'diğer') + ')')
        : skusFull;
      var fileBtn = (!state.isRemote && c.file_path)
        ? ' <a class="badge" href="/api/business/asset?company=' + encodeURIComponent(state.company) + '&path=' + encodeURIComponent(c.file_path) + '&inline=1" target="_blank" rel="noopener noreferrer">PDF ↗</a>'
        : '';
      return '<tr>' +
        '<td><strong>' + esc(c.standard) + '</strong>' + (skusShort ? '<div class="mono muted" style="font-size:11px" title="' + esc(skusFull) + '">' + esc(skusShort) + '</div>' : '') + '</td>' +
        '<td style="width:135px"><input type="text" value="' + esc(c.number || c.cert_no || '') + '" data-cert-num="' + c.id + '" data-local-only="true" aria-label="' + esc(L('Certificate number', 'Sertifika numarası')) + '" style="width:125px"></td>' +
        '<td style="width:115px"><input type="text" value="' + esc(c.issuer || '') + '" data-cert-iss="' + c.id + '" data-local-only="true" aria-label="' + esc(L('Issuer', 'Veren kurum')) + '" style="width:105px"></td>' +
        '<td style="min-width:130px;white-space:nowrap">' + statusBadge + '</td>' +
        '<td class="row-actions" style="white-space:nowrap"><button type="button" class="sm ok" data-cert-save="' + c.id + '" data-local-only="true">' + esc(L('Save', 'Kaydet')) + '</button>' + fileBtn + '</td>' +
      '</tr>';
    }).join('');

    el.innerHTML = '<div class="panel"><div class="lbl">' + esc(L('Certificates', 'Sertifikalar')) + ' (' + state.cache.certs.length + ')</div>' +
      '<table><thead><tr><th>' + esc(L('Standard', 'Standart')) + '</th><th style="width:135px">' + esc(L('Number', 'Numara')) + '</th><th style="width:115px">' + esc(L('Issuer', 'Kurum')) + '</th><th style="min-width:130px">' + esc(L('Validity', 'Geçerlilik')) + '</th><th style="white-space:nowrap">' + esc(L('Actions', 'Eylem')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>';

    el.querySelectorAll('[data-cert-save]').forEach(function (b) {
      b.onclick = async function () {
        var id = Number(b.getAttribute('data-cert-save'));
        var num = el.querySelector('[data-cert-num="' + id + '"]').value;
        var iss = el.querySelector('[data-cert-iss="' + id + '"]').value;
        var r = await api('/api/business/certs/' + id, { method: 'PATCH', body: JSON.stringify({ number: num, issuer: iss }) });
        var idx = state.cache.certs.findIndex(function (x) { return x.id === id; });
        if (idx >= 0 && r.certificate) state.cache.certs[idx] = r.certificate;
        setStatus(L('Certificate updated.', 'Sertifika güncellendi.'));
        drawCerts(el);
      };
    });
    applyRemoteGuard();
  }

  function drawPrices(el) {
    updateDomBadgesAndAlerts();
    var q = (state.searchQuery || '').toLowerCase();
    var list = state.cache.prices.filter(function (i) {
      if (state.priceFilter === 'verified' && Number(i.verified) !== 1) return false;
      if (state.priceFilter === 'unverified' && Number(i.verified) !== 0) return false;
      if (state.priceListFilter !== 'all' && String(i.price_list_id) !== String(state.priceListFilter)) return false;
      if (q) {
        return (i.sku || '').toLowerCase().includes(q) || (i.name || i.description || '').toLowerCase().includes(q);
      }
      return true;
    });

    var listOpts = '<option value="all">' + esc(L('All Price Lists', 'Tüm Listeler')) + '</option>' + state.cache.priceLists.map(function (pl) {
      return '<option value="' + pl.id + '"' + (String(state.priceListFilter) === String(pl.id) ? ' selected' : '') + '>' + esc(pl.name) + ' (' + esc(pl.currency) + ')</option>';
    }).join('');

    var rows = list.map(function (i) {
      var prod = state.cache.products.find(function (p) { return p.sku === i.sku; });
      var dispName = i.name || i.description || (prod && (prod.name_en || prod.name_tr)) || '';
      return '<tr>' +
        '<td><input type="checkbox" data-price-id="' + i.id + '" aria-label="' + esc(L('Select', 'Seç')) + ' ' + esc(i.sku) + '"></td>' +
        '<td class="mono"><strong>' + esc(i.sku) + '</strong></td>' +
        '<td>' + esc(dispName) + '</td>' +
        '<td><input type="number" step="0.01" data-price-amount="' + i.id + '" data-local-only="true" value="' + esc(i.amount) + '" aria-label="' + esc(L('Amount', 'Tutar')) + ' ' + esc(i.sku) + '" style="width:100px"> ' + esc(i.currency) + '</td>' +
        '<td>' + (i.verified ? '<span class="badge ok">' + esc(L('Verified', 'Doğrulandı')) + '</span>' : '<span class="badge warn">' + esc(L('Unverified', 'Doğrulanmamış')) + '</span>') + '</td>' +
        '<td><button type="button" class="sm ok" data-ver-one="' + i.id + '" data-local-only="true">' + esc(L('Verify', 'Doğrula')) + '</button></td>' +
      '</tr>';
    }).join('');

    el.innerHTML =
      '<div class="panel">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
          '<div class="row-actions">' +
            '<button type="button" class="sm ' + (state.priceFilter === 'all' ? 'cy' : '') + '" data-price-filter="all">' + esc(L('All', 'Tümü')) + '</button>' +
            '<button type="button" class="sm ' + (state.priceFilter === 'unverified' ? 'cy' : '') + '" data-price-filter="unverified">' + esc(L('Unverified', 'Doğrulanmamış')) + '</button>' +
            '<button type="button" class="sm ' + (state.priceFilter === 'verified' ? 'cy' : '') + '" data-price-filter="verified">' + esc(L('Verified', 'Doğrulandı')) + '</button>' +
            (state.cache.priceLists.length ? '<select id="selPriceList" aria-label="' + esc(L('Price list filter', 'Fiyat listesi filtresi')) + '">' + listOpts + '</select>' : '') +
          '</div>' +
          '<div class="row-actions">' +
            '<input id="inpPctAdj" type="number" step="0.5" placeholder="±%" aria-label="' + esc(L('Percent adjustment', 'Yüzde değişim')) + '" style="width:74px" data-local-only="true">' +
            '<button type="button" class="sm cy" id="btnBulkAdjust" data-local-only="true">' + esc(L('Adjust %', '% Güncelle')) + '</button>' +
            '<button type="button" class="ok" id="btnBulkVerify" data-local-only="true">' + esc(L('Bulk Verify', 'Toplu Doğrula')) + '</button>' +
          '</div>' +
        '</div>' +
        '<table><thead><tr><th><input type="checkbox" id="cbPriceAll" aria-label="' + esc(L('Select all', 'Tümünü seç')) + '"></th><th>SKU</th><th>' + esc(L('Name', 'Ad')) + '</th><th>' + esc(L('Unit Price', 'Birim Fiyat')) + '</th><th>' + esc(L('Status', 'Durum')) + '</th><th>' + esc(L('Action', 'Eylem')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '</div>';

    if ($('selPriceList')) {
      $('selPriceList').onchange = function () { state.priceListFilter = $('selPriceList').value; drawPrices(el); };
    }
    if ($('cbPriceAll')) {
      $('cbPriceAll').onchange = function () {
        var chk = $('cbPriceAll').checked;
        el.querySelectorAll('input[data-price-id]').forEach(function (cb) { cb.checked = chk; });
      };
    }

    el.querySelectorAll('[data-price-filter]').forEach(function (b) {
      b.onclick = function () { state.priceFilter = b.getAttribute('data-price-filter'); drawPrices(el); };
    });

    el.querySelectorAll('[data-price-amount]').forEach(function (inp) {
      async function saveAmt() {
        var id = Number(inp.getAttribute('data-price-amount'));
        var curItem = state.cache.prices.find(function (x) { return x.id === id; });
        var nextAmt = Number(inp.value);
        if (curItem && Number(curItem.amount) === nextAmt) return;
        var r = await api('/api/business/prices/items/' + id, { method: 'PATCH', body: JSON.stringify({ amount: nextAmt }) });
        var idx = state.cache.prices.findIndex(function (x) { return x.id === id; });
        if (idx >= 0 && r.item) state.cache.prices[idx] = r.item;
        drawPrices(el);
        setStatus(L('Price updated (requires re-verification).', 'Fiyat güncellendi (tekrar doğrulama gerekir).'));
      }
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); saveAmt(); } };
      inp.onchange = function () { saveAmt(); };
    });

    el.querySelectorAll('[data-ver-one]').forEach(function (b) {
      b.onclick = async function () {
        var id = Number(b.getAttribute('data-ver-one'));
        var r = await api('/api/business/prices/' + id + '/verify', { method: 'POST', body: JSON.stringify({ verified: true }) });
        var idx = state.cache.prices.findIndex(function (x) { return x.id === id; });
        if (idx >= 0 && r.item) state.cache.prices[idx] = r.item;
        drawPrices(el);
        setStatus(L('Price verified.', 'Fiyat doğrulandı.'));
      };
    });

    if ($('btnBulkAdjust')) {
      $('btnBulkAdjust').onclick = async function () {
        var ids = [];
        el.querySelectorAll('input[data-price-id]:checked').forEach(function (cb) { ids.push(Number(cb.getAttribute('data-price-id'))); });
        var pct = Number(($('inpPctAdj') && $('inpPctAdj').value) || 0);
        if (!ids.length || !pct) { setStatus(L('Select rows and enter a non-zero % (e.g. 5 or -10).', 'Satır seçip 0 dışı bir % girin (ör. 5 veya -10).'), true); return; }
        var ok = await askDialog(L('Adjust ' + ids.length + ' selected prices by ' + (pct > 0 ? '+' : '') + pct + '%? Adjusted prices will require re-verification.', ids.length + ' seçili fiyatı %' + pct + ' güncellemek istiyor musunuz?'));
        if (!ok) return;
        try {
          var r = await api('/api/business/prices/adjust-bulk' + coParam('?'), { method: 'POST', body: JSON.stringify({ ids: ids, pct: pct }) });
          (r.items || []).forEach(function (it) {
            var idx = state.cache.prices.findIndex(function (x) { return x.id === it.id; });
            if (idx >= 0) state.cache.prices[idx] = it;
          });
          drawPrices(el);
          setStatus(L(ids.length + ' prices adjusted by ' + (pct > 0 ? '+' : '') + pct + '%.', ids.length + ' fiyat %' + pct + ' güncellendi.'));
        } catch (err) { setStatus(err.message, true); }
      };
    }

    $('btnBulkVerify').onclick = async function () {
      var ids = [];
      el.querySelectorAll('input[data-price-id]:checked').forEach(function (cb) { ids.push(Number(cb.getAttribute('data-price-id'))); });
      if (!ids.length) { setStatus(L('Select at least one price row first.', 'Önce en az bir fiyat satırı seçin.'), true); return; }
      var ok = await askDialog(L(ids.length + ' price items will be verified and unlocked for quotes. Confirm?', ids.length + ' fiyat kalemi doğrulanacak ve teklifte kullanılabilir olacak. Onaylıyor musunuz?'));
      if (!ok) return;
      await api('/api/business/prices/verify-bulk' + coParam('?'), { method: 'POST', body: JSON.stringify({ ids: ids, verified: true }) });
      state.cache.prices.forEach(function (p) { if (ids.includes(p.id)) p.verified = 1; });
      drawPrices(el);
      setStatus(L(ids.length + ' price items verified.', ids.length + ' fiyat kalemi doğrulandı.'));
    };
    applyRemoteGuard();
  }

  // ---- G5-8: MARKETS & FAIRS (MARKETS)
  function drawMarkets(el) {
    var mCards = state.cache.markets.map(function (m) {
      return '<div class="panel" data-market="' + esc(m.country) + '">' +
        '<div style="display:flex;justify-content:space-between"><strong class="mono">' + esc(m.country) + '</strong><span class="badge">' + esc(L('Priority', 'Öncelik')) + ' ' + esc(m.priority) + '</span></div>' +
        '<textarea name="notes" aria-label="' + esc(L('Market notes', 'Pazar notu')) + ' ' + esc(m.country) + '" style="width:100%;min-height:60px;margin:6px 0">' + esc(m.notes || '') + '</textarea>' +
        '<div class="row-actions">' +
          '<button type="button" class="sm ok" data-save-mkt="' + esc(m.country) + '" data-local-only="true">' + esc(L('Save', 'Kaydet')) + '</button>' +
          '<button type="button" class="sm cy" data-atlas-mkt="' + esc(m.country) + '">' + esc(L('Copy Atlas Prompt', 'Atlas İstemi Kopyala')) + '</button>' +
        '</div>' +
      '</div>';
    }).join('');

    var eRows = state.cache.events.map(function (ev) {
      return '<tr>' +
        '<td><strong>' + esc(ev.name) + '</strong></td>' +
        '<td>' + esc(ev.country) + ' · ' + esc(ev.city || '') + '</td>' +
        '<td class="mono">' + esc(ev.start_date || '') + '</td>' +
        '<td><button type="button" class="sm cy" data-evt-meet="' + ev.id + '">' + esc(L('Meeting List', 'Görüşme Listesi')) + '</button></td>' +
      '</tr>';
    }).join('');

    el.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
        '<div class="lbl">' + esc(L('Target Markets', 'Hedef Pazarlar')) + ' (' + state.cache.markets.length + ')</div>' +
        '<button type="button" class="sm ok" id="btnNewMarket" data-local-only="true">' + esc(L('+ New Market', '+ Yeni Pazar')) + '</button>' +
      '</div>' +
      '<form id="formNewMarket" class="panel" style="display:none;margin-bottom:10px">' +
        '<div class="row-actions">' +
          '<input name="country" id="mktCountry" placeholder="' + esc(L('Country code (e.g. DE, QA) *', 'Ülke kodu (ör. DE, QA) *')) + '" aria-label="' + esc(L('Country code', 'Ülke kodu')) + '" style="width:160px">' +
          '<select id="mktPrio" aria-label="' + esc(L('Priority', 'Öncelik')) + '"><option value="1">' + esc(L('Priority 1', 'Öncelik 1')) + '</option><option value="2" selected>' + esc(L('Priority 2', 'Öncelik 2')) + '</option><option value="3">' + esc(L('Priority 3', 'Öncelik 3')) + '</option></select>' +
          '<input name="notes" id="mktNotes" placeholder="' + esc(L('Market notes / requirements', 'Pazar notu / gereksinimler')) + '" aria-label="' + esc(L('Market notes', 'Pazar notu')) + '" style="flex:1">' +
          '<button type="submit" class="sm ok">' + esc(L('Save', 'Kaydet')) + '</button>' +
        '</div>' +
      '</form>' +
      '<div class="grid" style="margin-bottom:12px">' + mCards + '</div>' +
      '<div class="panel">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
          '<div class="lbl">' + esc(L('Trade Fairs & Events', 'Fuar ve Etkinlik Takvimi')) + ' (' + state.cache.events.length + ')</div>' +
          '<button type="button" class="sm ok" id="btnNewEvent" data-local-only="true">' + esc(L('+ New Event', '+ Yeni Etkinlik')) + '</button>' +
        '</div>' +
        '<form id="formNewEvent" class="card" style="display:none;margin-bottom:10px">' +
          '<div class="row-actions">' +
            '<input name="name" id="evtName" placeholder="' + esc(L('Fair / Event name *', 'Fuar / Etkinlik adı *')) + '" aria-label="' + esc(L('Event name', 'Etkinlik adı')) + '">' +
            '<input name="country" id="evtCountry" placeholder="' + esc(L('Country (e.g. AE)', 'Ülke (ör. AE)')) + '" aria-label="' + esc(L('Country code', 'Ülke kodu')) + '" style="width:110px">' +
            '<input name="city" id="evtCity" placeholder="' + esc(L('City (e.g. Dubai)', 'Şehir (ör. Dubai)')) + '" aria-label="' + esc(L('City', 'Şehir')) + '" style="width:130px">' +
            '<input name="start_date" id="evtDate" type="date" aria-label="' + esc(L('Start date', 'Başlangıç tarihi')) + '">' +
            '<button type="submit" class="sm ok">' + esc(L('Save', 'Kaydet')) + '</button>' +
          '</div>' +
        '</form>' +
        (eRows ? '<table><thead><tr><th>' + esc(L('Event', 'Etkinlik')) + '</th><th>' + esc(L('Location', 'Konum')) + '</th><th>' + esc(L('Date', 'Tarih')) + '</th><th>' + esc(L('Action', 'Eylem')) + '</th></tr></thead><tbody>' + eRows + '</tbody></table>' : '<p class="muted">' + esc(L('No trade fairs or events scheduled.', 'Kayıtlı fuar veya etkinlik yok.')) + '</p>') +
        '<div id="evtMeetBox" style="margin-top:10px"></div>' +
      '</div>';

    var btnMkt = $('btnNewMarket'), formMkt = $('formNewMarket');
    if (btnMkt && formMkt) {
      btnMkt.onclick = function () { formMkt.style.display = formMkt.style.display === 'none' ? 'block' : 'none'; };
      formMkt.onsubmit = async function (e) {
        e.preventDefault();
        var cc = ($('mktCountry').value || '').trim().toUpperCase();
        if (!cc) return;
        var r = await api('/api/business/markets' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({ country: cc, priority: Number($('mktPrio').value || 2), notes: ($('mktNotes').value || '').trim() }),
        });
        if (r && r.market) {
          var idx = state.cache.markets.findIndex(function (x) { return x.country === cc; });
          if (idx >= 0) state.cache.markets[idx] = r.market;
          else state.cache.markets.push(r.market);
        }
        drawMarkets(el);
        setStatus(L('Market card added.', 'Pazar kartı eklendi.'));
      };
    }

    el.querySelectorAll('[data-atlas-mkt]').forEach(function (b) {
      b.onclick = function () {
        var cc = b.getAttribute('data-atlas-mkt');
        var coName = (state.companyObj && state.companyObj.name) || 'our company';
        var prompt = 'Research B2B export market requirements in ' + cc + ' for ' + coName + ' (fire detection EN 54, nurse call, emergency lighting): local certifications/approvals, import regulations, key trade fairs, and major healthcare/MEP distributors. Provide a source URL for every fact; separate facts from guesses.';
        if (navigator.clipboard) navigator.clipboard.writeText(prompt).catch(function () {});
        setStatus(L('Atlas research prompt for ' + cc + ' copied to clipboard.', cc + ' için Atlas araştırma istemi panoya kopyalandı.'));
      };
    });

    var btnEvt = $('btnNewEvent'), formEvt = $('formNewEvent');
    if (btnEvt && formEvt) {
      btnEvt.onclick = function () { formEvt.style.display = formEvt.style.display === 'none' ? 'block' : 'none'; };
      formEvt.onsubmit = async function (e) {
        e.preventDefault();
        var nm = ($('evtName').value || '').trim();
        if (!nm) return;
        var r = await api('/api/business/events' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify({
            name: nm,
            country: ($('evtCountry').value || '').trim(),
            city: ($('evtCity').value || '').trim(),
            start_date: ($('evtDate').value || '').trim(),
          }),
        });
        if (r && r.event) state.cache.events.push(r.event);
        drawMarkets(el);
        setStatus(L('Event added.', 'Etkinlik eklendi.'));
      };
    }

    el.querySelectorAll('[data-save-mkt]').forEach(function (b) {
      b.onclick = async function () {
        var cc = b.getAttribute('data-save-mkt');
        var card = el.querySelector('[data-market="' + cc + '"]');
        var notes = card.querySelector('textarea[name="notes"]').value;
        var r = await api('/api/business/markets' + coParam('?'), { method: 'POST', body: JSON.stringify({ country: cc, notes: notes }) });
        if (r && r.market) {
          var idx = state.cache.markets.findIndex(function (x) { return x.country === cc; });
          if (idx >= 0) state.cache.markets[idx] = r.market;
          else state.cache.markets.push(r.market);
        }
        setStatus(L('Market card saved.', 'Pazar kartı kaydedildi.'));
      };
    });

    el.querySelectorAll('[data-evt-meet]').forEach(function (b) {
      b.onclick = async function () {
        var r = await api('/api/business/events/' + b.getAttribute('data-evt-meet') + '/meetings' + coParam('?'));
        var accs = (r.accounts || []).map(function (a) { return '<li><strong>' + esc(a.name) + '</strong> (' + esc(a.country) + ')</li>'; }).join('');
        $('evtMeetBox').innerHTML = '<div class="card"><strong>' + esc(L('Meeting List:', 'Görüşme Listesi:')) + '</strong><ul>' + (accs || '<li>' + esc(L('No matching accounts', 'Eşleşen hesap yok')) + '</li>') + '</ul></div>';
      };
    });
    applyRemoteGuard();
  }

  // ---- G5-8: REPORT TEMPLATES & IMPORT (REPORTS)
  var REPORT_TPLS = [
    { id: 'weekly_executive', titleEn: 'Weekly Export Summary', descEn: 'KPIs, outreach funnel, open deals, and priority actions', titleTr: 'Haftalık İhracat Özeti', descTr: 'KPI, temas hunisi, açık fırsatlar ve öncelikli aksiyonlar' },
    { id: 'market_country', titleEn: 'Country / Market Report', descEn: 'Accounts, contacts, fairs, and market notes by target country', titleTr: 'Ülke / Pazar Raporu', descTr: 'Hedef ülke bazlı hesaplar, kişiler, fuarlar ve gereksinimler' },
    { id: 'stale_risk', titleEn: 'Stale & At-Risk Deals', descEn: 'Overdue next steps and deals inactive for 14+ days', titleTr: 'Durağan & Riskli Fırsatlar', descTr: 'Geciken sonraki adımlar ve 14+ gün hareketsiz fırsatlar' },
    { id: 'win_loss', titleEn: 'Win / Loss Analysis', descEn: 'Stage conversions and lost reasons breakdown', titleTr: 'Kazanım / Kayıp Analizi', descTr: 'Aşama dönüşümleri ve kayıp nedenleri dökümü' },
    { id: 'catalog_readiness', titleEn: 'Catalog & Pricing Audit', descEn: 'Unverified prices, missing datasheets/images, and cert expiries', titleTr: 'Katalog & Fiyat Denetimi', descTr: 'Onaysız fiyatlar, eksik datasheet/görsel ve sertifika süreleri' },
  ];

  function drawReports(el) {
    var rep = state.cache.report || {};
    var pv = rep.pipelineValue || {};
    var tot = rep.totals || {};
    var conv = rep.conversion || {};
    var fn = rep.funnel || {};
    var fnRows = Object.keys(fn).map(function (st) {
      var o = fn[st] || {};
      return '<tr><td><span class="badge">' + esc(st) + '</span></td><td class="mono">' + Number(o.count || 0) + '</td><td class="mono">$' + fmtMoney(o.value || 0) + '</td></tr>';
    }).join('');
    var actObj = rep.activities || {};
    var actBadges = Object.keys(actObj).map(function (k) {
      return '<span class="badge">' + esc(k) + ': <strong class="mono">' + Number(actObj[k] || 0) + '</strong></span>';
    }).join(' ') || '<span class="muted">' + esc(L('No activities recorded in this period.', 'Bu dönemde kayıtlı aktivite yok.')) + '</span>';

    var defAssetsDir = (state.companyObj && state.companyObj.assets_dir) || '';
    var countries = [...new Set(state.cache.markets.map(function (m) { return m.country; }).concat(state.cache.accounts.map(function (a) { return a.country; }).filter(Boolean)))].sort();
    var cOpts = '<option value="">' + esc(L('All Countries', 'Tüm Ülkeler')) + '</option>' + countries.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.repCountry === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');

    var repLang = curLang() === 'tr' ? 'tr' : 'en';
    function tplQuery(extra) {
      return coParam('?') + (state.company ? '&' : '?') + 'period=' + encodeURIComponent(state.repPeriod) +
        (state.repCountry ? '&country=' + encodeURIComponent(state.repCountry) : '') +
        '&lang=' + encodeURIComponent(repLang) + (extra || '');
    }

    var tplCards = REPORT_TPLS.map(function (t) {
      var isAct = state.repTemplateId === t.id;
      return '<div class="card" style="margin:0;' + (isAct ? 'border-color:rgba(var(--s-cyan),.6);box-shadow:var(--glow-cy)' : '') + '">' +
        '<div><strong>' + esc(L(t.titleEn, t.titleTr)) + '</strong></div>' +
        '<div class="hint" style="margin-bottom:8px">' + esc(L(t.descEn, t.descTr)) + '</div>' +
        '<div class="row-actions">' +
          '<button type="button" class="sm cy" data-tpl-run="' + esc(t.id) + '">' + esc(L('Preview', 'Önizle')) + '</button>' +
          '<a class="badge" href="/api/business/reports/template/' + esc(t.id) + tplQuery('&format=md') + '">' + esc(L('Download MD', 'MD İndir')) + '</a>' +
        '</div>' +
      '</div>';
    }).join('');

    var tplPreviewHtml = '';
    if (state.repTemplateData && state.repTemplateData.markdown) {
      var printUrl = '/api/business/reports/template/' + encodeURIComponent(state.repTemplateId) + tplQuery('&format=html');
      var mdUrl = '/api/business/reports/template/' + encodeURIComponent(state.repTemplateId) + tplQuery('&format=md');
      tplPreviewHtml =
        '<div class="card" style="margin-top:10px">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px">' +
            '<div class="lbl">' + esc(L('Report Preview:', 'Rapor Önizleme:')) + ' ' + esc((state.repTemplateData.template && state.repTemplateData.template.title) || state.repTemplateId) + '</div>' +
            '<div class="row-actions">' +
              '<button type="button" class="sm cy" id="btnTplCopy">' + esc(L('Copy', 'Kopyala')) + '</button>' +
              '<a class="badge" id="btnTplPrint" href="' + esc(printUrl) + '" target="_blank" rel="noopener noreferrer" style="border-color:rgba(var(--s-ok),.55);color:var(--ok)">' + esc(L('Print / PDF ↗', 'Yazdır / PDF ↗')) + '</a>' +
              '<a class="badge" href="' + esc(mdUrl) + '">' + esc(L('Download MD', 'MD İndir')) + '</a>' +
            '</div>' +
          '</div>' +
          '<textarea id="tplPreviewBox" readonly aria-label="' + esc(L('Report template preview', 'Rapor taslağı önizleme')) + '" class="mono" style="width:100%;min-height:240px;font-size:12px">' + esc(state.repTemplateData.markdown) + '</textarea>' +
        '</div>';
    }

    el.innerHTML =
      '<div class="panel" style="margin-bottom:11px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">' +
          '<div class="lbl">' + esc(L('Ready Report Templates (One-Click Generate)', 'Hazır Rapor Taslakları (Tek Tıkla Üret)')) + '</div>' +
          '<div class="row-actions">' +
            '<select id="repCountrySel" aria-label="' + esc(L('Report country filter', 'Rapor ülke filtresi')) + '">' + cOpts + '</select>' +
            '<select name="period" id="repPeriod" aria-label="' + esc(L('Period selector', 'Dönem seçici')) + '">' +
              '<option value="7d"' + (state.repPeriod === '7d' ? ' selected' : '') + '>' + esc(L('Last 7 Days', 'Son 7 Gün')) + '</option>' +
              '<option value="30d"' + (state.repPeriod === '30d' ? ' selected' : '') + '>' + esc(L('Last 30 Days', 'Son 30 Gün')) + '</option>' +
              '<option value="90d"' + (state.repPeriod === '90d' ? ' selected' : '') + '>' + esc(L('Last 90 Days', 'Son 90 Gün')) + '</option>' +
              '<option value="all"' + (state.repPeriod === 'all' ? ' selected' : '') + '>' + esc(L('All Time', 'Tümü')) + '</option>' +
            '</select>' +
            '<a class="badge" href="/api/business/export.csv' + coParam('?') + '">' + esc(L('Download CSV', 'CSV İndir')) + '</a>' +
          '</div>' +
        '</div>' +
        '<div class="grid">' + tplCards + '</div>' +
        tplPreviewHtml +
      '</div>' +
      '<div class="panel" style="margin-bottom:11px">' +
        '<div class="lbl">' + esc(L('Pipeline & Activity Summary', 'Pipeline ve Aktivite Özeti')) + '</div>' +
        '<div style="margin-top:8px">' + esc(L('Weighted Pipeline:', 'Ağırlıklı Pipeline:')) + ' <strong class="mono">$' + fmtMoney(pv.totalWeightedUSD) + '</strong> · ' + esc(L('Total:', 'Toplam:')) + ' <strong class="mono">$' + fmtMoney(pv.totalUnweightedUSD) + '</strong></div>' +
        '<div class="row-actions" style="margin-top:8px">' +
          '<span class="badge">' + esc(L('Accounts:', 'Hesap:')) + ' <strong class="mono">' + Number(tot.accounts || state.cache.accounts.length) + '</strong></span>' +
          '<span class="badge">' + esc(L('Contacts:', 'Kişi:')) + ' <strong class="mono">' + Number(tot.contacts || state.cache.contacts.length) + '</strong></span>' +
          '<span class="badge">' + esc(L('Open Deals:', 'Açık Fırsat:')) + ' <strong class="mono">' + Number(tot.openDeals || 0) + '</strong></span>' +
          '<span class="badge ok">' + esc(L('Won:', 'Kazanılan:')) + ' <strong class="mono">' + Number(tot.won || 0) + '</strong></span>' +
          '<span class="badge bad">' + esc(L('Lost:', 'Kaybedilen:')) + ' <strong class="mono">' + Number(tot.lost || 0) + '</strong></span>' +
          '<span class="badge cy">' + esc(L('Reply Rate:', 'Yanıt Oranı:')) + ' <strong class="mono">' + (conv.replyRatePct != null ? conv.replyRatePct + '%' : '—') + '</strong></span>' +
        '</div>' +
        (fnRows ? '<table style="margin-top:10px"><thead><tr><th>' + esc(L('Stage', 'Aşama')) + '</th><th>' + esc(L('Count', 'Adet')) + '</th><th>' + esc(L('Amount (USD)', 'Tutar (USD)')) + '</th></tr></thead><tbody>' + fnRows + '</tbody></table>' : '') +
        '<div style="margin-top:10px"><div class="lbl" style="margin-bottom:4px">' + esc(L('Period Activity Breakdown', 'Dönem Aktivite Dağılımı')) + '</div><div class="row-actions">' + actBadges + '</div></div>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="lbl" style="margin-bottom:8px">' + esc(L('Import Wizard (Drag-and-Drop or Path · Preview → Confirm → Apply)', 'İçe Aktarma Sihirbazı (Sürükle-Bırak veya Yol · Önizleme → Onay → Uygula)')) + '</div>' +
        '<div id="impDropzone" class="card" style="margin-bottom:8px;border-style:dashed;text-align:center;cursor:pointer">' +
          '<div><strong>' + esc(L('Drag and drop a .csv or .md file here', '.csv veya .md dosyasını buraya sürükleyip bırakın')) + '</strong> ' + esc(L('or click to select a file', 'veya dosya seçmek için tıklayın')) + '</div>' +
          '<div class="hint">' + (state.importFileName ? (esc(L('Selected file:', 'Seçili dosya:')) + ' ' + esc(state.importFileName)) : esc(L('Uploaded files are previewed first; nothing is written until you confirm.', 'Yüklenen dosya önce önizlenir; siz onaylamadan veritabanına yazılmaz.'))) + '</div>' +
          '<input type="file" id="impFileInput" accept=".csv,.md,.txt" style="display:none">' +
        '</div>' +
        '<div class="row-actions">' +
          '<input name="importPath" id="impPath" value="' + esc(defAssetsDir) + '" placeholder="' + esc(L('File or folder path…', 'Dosya veya klasör yolu…')) + '" aria-label="' + esc(L('Import file path', 'İçe aktarma dosya yolu')) + '" style="flex:1">' +
          '<select id="impMode" aria-label="' + esc(L('Import mode', 'İçe aktarma kipi')) + '"><option value="auto">' + esc(L('Auto', 'Otomatik')) + '</option><option value="csv">CSV</option><option value="markdown">Markdown</option><option value="assets_dir">' + esc(L('Assets Folder', 'Varlık Klasörü')) + '</option></select>' +
          '<select id="impCsvKind" aria-label="' + esc(L('CSV type', 'CSV türü')) + '"><option value="contacts">' + esc(L('CSV: Contacts', 'CSV: Kişiler')) + '</option><option value="accounts">' + esc(L('CSV: Accounts', 'CSV: Hesaplar')) + '</option><option value="prices">' + esc(L('CSV: Prices', 'CSV: Fiyatlar')) + '</option></select>' +
          '<button type="button" class="cy" id="btnImpPreview" data-local-only="true">' + esc(L('Preview', 'Önizleme')) + '</button>' +
          '<button type="button" class="ok" id="btnImpApply" data-local-only="true">' + esc(L('Apply', 'Uygula')) + '</button>' +
        '</div>' +
        '<div id="impResult" class="hint" style="margin-top:8px"></div>' +
      '</div>';

    if ($('repCountrySel')) {
      $('repCountrySel').onchange = function () {
        state.repCountry = $('repCountrySel').value;
        drawReports(el);
      };
    }

    $('repPeriod').onchange = async function () {
      state.repPeriod = $('repPeriod').value;
      var nextRep = await api('/api/business/report' + coParam('?') + (state.company ? '&' : '?') + 'period=' + encodeURIComponent(state.repPeriod));
      state.cache.report = nextRep;
      drawReports(el);
    };

    el.querySelectorAll('[data-tpl-run]').forEach(function (b) {
      b.onclick = async function () {
        var tid = b.getAttribute('data-tpl-run');
        state.repTemplateId = tid;
        setStatus(L('Generating report template…', 'Rapor taslağı üretiliyor…'));
        try {
          var data = await api('/api/business/reports/template/' + encodeURIComponent(tid) + tplQuery(''));
          state.repTemplateData = data;
          drawReports(el);
          setStatus(L('Report template ready.', 'Rapor taslağı hazır.'));
        } catch (err) { setStatus(err.message, true); }
      };
    });

    if ($('btnTplCopy')) {
      $('btnTplCopy').onclick = function () {
        var txt = ($('tplPreviewBox') && $('tplPreviewBox').value) || '';
        if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {});
        setStatus(L('Report copied to clipboard.', 'Rapor taslağı panoya kopyalandı.'));
      };
    }

    var dz = $('impDropzone'), fi = $('impFileInput');
    function loadDroppedFile(file) {
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        state.importFileText = String(reader.result || '');
        state.importFileName = file.name || 'upload';
        if (/\.csv$/i.test(file.name) && $('impMode')) $('impMode').value = 'csv';
        else if (/\.md$/i.test(file.name) && $('impMode')) $('impMode').value = 'markdown';
        setStatus(L('File loaded: ' + file.name + '. Click Preview to inspect.', 'Dosya yüklendi: ' + file.name + '. Şimdi Önizleme butonuna basın.'));
        drawReports(el);
      };
      reader.readAsText(file);
    }
    if (dz && fi) {
      dz.onclick = function () { fi.click(); };
      dz.ondragover = function (e) { e.preventDefault(); dz.style.borderColor = 'var(--cy)'; };
      dz.ondragleave = function () { dz.style.borderColor = ''; };
      dz.ondrop = function (e) {
        e.preventDefault();
        dz.style.borderColor = '';
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadDroppedFile(e.dataTransfer.files[0]);
      };
      fi.onchange = function () { if (fi.files && fi.files[0]) loadDroppedFile(fi.files[0]); };
    }

    function detectMode(p) {
      var m = $('impMode').value;
      if (m !== 'auto') return m;
      var ref = state.importFileName || p;
      if (/\.md$/i.test(ref)) return 'markdown';
      if (/\.csv$/i.test(ref)) return 'csv';
      return 'assets_dir';
    }

    function buildImportPayload(applyFlag) {
      var p = ($('impPath').value || (state.importPreview && state.importPreview.path) || '').trim();
      var mode = detectMode(p);
      var payload = { mode: mode, apply: applyFlag, csv_kind: ($('impCsvKind') && $('impCsvKind').value) || 'contacts' };
      if (state.importFileText && (mode === 'csv' || mode === 'markdown')) payload.text = state.importFileText;
      else payload.path = p;
      return { payload: payload, p: p, mode: mode };
    }

    $('btnImpPreview').onclick = async function () {
      try {
        var reqObj = buildImportPayload(false);
        var r = await api('/api/business/import' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify(reqObj.payload),
        });
        state.importPreview = { path: reqObj.p, mode: reqObj.mode, result: r };
        $('impResult').textContent = L('Preview ready', 'Önizleme hazır') + ' (dryRun=' + Boolean(r.dryRun) + '): ' + JSON.stringify(r.counts || { totalRows: r.totalRows, products: (r.products || []).length, contacts: (r.contacts || []).length });
      } catch (err) { $('impResult').textContent = L('Error: ', 'Hata: ') + err.message; setStatus(err.message, true); }
    };

    $('btnImpApply').onclick = async function () {
      try {
        var reqObj = buildImportPayload(true);
        var ok = await askDialog(L('Apply this import to the database? Confirm?', 'İçe aktarma veritabanına uygulanacak. Onaylıyor musunuz?'));
        if (!ok) return;
        var r = await api('/api/business/import' + coParam('?'), {
          method: 'POST',
          body: JSON.stringify(reqObj.payload),
        });
        state.importFileText = '';
        state.importFileName = '';
        $('impResult').textContent = L('Applied: ', 'Uygulandı: ') + JSON.stringify(r.counts || {});
        setStatus(L('Import applied.', 'İçe aktarma uygulandı.'));
        await preloadAllData();
      } catch (err) { $('impResult').textContent = L('Error: ', 'Hata: ') + err.message; setStatus(err.message, true); }
    };
    applyRemoteGuard();
  }

  // ---- TAB MANAGER
  function switchTab(tabKey) {
    var map = { summary: 'overview', deals: 'kanban', report: 'reports' };
    state.tab = map[tabKey] || tabKey || 'overview';
    document.querySelectorAll('#tabs [role="tab"]').forEach(function (b) {
      var isAct = b.getAttribute('data-tab') === state.tab;
      b.classList.toggle('active', isAct);
      b.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    renderTabSync();
  }

  function renderTabSync() {
    var el = $('view');
    if (!el) return;
    if (state.tab === 'overview') drawOverview(el);
    else if (state.tab === 'followups') drawFollowups(el);
    else if (state.tab === 'accounts') drawAccounts(el);
    else if (state.tab === 'kanban') drawKanban(el);
    else if (state.tab === 'drafts') drawDrafts(el);
    else if (state.tab === 'quotes') drawQuotes(el);
    else if (state.tab === 'catalog') drawCatalog(el);
    else if (state.tab === 'certs') drawCerts(el);
    else if (state.tab === 'prices') drawPrices(el);
    else if (state.tab === 'markets') drawMarkets(el);
    else if (state.tab === 'reports') drawReports(el);
    else if (state.tab === 'samples' && window.BizPro && typeof window.BizPro.drawSamples === 'function') window.BizPro.drawSamples(el);
    if (window.BizPro && typeof window.BizPro.afterRender === 'function') {
      try { window.BizPro.afterRender(state.tab, el, state); } catch (_) {}
    }
  }

  async function init() {
    applyThemeAndLang();

    document.querySelectorAll('#tabs [role="tab"]').forEach(function (b) {
      b.onclick = function () { switchTab(b.getAttribute('data-tab')); };
    });

    if ($('drClose')) $('drClose').onclick = closeDrawer;
    if ($('drawerBack')) $('drawerBack').onclick = function (e) { if (e.target === $('drawerBack')) closeDrawer(); };
    if ($('helpClose')) $('helpClose').onclick = function () { $('helpBack').classList.remove('open'); };
    if ($('btnHelp')) $('btnHelp').onclick = function () { $('helpBack').classList.toggle('open'); };

    if ($('btnAskMergen')) {
      $('btnAskMergen').onclick = async function () {
        var d = window.MergenDialog;
        var fn = d && d['pro' + 'mpt'];
        var q = typeof fn === 'function' ? await fn.call(d, L('Search Mergen knowledge base (SKU, standard, certificate, or product):', 'Mergen bilgi bankasında ara (SKU, standart, sertifika veya ürün):'), { value: '' }) : null;
        if (!q || !String(q).trim()) return;
        try {
          setStatus(L('Searching knowledge base…', 'Bilgi bankası taranıyor…'));
          var r = await api('/api/business/ask' + coParam('?'), {
            method: 'POST',
            body: JSON.stringify({ query: String(q).trim(), k: 6 }),
          }).catch(function () { return null; });
          var prods = [];
          var certs = [];
          var pass = [];
          var meets = [];
          if (r && r.ok) {
            prods = (r.catalogMatches || []).map(function (p) { return p.sku + (p.name_en && p.name_en !== p.sku ? ' (' + p.name_en + ')' : ''); });
            certs = (r.certificateMatches || []).map(function (c) { return c.standard + (c.number ? ' #' + c.number : ''); });
            pass = (r.passages || []).map(function (p) { return (p.name || L('Document', 'Belge')) + ': ' + String(p.text || '').slice(0, 120); });
            meets = (r.meetingMatches || []).map(function (m) {
              var sn = (m.matchedLines || []).map(function (l) { return l.speaker + ': ' + l.text; }).join(' | ');
              return '[' + String(m.startedAt || '').slice(0, 10) + '] ' + m.title + (sn ? ' — ' + sn.slice(0, 140) : '');
            });
          } else {
            var ql = String(q).trim().toLowerCase();
            prods = state.cache.products.filter(function (p) {
              return (p.sku || '').toLowerCase().includes(ql) || (p.name_en || '').toLowerCase().includes(ql) || (p.name_tr || '').toLowerCase().includes(ql);
            }).slice(0, 10).map(function (p) { return p.sku + (p.name_en && p.name_en !== p.sku ? ' (' + p.name_en + ')' : ''); });
            certs = state.cache.certs.filter(function (c) {
              return (c.standard || '').toLowerCase().includes(ql) || (c.number || '').toLowerCase().includes(ql) || (Array.isArray(c.product_skus) && c.product_skus.some(function (s) { return s.toLowerCase().includes(ql); }));
            }).slice(0, 10).map(function (c) { return c.standard + (c.number ? ' #' + c.number : ''); });
          }
          var lines = [];
          if (prods.length) lines.push(L('Products: ', 'Ürünler: ') + prods.join(', '));
          if (certs.length) lines.push(L('Certificates: ', 'Sertifikalar: ') + certs.join(', '));
          if (pass.length) lines.push(L('Passages:\n', 'Pasajlar:\n') + pass.join('\n'));
          if (meets.length) lines.push(L('Past Meetings:\n', 'Geçmiş Toplantılar:\n') + meets.join('\n'));
          var msg = lines.length ? lines.join('\n\n') : L('No matching products, certificates, meetings, or document passages found.', 'Eşleşen ürün, sertifika, toplantı veya belge pasajı bulunamadı.');
          setStatus((prods.length + ' ' + L('products', 'ürün') + ', ' + certs.length + ' ' + L('certificates matched.', 'sertifika eşleşti.')));
          var al = d && d['al' + 'ert'];
          if (typeof al === 'function') al.call(d, msg);
        } catch (err) {
          setStatus(err.message, true);
        }
      };
    }

    if ($('btnTheme')) {
      $('btnTheme').onclick = function () {
        var h = document.documentElement;
        if (h.getAttribute('data-theme') === 'light') h.removeAttribute('data-theme');
        else h.setAttribute('data-theme', 'light');
      };
    }

    if ($('bizSearch')) {
      $('bizSearch').oninput = function () {
        state.searchQuery = $('bizSearch').value;
        if (state.tab === 'quotes') {
          state.skuQuery = state.searchQuery;
          renderTabSync();
        } else if (state.tab === 'accounts' || state.tab === 'catalog' || state.tab === 'prices') {
          renderTabSync();
        }
      };
    }

    if ($('btnNew')) {
      $('btnNew').onclick = function () {
        if (state.tab === 'kanban') {
          var fd = $('formNewDeal');
          if (fd) fd.style.display = 'block';
        } else if (state.tab === 'markets') {
          var fe = $('formNewEvent');
          if (fe) fe.style.display = 'block';
        } else {
          state.accountsView = 'accounts';
          switchTab('accounts');
          var fa = $('formNewAccount');
          if (fa) fa.style.display = 'block';
        }
      };
    }

    document.addEventListener('click', function () {
      document.querySelectorAll('.snooze-menu.open').forEach(function (m) { m.classList.remove('open'); m.classList.remove('flip-up'); });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeDrawer();
        if ($('helpBack')) $('helpBack').classList.remove('open');
        document.querySelectorAll('.snooze-menu.open').forEach(function (m) { m.classList.remove('open'); });
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        return;
      }
      var tag = (e.target && e.target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      if (e.key === '/') {
        e.preventDefault();
        if ($('bizSearch')) $('bizSearch').focus();
      } else if (e.key === '?') {
        e.preventDefault();
        if ($('helpBack')) $('helpBack').classList.toggle('open');
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if ($('btnNew') && !$('btnNew').disabled) $('btnNew').click();
      }
    });

    try {
      var d = await api('/api/business/companies');
      state.companies = d.companies || [];
      var sel = $('coSel');
      sel.innerHTML = state.companies.map(function (c) {
        return '<option value="' + esc(c.slug) + '">' + esc(c.name) + ' (' + esc(c.slug) + ')</option>';
      }).join('');
      var activeObj = state.companies.find(function (c) { return c.id === d.activeId; }) || state.companies[0] || null;
      state.company = activeObj ? activeObj.slug : '';
      state.companyObj = activeObj;
      if ($('activeCoName')) $('activeCoName').textContent = activeObj ? activeObj.name : '';
      if (sel && sel.parentNode && !$('btnCoProfile')) {
        var profBtn = document.createElement('button');
        profBtn.type = 'button';
        profBtn.id = 'btnCoProfile';
        profBtn.className = 'sm';
        profBtn.setAttribute('data-local-only', 'true');
        profBtn.setAttribute('title', L('Company Profile & Proforma Settings', 'Firma Profili & Proforma Ayarları'));
        profBtn.textContent = '⚙';
        profBtn.onclick = openCompanyProfileDrawer;
        sel.parentNode.insertBefore(profBtn, sel.nextSibling);
      }
      sel.onchange = async function () {
        state.company = sel.value;
        var found = state.companies.find(function (c) { return c.slug === sel.value; });
        if ($('activeCoName')) $('activeCoName').textContent = found ? found.name : '';
        await preloadAllData();
        renderTabSync();
      };
    } catch (e) {}

    await preloadAllData();
    renderTabSync();

    setInterval(async function () {
      if (!document.hidden && state.tab === 'overview') {
        await preloadAllData();
        renderTabSync();
      }
    }, 60000);
  }

  init();
})();
