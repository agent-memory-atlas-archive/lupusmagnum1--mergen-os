// Mergen OS - Business Komuta Merkezi: Kutuphanesiz SVG grafik bilesenleri (G5-2).
// Yalniz hud-theme.css belirtecleri (var(--s-...)); sabit hex renk YOK.
// Her grafigin altinda ayni verinin erisilebilir metin (.chart-cap) karsiligi uretilir.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function safeNum(v) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  // 1. Outreach / Stage Funnel
  function funnel(rows, opts) {
    opts = opts || {};
    var list = Array.isArray(rows) && rows.length ? rows : [
      { label: 'INVITED', count: 0, pct: null },
      { label: 'ACCEPTED', count: 0, pct: null },
      { label: 'REPLIED', count: 0, pct: null },
      { label: 'QUALIFIED', count: 0, pct: null },
    ];
    var max = 0;
    for (var i = 0; i < list.length; i++) {
      var c = safeNum(list[i].count);
      if (c > max) max = c;
    }
    var rowH = 34;
    var h = Math.max(80, list.length * rowH + 14);
    var barMaxW = 248;
    var svgRows = [];
    var capParts = [];

    for (var j = 0; j < list.length; j++) {
      var item = list[j] || {};
      var cnt = safeNum(item.count);
      var lbl = String(item.label || ('AŞAMA ' + (j + 1)));
      var isPeak = max > 0 && cnt === max;
      var w = max > 0 ? Math.max(12, Math.round((cnt / max) * barMaxW)) : 12;
      var y = 10 + j * rowH;
      var fillAlpha = isPeak ? '0.68' : (0.48 - Math.min(0.18, j * 0.04)).toFixed(2);
      var pctNum = item.pct != null && Number.isFinite(Number(item.pct)) ? Math.round(Number(item.pct)) : null;
      var pctStr = j === 0 ? (cnt > 0 ? '100%' : '—') : (pctNum != null ? ('→' + pctNum + '%') : '—');

      svgRows.push(
        '<text x="0" y="' + (y + 15) + '" fill="rgb(var(--s-mute-8e97a6))"' + (isPeak ? ' font-weight="700"' : '') + '>' + esc(lbl) + '</text>' +
        '<rect x="92" y="' + y + '" width="' + w + '" height="20" rx="4" fill="rgba(var(--s-cyan),' + fillAlpha + ')" stroke="rgb(var(--s-cyan))" stroke-width="1.2"/>' +
        '<text x="394" y="' + (y + 15) + '" text-anchor="end"' + (isPeak ? ' font-weight="700"' : '') + '>' + cnt + '</text>' +
        '<text x="464" y="' + (y + 15) + '" text-anchor="end" class="cy-pct" fill="rgb(var(--s-text-e9edf3))">' + esc(pctStr) + '</text>'
      );
      capParts.push(lbl + ' ' + cnt + (pctNum != null && j > 0 ? ' (' + pctNum + '%)' : ''));
    }

    var aria = opts.ariaLabel || 'Outreach funnel chart';
    return (
      '<div class="chart-box">' +
        '<svg viewBox="0 0 470 ' + h + '" role="img" aria-label="' + esc(aria) + '">' +
          '<g font-family="ui-monospace,Consolas,monospace" font-size="11.5" fill="currentColor">' +
            svgRows.join('') +
          '</g>' +
        '</svg>' +
      '</div>' +
      '<div class="chart-cap mono">' + esc(capParts.join(' → ')) + '</div>'
    );
  }

  // 2. Yatay Cubuk (Ulke Dagilimi)
  function hbar(items, opts) {
    opts = opts || {};
    var list = Array.isArray(items) && items.length ? items.slice(0, 8) : [{ label: '—', count: 0 }];
    var max = 0;
    for (var i = 0; i < list.length; i++) {
      var c = safeNum(list[i].count);
      if (c > max) max = c;
    }
    var rowH = 30;
    var h = Math.max(70, list.length * rowH + 12);
    var barMaxW = 220;
    var svgRows = [];
    var capParts = [];

    for (var j = 0; j < list.length; j++) {
      var it = list[j] || {};
      var cnt = safeNum(it.count);
      var lbl = String(it.label || it.country || '—');
      var isPeak = max > 0 && cnt === max;
      var w = max > 0 ? Math.max(10, Math.round((cnt / max) * barMaxW)) : 10;
      var y = 8 + j * rowH;
      var fillAlpha = isPeak ? '0.68' : (0.46 - Math.min(0.16, j * 0.04)).toFixed(2);

      svgRows.push(
        '<text x="0" y="' + (y + 14) + '"' + (isPeak ? ' font-weight="700"' : '') + '>' + esc(lbl) + '</text>' +
        '<rect x="44" y="' + y + '" width="' + w + '" height="17" rx="4" fill="rgba(var(--s-cyan),' + fillAlpha + ')" stroke="rgb(var(--s-cyan))" stroke-width="1.2"/>' +
        '<text x="' + (54 + w) + '" y="' + (y + 14) + '"' + (isPeak ? ' font-weight="700"' : '') + '>' + cnt + '</text>'
      );
      capParts.push(lbl + ' ' + cnt + (isPeak ? ' (highest)' : ''));
    }

    var aria = opts.ariaLabel || 'Country distribution bar chart';
    return (
      '<div class="chart-box">' +
        '<svg viewBox="0 0 330 ' + h + '" role="img" aria-label="' + esc(aria) + '">' +
          '<g font-family="ui-monospace,Consolas,monospace" font-size="11" fill="currentColor">' +
            svgRows.join('') +
          '</g>' +
        '</svg>' +
      '</div>' +
      '<div class="chart-cap mono">' + esc(capParts.join(' · ')) + '</div>'
    );
  }

  // 3. Son 8 Hafta Sparkline / Cubuk
  function sparkline(series, opts) {
    opts = opts || {};
    var raw = Array.isArray(series) && series.length ? series.slice(-8) : [];
    while (raw.length < 8) {
      raw.unshift({ label: 'W' + (8 - raw.length), count: 0 });
    }
    var max = 0;
    for (var i = 0; i < raw.length; i++) {
      var v = safeNum(raw[i].count != null ? raw[i].count : raw[i].total);
      if (v > max) max = v;
    }
    var topVal = max > 0 ? Math.ceil(max / 5) * 5 : 10;
    var plotTop = 18;
    var plotBottom = 120;
    var plotH = plotBottom - plotTop;
    var pts = [];
    var circles = [];
    var labels = [];
    var capParts = [];

    for (var j = 0; j < raw.length; j++) {
      var item = raw[j] || {};
      var cnt = safeNum(item.count != null ? item.count : item.total);
      var lbl = String(item.label || ('W' + (j + 1)));
      var x = 32 + j * 32;
      var ratio = topVal > 0 ? (cnt / topVal) : 0;
      var y = Math.round(plotBottom - ratio * plotH);
      var isPeak = max > 0 && cnt === max;
      pts.push(x + ',' + y);
      if (isPeak) {
        circles.push('<circle cx="' + x + '" cy="' + y + '" r="7" fill="rgba(var(--s-cyan),.26)"/>');
      }
      circles.push('<circle cx="' + x + '" cy="' + y + '" r="' + (isPeak ? 4 : 3) + '"/>');
      labels.push('<text x="' + x + '" y="142">' + esc(lbl) + '</text>');
      capParts.push(lbl + ': ' + cnt);
    }

    var midVal = Math.round(topVal / 2);
    var aria = opts.ariaLabel || 'Last 8 weeks activity chart';
    return (
      '<div class="chart-box">' +
        '<svg viewBox="0 0 280 154" role="img" aria-label="' + esc(aria) + '">' +
          '<g stroke="rgba(var(--s-ink),.10)" stroke-width="1">' +
            '<line x1="22" y1="18" x2="266" y2="18"/>' +
            '<line x1="22" y1="69" x2="266" y2="69"/>' +
            '<line x1="22" y1="120" x2="266" y2="120"/>' +
          '</g>' +
          '<g font-family="ui-monospace,Consolas,monospace" font-size="9.5" fill="rgb(var(--s-mute-8e97a6))">' +
            '<text x="2" y="21">' + topVal + '</text>' +
            '<text x="2" y="72">' + midVal + '</text>' +
            '<text x="6" y="123">0</text>' +
          '</g>' +
          '<polyline fill="none" stroke="rgb(var(--s-cyan))" stroke-width="2.2" points="' + pts.join(' ') + '"/>' +
          '<g fill="rgb(var(--s-cyan))">' + circles.join('') + '</g>' +
          '<g font-family="ui-monospace,Consolas,monospace" font-size="9.5" fill="rgb(var(--s-mute-8e97a6))" text-anchor="middle">' +
            labels.join('') +
          '</g>' +
        '</svg>' +
      '</div>' +
      '<div class="chart-cap mono">' + esc(capParts.join(' · ')) + '</div>'
    );
  }

  var api = { funnel: funnel, hbar: hbar, sparkline: sparkline };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MergenBizCharts = api;
})(typeof window !== 'undefined' ? window : null);
