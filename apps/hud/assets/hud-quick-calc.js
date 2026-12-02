// Mergen OS - Hizli Hesap, Doviz, Kisayol Calistirici ve Akilli Pano Algilayici (hud-quick-calc/1)
// Amac: Kullanici Mergen OS icinde kalarak gunluk hesap, doviz, uygulama baslatma ve pencere islemlerini
// sifir bekleme (0 LLM gecikmesi) ile halleder. HUD ekrani sadeligini ve zen tasarimini korur.
(function (root) {
  'use strict';

  var RATES = { USD: 38.65, EUR: 41.90, GBP: 49.80, BTC: 3850000 };

  var APPS_MAP = {
    spotify: { app: 'spotify', label: 'Spotify', icon: '🎵' },
    chrome: { app: 'chrome', label: 'Google Chrome', icon: '🌐' },
    krom: { app: 'chrome', label: 'Google Chrome', icon: '🌐' },
    tarayici: { app: 'chrome', label: 'Google Chrome', icon: '🌐' },
    edge: { app: 'edge', label: 'Microsoft Edge', icon: '🌐' },
    notepad: { app: 'notepad', label: 'Not Defteri', icon: '📝' },
    'not defteri': { app: 'notepad', label: 'Not Defteri', icon: '📝' },
    explorer: { app: 'explorer', label: 'Dosya Gezgini', icon: '📁' },
    dosyalar: { app: 'explorer', label: 'Dosya Gezgini', icon: '📁' },
    calculator: { app: 'calculator', label: 'Hesap Makinesi', icon: '🧮' },
    calc: { app: 'calculator', label: 'Hesap Makinesi', icon: '🧮' },
    hesap: { app: 'calculator', label: 'Hesap Makinesi', icon: '🧮' },
    'hesap makinesi': { app: 'calculator', label: 'Hesap Makinesi', icon: '🧮' },
    code: { app: 'code', label: 'VS Code', icon: '💻' },
    vscode: { app: 'code', label: 'VS Code', icon: '💻' },
    'vs code': { app: 'code', label: 'VS Code', icon: '💻' },
    settings: { app: 'settings', label: 'Windows Ayarları', icon: '⚙️' },
    ayarlar: { app: 'settings', label: 'Windows Ayarları', icon: '⚙️' },
    terminal: { app: 'terminal', label: 'Terminal (wt)', icon: '⚡' },
    wt: { app: 'terminal', label: 'Terminal (wt)', icon: '⚡' },
    paint: { app: 'paint', label: 'Paint', icon: '🎨' },
    mspaint: { app: 'paint', label: 'Paint', icon: '🎨' }
  };

  var WINDOW_MAP = {
    'masaustu': { action: 'minimize_all', label: 'Masaüstünü Göster (Tümünü Küçült)', icon: '🖥️' },
    'masaüstü': { action: 'minimize_all', label: 'Masaüstünü Göster (Tümünü Küçült)', icon: '🖥️' },
    'desktop': { action: 'minimize_all', label: 'Masaüstünü Göster', icon: '🖥️' },
    'minimize': { action: 'minimize_all', label: 'Masaüstünü Göster', icon: '🖥️' },
    'tumunu kucult': { action: 'minimize_all', label: 'Tümünü Küçült', icon: '🖥️' },
    'tümünü küçült': { action: 'minimize_all', label: 'Tümünü Küçült', icon: '🖥️' },
    'ekrani kilitle': { action: 'lock', label: 'Ekranı Kilitle (Win+L)', icon: '🔒' },
    'ekranı kilitle': { action: 'lock', label: 'Ekranı Kilitle (Win+L)', icon: '🔒' },
    'ekran kilidi': { action: 'lock', label: 'Ekranı Kilitle', icon: '🔒' },
    'lock': { action: 'lock', label: 'Ekranı Kilitle', icon: '🔒' },
    'lock screen': { action: 'lock', label: 'Ekranı Kilitle', icon: '🔒' },
    'pencereleri geri yukle': { action: 'restore_all', label: 'Pencereleri Geri Yükle', icon: '🪟' },
    'pencereleri geri yükle': { action: 'restore_all', label: 'Pencereleri Geri Yükle', icon: '🪟' }
  };

  // Guvenli matematik ayrıştırıcı (eval KULLANMAZ, yalniz sayi ve temel operatorler)
  function evalMath(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.trim().toLowerCase();
    if (s.length < 3 || s.length > 80) return null;

    // "20% of 1500" ya da "15% of 800"
    var mPct = s.match(/^(\d+(?:[.,]\d+)?)\s*%\s*(?:of|si|si|i|ü)?\s*(\d+(?:[.,]\d+)?)$/);
    if (mPct) {
      var pct = parseFloat(mPct[1].replace(',', '.'));
      var base = parseFloat(mPct[2].replace(',', '.'));
      if (!isNaN(pct) && !isNaN(base)) {
        var res = (pct / 100) * base;
        return { value: res, formatted: formatNumber(res), raw: raw };
      }
    }

    // Yalniz aritmetik karakterler icermeli
    // Ornek: 1200 * 18, 4500 / 5, (100 + 50) * 2, 2^8, 14.5 * 3
    if (!/^[\d\s+\-*/%^().,]+$/.test(s)) return null;
    // En az bir operator (+, -, *, /, %, ^) ve en az iki sayi grubu olmali
    if (!/[+\-*/%^]/.test(s)) return null;
    if (!/\d/.test(s)) return null;

    // Nokta/virgul standardizasyonu
    var cleanExpr = s.replace(/\s+/g, '').replace(/,/g, '.').replace(/\^/g, '**');

    // Cift operator veya supheli yapilari engelle
    if (/[+\-*/%]{2,}/.test(cleanExpr.replace(/\*\*/g, '^'))) return null;
    if (/[^0-9.]$/.test(cleanExpr) && !cleanExpr.endsWith(')')) return null;

    try {
      // Guvenli token parser ve hesaplayici (Function/eval olmadan recursive descent)
      var val = parseArithmetic(cleanExpr);
      if (val !== null && typeof val === 'number' && isFinite(val)) {
        return { value: val, formatted: formatNumber(val), raw: raw };
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  // Recursive descent arithmetic parser (NO eval)
  function parseArithmetic(str) {
    var pos = 0;
    function peek() { return str.charAt(pos); }
    function get() { return str.charAt(pos++); }

    function parsePrimary() {
      if (peek() === '(') {
        get(); // skip '('
        var res = parseExpr();
        if (peek() === ')') get(); // skip ')'
        return res;
      }
      var sign = 1;
      if (peek() === '-') { get(); sign = -1; }
      else if (peek() === '+') { get(); }
      var start = pos;
      while (pos < str.length && ((str.charAt(pos) >= '0' && str.charAt(pos) <= '9') || str.charAt(pos) === '.')) {
        pos++;
      }
      if (start === pos) return 0;
      return sign * parseFloat(str.slice(start, pos));
    }

    function parsePower() {
      var left = parsePrimary();
      while (pos < str.length && str.substr(pos, 2) === '**') {
        pos += 2;
        var right = parsePrimary();
        left = Math.pow(left, right);
      }
      return left;
    }

    function parseMulDiv() {
      var left = parsePower();
      while (pos < str.length && (peek() === '*' || peek() === '/' || peek() === '%')) {
        var op = get();
        var right = parsePower();
        if (op === '*') left *= right;
        else if (op === '/') left = right === 0 ? 0 : left / right;
        else if (op === '%') left %= right;
      }
      return left;
    }

    function parseExpr() {
      var left = parseMulDiv();
      while (pos < str.length && (peek() === '+' || peek() === '-')) {
        var op = get();
        var right = parseMulDiv();
        if (op === '+') left += right;
        else if (op === '-') left -= right;
      }
      return left;
    }

    var result = parseExpr();
    return pos >= str.length ? result : null;
  }

  function formatNumber(num) {
    if (Math.abs(num) >= 1e9 || (Math.abs(num) < 0.001 && num !== 0)) {
      return num.toExponential(3);
    }
    var rounded = Math.round(num * 1000) / 1000;
    // 21600 -> 21.600
    var parts = String(rounded).split('.');
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return parts.length > 1 ? intPart + ',' + parts[1] : intPart;
  }

  // Hizli Doviz / Para Birimi Cevirici
  function evalCurrency(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.trim().toLowerCase().replace(/,/g, '.');

    // Ornek: 100 usd, 50 eur, 20 gbp, 500 tl to usd, 100 dolar, 50 euro
    var m = s.match(/^(\$|€|£)?\s*(\d+(?:\.\d+)?)\s*([a-z$€£]+)(?:\s+(?:to|in|kac|kaç)\s+([a-z]+))?$/);
    if (!m) return null;

    var prefix = m[1] || '';
    var amount = parseFloat(m[2]);
    var cur1 = (prefix ? (prefix === '$' ? 'usd' : prefix === '€' ? 'eur' : 'gbp') : m[3]).toUpperCase();
    var cur2 = m[4] ? m[4].toUpperCase() : null;

    // Isim eslemeleri
    if (cur1 === 'DOLAR') cur1 = 'USD';
    if (cur1 === 'EURO' || cur1 === 'AVRO') cur1 = 'EUR';
    if (cur1 === 'STERLIN' || cur1 === 'POUND') cur1 = 'GBP';
    if (cur1 === 'TL') cur1 = 'TRY';
    if (cur2 === 'DOLAR') cur2 = 'USD';
    if (cur2 === 'EURO' || cur2 === 'AVRO') cur2 = 'EUR';
    if (cur2 === 'TL') cur2 = 'TRY';

    if (!cur2) {
      // Varsayilan: yabanci para ise TRY'ye; TRY ise USD'ye cevir
      if (RATES[cur1]) {
        var inTry = amount * RATES[cur1];
        return {
          amount: amount,
          from: cur1,
          to: 'TRY',
          result: inTry,
          formatted: formatNumber(inTry) + ' TL',
          summary: amount + ' ' + cur1 + ' ≈ ' + formatNumber(inTry) + ' TL'
        };
      } else if (cur1 === 'TRY') {
        var inUsd = amount / RATES.USD;
        return {
          amount: amount,
          from: 'TRY',
          to: 'USD',
          result: inUsd,
          formatted: formatNumber(inUsd) + ' USD',
          summary: amount + ' TL ≈ ' + formatNumber(inUsd) + ' USD'
        };
      }
    } else {
      if (cur1 === 'TRY' && RATES[cur2]) {
        var outVal = amount / RATES[cur2];
        return {
          amount: amount,
          from: 'TRY',
          to: cur2,
          result: outVal,
          formatted: formatNumber(outVal) + ' ' + cur2,
          summary: amount + ' TL ≈ ' + formatNumber(outVal) + ' ' + cur2
        };
      } else if (RATES[cur1] && cur2 === 'TRY') {
        var outTry = amount * RATES[cur1];
        return {
          amount: amount,
          from: cur1,
          to: 'TRY',
          result: outTry,
          formatted: formatNumber(outTry) + ' TL',
          summary: amount + ' ' + cur1 + ' ≈ ' + formatNumber(outTry) + ' TL'
        };
      }
    }
    return null;
  }

  var installedApps = [];

  function setInstalledApps(list) {
    if (Array.isArray(list)) {
      installedApps = list.map(function (item) {
        var name = typeof item === 'string' ? item : (item && item.name) || '';
        return {
          name: name,
          clean: name.trim().toLowerCase(),
          folded: name.toLowerCase().replace(/[^a-z0-9]/gi, '')
        };
      }).filter(function (x) { return x.name.length > 0; });
    }
  }

  function syncInstalledApps() {
    if (typeof fetch === 'undefined') return;
    fetch('/api/operator/apps/list')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && Array.isArray(data.shown)) {
          setInstalledApps(data.shown);
        }
      })
      .catch(function () {});
  }

  // Hizli Uygulama Kisayolu Eslestirici (Sabit liste + Tum kurulu bilgisayar uygulamalari)
  function matchApp(raw, customInstalled) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.trim().toLowerCase().replace(/^(ac|aç|open|baslat|başlat|run)\s+/i, '').trim();
    if (!s || s.length > 40) return null;

    // 1. Sabit kisa liste kontrolu
    if (APPS_MAP[s]) return APPS_MAP[s];

    // 2. Bilgisayarda kurulu uygulamalar havuzundan arama
    var pool = (customInstalled && Array.isArray(customInstalled)) ? customInstalled : installedApps;
    if (!pool || !pool.length) return null;

    var sFolded = s.replace(/[^a-z0-9]/gi, '');
    var exact = null, starts = null, contains = null;

    for (var i = 0; i < pool.length; i++) {
      var item = pool[i];
      var name = typeof item === 'string' ? item : item.name;
      var clean = typeof item === 'string' ? item.trim().toLowerCase() : (item.clean || item.name.toLowerCase());
      var folded = typeof item === 'string' ? item.toLowerCase().replace(/[^a-z0-9]/gi, '') : (item.folded || clean.replace(/[^a-z0-9]/gi, ''));

      if (clean === s || folded === sFolded) {
        exact = name;
        break;
      }
      if (!starts && (clean.startsWith(s + ' ') || clean.startsWith(s) || folded.startsWith(sFolded))) {
        starts = name;
      }
      if (!contains && (' ' + clean).includes(' ' + s)) {
        contains = name;
      }
    }

    if (!exact && WINDOW_MAP[s]) return null;

    var best = exact || starts || contains;
    if (best) {
      return {
        app: best,
        label: best,
        icon: '🚀'
      };
    }
    return null;
  }

  // Hizli Pencere / Masaustu Eslestirici
  function matchWindow(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.trim().toLowerCase().replace(/^(lutfen|lütfen)\s+/i, '').trim();
    return WINDOW_MAP[s] || null;
  }

  // Akilli Pano Algilayici
  function evalClipboard(text) {
    if (!text || typeof text !== 'string') return null;
    var t = text.trim();
    if (t.length < 8) return null;

    // YouTube Baglantisi
    if (/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/i.test(t)) {
      return {
        kind: 'youtube',
        label: 'YouTube Video',
        icon: '🎬',
        prompt: 'Şu YouTube videosunu özetle ve transkriptinden ana noktaları çıkar:\n' + t
      };
    }

    // GitHub Baglantisi
    if (/https?:\/\/(?:www\.)?github\.com\/[^\s]+/i.test(t)) {
      return {
        kind: 'github',
        label: 'GitHub Bağlantısı',
        icon: '🐙',
        prompt: 'Şu GitHub reposunu veya PR içeriğini analiz et:\n' + t
      };
    }

    // Hata / Stack Trace
    if (/(?:Error:|Exception:|Traceback \(most recent call last\):|\bat\s+[\w$./\\-]+\s*\()/i.test(t)) {
      return {
        kind: 'error',
        label: 'Hata Logu',
        icon: '🐞',
        prompt: 'Aşağıdaki hata kaydını analiz et ve kök sebebini bularak doğrudan çözüm önerisi ver:\n\n' + t.slice(0, 1500)
      };
    }

    // Genel Web URL
    if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(t) && t.length < 300) {
      return {
        kind: 'url',
        label: 'Web Sayfası',
        icon: '🌐',
        prompt: 'Şu web sayfasını tara ve en önemli maddeleri özetle:\n' + t
      };
    }

    return null;
  }

  // Arayuz Baglayici (HUD icine enjekte)
  function install(win) {
    var doc = win.document;
    var input = doc.getElementById('input') || doc.getElementById('chatInput');
    var cmdBox = doc.querySelector('.cmd') || doc.querySelector('.chat-input-row');
    var hint = doc.getElementById('hint');
    if (!input || !cmdBox) return;

    // Sleek ambient chip (Cyberpunk Chamfer & Monospace)
    var chip = doc.getElementById('hudZenChip');
    if (!chip) {
      chip = doc.createElement('div');
      chip.id = 'hudZenChip';
      chip.className = 'hud-zen-chip';
      chip.style.cssText = 'display:none;margin-bottom:8px;align-self:flex-start;z-index:90;padding:6px 14px;border-radius:0!important;clip-path:polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))!important;background:rgba(12,15,22,0.96);border:1px solid rgba(40,217,236,0.5);color:#e8ecf2;font:600 12px var(--mono,ui-monospace,monospace)!important;letter-spacing:.08em;box-shadow:0 8px 24px rgba(0,0,0,0.6),0 0 14px rgba(40,217,236,0.25);backdrop-filter:blur(10px);cursor:pointer;transition:all 0.18s ease;white-space:nowrap;user-select:none;max-width:calc(100% - 12px);overflow:hidden;text-overflow:ellipsis;';
      if (cmdBox.parentElement) {
        cmdBox.parentElement.insertBefore(chip, cmdBox);
      } else {
        cmdBox.appendChild(chip);
      }
    }

    var currentAction = null;
    var lastClipboardPrompt = null;

    // Kurulu bilgisayar uygulamalarını arka planda tara ve eşitle
    syncInstalledApps();
    win.addEventListener('focus', function () {
      syncInstalledApps();
    });

    function showChip(html, action) {
      currentAction = action;
      chip.innerHTML = html;
      chip.style.display = 'flex';
      chip.style.alignItems = 'center';
      chip.style.gap = '8px';
    }

    function hideChip() {
      currentAction = null;
      chip.style.display = 'none';
      chip.innerHTML = '';
    }

    // Input degisim dinleyicisi
    input.addEventListener('input', function () {
      var val = input.value;
      if (!val || !val.trim()) {
        hideChip();
        return;
      }

      var text = val.trim();

      // 1. Hizli Hesap
      var mRes = evalMath(text);
      if (mRes) {
        showChip('<span style="color:#28d9ec">🧮</span> <b>= ' + mRes.formatted + '</b> <span style="color:#8a93a3;font-size:11.5px;margin-left:4px">(Tab: Yapıştır)</span>', {
          type: 'paste',
          value: String(mRes.value)
        });
        return;
      }

      // 2. Hizli Doviz
      var cRes = evalCurrency(text);
      if (cRes) {
        showChip('<span style="color:#35e0a1">💱</span> <b>' + cRes.summary + '</b> <span style="color:#8a93a3;font-size:11.5px;margin-left:4px">(Tab: Yapıştır)</span>', {
          type: 'paste',
          value: cRes.formatted
        });
        return;
      }

      // 3. Hizli Pencere Eylemi
      var winMatch = matchWindow(text);
      if (winMatch) {
        showChip('<span>' + winMatch.icon + '</span> <b>' + winMatch.label + '</b> <span style="color:#28d9ec;font-size:11.5px;margin-left:4px">(Enter)</span>', {
          type: 'window',
          action: winMatch.action,
          label: winMatch.label
        });
        return;
      }

      // 4. Hizli Uygulama Kisayolu
      var appMatch = matchApp(text);
      if (appMatch) {
        showChip('<span>' + appMatch.icon + '</span> <b>Başlat: ' + appMatch.label + '</b> <span style="color:#28d9ec;font-size:11.5px;margin-left:4px">(Enter)</span>', {
          type: 'app',
          app: appMatch.app,
          label: appMatch.label
        });
        return;
      }

      hideChip();
    });

    // Klavye dinleyicisi (Enter & Tab)
    input.addEventListener('keydown', function (e) {
      if (!currentAction) return;

      if (e.key === 'Tab') {
        if (currentAction.type === 'paste') {
          e.preventDefault();
          input.value = currentAction.value;
          hideChip();
          return;
        }
        if (currentAction.type === 'clipboard') {
          e.preventDefault();
          input.value = currentAction.prompt;
          hideChip();
          return;
        }
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        if (currentAction.type === 'app') {
          e.preventDefault();
          e.stopImmediatePropagation();
          var appName = currentAction.app;
          var label = currentAction.label;
          hideChip();
          input.value = '';
          fetch('/api/operator/apps/open', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ app: appName })
          }).then(function () {
            if (win.toast) win.toast('🚀 ' + label + ' başlatıldı');
          }).catch(function () {});
          return;
        }

        if (currentAction.type === 'window') {
          e.preventDefault();
          e.stopImmediatePropagation();
          var winAct = currentAction.action;
          var winLbl = currentAction.label;
          hideChip();
          input.value = '';
          fetch('/api/operator/window', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: winAct })
          }).then(function () {
            if (win.toast) win.toast('🖥️ ' + winLbl);
          }).catch(function () {});
          return;
        }
      }

      if (e.key === 'Escape') {
        hideChip();
      }
    });

    chip.addEventListener('click', function () {
      if (!currentAction) return;
      if (currentAction.type === 'paste') {
        input.value = currentAction.value;
        input.focus();
        hideChip();
      } else if (currentAction.type === 'clipboard') {
        input.value = currentAction.prompt;
        input.focus();
        hideChip();
      } else if (currentAction.type === 'app') {
        var appName = currentAction.app;
        var label = currentAction.label;
        hideChip();
        input.value = '';
        fetch('/api/operator/apps/open', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app: appName })
        }).then(function () {
          if (win.toast) win.toast('🚀 ' + label + ' başlatıldı');
        }).catch(function () {});
      } else if (currentAction.type === 'window') {
        var winAct = currentAction.action;
        var winLbl = currentAction.label;
        hideChip();
        input.value = '';
        fetch('/api/operator/window', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: winAct })
        }).then(function () {
          if (win.toast) win.toast('🖥️ ' + winLbl);
        }).catch(function () {});
      }
    });

    // Akilli Pano Algilama (Odaklanildiginda)
    function checkClipboard() {
      if (!navigator.clipboard || !navigator.clipboard.readText) return;
      if (input.value && input.value.trim().length > 0) return;

      navigator.clipboard.readText().then(function (clip) {
        if (!clip || clip === lastClipboardPrompt) return;
        var cRes = evalClipboard(clip);
        if (cRes && (!input.value || !input.value.trim())) {
          lastClipboardPrompt = clip;
          showChip('<span>' + cRes.icon + '</span> <b>' + cRes.label + '</b> <span style="color:#8a93a3;font-size:11.5px">(' + cRes.prompt.slice(0, 40) + '…) [Tab: Ekle]</span>', {
            type: 'clipboard',
            prompt: cRes.prompt
          });
          try {
            fetch('/api/companion/clipboard', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ clip: clip.slice(0, 1000), kind: cRes.kind, label: cRes.label, prompt: cRes.prompt })
            }).catch(function () {});
          } catch (e) {}
        }
      }).catch(function () {});
    }

    input.addEventListener('focus', checkClipboard);
    win.addEventListener('focus', checkClipboard);
  }

  var api = {
    evalMath: evalMath,
    evalCurrency: evalCurrency,
    matchApp: matchApp,
    matchWindow: matchWindow,
    evalClipboard: evalClipboard,
    install: install,
    syncInstalledApps: syncInstalledApps,
    setInstalledApps: setInstalledApps,
    getInstalledApps: function () { return installedApps.slice(); },
    RATES: RATES,
    APPS_MAP: APPS_MAP,
    WINDOW_MAP: WINDOW_MAP
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MergenQuickCalc = api;
    if (typeof window !== 'undefined') {
      try { install(window); } catch (e) {}
    }
  }
})(typeof window !== 'undefined' ? window : this);
