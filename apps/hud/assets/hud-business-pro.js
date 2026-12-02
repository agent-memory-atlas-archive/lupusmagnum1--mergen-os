// Mergen Business Hub Pro Extensions:
// Live Meeting Companion (BT WASAPI + Nixy Whisper bar), Customer Kit, Ctrl+K Search,
// Overview Cert Radar & Hot Follow-ups, Samples Tab, Price Tier Classifier,
// Fair/Travel Briefing, Weekly Management Summary, 1-Click WA/Mail, Duplicate Guard, Sync/Backup badge.
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  };
  var activeSlug = function () {
    var sel = $('coSel');
    return (sel && sel.value) || '';
  };
  var activeCompanyName = function () {
    if (lastStateRef && lastStateRef.companyObj && lastStateRef.companyObj.name) return lastStateRef.companyObj.name;
    var sel = $('coSel');
    if (sel && sel.selectedOptions && sel.selectedOptions[0]) return sel.selectedOptions[0].textContent.trim();
    return 'B2B';
  };
  var api = async function (path, opts) {
    var r = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  };
  var toast = function (msg, isErr) {
    var el = $('status');
    if (el) { el.textContent = msg; el.style.color = isErr ? 'var(--rd)' : 'var(--cy)'; }
  };

  var lastStateRef = null;
  var meetingActive = false;

  // ---------- 1. System Health Badge & 1-Click Backup ----------
  async function refreshSysHealth() {
    var badge = $('sysHealthBadge');
    if (!badge) return;
    try {
      var d = await api('/api/business/system/status?company=' + encodeURIComponent(activeSlug()));
      var bStr = d.lastBackup ? d.lastBackup.replace('-manual', '').slice(5) : '—';
      var sStr = d.lastSync ? new Date(d.lastSync).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '—';
      badge.textContent = '⚡ Sync ' + sStr + ' · DB ' + bStr;
      badge.title = 'Son takip_sync: ' + (d.lastSync || '—') + '\nSon DB yedeği: ' + (d.lastBackup || '—');
      updateMeetingUi(d.meeting);
    } catch (_) {}
  }

  function updateMeetingUi(m) {
    var btn = $('btnLiveMeet');
    var bar = $('liveMeetBar');
    if (!btn || !bar) return;
    meetingActive = !!(m && m.isRecording);
    if (meetingActive) {
      btn.className = 'danger';
      btn.textContent = '⏹️ Toplantıyı Bitir';
      var w = m.latestWhisper;
      var wHtml = w
        ? '<span><strong>' + esc(w.title) + '</strong>: ' + esc(w.hint) + '</span>'
        : '<span class="muted">BT WASAPI + Mikrofon dinleniyor · Konuşma tespit edilince Nixy Çentiğinde bilgi fısıldanacak…</span>';
      bar.style.display = 'flex';
      bar.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px;flex:1;flex-wrap:wrap">' +
          '<span class="badge bad">● CANLI TOPLANTI</span>' +
          '<strong>' + esc((m.session && m.session.title) || 'B2B Görüşme') + '</strong>' +
          '<span class="mono muted">(' + ((m.session && m.session.transcriptsCount) || 0) + ' cümle · ' + ((m.session && m.session.whispersCount) || 0) + ' fısıldama)</span>' +
          wHtml +
        '</div>' +
        '<button type="button" class="sm danger" id="btnStopMeetBar">Durdur &amp; Özetle</button>';
      var sb = $('btnStopMeetBar');
      if (sb) sb.onclick = toggleMeeting;
    } else {
      btn.className = 'cy';
      btn.textContent = '🎙️ Toplantı';
      bar.style.display = 'none';
    }
  }

  async function toggleMeeting() {
    var slug = activeSlug();
    try {
      if (!meetingActive) {
        var defaultTitle = activeCompanyName() + ' B2B Görüşme';
        var title = window.prompt('Toplantı başlığı (ör. Müşteri / Proje Adı):', defaultTitle);
        if (title === null) return;
        toast('Canlı Toplantı başlatılıyor (BT WASAPI + Nixy)...');
        await api('/api/business/meeting/start?company=' + encodeURIComponent(slug), {
          method: 'POST',
          body: JSON.stringify({ title: title.trim() || defaultTitle, language: 'auto', startAudio: true }),
        });
        toast('Canlı Toplantı aktif! Karşı taraf + mikrofon dinleniyor.');
        refreshSysHealth();
      } else {
        toast('Toplantı bitiriliyor: tam döküm kaydediliyor, To-Do ve e-posta taslağı hazırlanıyor…');
        var res = await api('/api/business/meeting/stop?company=' + encodeURIComponent(slug), {
          method: 'POST',
          body: JSON.stringify({}),
        });
        var pm = res && res.session && res.session.postMeeting;
        toast('Toplantı kaydedildi! ' + (pm ? ('To-Do: ' + pm.todosAdded + ', Taslak #' + (pm.draftId || '—') + ', Hafıza indekslendi.') : ''));
        refreshSysHealth();
      }
    } catch (e) {
      toast('Toplantı hatası: ' + e.message, true);
    }
  }

  // ---------- 2. Customer Kit Modal ----------
  async function buildCustomerKit() {
    var out = $('kitOut');
    var country = ($('kitCountry') && $('kitCountry').value) || 'SA';
    var lang = ($('kitLang') && $('kitLang').value) || 'en';
    if (!out) return;
    out.innerHTML = '<span class="muted">Hazırlanıyor…</span>';
    try {
      var d = await api('/api/business/customer-kit?company=' + encodeURIComponent(activeSlug()) + '&country=' + encodeURIComponent(country) + '&lang=' + encodeURIComponent(lang));
      var modeBadge = d.mode === 'blocked_full_exclusive'
        ? '<span class="badge bad">🚫 TAM MÜNHASIR (Doğrudan Satış Yok)</span>'
        : (d.mode === 'fire_free'
          ? '<span class="badge warn">⚠️ YANGIN MÜNHASIR — Yangınsız Katalog Seçildi</span>'
          : '<span class="badge ok">✓ TAM KAPSAM (Yangın + Hemşire Çağrı + Acil Aydınlatma)</span>');
      var catHtml = d.catalogUrl
        ? '<a class="badge" href="' + esc(d.catalogUrl) + '" target="_blank" rel="noopener noreferrer" style="border-color:rgba(var(--s-cyan),.55);color:var(--cy)">📄 ' + esc(d.catalogRel) + ' ↗</a>'
        : '<span class="muted">Bu ülke için katalog eklenmez.</span>';
      var certsHtml = (d.validCerts || []).map(function (c) {
        return '<span class="badge">' + esc(c.standard) + (c.number ? ' ' + esc(c.number) : '') + '</span>';
      }).join(' ') || '<span class="muted">Uygun geçerli belge listelenmedi.</span>';
      var waUrl = 'https://wa.me/?text=' + encodeURIComponent(d.introText || '');

      out.innerHTML =
        '<div style="display:flex;flex-direction:column;gap:10px">' +
          '<div>' + modeBadge + '</div>' +
          '<div><div class="lbl">Önerilen Katalog</div><div style="margin-top:4px">' + catHtml + '</div></div>' +
          '<div><div class="lbl">Geçerli Sertifikalar (' + d.validCertsCount + ' · Süresi dolanlar otomatik elendi)</div><div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:4px">' + certsHtml + '</div></div>' +
          '<div><div class="lbl">Hazır Ön Yazı (' + esc(lang.toUpperCase()) + ')</div>' +
            '<textarea id="kitIntroArea" rows="7" style="width:100%;margin-top:4px">' + esc(d.introText || '') + '</textarea>' +
            '<div class="row-actions" style="margin-top:6px">' +
              '<button type="button" class="sm ok" id="kitCopyBtn">📋 Metni Kopyala</button>' +
              '<a class="badge" href="' + esc(waUrl) + '" target="_blank" rel="noopener noreferrer">💬 WhatsApp\'ta Aç ↗</a>' +
            '</div>' +
          '</div>' +
        '</div>';
      var cp = $('kitCopyBtn');
      if (cp) cp.onclick = function () {
        navigator.clipboard.writeText(($('kitIntroArea') && $('kitIntroArea').value) || '');
        toast('Müşteri kiti ön yazısı kopyalandı.');
      };
    } catch (e) {
      out.innerHTML = '<span class="bad">Hata: ' + esc(e.message) + '</span>';
    }
  }

  // ---------- 3. Global Quick Search (Ctrl+K) ----------
  function openCmdK() {
    var back = $('cmdkBack'), inp = $('cmdkInput');
    if (!back || !inp) return;
    back.classList.add('open');
    inp.value = '';
    renderCmdK('');
    setTimeout(function () { inp.focus(); }, 30);
  }

  function renderCmdK(qRaw) {
    var box = $('cmdkResults');
    if (!box) return;
    var q = String(qRaw || '').trim().toLowerCase();
    var c = (lastStateRef && lastStateRef.cache) || {};
    var hits = [];
    (c.accounts || []).forEach(function (a) {
      if (!q || (a.name || '').toLowerCase().includes(q) || (a.country || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'Firma', tab: 'accounts', title: a.name + ' (' + (a.country || '—') + ')', sub: a.status || '' });
      }
    });
    (c.contacts || []).forEach(function (ct) {
      if (!q || (ct.name || '').toLowerCase().includes(q) || (ct.email || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'Kişi', tab: 'accounts', title: ct.name, sub: (ct.email || '') + ' ' + (ct.country || '') });
      }
    });
    (c.deals || []).forEach(function (d) {
      if (!q || (d.title || '').toLowerCase().includes(q) || (d.country || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'Fırsat', tab: 'kanban', title: d.title, sub: d.stage + ' · ' + (d.next_step_date || '') });
      }
    });
    (c.products || []).forEach(function (p) {
      if (!q || (p.sku || '').toLowerCase().includes(q) || (p.name_en || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'SKU', tab: 'catalog', title: p.sku + ' — ' + (p.name_en || ''), sub: 'Katalog s.' + (p.catalog_page || '—') });
      }
    });
    (c.certs || []).forEach(function (ce) {
      if (!q || (ce.standard || '').toLowerCase().includes(q) || (ce.number || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'Belge', tab: 'certs', title: ce.standard + (ce.number ? ' ' + ce.number : ''), sub: ce.valid_to ? ('Son: ' + ce.valid_to) : 'Tarihsiz' });
      }
    });
    (c.markets || []).forEach(function (m) {
      if (!q || (m.country || '').toLowerCase().includes(q) || (m.notes || '').toLowerCase().includes(q)) {
        hits.push({ kind: 'Pazar', tab: 'markets', title: m.country + ' (P' + m.priority + ')', sub: (m.notes || '').slice(0, 80) });
      }
    });

    box.innerHTML = hits.slice(0, 18).map(function (h) {
      return '<button type="button" data-cmdk-tab="' + esc(h.tab) + '" style="justify-content:space-between;width:100%;text-align:left;padding:8px 10px">' +
        '<span><span class="badge mono">' + esc(h.kind) + '</span> <strong>' + esc(h.title) + '</strong></span>' +
        '<span class="muted" style="font-size:11.5px">' + esc(h.sub) + '</span>' +
      '</button>';
    }).join('') || '<div class="muted" style="padding:10px">Eşleşen kayıt bulunamadı.</div>';

    box.querySelectorAll('[data-cmdk-tab]').forEach(function (b) {
      b.onclick = function () {
        $('cmdkBack').classList.remove('open');
        var t = document.querySelector('#tabs [data-tab="' + b.getAttribute('data-cmdk-tab') + '"]');
        if (t) t.click();
      };
    });
  }

  // ---------- 4. Samples Tab ----------
  async function drawSamples(el) {
    el.innerHTML = '<div class="panel"><div class="muted">Numuneler yükleniyor…</div></div>';
    try {
      var res = await api('/api/business/samples?company=' + encodeURIComponent(activeSlug()));
      var samples = res.samples || [];
      var accounts = (lastStateRef && lastStateRef.cache && lastStateRef.cache.accounts) || [];
      var accOpts = '<option value="">Firma seç (opsiyonel)</option>' + accounts.map(function (a) {
        return '<option value="' + a.id + '">' + esc(a.name) + ' (' + esc(a.country || '—') + ')</option>';
      }).join('');
      var todayMs = Date.now();

      var rows = samples.map(function (s) {
        var acc = accounts.find(function (a) { return a.id === s.account_id; });
        var daysSince = s.shipped_date ? Math.floor((todayMs - new Date(s.shipped_date).getTime()) / 86400000) : null;
        var remind = (daysSince != null && daysSince >= 14 && s.status !== 'feedback_received')
          ? ' <span class="badge bad">⏰ ' + daysSince + ' gün — Geri dönüş sor!</span>'
          : (daysSince != null ? ' <span class="muted">(' + daysSince + ' gün önce)</span>' : '');
        return '<tr>' +
          '<td><strong>' + esc((acc && acc.name) || ('Hesap #' + (s.account_id || '—'))) + '</strong></td>' +
          '<td class="mono">' + esc((s.skus || []).join(', ') || '—') + '</td>' +
          '<td>' + esc(s.courier || '—') + ' · <span class="mono">' + esc(s.tracking_no || '—') + '</span></td>' +
          '<td>' + esc(s.shipped_date || '—') + remind + '</td>' +
          '<td><select data-smp-st="' + s.id + '">' +
            ['preparing', 'shipped', 'delivered', 'feedback_received', 'returned'].map(function (st) {
              return '<option value="' + st + '"' + (s.status === st ? ' selected' : '') + '>' + st + '</option>';
            }).join('') +
          '</select></td>' +
          '<td class="muted">' + esc(s.notes || '') + '</td>' +
        '</tr>';
      }).join('');

      el.innerHTML =
        '<div class="panel">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
            '<div class="lbl">📦 Numune (Sample) Takibi · 14 Gün Geri Dönüş Radarı (' + samples.length + ')</div>' +
            '<button type="button" class="ok sm" id="btnNewSample">+ Yeni Numune</button>' +
          '</div>' +
          '<form id="formNewSample" class="card" style="display:none;margin-bottom:10px">' +
            '<div class="row-actions">' +
              '<select id="smpAcc">' + accOpts + '</select>' +
              '<input id="smpSkus" placeholder="SKU\'lar (ör. AL0408-E-IP, I-1001)" style="width:210px">' +
              '<input id="smpCourier" placeholder="Kargo (DHL/FedEx)" style="width:130px">' +
              '<input id="smpTrack" placeholder="Takip No" style="width:150px">' +
              '<input id="smpDate" type="date" value="' + new Date().toISOString().slice(0, 10) + '">' +
              '<input id="smpNotes" placeholder="Not" style="flex:1">' +
              '<button type="submit" class="ok sm">Kaydet</button>' +
            '</div>' +
          '</form>' +
          (rows
            ? '<table><thead><tr><th>Firma</th><th>SKU\'lar</th><th>Kargo / Takip</th><th>Gönderim</th><th>Durum</th><th>Not</th></tr></thead><tbody>' + rows + '</tbody></table>'
            : '<p class="muted">Henüz kayıtlı numune gönderimi yok. "+ Yeni Numune" ile ekleyebilirsiniz.</p>') +
        '</div>';

      if ($('btnNewSample') && $('formNewSample')) {
        $('btnNewSample').onclick = function () {
          var f = $('formNewSample');
          f.style.display = f.style.display === 'none' ? 'block' : 'none';
        };
        $('formNewSample').onsubmit = async function (e) {
          e.preventDefault();
          var skus = ($('smpSkus').value || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
          await api('/api/business/samples?company=' + encodeURIComponent(activeSlug()), {
            method: 'POST',
            body: JSON.stringify({
              account_id: Number($('smpAcc').value || 0) || undefined,
              skus: skus,
              courier: $('smpCourier').value.trim(),
              tracking_no: $('smpTrack').value.trim(),
              shipped_date: $('smpDate').value,
              notes: $('smpNotes').value.trim(),
              status: 'shipped',
            }),
          });
          toast('Numune kaydı eklendi.');
          drawSamples(el);
        };
      }
      el.querySelectorAll('[data-smp-st]').forEach(function (sel) {
        sel.onchange = async function () {
          await api('/api/business/samples/' + sel.getAttribute('data-smp-st'), {
            method: 'PATCH',
            body: JSON.stringify({ status: sel.value }),
          });
          toast('Numune durumu güncellendi.');
        };
      });
    } catch (e) {
      el.innerHTML = '<div class="panel bad">Numune listesi yüklenemedi: ' + esc(e.message) + '</div>';
    }
  }

  // ---------- 5. Tab Post-Render Enhancements ----------
  function afterRender(tab, el, state) {
    lastStateRef = state;
    if (!el) return;

    // 5a. Overview: Inject Hot Follow-ups & Certificate Expiry Radar at TOP
    if (tab === 'overview') {
      if (!el.querySelector('#bizProTopRow')) {
        var todayIso = new Date().toISOString().slice(0, 10);
        var in90 = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
        var certs = (state.cache && state.cache.certs) || [];
        var alertCerts = certs.filter(function (c) { return c.valid_to && String(c.valid_to) <= in90; });
        var certListHtml = alertCerts.slice(0, 6).map(function (c) {
          var isExp = String(c.valid_to) < todayIso;
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid var(--ln);font-size:12.5px">' +
            '<span><strong>' + esc(c.standard) + '</strong> ' + esc(c.number || '') + '</span>' +
            '<span class="badge ' + (isExp ? 'bad' : 'warn') + '">' + esc(c.valid_to) + (isExp ? ' · Süresi Doldu' : ' · Acil Yenile') + '</span>' +
          '</div>';
        }).join('') || '<div class="muted">90 gün içinde yenileme gereken belge yok.</div>';

        var deals = (state.cache && state.cache.deals) || [];
        var hotDeals = deals.filter(function (d) { return d.stage !== 'won' && d.stage !== 'lost'; }).slice(0, 5);
        var hotHtml = hotDeals.map(function (d) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--ln);font-size:12.5px">' +
            '<div><strong>' + esc(d.title) + '</strong><div class="muted" style="font-size:11.5px">' + esc(d.next_step || 'Takip bekliyor') + '</div></div>' +
            '<span class="badge mono">' + esc(d.next_step_date || d.stage) + '</span>' +
          '</div>';
        }).join('') || '<div class="muted">Açık fırsat yok.</div>';

        var wrap = document.createElement('div');
        wrap.id = 'bizProTopRow';
        wrap.className = 'grid12';
        wrap.innerHTML =
          '<div class="panel c6">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
              '<div class="lbl">🔥 Sıcak Takipler &amp; Aktif Fırsatlar (' + hotDeals.length + ')</div>' +
              '<button type="button" class="sm cy" id="proOpenKit">📦 Müşteri Kiti</button>' +
            '</div>' +
            hotHtml +
          '</div>' +
          '<div class="panel c6">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
              '<div class="lbl">📜 Sertifika Bitiş Radarı (' + alertCerts.length + ' uyarı)</div>' +
              '<a class="badge" href="/api/business/reports/weekly-management?company=' + encodeURIComponent(activeSlug()) + '" target="_blank" rel="noopener noreferrer">📊 Yönetim Özeti ↗</a>' +
            '</div>' +
            certListHtml +
          '</div>';
        el.insertBefore(wrap, el.firstChild);
        var pk = $('proOpenKit');
        if (pk) pk.onclick = function () { $('kitBack').classList.add('open'); buildCustomerKit(); };
      }
    }

    // 5b. Accounts / Contacts: 1-Click WA/Mail + Duplicate Guard
    if (tab === 'accounts') {
      var accForm = $('formNewAccount');
      if (accForm && !accForm.dataset.dupBound) {
        accForm.dataset.dupBound = '1';
        accForm.addEventListener('submit', function (e) {
          var nm = ($('accName') && $('accName').value || '').trim().toLowerCase();
          var dup = ((state.cache && state.cache.accounts) || []).find(function (a) { return (a.name || '').toLowerCase() === nm; });
          if (dup && !window.confirm('⚠️ "' + dup.name + '" (' + dup.country + ') zaten kayıtlı! Yine de devam edilsin mi?')) {
            e.preventDefault(); e.stopImmediatePropagation();
          }
        }, true);
      }
      // Inject WA/Mail buttons on Contact rows
      var contacts = (state.cache && state.cache.contacts) || [];
      el.querySelectorAll('table tbody tr').forEach(function (tr) {
        if (tr.dataset.waBound) return;
        tr.dataset.waBound = '1';
        var strong = tr.querySelector('td strong');
        if (!strong) return;
        var ct = contacts.find(function (x) { return x.name === strong.textContent.trim(); });
        if (!ct) return;
        var actTd = tr.lastElementChild;
        if (!actTd) return;
        if (ct.email) {
          var ml = document.createElement('a');
          ml.className = 'badge';
          var coObj = lastStateRef && lastStateRef.companyObj;
          var subj = coObj ? (coObj.name + (coObj.tagline ? ' — ' + coObj.tagline : '')) : 'Business Inquiry';
          ml.href = 'mailto:' + encodeURIComponent(ct.email) + '?subject=' + encodeURIComponent(subj);
          ml.textContent = '✉️ Mail';
          actTd.appendChild(document.createTextNode(' '));
          actTd.appendChild(ml);
        }
        if (ct.phone) {
          var digits = String(ct.phone).replace(/[^\d]/g, '');
          if (digits.length >= 8) {
            var wa = document.createElement('a');
            wa.className = 'badge ok';
            wa.target = '_blank';
            wa.rel = 'noopener noreferrer';
            wa.href = 'https://wa.me/' + digits;
            wa.textContent = '💬 WA';
            actTd.appendChild(document.createTextNode(' '));
            actTd.appendChild(wa);
          }
        }
      });
    }

    // 5c. Prices: Add 1-Click Project vs Distributor Tier Classifier & Badges
    if (tab === 'prices') {
      if (!el.querySelector('#proPriceTierBar')) {
        var prices = (state.cache && state.cache.prices) || [];
        var projC = prices.filter(function (p) { return String(p.tier || 'project') !== 'distributor'; }).length;
        var distC = prices.filter(function (p) { return String(p.tier || '') === 'distributor'; }).length;
        var bar = document.createElement('div');
        bar.id = 'proPriceTierBar';
        bar.className = 'card';
        bar.style.cssText = 'margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;border-color:rgba(var(--s-cyan),.45)';
        bar.innerHTML =
          '<div><strong>🔒 Fiyat Katmanı Kilidi:</strong> <span class="badge ok">Project: ' + projC + '</span> <span class="badge bad">Distributor (Tekliflerde Gizli): ' + distC + '</span> <span class="muted">Dış tekliflerde yalnızca Project Price görünür.</span></div>' +
          '<button type="button" class="sm ok" id="btnClassifyTiers">⚡ Project / Distributor Ayır &amp; Project\'i Doğrula</button>';
        el.insertBefore(bar, el.firstChild);
        var bct = $('btnClassifyTiers');
        if (bct) bct.onclick = async function () {
          try {
            var r = await api('/api/business/prices/classify-tiers?company=' + encodeURIComponent(activeSlug()), { method: 'POST', body: '{}' });
            toast('Katmanlar ayrıldı: Project=' + r.projectCount + ' (doğrulandı), Distributor=' + r.distributorCount + ' (kilitlendi). Yenileniyor…');
            setTimeout(function () { location.reload(); }, 700);
          } catch (e) { toast('Hata: ' + e.message, true); }
        };
      }
    }

    // 5d. Markets & Fairs: Inject Travel / Fair Briefing Card
    if (tab === 'markets') {
      if (!el.querySelector('#proFairBrief')) {
        var markets = (state.cache && state.cache.markets) || [];
        var mOpts = markets.map(function (m) { return '<option value="' + esc(m.country) + '">' + esc(m.country) + ' (P' + m.priority + ')</option>'; }).join('');
        var card = document.createElement('div');
        card.id = 'proFairBrief';
        card.className = 'panel';
        card.style.marginBottom = '11px';
        card.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
            '<div class="lbl">✈️ Fuar &amp; Seyahat Hazırlık Brifingi (Ülke Bazlı Tek Sayfa Özet)</div>' +
            '<div class="row-actions">' +
              '<select id="fairCountrySel">' + mOpts + '</select>' +
              '<button type="button" class="sm cy" id="btnBuildFairBrief">Brifing Oluştur</button>' +
            '</div>' +
          '</div>' +
          '<div id="fairBriefOut" class="hint" style="margin-top:8px">Ülke seçip "Brifing Oluştur"a tıklayın (münhasırlık + aktif hesaplar + açık fırsatlar).</div>';
        el.insertBefore(card, el.firstChild);
        var bfb = $('btnBuildFairBrief');
        if (bfb) bfb.onclick = function () {
          var cc = ($('fairCountrySel') && $('fairCountrySel').value) || '';
          var mkt = markets.find(function (x) { return x.country === cc; }) || {};
          var accs = ((state.cache && state.cache.accounts) || []).filter(function (a) { return a.country === cc; });
          var dls = ((state.cache && state.cache.deals) || []).filter(function (d) { return d.country === cc; });
          var out = $('fairBriefOut');
          if (!out) return;
          out.innerHTML =
            '<div class="card" style="margin-top:6px">' +
              '<strong>' + esc(cc) + ' Bölge Brifingi</strong> · <span class="badge">' + esc(mkt.status || 'active') + '</span>' +
              '<div style="margin:6px 0">' + esc(mkt.notes || 'Not yok') + '</div>' +
              '<div><strong>Aktif Hesaplar (' + accs.length + '):</strong> ' + (accs.map(function (a) { return esc(a.name); }).join(', ') || 'Yok') + '</div>' +
              '<div><strong>Açık Fırsatlar (' + dls.length + '):</strong> ' + (dls.map(function (d) { return esc(d.title + ' [' + d.stage + ']'); }).join(' | ') || 'Yok') + '</div>' +
            '</div>';
        };
      }
    }

    // 5e. Reports: Inject Clean Management Weekly Summary Card
    if (tab === 'reports') {
      if (!el.querySelector('#proMgmtReport')) {
        var rc = document.createElement('div');
        rc.id = 'proMgmtReport';
        rc.className = 'panel';
        rc.style.cssText = 'margin-bottom:11px;border-color:rgba(var(--s-green),.48);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px';
        rc.innerHTML =
          '<div><div class="lbl">📊 Yönetime Hazır Rapor (İç Notlar &amp; Dosya Yolları Filtrelenmiş)</div><div class="muted" style="margin-top:4px">Aktif fırsatlar, belge yenileme takvimi ve özet metrikler — doğrudan PDF yazdırıp yönetime gönderebilirsiniz.</div></div>' +
          '<a class="badge ok" style="padding:8px 14px;font-size:12.5px" href="/api/business/reports/weekly-management?company=' + encodeURIComponent(activeSlug()) + '" target="_blank" rel="noopener noreferrer">📄 Haftalık İhracat Özeti Aç ↗</a>';
        el.insertBefore(rc, el.firstChild);
      }
    }
  }

  // ---------- 6. Wire Global Controls ----------
  function initPro() {
    if ($('btnLiveMeet')) $('btnLiveMeet').onclick = toggleMeeting;
    if ($('btnCustKit')) $('btnCustKit').onclick = function () { $('kitBack').classList.add('open'); buildCustomerKit(); };
    if ($('kitClose')) $('kitClose').onclick = function () { $('kitBack').classList.remove('open'); };
    if ($('kitBack')) $('kitBack').onclick = function (e) { if (e.target === $('kitBack')) $('kitBack').classList.remove('open'); };
    if ($('kitBuildBtn')) $('kitBuildBtn').onclick = buildCustomerKit;

    if ($('btnQuickBackup')) {
      $('btnQuickBackup').onclick = async function () {
        toast('Mergen veritabanı yedeği alınıyor…');
        try {
          var r = await api('/api/business/system/backup', { method: 'POST', body: '{}' });
          toast('DB yedeği tamamlandı: ' + ((r.backup && r.backup.dir) || 'OK'));
          refreshSysHealth();
        } catch (e) { toast('Yedek hatası: ' + e.message, true); }
      };
    }
    if ($('sysHealthBadge')) $('sysHealthBadge').onclick = refreshSysHealth;

    if ($('cmdkClose')) $('cmdkClose').onclick = function () { $('cmdkBack').classList.remove('open'); };
    if ($('cmdkBack')) $('cmdkBack').onclick = function (e) { if (e.target === $('cmdkBack')) $('cmdkBack').classList.remove('open'); };
    if ($('cmdkInput')) $('cmdkInput').oninput = function () { renderCmdK($('cmdkInput').value); };

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCmdK();
      } else if (e.key === 'Escape') {
        if ($('cmdkBack')) $('cmdkBack').classList.remove('open');
        if ($('kitBack')) $('kitBack').classList.remove('open');
      }
    });

    refreshSysHealth();
    setInterval(refreshSysHealth, 5000);
  }

  window.BizPro = { drawSamples: drawSamples, afterRender: afterRender, openCmdK: openCmdK };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPro);
  else initPro();
})();
