// Mergen OS - Masami Topla (Desk & Downloads Organizer) HUD Kart Bileseni (hud-declutter/1)
// Masaustu ve Indirilenler klasorlerindeki daginik dosyalari kategorilerine (Belgeler, Gorseller,
// Videolar, Ses, Arsivler, Kurulumlar, Kod Dosyalari) gore onizler ve tek tikla plan_run ile onaylatir.
(function (root) {
  'use strict';

  var ICONS = {
    'Belgeler': '📄',
    'Görseller': '🖼️',
    'Videolar': '🎬',
    'Ses': '🎵',
    'Arşivler': '📦',
    'Kurulumlar': '⚙️',
    'Kod Dosyaları': '💻',
    'Diğer': '📁'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  async function fetchPreview(target, minAgeDays) {
    target = target || 'all';
    minAgeDays = minAgeDays !== undefined ? minAgeDays : 0;
    try {
      var res = await fetch('/api/operator/declutter/preview?target=' + encodeURIComponent(target) + '&minAgeDays=' + minAgeDays);
      if (!res.ok) throw new Error('Sunucu hatası: ' + res.status);
      return await res.json();
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function runPlan(plan) {
    if (!plan || !plan.steps || !plan.steps.length) {
      return { ok: false, error: 'Çalıştırılacak plan adımı yok' };
    }
    try {
      var res = await fetch('/api/operator/declutter/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: plan })
      });
      return await res.json();
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function undoLast() {
    try {
      var res = await fetch('/api/timeline/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      return await res.json();
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function renderCard(data, container) {
    if (!container) return;
    if (!data || !data.ok) {
      container.innerHTML = '<div style="color:#ff3056;padding:12px">Önizleme yüklenemedi: ' + esc((data && data.error) || 'Hata') + '</div>';
      return;
    }

    var total = data.loose || 0;
    var groups = data.groups || {};
    var items = data.items || [];
    var plan = data.plan;

    var html = '<div class="declutter-card" style="background:rgba(12,15,22,0.85);border:1px solid rgba(40,217,236,0.25);border-radius:12px;padding:16px;color:#e8ecf2;font-family:Inter,sans-serif;box-shadow:0 8px 32px rgba(0,0,0,0.4);backdrop-filter:blur(12px)">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">';
    html += '  <div style="display:flex;align-items:center;gap:8px">';
    html += '    <span style="font-size:20px">🧹</span>';
    html += '    <b style="font-size:15px;color:#28d9ec">Masamı Topla</b>';
    html += '    <span style="font-size:12px;color:#8a93a3">(' + esc(data.folder || 'Masaüstü & İndirilenler') + ')</span>';
    html += '  </div>';
    html += '  <span style="background:rgba(40,217,236,0.15);color:#28d9ec;padding:2px 8px;border-radius:10px;font-size:12px;font-weight:600">' + Number(total) + ' dosya</span>';
    html += '</div>';

    // Kategori Rozetleri
    html += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">';
    var groupKeys = Object.keys(groups);
    if (!groupKeys.length) {
      html += '<span style="color:#8a93a3;font-size:13px">Düzenlenecek dağınık dosya bulunmuyor. Tertemiz! ✨</span>';
    } else {
      groupKeys.forEach(function (k) {
        var icon = ICONS[k] || '📁';
        html += '<span style="display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);padding:4px 9px;border-radius:8px;font-size:12px">';
        html += icon + ' <b>' + esc(k) + ':</b> ' + esc(groups[k]);
        html += '</span>';
      });
    }
    html += '</div>';

    // Dosya Tasima Diff Tablosu
    if (items.length) {
      html += '<div style="max-height:180px;overflow-y:auto;border:1px solid rgba(255,255,255,0.08);border-radius:8px;background:rgba(0,0,0,0.3);margin-bottom:14px;padding:6px 10px;font-size:12px;line-height:1.7">';
      items.slice(0, 12).forEach(function (it) {
        var icon = ICONS[it.group] || '📁';
        html += '<div style="display:flex;align-items:center;justify-content:space-between;padding:3px 0;border-bottom:1px solid rgba(255,255,255,0.04)">';
        html += '  <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55%" title="' + esc(it.name) + '">' + icon + ' ' + esc(it.name) + '</span>';
        html += '  <span style="color:#8a93a3;display:inline-flex;align-items:center;gap:4px">→ <span style="color:#35e0a1">' + esc(it.group) + '/</span></span>';
        html += '</div>';
      });
      if (items.length > 12) {
        html += '<div style="color:#8a93a3;text-align:center;padding:4px;font-size:11px">… ve ' + (items.length - 12) + ' dosya daha</div>';
      }
      html += '</div>';
    }

    // Eylemler
    html += '<div style="display:flex;justify-content:flex-end;gap:8px;align-items:center">';
    html += '  <button id="btnDeclutterUndo" style="background:transparent;border:1px solid rgba(255,255,255,0.2);color:#c1c7d0;padding:6px 14px;border-radius:6px;font-size:12px;cursor:pointer;transition:all 0.15s ease">↩ Geri Al</button>';
    if (plan && plan.steps && plan.steps.length) {
      html += '  <button id="btnDeclutterRun" style="background:linear-gradient(135deg,#28d9ec,#0099cc);border:none;color:#05070a;font-weight:600;padding:6px 16px;border-radius:6px;font-size:12px;cursor:pointer;box-shadow:0 0 10px rgba(40,217,236,0.3);transition:all 0.15s ease">⚡ Düzenle (' + plan.steps.length + ' dosya)</button>';
    }
    html += '</div>';
    html += '</div>';

    container.innerHTML = html;

    var btnRun = container.querySelector('#btnDeclutterRun');
    if (btnRun) {
      btnRun.onclick = async function () {
        btnRun.disabled = true;
        btnRun.innerText = 'Taşınıyor…';
        var r = await runPlan(plan);
        if (r.ok) {
          if (root.toast) root.toast('✨ ' + (r.moved || plan.steps.length) + ' dosya düzenlendi!');
          renderCard(await fetchPreview(), container);
        } else {
          if (root.MergenDialog) root.MergenDialog.alert('Hata: ' + (r.error || 'İşlem tamamlanamadı'));
          btnRun.disabled = false;
          btnRun.innerText = '⚡ Düzenle (' + plan.steps.length + ' dosya)';
        }
      };
    }

    var btnUndo = container.querySelector('#btnDeclutterUndo');
    if (btnUndo) {
      btnUndo.onclick = async function () {
        btnUndo.disabled = true;
        btnUndo.innerText = 'Geri alınıyor…';
        var r = await undoLast();
        if (r.undone) {
          if (root.toast) root.toast('↩ Geri alındı: ' + (r.what || 'Son işlem'));
          renderCard(await fetchPreview(), container);
        } else {
          if (root.MergenDialog) root.MergenDialog.alert(r.note || 'Geri alınabilir işlem yok.');
          btnUndo.disabled = false;
          btnUndo.innerText = '↩ Geri Al';
        }
      };
    }
  }

  var api = {
    fetchPreview: fetchPreview,
    runPlan: runPlan,
    undoLast: undoLast,
    renderCard: renderCard,
    ICONS: ICONS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MergenDeclutter = api;
    if (typeof document !== 'undefined') {
      document.addEventListener('DOMContentLoaded', function () {
        var el = document.getElementById('declutterBox');
        if (el) {
          fetchPreview().then(function (data) { renderCard(data, el); });
        }
      });
    }
  }
})(typeof window !== 'undefined' ? window : this);
