// Mergen OS - J6: Salt-okunur workflow akis gorunumu (runDetail -> adim semasi).
// Kutuphanesiz HTML/CSS, yalniz tema belirtecleri; duzenlenebilir tuval veya mutasyon YOKTUR.
// Tarayicida window.MergenFlowView, Node testlerinde module.exports.
(function (root) {
  'use strict';

  var STATE_LABELS = {
    ok: 'tamam',
    failed: 'hata',
    waiting: 'onay bekliyor',
    'not run': 'çalışmadı',
    skipped: 'atlandı',
    interrupted: 'yarıda kaldı',
    running: 'çalışıyor',
  };

  var TYPE_LABELS = {
    tool: 'araç',
    ai: 'AI adımı',
    approve: 'onay durağı',
    stop: 'erken bitiş',
  };

  var STYLE_CSS = [
    '.mfv-wrap{margin:10px 0;padding:10px 12px;border:1px solid rgba(var(--s-ink),.12);border-radius:12px;background:rgba(var(--s-ink),.02)}',
    '.mfv-head{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-bottom:10px;font-size:13px}',
    '.mfv-track{display:flex;flex-wrap:wrap;align-items:stretch;gap:8px}',
    '.mfv-node{min-width:155px;max-width:230px;flex:1 1 165px;border:1px solid rgba(var(--s-ink),.14);border-radius:10px;padding:8px 10px;background:rgb(var(--s-surf-0c0f16));display:flex;flex-direction:column;gap:4px}',
    '.mfv-node.mfv-ok{border-color:rgba(var(--s-green),.45)}',
    '.mfv-node.mfv-failed{border-color:rgba(var(--s-red),.5)}',
    '.mfv-node.mfv-waiting,.mfv-node.mfv-interrupted{border-color:rgba(var(--s-amber),.5)}',
    '.mfv-node.mfv-trigger{border-color:rgba(var(--s-cyan),.45)}',
    '.mfv-arrow{display:flex;align-items:center;color:rgb(var(--s-mute-8e97a6));font-size:15px;user-select:none}',
    '.mfv-top{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11px;font-family:ui-monospace,Consolas,monospace}',
    '.mfv-id{font-weight:600;font-size:13px;color:rgb(var(--s-text-e9edf3));overflow-wrap:anywhere}',
    '.mfv-meta{font-size:11.5px;color:rgb(var(--s-mute-8e97a6));overflow-wrap:anywhere}',
    '.mfv-out{margin-top:4px;font-size:11.5px}',
    '.mfv-out pre{white-space:pre-wrap;margin:4px 0 0;padding:6px;border-radius:6px;border:1px solid rgba(var(--s-ink),.1);max-height:140px;overflow:auto;font-size:11px;font-family:ui-monospace,Consolas,monospace}',
  ].join('\n');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function injectStyle(doc) {
    var d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.head || d.getElementById('mfv-style')) return;
    var el = d.createElement('style');
    el.id = 'mfv-style';
    el.textContent = STYLE_CSS;
    d.head.appendChild(el);
  }

  function stateClass(st) {
    if (st === 'ok') return 'ok';
    if (st === 'failed') return 'failed';
    if (st === 'waiting' || st === 'interrupted') return st;
    return 'idle';
  }

  function badgeClass(st) {
    if (st === 'ok') return 'ok';
    if (st === 'failed') return 'bad';
    if (st === 'waiting' || st === 'interrupted') return 'warn';
    return '';
  }

  function render(detail) {
    if (!detail || !Array.isArray(detail.steps)) return '';
    injectStyle();

    var trigKind = (detail.trigger && detail.trigger.kind) ? detail.trigger.kind : 'elle';
    var trigTitle = (detail.trigger && detail.trigger.title) ? detail.trigger.title : '';
    var parts = [];

    parts.push(
      '<div class="mfv-node mfv-trigger" data-mfv-node="trigger">' +
        '<div class="mfv-top"><span>TETİKLEYİCİ</span><span class="st">' + esc(trigKind) + '</span></div>' +
        '<div class="mfv-id">' + esc(detail.title || 'Workflow') + '</div>' +
        (trigTitle ? '<div class="mfv-meta">' + esc(trigTitle) + '</div>' : '') +
      '</div>'
    );

    for (var i = 0; i < detail.steps.length; i++) {
      var x = detail.steps[i] || {};
      var st = String(x.state || 'not run');
      var stLabel = STATE_LABELS[st] || st;
      var typeLabel = x.type === 'tool' ? (x.tool || TYPE_LABELS.tool) : (TYPE_LABELS[x.type] || String(x.type || 'adım'));

      parts.push('<div class="mfv-arrow" aria-hidden="true">→</div>');
      parts.push(
        '<div class="mfv-node mfv-' + stateClass(st) + '" data-mfv-step="' + esc(x.n != null ? x.n : (i + 1)) + '">' +
          '<div class="mfv-top">' +
            '<span>#' + esc(x.n != null ? x.n : (i + 1)) + '</span>' +
            '<span class="st ' + badgeClass(st) + '">' + esc(stLabel) + '</span>' +
          '</div>' +
          '<div class="mfv-id">' + esc(x.id || ('adım-' + (i + 1))) + '</div>' +
          '<div class="mfv-meta">' + esc(typeLabel) + (x.when ? ' · eğer ' + esc(x.when) : '') + '</div>' +
          (x.note ? '<div class="mfv-meta">' + esc(x.note) + '</div>' : '') +
          (x.output ? '<details class="mfv-out"><summary>Çıktı</summary><pre>' + esc(x.output) + '</pre></details>' : '') +
        '</div>'
      );
    }

    var flags = [];
    if (detail.tainted) flags.push('<span class="st warn">dış içerik</span>');
    if (detail.changed) flags.push('<span class="st warn">tanım sonradan değişti</span>');

    return (
      '<section class="mfv-wrap" aria-label="Workflow akış şeması">' +
        '<div class="mfv-head">' +
          '<b>Akış şeması (salt-okunur)</b>' +
          flags.join(' ') +
        '</div>' +
        '<div class="mfv-track">' + parts.join('') + '</div>' +
      '</section>'
    );
  }

  var api = { STATE_LABELS: STATE_LABELS, TYPE_LABELS: TYPE_LABELS, STYLE_CSS: STYLE_CSS, render: render, injectStyle: injectStyle };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MergenFlowView = api;
})(typeof window !== 'undefined' ? window : null);
